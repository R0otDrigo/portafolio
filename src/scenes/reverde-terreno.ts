// La parcela de ReVerde como datos y como geometría.
// El campo (altura, daño, zonas, contorno) viene de builds/reverde-v2/src/field.js del repo ReVerde-ESP32.
import {
  BufferAttribute, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DataTexture, DataUtils, DoubleSide,
  DodecahedronGeometry, DynamicDrawUsage, Euler, HalfFloatType, IcosahedronGeometry, InstancedMesh, LinearFilter, Matrix4, Mesh,
  MeshStandardMaterial, PlaneGeometry, Quaternion, RGBAFormat, ShaderMaterial, Vector2, Vector3, Vector4,
  type Material, type WebGLProgramParametersWithUniforms,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const FONDO = 1.75 // grosor del bloque por debajo de y = 0
const MITAD = 6.2 // la máscara cubre x, z de -MITAD a MITAD
export const MAX_PUNTOS = 12

// ---------------------------------------------------------------- campo
function hash(x: number, z: number) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s) }
function vnoise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf)
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
const fbm = (x: number, z: number) => 0.55 * vnoise(x, z) + 0.3 * vnoise(x * 2.1 + 5.2, z * 2.1 - 1.3) + 0.15 * vnoise(x * 4.3 - 2.7, z * 4.3 + 7.1)
export const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

const OUT_SX = 1.22
const outlineR = (a: number) => 4.6 * (1 + 0.07 * Math.sin(3 * a + 1) + 0.045 * Math.sin(5 * a + 2.3) + 0.03 * Math.sin(7 * a + 0.4))
/** 0 en el centro, 1 en el borde del bloque. */
export const alBorde = (x: number, z: number) => Math.hypot(x / OUT_SX, z) / outlineR(Math.atan2(z, x / OUT_SX))

export const POZAS = [{ x: 3.1, z: 1.7, r: 1.05 }, { x: -1.3, z: -2.7, r: 0.85 }, { x: 2.5, z: -1.9, r: 0.72 }]

export function altura(x: number, z: number) {
  let h = (fbm(x * 0.32 + 3, z * 0.32 - 2) - 0.5) * 0.9
  h += sstep(-1, 3, x) * (fbm(x * 0.9, z * 0.9) - 0.5) * 0.5 // montículos de relave
  for (const p of POZAS) { const d = Math.hypot(x - p.x, z - p.z); h -= (1 - sstep(p.r * 0.5, p.r * 1.35, d)) * 0.42 }
  return h
}
export const detalle = (x: number, z: number) => fbm(x * 1.3 + 11, z * 1.3 - 4)
/** 1 en la arena minada, 0 en el bosque sano. */
const dano = (x: number, z: number, det = detalle(x, z)) => sstep(-2.2, -0.6, x + (det - 0.5) * 1.6 + Math.sin(z * 0.9) * 0.5)

const T_ROJO = 0.38, T_AMAR = 0.66
function zonaV(x: number, z: number, d = dano(x, z)) {
  let v = 0.78 - d * 0.42 + (fbm(x * 0.45 - 7, z * 0.45 + 2) - 0.5) * 0.35
  v -= sstep(-1.5, -3.8, z) * 0.22
  for (const p of POZAS) v -= (1 - sstep(p.r, p.r + 1.6, Math.hypot(x - p.x, z - p.z))) * 0.3
  return Math.min(1, Math.max(0, v))
}
/** 0 dañado, 1 en recuperación, 2 listo para sembrar. */
export type Clase = 0 | 1 | 2
export function claseEn(x: number, z: number): Clase { const v = zonaV(x, z); return v < T_ROJO ? 0 : v < T_AMAR ? 1 : 2 }

export function azar(semilla: number) {
  let a = semilla
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

// ---------------------------------------------------------------- unir piezas en una sola geometría con color por vértice
export interface Acabado { color: string; rough?: number; metal?: number; brillo?: number }
type Trio = readonly [number, number, number]
export class Armador {
  private lista: BufferGeometry[] = []
  private conAcabado: boolean
  constructor(conAcabado = false) { this.conAcabado = conAcabado }
  /** Agrega una geometría y la libera; `tono` aclara u oscurece según la altura ya colocada. */
  add(geo: BufferGeometry, acabado: Acabado, p: Trio = [0, 0, 0], r: Trio = [0, 0, 0], tono?: (y: number) => number) {
    const g = geo.index ? geo.toNonIndexed() : geo
    if (g !== geo) geo.dispose()
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
    g.clearGroups()
    g.applyMatrix4(new Matrix4().compose(new Vector3(...p), new Quaternion().setFromEuler(new Euler(...r)), new Vector3(1, 1, 1)))
    const pos = g.getAttribute('position'), n = pos.count, col = new Float32Array(n * 3), c = new Color(acabado.color)
    for (let i = 0; i < n; i++) { const k = tono ? tono(pos.getY(i)) : 1; col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k }
    g.setAttribute('color', new BufferAttribute(col, 3))
    if (this.conAcabado) {
      const a = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) { a[i * 3] = acabado.rough ?? 0.55; a[i * 3 + 1] = acabado.metal ?? 0; a[i * 3 + 2] = acabado.brillo ?? 0 }
      g.setAttribute('aAcabado', new BufferAttribute(a, 3))
    }
    this.lista.push(g)
    return this
  }
  unir() { const g = mergeGeometries(this.lista)!; this.lista.forEach((x) => x.dispose()); return g }
}

// ---------------------------------------------------------------- uniforms compartidos
export function crearUniforms() {
  const N = 208, datos = new Uint16Array(N * N * 4)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = ((i + 0.5) / N) * 2 * MITAD - MITAD, z = ((j + 0.5) / N) * 2 * MITAD - MITAD, o = (j * N + i) * 4
    if (alBorde(x, z) > 1.06) continue
    const det = detalle(x, z), d = dano(x, z, det)
    datos[o] = DataUtils.toHalfFloat(zonaV(x, z, d)); datos[o + 1] = DataUtils.toHalfFloat(d)
    datos[o + 2] = DataUtils.toHalfFloat(det); datos[o + 3] = DataUtils.toHalfFloat(altura(x, z))
  }
  const mascara = new DataTexture(datos, N, N, RGBAFormat, HalfFloatType)
  mascara.minFilter = mascara.magFilter = LinearFilter
  mascara.needsUpdate = true
  return {
    /** R zona, G daño, B detalle, A altura */
    uMascara: { value: mascara },
    uTiempo: { value: 0 },
    /** x, z, radio, clase */
    uPuntos: { value: Array.from({ length: MAX_PUNTOS }, () => new Vector4(0, 0, 0, 0)) },
    /** altura y detalle en el centro de cada punto */
    uCentros: { value: Array.from({ length: MAX_PUNTOS }, () => new Vector2()) },
    uBarrido: { value: -9 },
    uLuzBarrido: { value: 0 },
    /** x, z, radio, opacidad */
    uPulso: { value: new Vector4() },
    uMira: { value: new Vector4() },
    /** x, z, fuerza con la que se apartan las plantas */
    uSonda: { value: new Vector3() },
  }
}
export type Uniforms = ReturnType<typeof crearUniforms>

const RUIDO = /* glsl */ `
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ruido(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }`

const lin = (hex: string) => { const c = new Color(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})` }

function parchar(m: Material, clave: string, fn: (s: WebGLProgramParametersWithUniforms) => void) {
  m.onBeforeCompile = fn
  m.customProgramCacheKey = () => clave
}

// ---------------------------------------------------------------- superficie, corte, agua y barrido
export function crearBloque(u: Uniforms, alto: boolean) {
  const anillos = alto ? 74 : 44, vueltas = alto ? 208 : 128
  const pos: number[] = [], nor: number[] = [], idx: number[] = []
  const n = new Vector3(), e = 0.03
  const vertice = (x: number, z: number) => {
    pos.push(x, altura(x, z), z)
    n.set(altura(x - e, z) - altura(x + e, z), 2 * e, altura(x, z - e) - altura(x, z + e)).normalize()
    nor.push(n.x, n.y, n.z)
  }
  vertice(0, 0)
  for (let i = 1; i <= anillos; i++) for (let j = 0; j < vueltas; j++) {
    const a = (j / vueltas) * Math.PI * 2, r = outlineR(a) * Math.pow(i / anillos, 0.85)
    vertice(Math.cos(a) * r * OUT_SX, Math.sin(a) * r)
  }
  const en = (i: number, j: number) => 1 + (i - 1) * vueltas + (j % vueltas)
  for (let j = 0; j < vueltas; j++) {
    idx.push(0, en(1, j + 1), en(1, j))
    for (let i = 1; i < anillos; i++) idx.push(en(i, j), en(i, j + 1), en(i + 1, j), en(i, j + 1), en(i + 1, j + 1), en(i + 1, j))
  }
  const gSuelo = new BufferGeometry()
  gSuelo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  gSuelo.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  gSuelo.setIndex(idx)

  const mSuelo = new MeshStandardMaterial({ roughness: 0.95 })
  parchar(mSuelo, 'reverde-suelo', (s) => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
      varying vec2 vP;
      uniform sampler2D uMascara; uniform vec4 uPuntos[${MAX_PUNTOS}]; uniform vec2 uCentros[${MAX_PUNTOS}];
      uniform float uBarrido, uLuzBarrido; uniform vec4 uPulso, uMira;
      float luzExtra;
      ${RUIDO}
      float aro(float d, float r, float g){ return 1. - smoothstep(g, g * 1.9, abs(d - r)); }`)
      .replace('#include <color_fragment>', /* glsl */ `
      vec4 m = texture2D(uMascara, (vP + ${MITAD.toFixed(2)}) / ${(2 * MITAD).toFixed(2)});
      float grano = ruido(vP * 26.), manchas = ruido(vP * 5.);
      vec3 bosque = mix(${lin('#4b6b2f')}, ${lin('#6f7f38')}, manchas) * (.82 + .3 * grano);
      vec3 arena = mix(${lin('#d9b878')}, ${lin('#efd9a6')}, m.b * 1.3 - .15) * (.9 + .16 * grano);
      arena = mix(arena, ${lin('#b98a52')}, smoothstep(-.05, -.42, m.a) * .75);
      vec3 suelo = mix(bosque, arena, smoothstep(.25, .8, m.g));
      float franja = smoothstep(.12, .45, m.g) * (1. - smoothstep(.55, .95, m.g));
      suelo = mix(suelo, ${lin('#a4552d')}, franja * (.45 + .5 * manchas));

      // zonas: el mismo campo sirve para el barrido y para cada punto medido
      float v = m.r, w = fwidth(v) + 1e-4;
      float a1 = smoothstep(${T_ROJO} - w, ${T_ROJO} + w, v), a2 = smoothstep(${T_AMAR} - w, ${T_AMAR} + w, v);
      vec3 pesos = vec3(1. - a1, a1 * (1. - a2), a2);
      vec3 zona = pesos.x * ${lin('#D2483A')} + pesos.y * ${lin('#E3B341')} + pesos.z * ${lin('#2F9E5B')};
      float frontera = max(1. - smoothstep(w * 1.2, w * 2.4, abs(v - ${T_ROJO})), 1. - smoothstep(w * 1.2, w * 2.4, abs(v - ${T_AMAR})));
      float punto = 0., orilla = 0.;
      for (int i = 0; i < ${MAX_PUNTOS}; i++) {
        vec4 q = uPuntos[i];
        float d = length(vP - q.xy) + abs(m.a - uCentros[i].x) * 1.5 + (m.b - uCentros[i].y) * .9;
        float igual = q.w < .5 ? pesos.x : q.w < 1.5 ? pesos.y : pesos.z;
        float vivo = step(.02, q.z) * igual;
        punto = max(punto, vivo * (1. - smoothstep(q.z - .02, q.z + .02, d)));
        orilla = max(orilla, vivo * aro(d, q.z, .028));
      }
      float barrido = 1. - smoothstep(uBarrido - .03, uBarrido + .03, vP.x);
      float nivel = m.a * 11., curva = 1. - smoothstep(fwidth(nivel), fwidth(nivel) * 2., abs(fract(nivel) - .5));
      vec3 pintada = zona * (.92 + .16 * grano);
      pintada = mix(pintada, zona * .62, curva * .55);
      // el rojo lleva además un rayado, para no depender solo del color
      pintada = mix(pintada, zona * .7, pesos.x * step(.72, fract((vP.x + vP.y) * 3.2)) * .6);
      suelo = mix(suelo, pintada, max(barrido * .8, punto * .96));
      suelo = mix(suelo, zona * .35, frontera * barrido * .8);
      suelo = mix(suelo, ${lin('#fff6da')}, orilla * .95);
      luzExtra = uLuzBarrido * exp(-abs(vP.x - uBarrido) * 5.) * .55;
      float dp = length(vP - uPulso.xy), dm = length(vP - uMira.xy);
      suelo = mix(suelo, ${lin('#fffbe8')}, max(aro(dp, uPulso.z, .045) * uPulso.w, max(aro(dm, uMira.z, .022), 1. - smoothstep(.04, .06, dm)) * uMira.w));
      diffuseColor.rgb = suelo;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += ${lin('#ffe9a8')} * luzExtra;`)
  })
  const suelo = new Mesh(gSuelo, mSuelo)
  suelo.receiveShadow = true

  // corte: en el bosque hay tierra negra arriba; en la parte minada ya no queda y hay relave
  const filas = 6, wp: number[] = [], wn: number[] = [], wt: number[] = [], wi: number[] = []
  for (let j = 0; j <= vueltas; j++) {
    const a = (j / vueltas) * Math.PI * 2, r = outlineR(a), x = Math.cos(a) * r * OUT_SX, z = Math.sin(a) * r, h = altura(x, z), d = dano(x, z)
    const a2 = a + 0.01, r2 = outlineR(a2), tx = Math.cos(a2) * r2 * OUT_SX - x, tz = Math.sin(a2) * r2 - z, l = Math.hypot(tx, tz)
    for (let i = 0; i <= filas; i++) {
      const t = i / filas, k = 1 - 0.05 * t * t
      wp.push(x * k, h + (-FONDO - h) * t, z * k); wn.push(tz / l, -0.06, -tx / l); wt.push(h, d, a * 5)
      if (j < vueltas && i < filas) { const o = j * (filas + 1) + i; wi.push(o, o + filas + 1, o + 1, o + 1, o + filas + 1, o + filas + 2) }
    }
  }
  const gCorte = new BufferGeometry()
  gCorte.setAttribute('position', new BufferAttribute(new Float32Array(wp), 3))
  gCorte.setAttribute('normal', new BufferAttribute(new Float32Array(wn), 3))
  gCorte.setAttribute('aCorte', new BufferAttribute(new Float32Array(wt), 3))
  gCorte.setIndex(wi)
  const mCorte = new MeshStandardMaterial({ roughness: 0.9 })
  parchar(mCorte, 'reverde-corte', (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aCorte; varying vec4 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = vec4(aCorte.x - position.y, aCorte.y, aCorte.z, position.y);')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vC;\n${RUIDO}`).replace('#include <color_fragment>', /* glsl */ `
      float onda = (ruido(vec2(vC.z * .9, 1.)) - .5) * .28 + (ruido(vec2(vC.z * 4., 7.)) - .5) * .07;
      float prof = vC.x, y = vC.w + onda, g = ruido(vec2(vC.z * 22., vC.w * 30.)), veta = ruido(vec2(vC.z * 3., vC.w * 26.));
      vec3 c = mix(${lin('#c1592b')}, ${lin('#a4451f')}, veta);
      c = mix(c, ${lin('#e6c98d')} * (.92 + .14 * veta), 1. - smoothstep(-.83, -.80, y));
      c = mix(c, mix(${lin('#8e9690')}, ${lin('#c3c5b6')}, step(.6, g)), 1. - smoothstep(-1.15, -1.12, y));
      c = mix(c, ${lin('#2c8a86')} * (.9 + .2 * veta), 1. - smoothstep(-1.5, -1.48, y));
      float negra = mix(.34, .0, smoothstep(.1, .7, vC.y)) + onda * .3, relave = .3 * smoothstep(.5, 1., vC.y) + onda * .35;
      c = mix(c, ${lin('#efd49a')} * (.86 + .16 * veta), (1. - smoothstep(relave, relave + .02, prof)) * step(.3, vC.y));
      c = mix(c, ${lin('#3a2415')} * (.8 + .5 * g), 1. - smoothstep(negra, negra + .02, prof));
      diffuseColor.rgb = c * (.9 + .2 * g);`)
  })
  const corte = new Mesh(gCorte, mCorte)
  corte.receiveShadow = true

  // agua turbia: queda un poco por debajo de la orilla más baja
  const discos = POZAS.map((p) => {
    let nivel = 9
    for (let k = 0; k < 40; k++) { const a = (k / 40) * Math.PI * 2; nivel = Math.min(nivel, altura(p.x + Math.cos(a) * p.r * 1.2, p.z + Math.sin(a) * p.r * 1.2)) }
    nivel = Math.max(nivel - 0.02, altura(p.x, p.z) + 0.1)
    return new CircleGeometry(p.r * 1.2, 40).rotateX(-Math.PI / 2).translate(p.x, nivel, p.z)
  })
  const gAgua = mergeGeometries(discos)!
  discos.forEach((g) => g.dispose())
  const mAgua = new MeshStandardMaterial({ color: '#4f9c8c', roughness: 0.12, metalness: 0.15 })
  parchar(mAgua, 'reverde-agua', (s) => {
    s.uniforms.uTiempo = u.uTiempo
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vP; uniform float uTiempo;\n${RUIDO}`)
      .replace('#include <color_fragment>', `diffuseColor.rgb = mix(diffuseColor.rgb, ${lin('#b9a05c')}, smoothstep(.3, .8, ruido(vP * 1.6 + uTiempo * .06)) * .6);`)
      .replace('#include <normal_fragment_maps>', `vec2 o = vP * 7.; float e1 = ruido(o + uTiempo * .5), e2 = ruido(o.yx * 1.3 - uTiempo * .4);
        normal = normalize(normal + (viewMatrix * vec4(e1 - .5, 0., e2 - .5, 0.)).xyz * .22);`)
  })
  const agua = new Mesh(gAgua, mAgua)
  agua.receiveShadow = true

  // sombra de contacto sobre la mesa
  const mMesa = new ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 vU; void main(){ float d = length(vU); gl_FragColor = vec4(.03, .12, .06, .6 * pow(1. - smoothstep(.45, 1., d), 1.6)); }',
  })
  const mesa = new Mesh(new PlaneGeometry(17, 14).rotateX(-Math.PI / 2), mMesa)
  mesa.position.set(0.5, -FONDO, 0.2)
  mesa.renderOrder = -1

  // cortina de luz del barrido: su base copia el relieve leyendo la máscara
  const mCortina = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: { uMascara: u.uMascara, uBarrido: u.uBarrido, uLuzBarrido: u.uLuzBarrido, uLargo: { value: new Vector2(-1, 1) } },
    vertexShader: /* glsl */ `uniform sampler2D uMascara; uniform float uBarrido; uniform vec2 uLargo; varying float vY;
      void main(){ vY = uv.y; vec2 p = vec2(uBarrido, mix(uLargo.x, uLargo.y, uv.x));
        float h = texture2D(uMascara, (p + ${MITAD.toFixed(2)}) / ${(2 * MITAD).toFixed(2)}).a;
        gl_Position = projectionMatrix * viewMatrix * vec4(p.x, h + uv.y * 1.9, p.y, 1.); }`,
    fragmentShader: /* glsl */ `uniform float uLuzBarrido; varying float vY;
      void main(){ float a = pow(max(0., 1. - vY), 2.2) * .62 + (1. - smoothstep(0., .03, vY)) * .4;
        gl_FragColor = vec4(${lin('#fff1b8')} * 1.1, a * uLuzBarrido);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const cortina = new Mesh(new PlaneGeometry(1, 1, 56, 1), mCortina)
  cortina.frustumCulled = false
  const largo = mCortina.uniforms.uLargo!.value as Vector2
  /** Recorta la cortina al ancho del bloque en esa x. */
  const ajustarCortina = (x: number) => {
    for (const s of [-1, 1]) {
      let a = 0, b = 6
      for (let k = 0; k < 14; k++) { const c = (a + b) / 2; if (alBorde(x, c * s) < 1) a = c; else b = c }
      if (s < 0) largo.x = -a; else largo.y = a
    }
  }
  return { mallas: [mesa, suelo, corte, agua, cortina], cortina, ajustarCortina }
}

// ---------------------------------------------------------------- vegetación y restos
/** Follaje facetado: una esfera de triángulos deformada. */
function copa(r: number, detalleGeo: number, semilla: number, aplastar = 0.78) {
  const g = new IcosahedronGeometry(r, detalleGeo), p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const k = 0.86 + 0.3 * vnoise(x / r * 1.7 + semilla * 3.1 + y / r, z / r * 1.7 - semilla + y / r * 2)
    p.setXYZ(i, x * k, y * k * aplastar, z * k)
  }
  g.computeVertexNormals()
  return g
}
function hoja(largo: number, ancho: number, curva: number) {
  const g = new PlaneGeometry(ancho, largo, 2, 4).translate(0, largo / 2, 0), p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / largo, w = Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.12)), x = p.getX(i)
    p.setXYZ(i, x * w, largo * (t * 0.75 - t * t * curva), largo * t * 0.85 - Math.abs(x) * 0.25)
  }
  g.computeVertexNormals()
  return g
}

export function crearVegetacion(u: Uniforms, alto: boolean) {
  const rnd = azar(27)
  const material = (doble: boolean) => {
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: doble ? DoubleSide : 0 })
    parchar(m, 'reverde-planta', (s) => {
      s.uniforms.uSonda = u.uSonda; s.uniforms.uTiempo = u.uTiempo
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uSonda; uniform float uTiempo;').replace('#include <project_vertex>', /* glsl */ `
        // se mecen con el viento y se apartan de la sonda
        vec4 mvPosition = instanceMatrix * vec4(transformed, 1.);
        vec2 raiz = instanceMatrix[3].xz, lejos = raiz - uSonda.xy; float alt = mvPosition.y - instanceMatrix[3].y, dl = length(lejos) + .001;
        mvPosition.xz += lejos / dl * alt * uSonda.z * .8 * (1. - smoothstep(.25, 1.25, dl));
        mvPosition.x += alt * alt * .022 * sin(uTiempo * 1.3 + raiz.x * 1.1 + raiz.y);
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`)
    })
    return m
  }
  const mPlanta = material(false), mHoja = material(true)
  const tronco = '#7a4f2e', verde = '#4f9a4a', det = alto ? 2 : 1
  const luz = (a: number, b: number) => (y: number) => 0.5 + 0.75 * sstep(a, b, y)

  const arbol = (color: string) => new Armador()
    .add(new CylinderGeometry(0.035, 0.075, 0.95, 6), { color: tronco }, [0, 0.42, 0])
    .add(copa(0.42, det, 1), { color }, [0, 1.05, 0], [0, 0, 0], luz(0.75, 1.4))
    .add(copa(0.31, 1, 2), { color }, [0.32, 0.88, 0.08], [0, 1, 0], luz(0.7, 1.3))
    .add(copa(0.29, 1, 3), { color }, [-0.24, 0.92, 0.2], [0, 2, 0], luz(0.7, 1.3))
    .add(copa(0.25, 1, 4), { color }, [-0.08, 0.86, -0.3], [0, 3, 0], luz(0.7, 1.3)).unir()
  const gArbol = arbol(verde), gTahuari = arbol('#f0c838') // tahuarí: árbol amazónico de flor amarilla
  // árbol emergente, alto y en pisos
  const gAlto = new Armador()
    .add(new CylinderGeometry(0.035, 0.09, 1.5, 6), { color: '#a08a6a' }, [0, 0.7, 0])
    .add(copa(0.52, det, 5, 0.42), { color: verde }, [0, 1.62, 0], [0, 0, 0.06], luz(1.35, 1.85))
    .add(copa(0.36, 1, 6, 0.42), { color: verde }, [0.2, 1.25, 0.12], [0, 1, -0.1], luz(1, 1.6)).unir()
  const palma = new Armador()
  for (let k = 0; k < 4; k++) palma.add(new CylinderGeometry(0.03 + (3 - k) * 0.004, 0.036 + (3 - k) * 0.005, 0.31, 6), { color: k % 2 ? '#8b6b47' : '#9d7b52' }, [0.05 * Math.sin(k * 0.6), 0.14 + k * 0.29, 0], [0, 0, -0.08])
  for (let k = 0; k < 9; k++) palma.add(hoja(0.62, 0.17, 1.05), { color: '#62a83f' }, [0.05, 1.18, 0], [0, (k / 9) * Math.PI * 2, 0], luz(0.95, 1.4))
  const gPalma = palma.unir()
  const gMata = new Armador().add(copa(0.2, 1, 7), { color: '#5a9440' }, [0, 0.1, 0], [0, 0, 0], luz(0, 0.25)).add(copa(0.13, 1, 8), { color: '#5a9440' }, [0.17, 0.07, 0.05], [0, 0, 0], luz(0, 0.2)).unir()
  // lo que brota: una mata de hojas y un arbolito
  const brote = new Armador()
  for (let k = 0; k < 6; k++) brote.add(hoja(0.36 - (k % 2) * 0.09, 0.13, 0.35).rotateX(k % 2 ? -0.75 : -0.35), { color: '#7ed957' }, [0, 0, 0], [0, (k / 6) * Math.PI * 2, 0], luz(-0.05, 0.28))
  const gBrote = brote.unir()
  const gArbolito = new Armador()
    .add(new CylinderGeometry(0.018, 0.03, 0.34, 5), { color: tronco }, [0, 0.16, 0])
    .add(copa(0.2, 1, 9, 0.95), { color: '#66c455' }, [0, 0.42, 0], [0, 0, 0], luz(0.2, 0.55)).unir()

  const M = new Matrix4(), Q = new Quaternion(), P = new Vector3(), S = new Vector3(), E = new Euler(), C = new Color()
  const poner = (m: InstancedMesh, i: number, x: number, y: number, z: number, s: number, ry = 0, rx = 0, sy = s) =>
    m.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, 0)), S.set(s, sy, s)))
  const crear = (g: BufferGeometry, m: Material, n: number, proyecta = true) => {
    const i = new InstancedMesh(g, m, n)
    i.castShadow = proyecta && alto; i.receiveShadow = alto; i.frustumCulled = false
    return i
  }
  const enPoza = (x: number, z: number, k: number) => POZAS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r * k)

  // reparto del bosque con distancia mínima y un claro al frente
  const arboles: { x: number; z: number; y: number; s: number; tipo: number }[] = []
  const meta = alto ? 84 : 48
  for (let k = 0; k < 5000 && arboles.length < meta; k++) {
    const x = -5.8 + rnd() * 5.6, z = -4.8 + rnd() * 9.6
    if (alBorde(x, z) > 0.93 || dano(x, z) > 0.3 || Math.hypot(x + 3.15, (z - 2.15) * (z > 2.15 ? 0.5 : 1)) < 1.2 || enPoza(x, z, 1.35)) continue
    const tipo = rnd() < 0.16 ? 1 : rnd() < 0.24 ? 2 : rnd() < 0.09 ? 3 : 0
    if (arboles.some((o) => Math.hypot(o.x - x, o.z - z) < (alto ? 0.5 : 0.62))) continue
    arboles.push({ x, z, tipo, y: altura(x, z) - 0.03, s: (alto ? 0.62 : 0.75) + rnd() * 0.5 })
  }
  // tonos naturales por árbol; al pintarse la zona, el color se acerca al de su estado
  const TONOS = ['#ffffff', '#c9e6a0', '#a8d8b4', '#e4f0b0', '#8fbf90', '#d2f5c0']
  const ESTADO = ['#ff8a70', '#ffd76a', '#8dffb4'].map((c) => new Color(c))
  const bosque = [gArbol, gAlto, gPalma, gTahuari].map((g, tipo) => {
    const lista = arboles.filter((a) => a.tipo === tipo), malla = crear(g, tipo === 2 ? mHoja : mPlanta, lista.length)
    const base = lista.map((a, i) => {
      poner(malla, i, a.x, a.y, a.z, a.s, rnd() * 6.28, 0, a.s * (0.9 + rnd() * 0.3))
      const c = new Color(tipo === 3 ? '#ffffff' : TONOS[Math.floor(rnd() * TONOS.length)]!)
      malla.setColorAt(i, c)
      return c
    })
    return { malla, lista, base, clase: lista.map((a) => claseEn(a.x, a.z)) }
  })
  /** `cuanto` devuelve de 0 a 1 cuánto está pintado el suelo en ese lugar. */
  const tenirBosque = (cuanto: (x: number, z: number, clase: Clase) => number) => {
    for (const b of bosque) {
      for (let i = 0; i < b.lista.length; i++) b.malla.setColorAt(i, C.copy(b.base[i]!).lerp(ESTADO[b.clase[i]!]!, 0.7 * cuanto(b.lista[i]!.x, b.lista[i]!.z, b.clase[i]!)))
      if (b.malla.instanceColor) b.malla.instanceColor.needsUpdate = true
    }
  }

  const nMatas = alto ? 70 : 30, matas = crear(gMata, mPlanta, nMatas, false)
  for (let i = 0; i < nMatas;) {
    const x = -5.8 + rnd() * 6, z = -4.8 + rnd() * 9.6
    if (alBorde(x, z) > 0.96 || dano(x, z) > 0.55 || enPoza(x, z, 1.3)) continue
    poner(matas, i, x, altura(x, z) - 0.02, z, 0.45 + rnd() * 0.75, rnd() * 6); matas.setColorAt(i, C.set(TONOS[Math.floor(rnd() * 6)]!)); i++
  }

  // piedras sueltas arriba y cantos asomando en la capa de grava del corte
  const mResto = new MeshStandardMaterial({ roughness: 0.92, flatShading: true })
  const nPiedras = alto ? 150 : 70, piedras = crear(new DodecahedronGeometry(1, 0), mResto, nPiedras)
  for (let i = 0; i < nPiedras; i++) {
    const s = 0.03 + rnd() * rnd() * 0.1
    if (i % 2) {
      const a = rnd() * 6.28, r = outlineR(a) * 0.97
      poner(piedras, i, Math.cos(a) * r * OUT_SX, -1.26 - rnd() * 0.12, Math.sin(a) * r, s * 1.15, rnd() * 6, rnd() * 6)
      piedras.setColorAt(i, C.set(['#aeb3a8', '#d5d0bd', '#7f8984'][(i >> 1) % 3]!))
    } else {
      let x = 0, z = 0
      do { x = -1 + rnd() * 6.4; z = -4.6 + rnd() * 9.2 } while (alBorde(x, z) > 0.95 || dano(x, z) < 0.6)
      poner(piedras, i, x, altura(x, z) + s * 0.2, z, s, rnd() * 6, rnd() * 6)
      piedras.setColorAt(i, C.set(['#c9ae82', '#a98d66', '#e2cfa4'][(i >> 1) % 3]!))
    }
  }
  // troncos secos: tocones en pie y palos caídos
  const nTroncos = alto ? 18 : 12, troncos = crear(new CylinderGeometry(0.045, 0.065, 1, 7), mResto, nTroncos)
  for (let i = 0; i < nTroncos; i++) {
    let x = 0, z = 0
    do { x = -1.2 + rnd() * 6.2; z = -4.3 + rnd() * 8.6 } while (alBorde(x, z) > 0.86 || dano(x, z) < 0.5 || enPoza(x, z, 1.15))
    const caido = i % 3 === 0, l = caido ? 0.7 + rnd() * 0.5 : 0.18 + rnd() * 0.4
    poner(troncos, i, x, altura(x, z) + (caido ? 0.05 : l * 0.42), z, caido ? 0.9 : 1.15, rnd() * 6, caido ? Math.PI / 2 : rnd() * 0.16, l)
    troncos.setColorAt(i, C.set(['#8c6f55', '#6b4d38', '#b39c80'][i % 3]!))
  }

  // cupos de lo que brota: cada punto tiene los suyos y el barrido usa los que quedan al final
  const porPunto = alto ? { brotes: 13, arbolitos: 8 } : { brotes: 7, arbolitos: 4 }
  const delBarrido = alto ? { brotes: 120, arbolitos: 64 } : { brotes: 44, arbolitos: 22 }
  const brotes = crear(gBrote, mHoja, porPunto.brotes * MAX_PUNTOS + delBarrido.brotes, false)
  const arbolitos = crear(gArbolito, mPlanta, porPunto.arbolitos * MAX_PUNTOS + delBarrido.arbolitos)
  const tonoBrote = [new Color('#ffffff'), new Color('#ffe88a'), new Color('#b8ffcf')]
  for (const m of [brotes, arbolitos]) {
    m.instanceMatrix.setUsage(DynamicDrawUsage)
    for (let i = 0; i < m.count; i++) { poner(m, i, 0, -9, 0, 0); m.setColorAt(i, tonoBrote[0]!) }
  }
  const libre = (x: number, z: number, aire: number) => alBorde(x, z) < 0.93 && !enPoza(x, z, 1.15) && !arboles.some((a) => Math.hypot(a.x - x, a.z - z) < aire)

  return { mallas: [...bosque.map((b) => b.malla), matas, piedras, troncos, brotes, arbolitos], tenirBosque, brotes, arbolitos, porPunto, delBarrido, poner, libre, tonoBrote }
}
