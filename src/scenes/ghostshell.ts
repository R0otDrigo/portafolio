// Ghostshell: mi escritorio como maqueta flotante. Fondo, ventanas y barra son tres capas reales que se pueden separar.
// El reparto de ventanas sale de ghostshell-arbol.ts. Al cambiar de fondo, cambian los colores de la maqueta y de toda la web.
import { t as tr } from '../data/lang'
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DataTexture, DirectionalLight, ExtrudeGeometry, Group, HemisphereLight, InstancedMesh, LineBasicMaterial,
  LinearFilter, LineSegments, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, Shape, ShapeGeometry, SRGBColorSpace,
  Vector3, type Material, type MeshBasicMaterialParameters,
} from 'three'
import type { SceneFactory } from './types'
import { Arbol, type Lado, type Rect } from './ghostshell-arbol'
import { ARCH, BARRAS, C, etiqueta, LETRA, pintarFondo, pintarIsla, TEMAS, usarTema, VENTANAS, type Hoja2D, type Marcas } from './ghostshell-pantallas'

const U = 0.01 // 1 unidad de la escena = 100 px CSS
const INICIALES = 3
const T_REACOMODO = 0.34, T_AVISO = 0.45
const GROSOR = 0.05
const CAPAS = [[tr('Fondo', 'Wallpaper'), 'Ghostshell'], [tr('Ventanas', 'Windows'), 'Hyprland'], [tr('Barra', 'Bar'), 'Quickshell']] as const

/** Material sin luz que llega a la pantalla con su color exacto: deshace el oscurecido del NeutralToneMapping. */
function plano(p: MeshBasicMaterialParameters, nitido = false) {
  const m = new MeshBasicMaterial(p)
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <tonemapping_fragment>',
      'float piso = min(gl_FragColor.r, min(gl_FragColor.g, gl_FragColor.b)); gl_FragColor.rgb += piso < 0.04 ? sqrt(max(piso, 0.0) / 6.25) - piso : 0.04;\n#include <tonemapping_fragment>')
    // las texturas con texto prefieren el nivel más nítido
    if (nitido) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vMapUv, -0.7);')
  }
  m.customProgramCacheKey = () => `ghostshell-plano-${nitido}`
  return m
}

/** Lienzo con su textura. Al cambiar de tamaño se vuelve a reservar en la GPU. */
class Lienzo {
  readonly canvas = document.createElement('canvas')
  readonly ctx = this.canvas.getContext('2d')!
  readonly tx = new CanvasTexture(this.canvas)
  w = 0; h = 0
  constructor(anisotropia: number) { this.tx.colorSpace = SRGBColorSpace; this.tx.anisotropy = anisotropia }
  /** Deja el contexto limpio y escalado: se dibuja en px CSS. */
  preparar(w: number, h: number, densidad: number, fondo?: string) {
    const W = Math.max(2, Math.ceil(w * densidad)), H = Math.max(2, Math.ceil(h * densidad))
    if (W !== this.canvas.width || H !== this.canvas.height) { this.canvas.width = W; this.canvas.height = H; this.tx.dispose() }
    this.w = w; this.h = h
    this.ctx.setTransform(1, 0, 0, 1, 0, 0)
    this.ctx.clearRect(0, 0, W, H)
    if (fondo) { this.ctx.fillStyle = fondo; this.ctx.fillRect(0, 0, W, H) }
    this.ctx.setTransform(W / w, 0, 0, H / h, 0, 0)
    this.tx.needsUpdate = true
    return this.ctx
  }
}

function redondeado(w: number, h: number, r: number) {
  const s = new Shape(), x = w / 2, y = h / 2
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2)
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5)
  return s
}
/** Cara redondeada con uv de 0 a 1. */
function cara(w: number, h: number, r: number) {
  const g = new ShapeGeometry(redondeado(w, h, r), 8), p = g.getAttribute('position'), uv = g.getAttribute('uv')
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5)
  return g
}
/** Recorta un plano con esquinas redondeadas. `tam` es ancho, alto y radio en la misma unidad. */
function esquinas(m: MeshBasicMaterial) {
  const tam = { value: new Vector3(1, 1, 0) }, antes = m.onBeforeCompile, clave = m.customProgramCacheKey()
  m.transparent = true
  m.onBeforeCompile = (s, r) => {
    antes.call(m, s, r)
    s.uniforms.uTam = tam
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vEsq;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEsq = position.xy;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vEsq; uniform vec3 uTam;')
      .replace('#include <opaque_fragment>', 'vec2 q = abs(vEsq) * uTam.xy - uTam.xy * .5 + uTam.z; float lejos = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uTam.z; diffuseColor.a *= 1. - smoothstep(-.5, .5, lejos / max(fwidth(lejos), 1e-5));\n#include <opaque_fragment>')
  }
  m.customProgramCacheKey = () => clave + '-esquinas'
  return tam.value
}
/** Logo de Arch en relieve, de alto 1. */
function crearLogo() {
  const f = new Shape()
  ARCH.forEach(([x, y], i) => (i ? f.lineTo(x / 12 - 0.5, 0.5 - y / 12) : f.moveTo(x / 12 - 0.5, 0.5 - y / 12)))
  return new ExtrudeGeometry(f, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.03, bevelOffset: -0.03, bevelSegments: 1 }).translate(0, 0, 0.05)
}
const suave = (t: number) => t * t * (3 - 2 * t)
const copiar = (a: Rect, b: Rect) => { a.x = b.x; a.y = b.y; a.w = b.w; a.h = b.h }

interface Ventana {
  id: string
  lienzo: Lienzo; malla: Mesh<PlaneGeometry, MeshBasicMaterial>; marco: Mesh<PlaneGeometry, MeshBasicMaterial>
  tamMalla: Vector3; tamMarco: Vector3
  marcas: Marcas
  de: Rect; a: Rect; ahora: Rect
  t: number // avance de la transición, de 0 a 1
  abierta: boolean
  brillo: number // 0 borde normal, 1 con foco
}

export const createGhostshellScene: SceneFactory = (env) => {
  const alto = env.quality === 'high', quieto = env.reducedMotion
  const aniso = Math.min(alto ? 8 : 4, env.renderer.capabilities.getMaxAnisotropy())
  const scene = new Scene()
  scene.background = new Color('#10161d')
  const camera = new PerspectiveCamera(26, 1, 2, 120)
  const clave = new DirectionalLight('#f1f5ff', 3.4), relleno = new DirectionalLight('#8fb8d9', 0.7)
  clave.position.set(-4.5, 6, 7); relleno.position.set(6, -1, 3)
  scene.add(clave, relleno, new HemisphereLight('#cdd6ec', '#5a5f70', 1.2))

  // ------------------------------------------------------------------ piezas
  const pared = new Group(), capaV = new Group(), capaB = new Group()
  scene.add(pared, capaV, capaB)

  // telón: un degradado muy suave alrededor del escritorio
  const lTelon = new Lienzo(1), mezcla = new Color()
  const pintarTelon = () => {
    const c = lTelon.preparar(256, 256, 1), g = c.createRadialGradient(128, 105, 10, 128, 128, 175)
    const tono = (k: number) => `#${mezcla.set(C.fondo).lerp(new Color(C.linea), k).getHexString()}`
    g.addColorStop(0, tono(1)); g.addColorStop(0.55, tono(0.6)); g.addColorStop(1, tono(0.2))
    c.fillStyle = g; c.fillRect(0, 0, 256, 256)
  }
  const telon = new Mesh(new PlaneGeometry(1, 1), plano({ map: lTelon.tx, depthWrite: false, dithering: true }))
  telon.renderOrder = -2; telon.frustumCulled = false
  scene.add(telon)

  const lFondo = new Lienzo(aniso), lAntes = new Lienzo(aniso)
  const placa = new Mesh<BufferGeometry, MeshBasicMaterial>(new BufferGeometry(), plano({ color: C.linea }))
  const mural = new Mesh<BufferGeometry, MeshBasicMaterial>(new BufferGeometry(), plano({ map: lFondo.tx }))
  // el fondo anterior queda encima y se desvanece
  const antes = new Mesh<BufferGeometry, MeshBasicMaterial>(new BufferGeometry(), plano({ map: lAntes.tx, transparent: true, opacity: 0, depthWrite: false }))
  antes.position.z = 0.003; antes.visible = false
  pared.add(placa, mural, antes)

  // sombra blanda de cada ventana y barra sobre el fondo
  const N = 48, datos = new Uint8Array(N * N * 4), borde = (i: number) => suave(MathUtils.clamp(Math.min(i, N - 1 - i) / 13, 0, 1))
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) datos[(j * N + i) * 4 + 3] = 255 * borde(i) * borde(j)
  const txSombra = new DataTexture(datos, N, N)
  txSombra.minFilter = txSombra.magFilter = LinearFilter; txSombra.needsUpdate = true
  const sombras = new InstancedMesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: txSombra, color: '#04060c', transparent: true, depthWrite: false }), VENTANAS.length + 3)
  sombras.frustumCulled = false
  pared.add(sombras)

  const ventanas: Ventana[] = VENTANAS.map(({ id }) => {
    const lienzo = new Lienzo(aniso), malla = new Mesh(new PlaneGeometry(1, 1), plano({ map: lienzo.tx }, true)), marco = new Mesh(new PlaneGeometry(1, 1), plano({ color: '#ffffff' }))
    const tamMalla = esquinas(malla.material), tamMarco = esquinas(marco.material)
    malla.visible = marco.visible = false
    marco.renderOrder = 1; malla.renderOrder = 2
    capaV.add(marco, malla)
    const r = () => ({ x: 0, y: 0, w: 0, h: 0 })
    return { id, lienzo, malla, marco, tamMalla, tamMarco, marcas: {}, de: r(), a: r(), ahora: r(), t: 1, abierta: false, brillo: 0 }
  })
  const porId = new Map(ventanas.map((v) => [v.id, v]))
  const logo = new Mesh(crearLogo(), new MeshStandardMaterial({ color: C.acento, flatShading: true, roughness: 0.45, metalness: 0.15 }))
  const cursor = new Mesh(new PlaneGeometry(1, 1), plano({ color: C.texto, transparent: true }))
  logo.renderOrder = cursor.renderOrder = 3
  capaV.add(logo, cursor)

  const barras = BARRAS.map(() => {
    const lienzo = new Lienzo(aniso), malla = new Mesh<BufferGeometry, MeshBasicMaterial>(new BufferGeometry(), plano({ map: lienzo.tx }, true))
    const cuerpo = new Mesh<BufferGeometry, MeshBasicMaterial>(new BufferGeometry(), plano({ color: C.linea }))
    capaB.add(cuerpo, malla)
    return { lienzo, malla, cuerpo, rect: { x: 0, y: 0, w: 0, h: 0 } as Rect }
  })
  const isla = { lienzo: new Lienzo(aniso), marco: new Mesh(new PlaneGeometry(1, 1), plano({ color: C.linea })), cara: new Mesh(new PlaneGeometry(1, 1), plano({ color: '#ffffff' }, false)), abre: 0, meta: 0, pintada: -1, rect: { x: 0, y: 0, w: 0, h: 0 } as Rect }
  isla.cara.material.map = isla.lienzo.tx
  const tamIsla = esquinas(isla.cara.material), tamMarcoIsla = esquinas(isla.marco.material)
  isla.marco.renderOrder = 4; isla.cara.renderOrder = 5
  capaB.add(isla.marco, isla.cara)

  // solo en la vista por capas: nombres, contorno de cada capa y las cuatro guías que las unen
  const lineas = new LineBasicMaterial({ color: '#8494a3', transparent: true, opacity: 0 })
  const guias = new LineSegments(new BufferGeometry(), lineas)
  guias.geometry.setAttribute('position', new BufferAttribute(new Float32Array(24 * 3), 3))
  guias.frustumCulled = false
  scene.add(guias)
  const rotulos = CAPAS.map((_, i) => {
    const lienzo = new Lienzo(aniso), malla = new Mesh(new PlaneGeometry(1, 1), plano({ map: lienzo.tx, transparent: true, opacity: 0, depthWrite: false }, true))
    ;[pared, capaV, capaB][i]!.add(malla)
    return { lienzo, malla }
  })

  // ------------------------------------------------------------------ medidas (px CSS; y hacia abajo)
  const NORMAL = new Color(C.linea), FOCO = new Color(C.acento)
  const arbol = new Arbol(), desk = { w: 600, h: 400, gap: 6, borde: 2, radio: 8, barra: 24, fs: 11, k: 2, D: 1.4 }
  const area: Rect = { x: 0, y: 0, w: 1, h: 1 }
  const X = (x: number) => (x - desk.w / 2) * U, Y = (y: number) => (desk.h / 2 - y) * U
  let historial: string[] = [] // de la más antigua a la que tiene el foco
  let sobre: string | null = null, aviso = 0, listo = false, tiempoHtop = 0, relojHtop = 0
  const foco = () => historial[historial.length - 1] ?? null

  const pintarVentana = (v: Ventana) => {
    const w = v.a.w - desk.borde * 2, h = v.a.h - desk.borde * 2
    if (w < 4 || h < 4) return
    const o: Hoja2D = { ctx: v.lienzo.preparar(w, h, desk.k, C.fondo), w, h, fs: desk.fs }
    v.marcas = VENTANAS.find((x) => x.id === v.id)!.pintar(o, tiempoHtop)
  }
  const plegar = (r: Rect, lado: Lado): Rect => {
    if (lado === 'der') return { x: r.x + r.w, y: r.y, w: 0, h: r.h }
    if (lado === 'izq') return { x: r.x, y: r.y, w: 0, h: r.h }
    if (lado === 'abajo') return { x: r.x, y: r.y + r.h, w: r.w, h: 0 }
    if (lado === 'arriba') return { x: r.x, y: r.y, w: r.w, h: 0 }
    return { x: r.x, y: r.y + r.h / 2, w: r.w, h: 0 }
  }
  /** Lleva cada ventana abierta a su sitio nuevo. */
  const acomodar = (directo: boolean) => {
    for (const v of ventanas) {
      if (!v.abierta) { if (directo && v.t < 1) { copiar(v.ahora, v.a); v.t = 1 } continue }
      const r = arbol.rect(v.id), cambia = r.w !== v.a.w || r.h !== v.a.h || !v.lienzo.w
      if (!cambia && r.x === v.a.x && r.y === v.a.y && !directo) continue
      copiar(v.de, v.ahora); copiar(v.a, r)
      v.t = directo ? 1 : 0
      if (directo) copiar(v.ahora, r)
      if (cambia || directo) pintarVentana(v)
    }
  }
  const avisar = () => env.emit({ ventanas: String(historial.length), foco: foco() ?? tr('ninguna', 'none') })
  const enfocar = (id: string) => { historial = historial.filter((x) => x !== id); historial.push(id) }

  const abrir = (directo = quieto) => {
    const v = ventanas.find((x) => !x.abierta)
    if (!v) { aviso = T_AVISO; env.sound.play('tick', { pitch: 0.7, gain: 0.6 }); return }
    arbol.insertar(v.id, foco())
    v.abierta = true
    copiar(v.ahora, plegar(arbol.rect(v.id), arbol.lado(v.id)))
    enfocar(v.id)
    acomodar(directo)
    avisar()
  }
  const cerrar = () => {
    const id = foco()
    if (!id) return
    const v = porId.get(id)!, fin = plegar(v.a, arbol.lado(id))
    arbol.quitar(id)
    historial.pop()
    v.abierta = false; v.t = quieto ? 1 : 0
    copiar(v.de, v.ahora); copiar(v.a, fin)
    if (quieto) copiar(v.ahora, fin)
    acomodar(quieto)
    env.sound.play('close', { gain: 0.6 })
    avisar()
  }

  /** Vuelve a dibujar todo lo que depende del tamaño o de la fuente. */
  const montar = () => {
    const { w, h, gap, k } = desk, W = w * U, H = h * U, r = 0.09
    placa.geometry.dispose(); mural.geometry.dispose()
    placa.geometry = new ExtrudeGeometry(redondeado(W + 0.07, H + 0.07, r + 0.035), { depth: 0.1, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -0.106)
    mural.geometry = cara(W, H, r)
    antes.geometry = mural.geometry
    pintarFondo(lFondo.preparar(w, h, Math.min(k, 1.5)), w, h)
    pintarTelon()

    const anchos = [0.3, 0.2], y = gap, bh = desk.barra
    barras.forEach((b, i) => {
      const bw = Math.round((w - gap * 2) * anchos[i]!), x = i === 0 ? gap : w - gap - bw
      b.rect = { x, y, w: bw, h: bh }
      const o: Hoja2D = { ctx: b.lienzo.preparar(bw - 3, bh - 3, k, C.fondo), w: bw - 3, h: bh - 3, fs: desk.fs * 0.94 }
      b.cuerpo.material.color.set(C.linea)
      BARRAS[i]!(o)
      b.malla.geometry.dispose(); b.cuerpo.geometry.dispose()
      const rb = (bh / 2 - 0.5) * U, cx = X(x + bw / 2), cy = Y(y + bh / 2)
      b.cuerpo.geometry = new ExtrudeGeometry(redondeado(bw * U, bh * U, rb), { depth: GROSOR, bevelEnabled: false, curveSegments: 6 }).translate(cx, cy, -GROSOR)
      b.malla.geometry = cara((bw - 3) * U, (bh - 3) * U, rb - 0.015).translate(cx, cy, 0.004)
    })
    isla.pintada = -1; isla.marco.material.color.set(C.linea); placa.material.color.set(C.linea)
    logo.material.color.set(C.acento); cursor.material.color.set(C.texto); FOCO.set(C.acento); NORMAL.set(C.linea)
    Object.assign(area, { x: 0, y: gap + bh, w, h: h - gap - bh })
    arbol.medir(area, gap)

    const fr = Math.max(9.5, desk.fs * 1.08), lw = fr * 17, lh = fr * 1.7
    rotulos.forEach((q, i) => {
      etiqueta({ ctx: q.lienzo.preparar(lw, lh, k), w: lw, h: lh, fs: fr }, CAPAS[i]![0], CAPAS[i]![1])
      q.malla.scale.set(lw * U, lh * U, 1)
      // el de las barras va al otro extremo, donde detrás no hay nada
      q.malla.position.set(i === 2 ? X(w - gap) + (lw / 2 - fr * 9.6) * U : X(0) + (lw / 2) * U, H / 2 + lh * 0.62 * U, 0.01)
    })
  }

  const M = new Matrix4(), V = new Vector3(), S = new Vector3(), Q = new Quaternion(), tono = new Color()
  const ROJO = new Color(C.rojo)
  const ponerSombra = (i: number, r: Rect, sep: number) => {
    const e = 9 + sep * 6, x = r.w > 1 && r.h > 1 ? 1 : 0
    sombras.setMatrixAt(i, M.compose(V.set(X(r.x + r.w / 2) + 0.03 + sep * 0.1, Y(r.y + r.h / 2) - 0.05 - sep * 0.1, 0.006), Q, S.set((r.w + e * 2) * U * x, (r.h + e * 2) * U * x, 1)))
  }

  /** Pasa los rectángulos a la escena: marcos, contenido recortado (no estirado), logo y cursor. */
  const colocar = (sep: number, prende: boolean) => {
    logo.visible = cursor.visible = false
    ventanas.forEach((v, i) => {
      const r = v.ahora, b = desk.borde, se = r.w > 0.5 && r.h > 0.5
      v.marco.visible = se
      v.marco.position.set(X(r.x + r.w / 2), Y(r.y + r.h / 2), 0)
      v.marco.scale.set(Math.max(r.w, 0.5) * U, Math.max(r.h, 0.5) * U, 1)
      v.tamMarco.set(r.w, r.h, Math.min(desk.radio, r.w / 2, r.h / 2))
      tono.copy(NORMAL).lerp(FOCO, v.brillo)
      if (aviso > 0 && v.id === foco()) tono.lerp(ROJO, Math.sin((aviso / T_AVISO) * Math.PI))
      v.marco.material.color.copy(tono)
      ponerSombra(i, r, sep)
      const w = r.w - b * 2, h = r.h - b * 2
      v.malla.visible = w > 0.5 && h > 0.5
      if (!v.malla.visible) return
      const x0 = r.x + b, y0 = r.y + b
      v.malla.position.set(X(x0 + w / 2), Y(y0 + h / 2), 0.004)
      v.malla.scale.set(w * U, h * U, 1)
      v.tamMalla.set(w, h, Math.min(Math.max(0, desk.radio - b), w / 2, h / 2))
      v.lienzo.tx.repeat.set(w / v.lienzo.w, h / v.lienzo.h)
      v.lienzo.tx.offset.set(0, 1 - h / v.lienzo.h)
      const p = v.marcas.logo
      if (p) {
        // mientras la ventana cambia de tamaño el logo no se sale de ella
        const a = Math.min(p.alto, h * 0.94, w * 0.96)
        logo.visible = a > 4
        logo.position.set(X(x0 + Math.min(p.x, w / 2 + Math.max(0, p.x - v.lienzo.w / 2))), Y(y0 + Math.min(p.y, h / 2 + Math.max(0, p.y - v.lienzo.h / 2))), 0.012)
        logo.scale.setScalar(Math.max(0.01, a * U))
      }
      const c = v.marcas.cursor
      if (c && prende && v.id === foco() && v.abierta && c.x + c.w < w && c.y + c.h < h) {
        cursor.visible = true
        cursor.position.set(X(x0 + c.x + c.w / 2), Y(y0 + c.y + c.h / 2), 0.008)
        cursor.scale.set(c.w * U, c.h * U, 1)
      }
    })
    barras.forEach((b, i) => ponerSombra(VENTANAS.length + i, b.rect, sep * 1.6))
    ponerSombra(VENTANAS.length + 2, isla.rect, sep * 1.6)
    sombras.instanceMatrix.needsUpdate = true
  }

  /** Coloca la isla según cuánto esté abierta y la redibuja solo si cambió. */
  const ponerIsla = () => {
    const a = isla.abre, bh = desk.barra, w0 = Math.round(desk.fs * 11), w1 = Math.min(desk.w * 0.62, desk.fs * 38), h1 = Math.min(w1 * 0.27, desk.h * 0.34)
    const w = MathUtils.lerp(w0, w1, a), h = MathUtils.lerp(bh, h1, a)
    Object.assign(isla.rect, { x: (desk.w - w) / 2, y: desk.gap, w, h })
    if (Math.abs(a - isla.pintada) < 1e-4) return
    // abierta tapa todo, también el logo en relieve
    isla.marco.material.depthTest = isla.cara.material.depthTest = a < 0.02
    isla.pintada = a
    const cy = Y(desk.gap + h / 2), r = Math.min(h / 2, desk.fs * 1.6)
    pintarIsla({ ctx: isla.lienzo.preparar(w - 3, h - 3, desk.k, C.fondo), w: w - 3, h: h - 3, fs: desk.fs }, MathUtils.clamp(a, 0, 1), elegido)
    isla.marco.position.set(0, cy, 0.006); isla.marco.scale.set(w * U, h * U, 1); tamMarcoIsla.set(w, h, r)
    isla.cara.position.set(0, cy, 0.01); isla.cara.scale.set((w - 3) * U, (h - 3) * U, 1); tamIsla.set(w - 3, h - 3, r - 1.5)
  }
  let elegido = 0, pendiente = -1, espera = 0
  /** Aplica una paleta: repinta la maqueta y avisa a la web para que cambie con ella. */
  const aplicar = (i: number) => {
    const { w, h, k } = desk
    pintarFondo(lAntes.preparar(w, h, Math.min(k, 1.5)), w, h)
    antes.visible = !quieto; antes.material.opacity = 1
    elegido = i
    usarTema(TEMAS[i]!)
    montar()
    for (const v of ventanas) if (v.abierta) pintarVentana(v)
    env.tint?.(TEMAS[i]!.web)
    env.emit({ fondo: TEMAS[i]!.nombre })
  }

  // ------------------------------------------------------------------ cámara: siempre a la distancia justa
  const der = new Vector3(), arr = new Vector3(), atras = new Vector3()
  const puntos = Array.from({ length: 12 }, () => new Vector3())
  const enc = { d: 12, x: 0, y: 0 }
  const encuadrar = (az: number, el: number, margen: number) => {
    atras.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
    der.set(Math.cos(az), 0, -Math.sin(az)); arr.crossVectors(atras, der)
    const ty = Math.tan(MathUtils.degToRad(camera.fov / 2)) * margen, tx = ty * camera.aspect
    for (let k = 0; k < 5; k++) {
      let d = 0, x0 = 9, x1 = -9, y0 = 9, y1 = -9
      for (const q of puntos) { const z = q.dot(atras); d = Math.max(d, z + Math.abs(q.dot(der) - enc.x) / tx, z + Math.abs(q.dot(arr) - enc.y) / ty) }
      for (const q of puntos) { const w = d - q.dot(atras), a = (q.dot(der) - enc.x) / w, b = (q.dot(arr) - enc.y) / w; x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b) }
      enc.d = d; enc.x += ((x0 + x1) / 2) * d; enc.y += ((y0 + y1) / 2) * d
    }
  }
  /** Contorno de las ventanas y de la franja de barras, con las guías que los unen al fondo. */
  const ponerGuias = (z: number[]) => {
    const p = guias.geometry.getAttribute('position') as BufferAttribute, x = (desk.w / 2) * U, y = (desk.h / 2) * U
    const yb = Y(desk.gap * 2 + desk.barra)
    let i = 0
    const tramo = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => { p.setXYZ(i++, ax, ay, az); p.setXYZ(i++, bx, by, bz) }
    for (const s of [-1, 1]) {
      tramo(x * s, y, z[0]!, x * s, y, z[2]!); tramo(x * s, -y, z[0]!, x * s, -y, z[1]!)
      tramo(x * s, y, z[1]!, x * s, -y, z[1]!); tramo(x * s, y, z[2]!, x * s, yb, z[2]!)
    }
    tramo(-x, y, z[1]!, x, y, z[1]!); tramo(-x, -y, z[1]!, x, -y, z[1]!)
    tramo(-x, y, z[2]!, x, y, z[2]!); tramo(-x, yb, z[2]!, x, yb, z[2]!)
    p.needsUpdate = true
  }

  let capas = false, separa = 0, avance = -1, vx = 0, vy = 0
  const zs = [0, 0, 0]
  const seguir = (a: number, b: number, l: number, dt: number) => (quieto ? b : Math.abs(a - b) < 5e-4 ? b : MathUtils.damp(a, b, l, dt))

  // ------------------------------------------------------------------ puntero
  const rayo = new Vector3(), toque = { x: 0, y: 0, abajo: false }
  const ventanaEn = (x: number, y: number): string | null => {
    rayo.set(x, y, 0.5).unproject(camera).sub(camera.position)
    const t = (zs[1]! - camera.position.z) / rayo.z, px = (camera.position.x + rayo.x * t) / U + desk.w / 2, py = desk.h / 2 - (camera.position.y + rayo.y * t) / U
    return ventanas.find((v) => v.abierta && px >= v.ahora.x && px <= v.ahora.x + v.ahora.w && py >= v.ahora.y && py <= v.ahora.y + v.ahora.h)?.id ?? null
  }

  let vivo = true
  // la fuente puede llegar después del primer dibujo
  document.fonts?.load(`400 12px ${LETRA}`).then(() => { if (vivo && listo) { montar(); acomodar(true) } }, () => {})

  return {
    scene, camera,
    resize(w, h) {
      if (w < 2 || h < 2) return
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      const ancho = Math.min(w * 0.9, h * 0.88 * 1.7)
      desk.w = Math.round(ancho); desk.h = Math.round(Math.min(h * 0.86, ancho / 1.12))
      desk.fs = MathUtils.clamp(w * 0.0162, 7.4, 12.5)
      desk.gap = MathUtils.clamp(w * 0.011, 4, 9); desk.borde = w < 480 ? 1.5 : 2; desk.radio = desk.gap * 1.15
      desk.barra = Math.round(desk.fs * 2.5)
      desk.k = Math.min(3, env.renderer.getPixelRatio() * 1.25)
      desk.D = Math.min(desk.w, desk.h * 1.25) * U
      montar()
      if (listo) acomodar(true)
      else { listo = true; for (let i = 0; i < INICIALES; i++) abrir(true); enfocar('fastfetch'); avisar(); for (const v of ventanas) v.brillo = v.id === foco() ? 1 : 0 }
    },
    update({ time, dt, progress, view }) {
      // la isla se abre, cambia el fondo a mitad de camino y se vuelve a cerrar
      if (espera > 0 && (espera -= dt) <= 0) isla.meta = 0
      else if (pendiente >= 0 && espera < 1.5) { const i = pendiente; pendiente = -1; aplicar(i); env.sound.play('good', { gain: 0.4 }) }
      isla.abre = seguir(isla.abre, isla.meta, 11, dt)
      ponerIsla()
      if (antes.visible) { antes.material.opacity = Math.max(0, antes.material.opacity - dt / 0.7); antes.visible = antes.material.opacity > 0 }
      avance = avance < 0 ? progress : seguir(avance, progress, 8, dt)
      // el scroll abre apenas las capas; el botón las separa del todo
      separa = seguir(separa, capas ? 1 : 0, 7.5, dt)
      vx = quieto ? 0 : MathUtils.damp(vx, view.x, 4, dt); vy = quieto ? 0 : MathUtils.damp(vy, view.y, 4, dt)
      const p = suave(avance), sep = Math.max(separa, 0.16 * p * (1 - separa) + separa)

      for (const v of ventanas) {
        if (v.t < 1) {
          v.t = Math.min(1, v.t + dt / T_REACOMODO)
          const k = 1 - (1 - v.t) ** 3
          v.ahora.x = v.de.x + (v.a.x - v.de.x) * k; v.ahora.y = v.de.y + (v.a.y - v.de.y) * k
          v.ahora.w = v.de.w + (v.a.w - v.de.w) * k; v.ahora.h = v.de.h + (v.a.h - v.de.h) * k
        }
        v.brillo = seguir(v.brillo, v.id === foco() ? 1 : v.id === sobre ? 0.4 : 0, 16, dt)
      }
      aviso = Math.max(0, aviso - dt)
      relojHtop += dt
      if (relojHtop > 2) { relojHtop = 0; const v = porId.get('htop')!; if (v.abierta && v.t >= 1 && !quieto) { tiempoHtop = time; pintarVentana(v) } }

      // más aire entre el fondo y las ventanas que entre las ventanas y las barras
      zs[1] = 0.07 + sep * desk.D * MathUtils.lerp(0.2, 0.5, separa); zs[2] = zs[1] + 0.05 + sep * desk.D * MathUtils.lerp(0.16, 0.26, separa)
      capaV.position.z = zs[1]; capaB.position.z = zs[2]
      colocar(sep, quieto || time % 1.2 < 0.7)
      const x = (desk.w / 2) * U, y = (desk.h / 2) * U, techo = separa * 0.24
      for (let c = 0; c < 3; c++) {
        const abajo = c === 2 ? 0 : -y
        puntos[c * 4]!.set(-x, y + techo, zs[c]!); puntos[c * 4 + 1]!.set(x, y + techo, zs[c]!); puntos[c * 4 + 2]!.set(x, abajo, zs[c]!); puntos[c * 4 + 3]!.set(-x, abajo, zs[c]!)
      }
      sombras.material.opacity = MathUtils.lerp(0.6, 0.22, separa)
      lineas.opacity = separa * 0.55; guias.visible = separa > 0.02
      if (guias.visible) ponerGuias(zs)
      for (const q of rotulos) { q.malla.visible = separa > 0.4; q.malla.material.opacity = MathUtils.clamp((separa - 0.4) / 0.5, 0, 1) }

      const az = MathUtils.lerp(MathUtils.lerp(-6, -13, p), -36, separa) + vx * 3.5, el = MathUtils.lerp(MathUtils.lerp(2.5, 5, p), 12, separa) - vy * 2
      // al separar las capas, un lente más largo: menos fuga y textos más parejos
      const fov = MathUtils.lerp(26, 15, separa)
      if (fov !== camera.fov) { camera.fov = fov; camera.updateProjectionMatrix() }
      encuadrar(MathUtils.degToRad(az), MathUtils.degToRad(el), 0.94 + 0.02 * p)
      camera.position.copy(atras).multiplyScalar(enc.d).addScaledVector(der, enc.x).addScaledVector(arr, enc.y)
      camera.quaternion.setFromRotationMatrix(M.makeBasis(der, arr, atras))
      camera.updateMatrixWorld()
      const lejos = enc.d + 9, th = 2 * lejos * Math.tan(MathUtils.degToRad(camera.fov / 2)) * 1.02
      telon.position.copy(camera.position).addScaledVector(atras, -lejos)
      telon.quaternion.copy(camera.quaternion)
      telon.scale.set(th * camera.aspect, th, 1)
    },
    pointer(e) {
      if (e.type === 'leave') { sobre = null; toque.abajo = false; return false }
      if (e.type === 'down') { toque.x = e.x; toque.y = e.y; toque.abajo = true; return false } // arrastrar sigue siendo scroll
      const id = ventanaEn(e.x, e.y)
      if (e.type === 'move') { sobre = id; return id !== null && id !== foco() }
      if (toque.abajo && id && id !== foco() && Math.hypot(e.x - toque.x, e.y - toque.y) < 0.05) { enfocar(id); env.sound.play('tick', { gain: 0.5 }); avisar() }
      toque.abajo = false
      return false
    },
    action(id) {
      if (id === 'abrir') { if (historial.length < ventanas.length) env.sound.play('open', { gain: 0.6 }); abrir() }
      else if (id === 'cerrar') cerrar()
      else if (id === 'fondo') {
        // si se toca varias veces seguidas, cuenta la última
        const i = ((pendiente >= 0 ? pendiente : elegido) + 1) % TEMAS.length
        if (quieto) return aplicar(i)
        pendiente = i; espera = 2.1; isla.meta = 1
        env.sound.play('open', { gain: 0.6 })
      }
      else if (id === 'capas') { capas = !capas; env.sound.play('switch', { gain: 0.5, pitch: capas ? 1.1 : 0.9 }) }
    },
    enter() { avisar(); env.emit({ fondo: TEMAS[elegido]!.nombre }) },
    leave() { sobre = null; toque.abajo = false },
    dispose() {
      vivo = false
      const vistos = new Set<{ dispose(): void }>([txSombra, lTelon.tx, lFondo.tx, lAntes.tx, isla.lienzo.tx, clave, relleno])
      scene.traverse((o) => {
        if (!(o instanceof Mesh || o instanceof LineSegments)) return
        vistos.add(o.geometry); for (const m of ([] as Material[]).concat(o.material)) vistos.add(m)
        if (o instanceof InstancedMesh) vistos.add(o)
      })
      for (const q of [...ventanas, ...barras, ...rotulos]) vistos.add(q.lienzo.tx)
      vistos.forEach((v) => v.dispose())
    },
  }
}
