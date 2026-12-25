import { t as tr } from '../data/lang'
import {
  BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DirectionalLight, DynamicDrawUsage,
  ExtrudeGeometry, HemisphereLight, InstancedMesh, LatheGeometry, Material, MathUtils, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, PerspectiveCamera, PlaneGeometry, Quaternion, Raycaster, Scene, Shape, Sprite,
  SpriteMaterial, SRGBColorSpace, Vector2, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import {
  CORTE, crearModelo, diasParaRepasar, historial, porRepasar, PREGUNTAS, probabilidad, responder,
} from './plaza-modelo'
import type { SceneFactory } from './types'

const { damp, clamp, lerp, degToRad, smoothstep } = MathUtils
const N = PREGUNTAS.length
const AZUL = '#2f5dff', NARANJA = '#ff8a3d', ROSA = '#f0528f', AMARILLO = '#ffc93c', TINTA = '#161a3a'
/** Preguntas que entran en una sesión de repaso, y segundos entre una marca y la siguiente. */
const SESION = 25, RITMO = 0.055

// ---------- La ficha: x a lo ancho, z hacia quien mira ----------
const HOJA = { ancho: 12.9, fondo: 11.5, alto: 0.1 }
const RADIO = 0.36
const columna = (c: number) => c - 4.5 + (c < 5 ? -0.35 : 0.35)
const FILA_ARRIBA = -3.6, FILA_ABAJO = 1
/** Posición y color del círculo `i`: lectura 5 × 2, lógico 5 × 3 y conocimientos 10 × 5. */
function lugar(i: number) {
  if (i < 10) return { x: columna(i % 5), z: FILA_ARRIBA + Math.floor(i / 5), color: ROSA }
  if (i < 25) return { x: columna(5 + ((i - 10) % 5)), z: FILA_ARRIBA + Math.floor((i - 10) / 5), color: NARANJA }
  return { x: columna((i - 25) % 10), z: FILA_ABAJO + Math.floor((i - 25) / 10), color: AZUL }
}
const LUGARES = PREGUNTAS.map((_, i) => lugar(i))
/** Alto del círculo sobre el papel. Sale solo de la probabilidad; la curva separa mejor lo dudoso de lo firme. */
const ALTO = 0.9
const CURVA = 2.1
const altura = (prob: number) => 0.035 + ALTO * Math.pow(clamp((prob - 1 / 3) / (2 / 3), 0, 1), CURVA)
const LETRA = '"Segoe UI", system-ui, -apple-system, Roboto, sans-serif'

function lienzo(w: number, h: number, dibujar: (c: CanvasRenderingContext2D) => void) {
  const el = Object.assign(document.createElement('canvas'), { width: w, height: h })
  const ctx = el.getContext('2d')!
  dibujar(ctx)
  const texture = new CanvasTexture(el)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return { ctx, texture }
}

function pintar(g: BufferGeometry, color: string): BufferGeometry {
  const c = new Color(color), n = g.attributes.position.count, data = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) data.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new BufferAttribute(data, 3))
  return g.index ? g.toNonIndexed() : g
}

/** Hoja con esquinas redondeadas, echada sobre la mesa, con la cara de arriba en y = alto. */
function hoja(w: number, d: number, alto: number, r = 0.28): BufferGeometry {
  const s = new Shape(), a = w / 2, b = d / 2
  s.moveTo(-a + r, -b).lineTo(a - r, -b).quadraticCurveTo(a, -b, a, -b + r).lineTo(a, b - r).quadraticCurveTo(a, b, a - r, b)
    .lineTo(-a + r, b).quadraticCurveTo(-a, b, -a, b - r).lineTo(-a, -b + r).quadraticCurveTo(-a, -b, -a + r, -b)
  return new ExtrudeGeometry(s, { depth: alto, bevelEnabled: false, curveSegments: 6 }).rotateX(-Math.PI / 2)
}

/** Impresión de la ficha: marcas de lectura, recuadros y un aro por pregunta. */
function imprimir(c: CanvasRenderingContext2D, px: number, sombras: boolean) {
  const X = (x: number) => (x + HOJA.ancho / 2) * px, Z = (z: number) => (z + HOJA.fondo / 2) * px
  c.fillStyle = '#fbfbfe'
  c.fillRect(0, 0, HOJA.ancho * px, HOJA.fondo * px)
  const bloque = (x0: number, z0: number, x1: number, z1: number, color: string, titulo: string, rango: string) => {
    c.beginPath()
    c.roundRect(X(x0), Z(z0), (x1 - x0) * px, (z1 - z0) * px, 0.22 * px)
    c.globalAlpha = 0.09
    c.fillStyle = color
    c.fill()
    c.globalAlpha = 0.75
    c.strokeStyle = color
    c.lineWidth = 0.035 * px
    c.stroke()
    c.globalAlpha = 1
    c.fillStyle = TINTA
    c.textBaseline = 'alphabetic'
    c.font = `600 ${0.44 * px}px ${LETRA}`
    c.fillText(titulo, X(x0 + 0.06), Z(z0 - 0.17))
    c.textAlign = 'right'
    c.font = `400 ${0.36 * px}px ${LETRA}`
    c.fillStyle = '#5b6286'
    c.fillText(rango, X(x1 - 0.06), Z(z0 - 0.17))
    c.textAlign = 'left'
  }
  const m = 0.6, sobre = 0.8, izq = columna(0) - m, der = columna(9) + m
  bloque(izq, FILA_ARRIBA - sobre, columna(4) + m, FILA_ARRIBA + 1 + m, ROSA, tr('Lectura', 'Reading'), tr('1 a 10', '1 to 10'))
  bloque(columna(5) - m, FILA_ARRIBA - sobre, der, FILA_ARRIBA + 2 + m, NARANJA, tr('Lógico', 'Logic'), tr('11 a 25', '11 to 25'))
  bloque(izq, FILA_ABAJO - sobre, der, FILA_ABAJO + 4 + m, AZUL, tr('Conocimientos', 'Knowledge'), tr('26 a 75', '26 to 75'))
  // Marcas negras que usa la lectora para alinear la hoja.
  c.fillStyle = TINTA
  const filas = [0, 1, 2].map((f) => FILA_ARRIBA + f).concat([0, 1, 2, 3, 4].map((f) => FILA_ABAJO + f))
  for (const z of filas) for (const s of [-1, 1]) c.fillRect(X(s * 6.12 - 0.13), Z(z - 0.09), 0.26 * px, 0.18 * px)
  LUGARES.forEach(({ x, z, color }) => {
    // Hueco por donde sube el círculo, con un poco de sombra propia.
    const g = c.createRadialGradient(X(x), Z(z), RADIO * px * 0.9, X(x), Z(z), RADIO * px * 1.32)
    g.addColorStop(0, sombras ? 'rgba(22,26,58,.34)' : 'rgba(22,26,58,.5)')
    g.addColorStop(1, 'rgba(22,26,58,0)')
    c.fillStyle = g
    c.beginPath()
    c.arc(X(x), Z(z), RADIO * px * 1.32, 0, 7)
    c.fill()
    c.strokeStyle = color
    c.lineWidth = 0.05 * px
    c.beginPath()
    c.arc(X(x), Z(z), RADIO * px * 1.08, 0, 7)
    c.stroke()
  })
}

export const createPlazaScene: SceneFactory = (env) => {
  const high = env.quality === 'high', still = env.reducedMotion
  const ease = (from: number, to: number, speed: number, dt: number) => (still ? to : damp(from, to, speed, dt))

  const scene = new Scene()
  scene.background = new Color('#3a63e8')
  const camera = new PerspectiveCamera(26, 1, 1, 140)
  camera.rotation.order = 'YXZ'

  // ---------- Luz ----------
  const sun = new DirectionalLight('#fff1de', 2.7)
  sun.position.set(-7, 13, -6.5)
  sun.castShadow = high
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -9.5, right: 9.5, top: 8.5, bottom: -8.5, near: 2, far: 34 })
  sun.shadow.bias = -0.0005
  sun.shadow.normalBias = 0.025
  sun.shadow.radius = 3
  scene.add(new HemisphereLight('#ffffff', '#d3daf8', 2.1), sun)

  // ---------- Mesa y papel ----------
  const luzMesa = lienzo(512, 512, (c) => {
    const g = c.createRadialGradient(230, 220, 20, 256, 256, 300)
    g.addColorStop(0, '#3f69f5')
    g.addColorStop(0.45, '#2a54e6')
    g.addColorStop(1, '#1c43c6')
    c.fillStyle = g
    c.fillRect(0, 0, 512, 512)
  })
  const mesa = new Mesh(new PlaneGeometry(90, 90).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: luzMesa.texture, roughness: 0.95 }))
  mesa.receiveShadow = true
  scene.add(mesa)

  // Dos hojas más debajo: es un cuadernillo, no una lámina suelta.
  const papel = new MeshStandardMaterial({ color: '#e9ecf9', roughness: 0.9 })
  const base = 0.12
  const pila = new Mesh(mergeGeometries([
    hoja(HOJA.ancho, HOJA.fondo, 0.05).rotateY(0.022).translate(0.05, 0, 0.05),
    hoja(HOJA.ancho, HOJA.fondo, 0.05).rotateY(-0.012).translate(-0.04, 0.06, 0.02),
    hoja(HOJA.ancho, HOJA.fondo, HOJA.alto).translate(0, base, 0),
  ]), papel)
  pila.castShadow = pila.receiveShadow = true
  const Y = base + HOJA.alto // cara de arriba de la ficha
  const px = high ? 158 : 100
  const impresion = lienzo(Math.round(HOJA.ancho * px), Math.round(HOJA.fondo * px), (c) => imprimir(c, px, high))
  // La cara impresa es la misma forma de la hoja, con uv según su posición.
  const caraGeo = hoja(HOJA.ancho, HOJA.fondo, 0.004)
  {
    const p = caraGeo.attributes.position, uv = caraGeo.attributes.uv
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / HOJA.ancho + 0.5, 0.5 - p.getZ(i) / HOJA.fondo)
  }
  const cara = new Mesh(caraGeo, new MeshStandardMaterial({ map: impresion.texture, roughness: 0.88 }))
  cara.position.y = Y
  cara.receiveShadow = true
  scene.add(pila, cara)

  // Casilla del día, escrita a lápiz en el hueco que deja lectura.
  const DIA_W = 5.2, DIA_H = 0.86
  const casilla = lienzo(1040, 172, () => {})
  const casillaMesh = new Mesh(new PlaneGeometry(DIA_W, DIA_H).rotateX(-Math.PI / 2).translate((columna(0) + columna(4)) / 2, Y + 0.012, FILA_ARRIBA + 2.17),
    new MeshStandardMaterial({ map: casilla.texture, roughness: 0.88 }))
  casillaMesh.receiveShadow = true
  scene.add(casillaMesh)
  let diaEscrito = -1
  function escribirDia(d: number) {
    if (d === diaEscrito) return
    diaEscrito = d
    const c = casilla.ctx
    c.fillStyle = '#fbfbfe'
    c.fillRect(0, 0, 1040, 172)
    c.strokeStyle = '#aab3d6'
    c.lineWidth = 6
    c.beginPath()
    c.roundRect(4, 4, 1032, 164, 38)
    c.stroke()
    c.textBaseline = 'middle'
    c.fillStyle = '#5b6286'
    c.font = `400 76px ${LETRA}`
    c.fillText(tr('Han pasado', 'Elapsed'), 48, 90)
    c.fillStyle = TINTA
    c.font = `600 96px ${LETRA}`
    c.textAlign = 'right'
    c.fillText(d === 1 ? tr('1 día', '1 day') : `${d} ${tr('días', 'days')}`, 992, 88)
    c.textAlign = 'left'
    casilla.texture.needsUpdate = true
  }

  // ---------- Círculos ----------
  // Cada cilindro es más largo de lo que se ve: baja y se esconde bajo el papel.
  const seg = high ? 40 : 20, b = 0.045, largo = ALTO + 0.12
  const cuerpoGeo = new LatheGeometry([[RADIO, -largo], [RADIO, -b], [RADIO - b * 0.3, -b * 0.3], [RADIO - b, 0], [0, 0]].map(([x, y]) => new Vector2(x, y)), seg)
  const circulos = new InstancedMesh(cuerpoGeo, new MeshStandardMaterial({ roughness: 0.5 }), N)
  circulos.castShadow = circulos.receiveShadow = high
  circulos.instanceMatrix.setUsage(DynamicDrawUsage)
  circulos.frustumCulled = false

  // Marca de lápiz sobre el círculo: crece con la estabilidad, es decir, con lo que aguanta sin repaso.
  const trazo = lienzo(128, 128, (c) => {
    // Vaivén de lápiz dentro del círculo, con los bordes sin recortar.
    c.strokeStyle = 'rgba(24,27,54,.8)'
    c.lineWidth = 7
    c.lineCap = c.lineJoin = 'round'
    c.translate(64, 64)
    c.rotate(-0.7)
    c.beginPath()
    for (let i = 0; i <= 9; i++) {
      const y = -48 + (i * 96) / 9, w = Math.sqrt(56 * 56 - y * y) * (0.9 + ((i * 5) % 3) * 0.05)
      c.lineTo(i % 2 ? w : -w, y)
    }
    c.stroke()
  })
  const marcas = new InstancedMesh(new CircleGeometry(1, high ? 28 : 16).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({ map: trazo.texture, transparent: true, roughness: 0.6, depthWrite: false }), N)
  marcas.instanceMatrix.setUsage(DynamicDrawUsage)
  marcas.frustumCulled = false
  marcas.receiveShadow = high
  marcas.renderOrder = 2
  scene.add(circulos, marcas)

  // Sin sombras reales, una mancha alargada por círculo hace su papel.
  const mancha = high ? null : lienzo(64, 64, (c) => {
    const g = c.createLinearGradient(0, 0, 64, 0)
    g.addColorStop(0, 'rgba(22,26,58,.5)')
    g.addColorStop(1, 'rgba(22,26,58,.12)')
    c.fillStyle = g
    c.beginPath()
    c.roundRect(0, 3, 62, 58, [0, 29, 29, 0])
    c.fill()
  })
  const manchas = mancha && new InstancedMesh(new PlaneGeometry(1, RADIO * 2).translate(0.5, 0, 0).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ map: mancha.texture, transparent: true, depthWrite: false }), N)
  if (manchas) {
    manchas.frustumCulled = false
    manchas.renderOrder = 1
    scene.add(manchas)
  }

  // ---------- Lápiz ----------
  const lapizGeo = mergeGeometries([
    pintar(new CylinderGeometry(0, 0.05, 0.16, 8).rotateX(Math.PI).translate(0, 0.08, 0), '#2a2d45'),
    pintar(new CylinderGeometry(0.05, 0.2, 0.55, 6).rotateX(0).scale(1, -1, 1).translate(0, 0.435, 0), '#f0cf9d'),
    pintar(new CylinderGeometry(0.2, 0.2, 5, 6).translate(0, 3.21, 0), AMARILLO),
    pintar(new CylinderGeometry(0.205, 0.205, 0.36, 16).translate(0, 5.89, 0), '#c9d0e6'),
    pintar(new CylinderGeometry(0.19, 0.2, 0.36, 16).translate(0, 6.25, 0), ROSA),
  ])
  const lapiz = new Mesh(lapizGeo, new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, flatShading: true }))
  lapiz.castShadow = high
  scene.add(lapiz)
  const REPOSO = new Vector3(7.35, 0.2, 3.4), eje = new Vector3(0, 1, 0)
  const giroReposo = new Quaternion().setFromUnitVectors(eje, new Vector3(0.05, 0, -1).normalize())
  const giroEscribir = new Quaternion().setFromUnitVectors(eje, new Vector3(0.5, 0.85, 0.3).normalize())
  const destino = new Vector3()
  let enMano = 0

  // ---------- Etiqueta del círculo señalado ----------
  const ficha = lienzo(512, 224, () => {})
  const etiquetaMat = new SpriteMaterial({ map: ficha.texture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, opacity: 0 })
  const etiqueta = new Sprite(etiquetaMat)
  etiqueta.renderOrder = 10
  scene.add(etiqueta)

  // ---------- Estado ----------
  const modelo = crearModelo()
  for (const r of historial()) responder(modelo, r)
  /** Día al que llegó el modelo y día que se está viendo: al pasar una semana corre de uno a otro. */
  let dia = 0, diaVisto = 0
  /** Repaso en marcha: índices en el orden en que pasa el lápiz. */
  const cola: number[] = []
  let reloj = 0, hechas = 0
  let senalado = -1, textoFicha = ''
  let ancho = 900, alto = 620, avance = -1, enviado = '', sucio = true

  const prob = new Float32Array(N), sube = new Float32Array(N).fill(-1), grafito = new Float32Array(N), foco = new Float32Array(N)
  const vivos = LUGARES.map((l) => new Color(l.color))
  const palidos = vivos.map((c) => new Color('#e6e9f6').lerp(c, 0.16))
  const tono = new Color(), blanco = new Color('#ffffff')
  const M = new Matrix4(), P = new Vector3(), S = new Vector3(), Q0 = new Quaternion(), T = new Vector3()
  const giroMancha = new Quaternion().setFromAxisAngle(eje, -Math.atan2(6.5, 7))
  /** Largo de la sombra por unidad de alto, según la luz. */
  const LARGO_SOMBRA = Math.hypot(7, 6.5) / 13

  function calcular() {
    let suma = 0, urgentes = 0
    for (let i = 0; i < N; i++) {
      prob[i] = probabilidad(modelo, PREGUNTAS[i], diaVisto)
      suma += prob[i]
      if (prob[i] < CORTE) urgentes++
    }
    const d = Math.floor(diaVisto + 1e-6)
    escribirDia(d)
    const valores = { dia: String(d), recuerdas: `${Math.round((suma / N) * 100)}${tr(' %', '%')}`, urgentes: String(urgentes) }
    const clave = Object.values(valores).join()
    if (clave !== enviado) { enviado = clave; env.emit(valores) }
    sucio = false
    return urgentes
  }

  // ---------- Acciones ----------
  function marcar(i: number) {
    responder(modelo, { ...PREGUNTAS[i], bien: true, dia })
    sucio = true
  }
  /** Termina de golpe lo que esté en marcha, para que un clic nuevo parta de un estado cerrado. */
  function cerrar() {
    while (hechas < cola.length) marcar(cola[hechas++])
    cola.length = hechas = 0
    if (diaVisto !== dia) { diaVisto = dia; sucio = true }
  }
  function semana() {
    cerrar()
    dia += 7
    if (still) diaVisto = dia
    sucio = true
    env.sound.play('tick', { pitch: 0.7 })
  }
  function repasar() {
    cerrar()
    const lista = porRepasar(modelo, PREGUNTAS, dia).slice(0, SESION).map((r) => r.indice)
    if (!lista.length) { env.sound.play('tick', { pitch: 0.55, gain: 0.6 }); return }
    // Las elige el riesgo; el lápiz las recorre fila por fila, ida y vuelta.
    const filas = [...new Set(lista.map((i) => LUGARES[i].z))].sort((a, b) => a - b)
    lista.sort((a, b) => {
      const f = filas.indexOf(LUGARES[a].z) - filas.indexOf(LUGARES[b].z)
      return f || (LUGARES[a].x - LUGARES[b].x) * (filas.indexOf(LUGARES[a].z) % 2 ? -1 : 1)
    })
    cola.push(...lista)
    reloj = -0.32
    if (still) cerrar()
  }

  function avanzar(dt: number) {
    if (diaVisto < dia) {
      // Siete días en algo más de medio segundo; la curva de cada pregunta la da el modelo.
      diaVisto = Math.min(dia, diaVisto + 11.5 * dt)
      sucio = true
    }
    if (!cola.length) return
    reloj += dt
    while (hechas < cola.length && reloj >= hechas * RITMO) {
      if (hechas % 5 === 0) env.sound.play('key', { pitch: 1 + (hechas / cola.length) * 0.3, gain: 0.6 })
      marcar(cola[hechas++])
    }
    if (hechas >= cola.length && reloj > hechas * RITMO + 0.12) {
      cola.length = hechas = 0
      if (sucio ? calcular() === 0 : !prob.some((p) => p < CORTE)) env.sound.play('good', { gain: 0.6 })
    }
  }

  // ---------- Dibujo ----------
  function moverCirculos(dt: number) {
    let cambio = false
    for (let i = 0; i < N; i++) {
      const { x, z } = LUGARES[i]
      const quiere = altura(prob[i]), e = modelo.get(PREGUNTAS[i].id)!.dura
      // De 1 día (sin marca) a 60 o más (círculo casi lleno).
      const quiereG = clamp(Math.log(e) / Math.log(60), 0, 1), quiereF = i === senalado ? 1 : 0
      if (sube[i] === quiere && grafito[i] === quiereG && foco[i] === quiereF) continue
      const primera = sube[i] < 0
      // Un poco de diferencia en la velocidad basta para que no se muevan en bloque.
      sube[i] = primera ? quiere : ease(sube[i], quiere, 8 + ((i * 7) % 5), dt)
      grafito[i] = primera ? quiereG : ease(grafito[i], quiereG, 9, dt)
      foco[i] = ease(foco[i], quiereF, 16, dt)
      if (Math.abs(sube[i] - quiere) < 0.0006) sube[i] = quiere
      if (Math.abs(grafito[i] - quiereG) < 0.002) grafito[i] = quiereG
      if (Math.abs(foco[i] - quiereF) < 0.004) foco[i] = quiereF
      const y = Y + sube[i]
      circulos.setMatrixAt(i, M.makeTranslation(x, y, z))
      const r = grafito[i] * RADIO * 0.78
      marcas.setMatrixAt(i, M.compose(P.set(x, y + 0.004, z), Q0, S.set(r + 1e-4, 1, r + 1e-4)))
      // El color va con el alto que se ve, así nunca se contradicen.
      const p = 1 / 3 + (2 / 3) * Math.pow(clamp((sube[i] - 0.035) / ALTO, 0, 1), 1 / CURVA)
      tono.copy(palidos[i]).lerp(vivos[i], smoothstep(p, 0.58, 0.86)).lerp(blanco, foco[i] * 0.28)
      circulos.setColorAt(i, tono)
      manchas?.setMatrixAt(i, M.compose(P.set(x, Y + 0.02, z), giroMancha, S.set(sube[i] * LARGO_SOMBRA + RADIO, 1, 1)))
      cambio = true
    }
    if (!cambio) return
    circulos.instanceMatrix.needsUpdate = marcas.instanceMatrix.needsUpdate = true
    circulos.instanceColor!.needsUpdate = true
    if (manchas) manchas.instanceMatrix.needsUpdate = true
  }

  function moverLapiz(dt: number) {
    const activo = cola.length > 0
    enMano = ease(enMano, activo ? 1 : 0, activo ? 9 : 6, dt)
    if (activo) {
      // Entre marca y marca avanza parejo; la amortiguación redondea las esquinas.
      const t = clamp(reloj / RITMO, 0, cola.length - 1), k = Math.floor(t), a = LUGARES[cola[k]], b2 = LUGARES[cola[Math.min(k + 1, cola.length - 1)]]
      destino.set(lerp(a.x, b2.x, t - k), Y + ALTO + 0.1, lerp(a.z, b2.z, t - k))
    } else destino.copy(REPOSO)
    const v = activo ? 16 : 6.5
    lapiz.position.set(ease(lapiz.position.x, destino.x, v, dt), 0, ease(lapiz.position.z, destino.z, v, dt))
    const m = smoothstep(enMano, 0, 1)
    // Al volver se mantiene en alto hasta salir de la hoja.
    lapiz.position.y = lerp(REPOSO.y, Y + ALTO + 0.1, Math.max(m, smoothstep(7.2 - lapiz.position.x, 0, 0.8)))
    lapiz.quaternion.slerpQuaternions(giroReposo, giroEscribir, m)
  }

  // ---------- Cámara ----------
  const esquinas: Vector3[] = []
  for (const x of [-6.6, 6.6]) for (const z of [-5.9, 5.9]) esquinas.push(new Vector3(x, 0, z))
  esquinas.push(new Vector3(7.6, 0, -3), new Vector3(7.6, 0, 3.6), new Vector3(-5.4, Y + ALTO, FILA_ARRIBA), new Vector3(5.4, Y + ALTO, FILA_ARRIBA))
  const der = new Vector3(), arr = new Vector3(), ade = new Vector3()
  function moverCamara(objetivo: number, vista: { x: number; y: number }, dt: number) {
    avance = avance < 0 ? objetivo : ease(avance, objetivo, 7, dt)
    const p = smoothstep(avance, 0, 1), vaiven = still ? 0 : 1
    const az = degToRad(lerp(-3, -21, p)) + vista.x * 0.045 * vaiven
    const el = degToRad(lerp(63, 43, p)) + vista.y * 0.03 * vaiven
    ade.set(-Math.sin(az) * Math.cos(el), -Math.sin(el), -Math.cos(az) * Math.cos(el))
    der.set(Math.cos(az), 0, -Math.sin(az))
    arr.crossVectors(der, ade)
    // Lo más cerca posible sin cortar ninguna esquina.
    const ty = Math.tan(degToRad(camera.fov / 2)) * 0.95, tx = ty * (ancho / alto)
    let a = -Infinity, b1 = -Infinity, c = -Infinity, d = -Infinity
    for (const e of esquinas) {
      const x = e.dot(der), y = e.dot(arr), z = e.dot(ade)
      a = Math.max(a, x - z * tx); b1 = Math.max(b1, -x - z * tx)
      c = Math.max(c, y - z * ty); d = Math.max(d, -y - z * ty)
    }
    const z = Math.min(-(a + b1) / (2 * tx), -(c + d) / (2 * ty))
    camera.position.set(0, 0, 0).addScaledVector(der, (a - b1) / 2).addScaledVector(arr, (c - d) / 2).addScaledVector(ade, z)
    camera.rotation.set(-el, az, 0)
    camera.updateMatrixWorld()
  }

  // ---------- Puntero ----------
  const rayo = new Raycaster(), ndc = new Vector2(), pie = new Vector3(), tapa = new Vector3()
  function senalar(x: number, y: number) {
    rayo.setFromCamera(ndc.set(x, y), camera)
    let mejor = -1, cerca = RADIO * 1.25
    for (let i = 0; i < N; i++) {
      const l = LUGARES[i]
      pie.set(l.x, Y, l.z)
      tapa.set(l.x, Y + sube[i], l.z)
      const d = Math.sqrt(rayo.ray.distanceSqToSegment(pie, tapa))
      if (d < cerca) { cerca = d; mejor = i }
    }
    return mejor
  }
  function rotular(i: number) {
    const faltan = Math.ceil(diasParaRepasar(modelo, PREGUNTAS[i], diaVisto))
    const pct = `${Math.round(prob[i] * 100)}${tr(' %', '%')}`
    const pie2 = prob[i] < CORTE ? tr('Toca repasarla', 'Time to review') : `${tr('Repasar en', 'Review in')} ${faltan} ${faltan === 1 ? tr('día', 'day') : tr('días', 'days')}`
    const texto = `${i}${pct}${pie2}`
    if (texto === textoFicha) return
    textoFicha = texto
    const c = ficha.ctx
    c.clearRect(0, 0, 512, 224)
    c.fillStyle = TINTA
    c.beginPath()
    c.roundRect(4, 4, 504, 216, 34)
    c.fill()
    c.textBaseline = 'middle'
    c.fillStyle = '#c3c9e8'
    c.font = `400 50px ${LETRA}`
    c.fillText(`${tr('Pregunta', 'Question')} ${i + 1}`, 36, 74)
    c.fillText(pie2, 36, 156)
    c.textAlign = 'right'
    c.fillStyle = prob[i] < CORTE ? AMARILLO : '#ffffff'
    c.font = `600 70px ${LETRA}`
    c.fillText(pct, 478, 74)
    c.textAlign = 'left'
    ficha.texture.needsUpdate = true
  }
  function moverEtiqueta(dt: number) {
    etiquetaMat.opacity = ease(etiquetaMat.opacity, senalado < 0 ? 0 : 1, 16, dt)
    etiqueta.visible = etiquetaMat.opacity > 0.02
    if (senalado < 0 || !etiqueta.visible) return
    rotular(senalado)
    const l = LUGARES[senalado]
    T.set(l.x, Y + sube[senalado] + 0.15, l.z)
    const lejos = P.copy(T).sub(camera.position).dot(ade)
    // Tamaño fijo en pantalla: unos 160 px de ancho, menos en ventanas chicas.
    const porPx = (2 * Math.tan(degToRad(camera.fov / 2)) * lejos) / alto
    const w = Math.min(160, ancho * 0.37), h = (w * 224) / 512
    T.project(camera)
    const mx = 1 - (w + 12) / ancho, my = 1 - (h + 12) / alto
    T.x = clamp(T.x, -mx, mx)
    const arriba = T.y + (h + 26) / alto
    T.y = arriba > my ? T.y - (h + alto * 0.12) / alto : arriba
    T.unproject(camera)
    etiqueta.position.copy(T)
    etiqueta.scale.set(w * porPx, h * porPx, 1)
  }

  lapiz.position.copy(REPOSO)
  calcular()

  return {
    scene,
    camera,
    resize(w, h) {
      ancho = Math.max(w, 1)
      alto = Math.max(h, 1)
      camera.aspect = ancho / alto
      camera.updateProjectionMatrix()
    },
    update({ dt, progress, view }) {
      avanzar(dt)
      if (sucio) calcular()
      moverCirculos(dt)
      moverLapiz(dt)
      moverCamara(progress, view, dt)
      moverEtiqueta(dt)
    },
    pointer({ type, x, y }) {
      if (type === 'up') return false
      const antes = senalado
      senalado = type === 'leave' ? -1 : senalar(x, y)
      if (type === 'down' && senalado >= 0 && senalado !== antes) env.sound.play('tick', { pitch: 1.3, gain: 0.6 })
      // Solo muestra el dato: no agarra nada, así el dedo sigue moviendo la página.
      return false
    },
    action(id) {
      if (id === 'semana') semana()
      if (id === 'repasar') repasar()
    },
    enter() {
      enviado = ''
      sucio = true
    },
    leave() {
      cerrar()
      senalado = -1
    },
    dispose() {
      const basura = new Set<{ dispose(): void }>([luzMesa.texture, impresion.texture, casilla.texture, trazo.texture, ficha.texture])
      if (mancha) basura.add(mancha.texture)
      scene.traverse((o: Object3D) => {
        const m = o as Mesh
        if (m.geometry) basura.add(m.geometry)
        if (m.material) basura.add(m.material as Material)
        if (o instanceof InstancedMesh) basura.add(o)
      })
      sun.shadow.dispose()
      basura.forEach((x) => x.dispose())
    },
  }
}
