// "La parcela": un bloque de tierra, mitad bosque y mitad arena minada. El visitante clava la sonda y el suelo se pinta.
// Es una simulación: el estado sale del campo de reverde-terreno.ts, no de mediciones reales.
import { t as tr } from '../data/lang'
import {
  Color, CylinderGeometry, DataTexture, DataUtils, DirectionalLight, DodecahedronGeometry, DoubleSide, EquirectangularReflectionMapping, ExtrudeGeometry,
  HalfFloatType, HemisphereLight, InstancedMesh, LinearFilter, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry,
  Quaternion, Raycaster, RGBAFormat, Scene, Shape, Vector2, Vector3, type Material, type Texture,
} from 'three'
import type { SceneFactory } from './types'
import { crearSonda } from './reverde-sonda'
import { FONDO, MAX_PUNTOS, POZAS, alBorde, altura, azar, claseEn, crearBloque, crearUniforms, crearVegetacion, detalle, sstep, type Clase } from './reverde-terreno'

const ESTADOS = tr(['Dañado', 'En recuperación', 'Listo para sembrar'], ['Damaged', 'Recovering', 'Ready to plant'])
const ESCALA = 0.5 // de unidades de la sonda a la parcela
const HUNDIDA = 1.3 * ESCALA
const RADIO = 1.35
const T_VUELO = 0.95, T_CAIDA = 0.3, T_PULSO = 0.36, T_ABRIR = 1.5

interface Destino { x: number; z: number; h: number; clase: Clase }
interface Punto extends Destino { activo: boolean; saliendo: boolean; edad: number; radio: number; asta: number; brotes: Brote[]; arbolitos: Brote[] }
interface Brote { x: number; y: number; z: number; s: number; giro: number; espera: number }

/** Cielo cálido muy simple para los reflejos del metal y del agua. */
function crearCielo() {
  const W = 64, H = 32, d = new Uint16Array(W * H * 4), a = new Color('#5f8a62'), b = new Color('#ffe9b0'), c = new Color('#a9d8d4'), t = new Color()
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const v = j / (H - 1) * 2 - 1 // -1 abajo, 1 arriba
    if (v < 0) t.copy(b).lerp(a, Math.min(1, -v * 3)); else t.copy(b).lerp(c, Math.min(1, v * 1.6))
    const sol = Math.exp(-((i - 20) ** 2 + (j - 22) ** 2) / 7) * 9, o = (j * W + i) * 4
    d[o] = DataUtils.toHalfFloat(t.r + sol); d[o + 1] = DataUtils.toHalfFloat(t.g + sol * 0.85); d[o + 2] = DataUtils.toHalfFloat(t.b + sol * 0.55); d[o + 3] = DataUtils.toHalfFloat(1)
  }
  const tx = new DataTexture(d, W, H, RGBAFormat, HalfFloatType)
  tx.mapping = EquirectangularReflectionMapping; tx.minFilter = tx.magFilter = LinearFilter; tx.needsUpdate = true
  return tx
}

export const createReverdeScene: SceneFactory = (env) => {
  const alto = env.quality === 'high', quieto = env.reducedMotion
  const scene = new Scene()
  scene.background = new Color('#dfe3a6')
  const cielo = crearCielo()
  scene.environment = cielo
  scene.environmentIntensity = 0.45
  const camera = new PerspectiveCamera(30, 1, 0.1, 90)

  const sol = new DirectionalLight('#ffdca6', 3.1)
  sol.position.set(-7, 9.5, 6.5)
  if (alto) {
    sol.castShadow = true
    sol.shadow.mapSize.set(1024, 1024)
    Object.assign(sol.shadow.camera, { left: -7, right: 7, top: 6.5, bottom: -6.5, near: 1, far: 26 })
    sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.035; sol.shadow.radius = 3
  }
  scene.add(sol, new HemisphereLight('#fff3cf', '#7f9a5c', 1.0))

  const u = crearUniforms()
  const bloque = crearBloque(u, alto), veg = crearVegetacion(u, alto), sonda = crearSonda(alto)
  scene.add(...bloque.mallas, ...veg.mallas, sonda.raiz)

  // velo que aparta el paisaje cuando la sonda pasa al frente
  const velo = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: '#eef0c4', transparent: true, opacity: 0, depthWrite: false }))
  velo.renderOrder = 3; velo.visible = false; velo.frustumCulled = false
  scene.add(velo)

  // banderines: cola partida (dañado), triángulo (en recuperación) y hoja (listo)
  const figura = (f: (s: Shape) => void) => { const s = new Shape(); f(s); return new ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false, curveSegments: 10 }) }
  const formas = [
    figura((s) => { s.moveTo(0, 0); s.lineTo(0, 0.4); s.lineTo(0.62, 0.4); s.lineTo(0.4, 0.2); s.lineTo(0.62, 0) }),
    figura((s) => { s.moveTo(0, -0.03); s.lineTo(0, 0.43); s.lineTo(0.62, 0.2) }),
    figura((s) => { s.moveTo(0, 0.2); s.bezierCurveTo(0.1, 0.52, 0.45, 0.52, 0.66, 0.2); s.bezierCurveTo(0.45, -0.12, 0.1, -0.12, 0, 0.2) }),
  ]
  const inst = (g: ConstructorParameters<typeof InstancedMesh>[0], color: string, n: number, extra = {}) => {
    const m = new InstancedMesh(g, new MeshStandardMaterial({ color, roughness: 0.7, side: DoubleSide, ...extra }), n)
    m.frustumCulled = false; m.castShadow = alto
    scene.add(m)
    return m
  }
  const banderas = ['#ff6a52', '#ffd24a', '#4fe39a'].map((c, i) => inst(formas[i]!, c, MAX_PUNTOS, { emissive: c, emissiveIntensity: 0.3 }))
  const astas = inst(new CylinderGeometry(0.022, 0.022, 1, 6).translate(0, 0.5, 0), '#fff8e2', MAX_PUNTOS)
  const TERRONES = 16
  const terrones = inst(new DodecahedronGeometry(1, 0), '#a8683a', TERRONES, { flatShading: true })

  // ---------------------------------------------------------------- puntos medidos
  const rnd = azar(91)
  const puntos: Punto[] = Array.from({ length: MAX_PUNTOS }, () => ({ x: 0, z: 0, h: 0, clase: 0, activo: false, saliendo: false, edad: 0, radio: 0, asta: 1, brotes: [], arbolitos: [] }))
  let total = 0
  const V = new Vector3(), V2 = new Vector3(), Q = new Quaternion(), M = new Matrix4(), S = new Vector3(), ARRIBA = new Vector3(0, 1, 0)

  const sembrar = (p: Destino, n: number, aire: number, min: number, max: number): Brote[] => {
    const lista: Brote[] = []
    for (let k = 0; k < 140 && lista.length < n; k++) {
      const a = rnd() * 6.283, r = 0.3 + Math.sqrt(rnd()) * (RADIO - 0.45), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r
      if (!veg.libre(x, z, aire) || claseEn(x, z) !== p.clase || lista.some((b) => Math.hypot(b.x - x, b.z - z) < aire)) continue
      lista.push({ x, y: altura(x, z) - 0.015, z, s: min + rnd() * (max - min), giro: rnd() * 6, espera: 0.3 + r * 0.9 + rnd() * 2.2 })
    }
    return lista
  }
  const rebote = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3) * Math.cos(t * 7))
  const ponerPlantas = (i: number) => {
    const p = puntos[i]!, sale = p.saliendo ? p.radio / RADIO : 1
    for (const [malla, lista, cupo] of [[veg.brotes, p.brotes, veg.porPunto.brotes], [veg.arbolitos, p.arbolitos, veg.porPunto.arbolitos]] as const) {
      for (let k = 0; k < cupo; k++) {
        const b = lista[k], s = b && p.activo ? b.s * rebote((p.edad - b.espera) / 0.9) * sale : 0
        if (b) veg.poner(malla, i * cupo + k, b.x, b.y, b.z, s, b.giro); else veg.poner(malla, i * cupo + k, 0, -9, 0, 0)
      }
      malla.instanceMatrix.needsUpdate = true
    }
  }
  const registrar = (d: Destino) => {
    const i = total % MAX_PUNTOS, p = puntos[i]!
    total++
    Object.assign(p, d, { activo: true, saliendo: false, edad: quieto ? 5.6 : 0, radio: quieto ? RADIO : 0.05, asta: veg.libre(d.x, d.z, 0.8) ? 1.05 : 1.75 })
    // más plantas donde el suelo está listo, pocas donde se recupera, ninguna donde está dañado
    p.brotes = d.clase === 0 ? [] : sembrar(d, d.clase === 2 ? veg.porPunto.brotes : Math.ceil(veg.porPunto.brotes * 0.7), 0.17, 0.75, 1.25)
    p.arbolitos = d.clase === 0 ? [] : sembrar(d, d.clase === 2 ? veg.porPunto.arbolitos : 2, 0.24, 0.8, 1.35)
    for (const [malla, cupo] of [[veg.brotes, veg.porPunto.brotes], [veg.arbolitos, veg.porPunto.arbolitos]] as const) {
      for (let k = 0; k < cupo; k++) malla.setColorAt(i * cupo + k, veg.tonoBrote[d.clase]!)
      malla.instanceColor!.needsUpdate = true
    }
    u.uCentros.value[i]!.set(d.h, detalle(d.x, d.z))
    env.emit({ puntos: String(total), suelo: ESTADOS[d.clase] })
  }

  // plantas que aparecen con el barrido, siempre las mismas
  const delBarrido = ([['brotes', 0.24], ['arbolitos', 0.36]] as const).map(([k, aire]) => {
    const malla = veg[k], desde = veg.porPunto[k] * MAX_PUNTOS, lista: Brote[] = []
    for (let j = 0; j < 6000 && lista.length < veg.delBarrido[k]; j++) {
      const x = -5.4 + rnd() * 10.8, z = -4.7 + rnd() * 9.4
      if (!veg.libre(x, z, aire * 0.8)) continue
      const c = claseEn(x, z)
      if (c === 0 || (c === 1 && k === 'arbolitos' && rnd() < 0.55) || lista.some((b) => Math.hypot(b.x - x, b.z - z) < aire)) continue
      malla.setColorAt(desde + lista.length, veg.tonoBrote[c]!)
      lista.push({ x, y: altura(x, z) - 0.015, z, s: 0.7 + rnd() * 0.5, giro: rnd() * 6, espera: 0.1 + rnd() * 0.9 })
    }
    return { malla, desde, lista }
  })

  // ---------------------------------------------------------------- elegir y medir
  const corregir = (x: number, z: number): Destino => {
    for (const p of POZAS) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.r * 1.12) { const k = (p.r * 1.12) / (d || 1); x = p.x + (d ? (x - p.x) * k : p.r * 1.12); z = p.z + (z - p.z) * k } }
    return { x, z, h: altura(x, z), clase: claseEn(x, z) }
  }
  const candidatos: Destino[] = []
  for (let x = -4.6; x <= 4.8; x += 0.62) for (let z = -3.8; z <= 3.8; z += 0.62) if (alBorde(x, z) < 0.8 && veg.libre(x, z, 0.42)) candidatos.push(corregir(x, z))
  /** Un punto que aporte: del estado menos medido, lejos de los demás y más bien al frente. */
  const elegir = (): Destino => {
    const cuenta = [0, 0, 0], ocupados: Destino[] = puntos.filter((p) => p.activo && !p.saliendo)
    if (fase !== 'libre' && destino) ocupados.push(destino)
    for (const p of ocupados) cuenta[p.clase]!++
    let mejor = candidatos[0]!, nota = -Infinity
    for (const c of candidatos) {
      const cerca = ocupados.reduce((m, p) => Math.min(m, Math.hypot(p.x - c.x, p.z - c.z)), 4)
      const n = Math.min(cerca, 2.6) * 1.6 - cuenta[c.clase]! * 1.1 + c.z * 0.22 - Math.abs(c.x) * 0.08 - (cerca < 0.9 ? 9 : 0)
      if (n > nota) { nota = n; mejor = c }
    }
    return mejor
  }

  type Fase = 'libre' | 'vuelo' | 'caida' | 'pulsos'
  let fase: Fase = 'libre', reloj = 0, pulsosDados = 0
  let destino: Destino | null = null, pendiente: Destino | null = null
  let quiereAbrir = false, abierta = 0
  const inicio = corregir(0.6, 0.9)
  const pose = new Vector3(inicio.x, inicio.h + 0.55, inicio.z), salida = new Vector3()
  let clavada = false, giro = 0, vibra = 0, fuerza = 0, golpe = 0, polvo = 9
  const suelto = Array.from({ length: TERRONES }, () => { const a = rnd() * 6.283, v = 0.7 + rnd() * 1.2; return { x: Math.cos(a) * v, z: Math.sin(a) * v, y: 1.6 + rnd() * 1.9, s: 0.03 + rnd() * 0.045 } })
  const origenPolvo = new Vector3(0, -9, 0)

  const paneo = (x: number, z: number) => MathUtils.clamp(V2.set(x, 0, z).project(camera).x, -1, 1) * 0.6
  const luces = (clase: number, v: number) => { for (let i = 1; i < 4; i++) sonda.brillo[i] = clase < 0 || clase === i - 1 ? v : 0 }
  const empezar = (d: Destino) => {
    destino = d; salida.copy(pose); fase = 'vuelo'; reloj = 0
    const viejo = puntos[total % MAX_PUNTOS]!
    if (viejo.activo) viejo.saliendo = true
  }
  const terminar = () => {
    const d = destino!
    registrar(d); luces(d.clase, 1.6)
    env.sound.play('beep', { pitch: [0.8, 1, 1.25][d.clase], pan: paneo(d.x, d.z) })
    fase = 'libre'; clavada = true; u.uPulso.value.w = 0
  }
  const pedir = (d: Destino) => { quiereAbrir = false; pendiente = d }

  // ---------------------------------------------------------------- cámara: distancia justa para que todo entre
  const LIMITES: Vector3[] = []
  for (let k = 0; k < 36; k++) {
    const a = (k / 36) * Math.PI * 2, x = Math.cos(a) * 5.75, z = Math.sin(a) * 4.8, e = 1 / alBorde(x, z)
    LIMITES.push(new Vector3(x * e, -FONDO, z * e), new Vector3(x * e, x < -1 ? 1.7 : 0.5, z * e))
  }
  const VISTAS = 5, vistas = Array.from({ length: VISTAS }, () => ({ d: 20, x: 0, y: 0 }))
  const der = new Vector3(), arr = new Vector3(), atras = new Vector3(), dir = { az: 0, el: 0 }
  const angulos = (p: number) => { dir.az = MathUtils.degToRad(MathUtils.lerp(-10, 30, p)); dir.el = MathUtils.degToRad(MathUtils.lerp(48, 35, p)) }
  const ejes = (az: number, el: number) => {
    atras.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
    der.set(Math.cos(az), 0, -Math.sin(az)); arr.crossVectors(atras, der)
  }
  const encuadrar = () => {
    const ty = Math.tan(MathUtils.degToRad(camera.fov / 2)) * 0.95, tx = ty * camera.aspect
    vistas.forEach((v, i) => {
      angulos(i / (VISTAS - 1)); ejes(dir.az, dir.el)
      v.x = v.y = 0
      // centra y calcula la distancia; converge en pocas vueltas
      for (let k = 0; k < 6; k++) {
        v.d = 0
        for (const q of LIMITES) { const z = q.dot(atras); v.d = Math.max(v.d, z + Math.abs(q.dot(der) - v.x) / tx, z + Math.abs(q.dot(arr) - v.y) / ty) }
        let x0 = 9, x1 = -9, y0 = 9, y1 = -9
        for (const q of LIMITES) { const w = v.d - q.dot(atras), a = (q.dot(der) - v.x) / w, b = (q.dot(arr) - v.y) / w; x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b) }
        v.x += ((x0 + x1) / 2) * v.d; v.y += ((y0 + y1) / 2) * v.d
      }
    })
  }

  // ---------------------------------------------------------------- puntero
  const rayo = new Raycaster(), ndc = new Vector2(), toque = new Vector2()
  let abajo = false, miraActiva = false
  const mira = new Vector3()
  /** Avanza por el rayo hasta cruzar el relieve. */
  const tocar = (x: number, y: number, sale: Vector3) => {
    rayo.setFromCamera(ndc.set(x, y), camera)
    const { origin: o, direction: d } = rayo.ray
    if (d.y > -0.02) return false
    let a = (0.6 - o.y) / d.y, b = (-0.8 - o.y) / d.y, previo = a
    const paso = (b - a) / 24
    for (let t = a; t <= b + 1e-4; t += paso) {
      if (o.y + d.y * t < altura(o.x + d.x * t, o.z + d.z * t)) {
        a = previo; b = t
        for (let k = 0; k < 7; k++) { const c = (a + b) / 2; if (o.y + d.y * c < altura(o.x + d.x * c, o.z + d.z * c)) b = c; else a = c }
        sale.copy(d).multiplyScalar(b).add(o)
        return alBorde(sale.x, sale.z) < 0.93
      }
      previo = t
    }
    return false
  }

  let avance = -1, barridoPrevio = NaN, pintura = -1, vistaX = 0, vistaY = 0, estaticas = false
  const pintado = (x: number, z: number, clase: Clase) => {
    let v = 1 - sstep(-0.1, 0.1, x - u.uBarrido.value)
    for (const p of puntos) if (p.activo && p.clase === clase) v = Math.max(v, 1 - sstep(p.radio - 0.15, p.radio + 0.1, Math.hypot(x - p.x, z - p.z)))
    return v
  }

  const actualizarPuntos = (dt: number) => {
    let cambio = false, crece = false
    puntos.forEach((p, i) => {
      const q = u.uPuntos.value[i]!
      if (p.activo && (p.edad < 6 || p.saliendo)) {
        p.edad += dt; crece = true
        const meta = p.saliendo ? 0 : RADIO, antes = p.radio
        p.radio = quieto ? meta : MathUtils.damp(p.radio, meta, p.saliendo ? 7 : 3.2, dt)
        if (Math.abs(p.radio - antes) > 1e-4) cambio = true
        if (p.saliendo && p.radio < 0.03) { p.activo = false; p.radio = 0 }
        ponerPlantas(i)
      }
      q.set(p.x, p.z, p.activo ? p.radio : 0, p.clase)
    })
    return cambio || crece
  }
  const ponerBanderas = (time: number) => {
    puntos.forEach((p, i) => {
      const s = p.activo ? (p.saliendo ? p.radio / RADIO : rebote(p.edad / 0.7)) : 0, x = p.x - Math.cos(dir.az) * 0.3, z = p.z + Math.sin(dir.az) * 0.3
      const y = p.activo ? altura(x, z) - 0.03 : -9
      Q.setFromAxisAngle(ARRIBA, dir.az + (quieto ? 0 : Math.sin(time * 1 + i) * 0.05) + 0.12)
      astas.setMatrixAt(i, M.compose(V.set(x, y, z), Q, S.set(1, Math.max(1e-4, p.asta * s), 1)))
      banderas.forEach((b, c) => b.setMatrixAt(i, M.compose(V.set(x, y + (p.asta - 0.42) * s, z), Q, S.setScalar(p.activo && p.clase === c ? Math.max(1e-4, s) : 0))))
    })
    astas.instanceMatrix.needsUpdate = true
    for (const b of banderas) b.instanceMatrix.needsUpdate = true
  }

  const moverSonda = (dt: number, time: number) => {
    if (pendiente && fase === 'libre' && abierta === 0) {
      const d = pendiente
      pendiente = null
      if (quieto) {
        empezar(d); pose.set(d.x, d.h - HUNDIDA, d.z); actualizarPuntos(0)
        env.sound.play('thud', { pan: paneo(d.x, d.z) }); terminar()
      } else empezar(d)
    }
    reloj += dt
    const d = destino
    if (fase === 'vuelo' && d) {
      const t = Math.min(1, reloj / T_VUELO), xz = sstep(clavada ? 0.22 : 0.02, 0.95, t), arriba = d.h + 1.15
      luces(-1, 0); sonda.brillo[4] = 0
      pose.set(MathUtils.lerp(salida.x, d.x, xz), MathUtils.lerp(salida.y, arriba, sstep(0, 0.6, t)) + Math.sin(Math.PI * t) * 0.65, MathUtils.lerp(salida.z, d.z, xz))
      fuerza = MathUtils.lerp(fuerza, sstep(0.5, 1, t), 1 - Math.exp(-12 * dt))
      if (t >= 1) { fase = 'caida'; reloj = 0 }
    } else if (fase === 'caida' && d) {
      // toma impulso hacia arriba y cae acelerando
      const t = Math.min(1, reloj / T_CAIDA), k = t < 0.4 ? -0.14 * Math.sin((t / 0.4) * Math.PI) : ((t - 0.4) / 0.6) ** 2.4
      pose.set(d.x, MathUtils.lerp(d.h + 1.15, d.h - HUNDIDA, k), d.z)
      if (t >= 1) {
        fase = 'pulsos'; reloj = -0.22; pulsosDados = 0; vibra = 1; golpe = 1; polvo = 0
        origenPolvo.set(d.x, d.h, d.z)
        env.sound.play('thud', { pan: paneo(d.x, d.z) })
      }
    } else if (fase === 'pulsos' && d) {
      const n = Math.floor(reloj / T_PULSO), t = reloj / T_PULSO - n
      if (n >= 0 && n < 3) {
        if (pulsosDados <= n) { pulsosDados = n + 1; env.sound.play('tick', { gain: 0.5, pitch: 1 + n * 0.12, pan: paneo(d.x, d.z) }) }
        u.uPulso.value.set(d.x, d.z, 0.15 + t * 1.1, 1 - t)
        luces(n, 2 * (1 - t * 0.6)); sonda.brillo[4] = 0.9 * (1 - t)
      } else if (n >= 3) terminar()
    } else if (!clavada && !quieto) pose.y = inicio.h + 0.55 + Math.sin(time * 1.1) * 0.025
    if (fase === 'libre' && clavada) { fuerza = 1; sonda.brillo[4] = 0.35 }

    // abrir y cerrar, solo entre mediciones
    const meta = quiereAbrir && fase === 'libre' ? 1 : 0
    if (meta !== abierta) abierta = quieto ? meta : MathUtils.clamp(abierta + (Math.sign(meta - abierta) * dt) / T_ABRIR, 0, 1)
    const viaje = sstep(0, 0.55, abierta)
    sonda.desarmar(sstep(0.38, 1, abierta))
    sonda.proyectar(abierta < 0.2)
    if (abierta > 0.01) luces(-1, 1.2 * viaje); else if (fase === 'libre' && clavada && d) luces(d.clase, 1.6)
    u.uSonda.value.set(pose.x, pose.z, fuerza * (1 - viaje * 0.5))

    giro = quieto ? dir.az : MathUtils.damp(giro, dir.az, 6, dt)
    vibra = MathUtils.damp(vibra, 0, 5, dt)
    const raiz = sonda.raiz, ladeo = quieto ? 0 : Math.sin(time * 38) * vibra * 0.055
    raiz.position.copy(pose); raiz.scale.setScalar(ESCALA)
    raiz.quaternion.setFromAxisAngle(ARRIBA, giro)
    if (viaje > 0) {
      const lejos = 6, h = 2 * lejos * Math.tan(MathUtils.degToRad(camera.fov / 2)), s = Math.min((h * 0.93) / sonda.marco.alto, (h * camera.aspect * 0.95) / sonda.marco.ancho)
      // el centro de la vista desarmada queda en el centro de la cámara
      V.set(0, -(sonda.marco.centro + 3.08) * s, -lejos).applyQuaternion(camera.quaternion).add(camera.position)
      raiz.position.lerp(V, viaje)
      raiz.position.y += Math.sin(viaje * Math.PI) * 0.6
      raiz.scale.setScalar(MathUtils.lerp(ESCALA, s, viaje))
      raiz.quaternion.slerp(Q.copy(camera.quaternion), viaje)
      Q.setFromAxisAngle(ARRIBA, vistaX * 0.22 * viaje)
      raiz.quaternion.multiply(Q)
      velo.position.set(0, 0, -lejos - 2.2).applyQuaternion(camera.quaternion).add(camera.position)
      velo.quaternion.copy(camera.quaternion)
      velo.scale.set(h * camera.aspect * 1.6, h * 1.6, 1)
    }
    velo.visible = viaje > 0
    velo.material.opacity = viaje * 0.86
    raiz.rotateZ(ladeo)
    if (fase === 'vuelo' && d) { const t = Math.min(1, reloj / T_VUELO); raiz.rotateZ(-Math.sin(Math.PI * t) * MathUtils.clamp((d.x - salida.x) * 0.07, -0.25, 0.25)) }
  }

  const moverPolvo = (dt: number) => {
    if (polvo > 1.2) return
    polvo += dt
    suelto.forEach((p, i) => {
      const x = origenPolvo.x + p.x * polvo, z = origenPolvo.z + p.z * polvo, y = origenPolvo.y + p.y * polvo - 4.9 * polvo * polvo
      const s = p.s * (1 - sstep(0.7, 1.15, polvo))
      terrones.setMatrixAt(i, M.compose(V.set(x, Math.max(y, origenPolvo.y - 0.03), z), Q.setFromAxisAngle(ARRIBA, polvo * 5 + i), S.setScalar(s)))
    })
    terrones.instanceMatrix.needsUpdate = true
  }
  for (let i = 0; i < TERRONES; i++) terrones.setMatrixAt(i, M.makeScale(0, 0, 0))

  return {
    scene, camera,
    resize(w, h) {
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      encuadrar()
      const ancha = w / h > 1.12
      sonda.formato(ancha, 0.17)
      // etiquetas de unos 13 px como mínimo, sin tapar las piezas
      const m = sonda.marco, px = Math.min(h * 0.93 / m.alto, w * 0.95 / m.ancho)
      sonda.formato(ancha, MathUtils.clamp(20 / px, 0.15, 0.27), px > 80)
      avance = -1
    },
    update({ time, dt, progress, view }) {
      u.uTiempo.value = quieto ? 0 : time
      // el barrido depende solo del scroll: si retrocedes, se despinta
      const p = avance < 0 || quieto ? progress : MathUtils.damp(avance, progress, 9, dt)
      avance = Math.abs(p - progress) < 1e-4 ? progress : p
      const barrido = MathUtils.lerp(-6.4, 6.4, sstep(0.04, 0.96, avance) * 0.35 + MathUtils.clamp((avance - 0.04) / 0.92, 0, 1) * 0.65)
      u.uBarrido.value = barrido
      u.uLuzBarrido.value = sstep(-5.9, -5.2, barrido) * (1 - sstep(5.0, 5.7, barrido))
      bloque.cortina.visible = u.uLuzBarrido.value > 0
      if (bloque.cortina.visible) bloque.ajustarCortina(barrido)

      angulos(avance)
      vistaX = quieto ? 0 : MathUtils.damp(vistaX, view.x, 4, dt); vistaY = quieto ? 0 : MathUtils.damp(vistaY, view.y, 4, dt)
      ejes(dir.az + vistaX * 0.05, dir.el - vistaY * 0.03)
      const f = avance * (VISTAS - 1), i = Math.min(VISTAS - 2, Math.floor(f)), a = vistas[i]!, b = vistas[i + 1]!, k = f - i
      golpe = quieto ? 0 : MathUtils.damp(golpe, 0, 6, dt)
      camera.position.copy(atras).multiplyScalar(MathUtils.lerp(a.d, b.d, k))
        .addScaledVector(der, MathUtils.lerp(a.x, b.x, k)).addScaledVector(arr, MathUtils.lerp(a.y, b.y, k) + golpe * Math.sin(time * 34) * 0.06)
      camera.quaternion.setFromRotationMatrix(M.makeBasis(der, arr, atras))
      camera.updateMatrixWorld()

      moverSonda(dt, time)
      const crece = actualizarPuntos(dt)
      if (barrido !== barridoPrevio) {
        for (const g of delBarrido) {
          g.lista.forEach((q, j) => veg.poner(g.malla, g.desde + j, q.x, q.y, q.z, q.s * rebote((barrido - q.x - q.espera) / 1.3), q.giro))
          g.malla.instanceMatrix.needsUpdate = true
        }
      }
      const firma = puntos.reduce((s, q) => s + q.radio, 0)
      if (barrido !== barridoPrevio || Math.abs(firma - pintura) > 1e-3) { veg.tenirBosque(pintado); pintura = firma }
      if (!quieto || crece || barrido !== barridoPrevio || !estaticas) { ponerBanderas(time); estaticas = true }
      barridoPrevio = barrido
      moverPolvo(dt)

      // la mira sigue al puntero y marca el próximo punto
      const m = u.uMira.value, marca = pendiente ?? (fase === 'vuelo' ? destino : null)
      const visible = marca || (miraActiva && abierta === 0)
      if (marca) { m.x = marca.x; m.y = marca.z } else if (miraActiva) { m.x = mira.x; m.y = mira.z }
      m.z = 0.26 + (quieto ? 0 : Math.sin(time * 5) * 0.02)
      m.w = quieto ? (visible ? 0.95 : 0) : MathUtils.damp(m.w, visible ? 0.95 : 0, 14, dt)
    },
    pointer(e) {
      if (e.type === 'leave') { miraActiva = abajo = false; return false }
      if (e.type === 'down') { abajo = true; toque.set(e.x, e.y); return false } // un arrastre sigue siendo scroll
      const da = tocar(e.x, e.y, V)
      if (e.type === 'move') { miraActiva = da; if (da) mira.copy(V); return da && abierta === 0 }
      if (abajo && Math.hypot(e.x - toque.x, e.y - toque.y) < 0.05) { if (da) pedir(corregir(V.x, V.z)) }
      abajo = false
      return false
    },
    action(id) {
      if (id === 'medir') pedir(elegir())
      else if (id === 'desarmar') { quiereAbrir = !quiereAbrir; pendiente = null; env.sound.play(quiereAbrir ? 'open' : 'close') }
    },
    leave() { miraActiva = abajo = false },
    dispose() {
      sonda.dispose()
      const vistos = new Set<{ dispose(): void }>()
      scene.traverse((o) => {
        if (!(o instanceof Mesh)) return
        vistos.add(o.geometry); for (const m of ([] as Material[]).concat(o.material)) vistos.add(m)
        if (o instanceof InstancedMesh) o.dispose()
      })
      vistos.forEach((x) => x.dispose())
      ;(u.uMascara.value as Texture).dispose(); cielo.dispose(); sol.dispose()
    },
  }
}
