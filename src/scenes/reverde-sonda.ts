// La sonda ReVerde pieza por pieza, adaptada de builds/reverde-v2/src/device.js del repo ReVerde-ESP32.
// 1 unidad ≈ 100 mm. El centro del cuerpo está en el origen, la aguja apunta a -y y el frente a +z.
// Cada pieza es una sola malla: color, rugosidad, metal y brillo viajan por vértice y todas comparten material.
import { t as tr } from '../data/lang'
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, Euler, Group,
  MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { Armador, sstep, type Acabado } from './reverde-terreno'

export const PUNTA = -3.08

const A = {
  pcb: { color: '#24433a', rough: 0.45 }, pcbVerde: { color: '#2b7350', rough: 0.45 }, pcbAzul: { color: '#2b5f96', rough: 0.45 },
  blindaje: { color: '#d3d7da', rough: 0.3, metal: 0.9 }, oro: { color: '#e0b04e', rough: 0.3, metal: 0.9 }, negro: { color: '#1d2022', rough: 0.55 },
  acero: { color: '#e6e9ec', rough: 0.2, metal: 0.95 }, aluminio: { color: '#c9cdd1', rough: 0.38, metal: 0.9 }, crema: { color: '#f3ead2', rough: 0.6 },
  cuerpo: { color: '#2E7D52', rough: 0.5 }, borde: { color: '#1f5a3b', rough: 0.6 }, amarillo: { color: '#E8C547', rough: 0.42 }, goma: { color: '#17191a', rough: 0.9 },
  ceramica: { color: '#e0d3b6', rough: 0.6 }, celda: { color: '#2f73b5', rough: 0.35 }, blanco: { color: '#f4f4ef', rough: 0.5 }, solar: { color: '#1a2f63', rough: 0.15, metal: 0.3 },
  rojo: { color: '#d0402f', rough: 0.5 }, cable: { color: '#2a5ea8', rough: 0.5 }, sombra: { color: '#555b5f', rough: 0.5, metal: 0.8 },
} satisfies Record<string, Acabado>

type Trio = [number, number, number]
const caja = (w: number, h: number, d: number) => new BoxGeometry(w, h, d)
const cil = (r0: number, r1: number, h: number, seg = 20) => new CylinderGeometry(r0, r1, h, seg)
const FRENTE: Trio = [Math.PI / 2, 0, 0] // un cilindro que mira a +z

interface Destino { p: Trio; r?: Trio; s?: number }
interface Pieza { malla: Mesh; casa: Vector3; ancho: Destino; alto: Destino; interna: boolean; texto?: string; bajo: number }

export function crearSonda(alto: boolean) {
  const raiz = new Group() // su origen es la punta de la aguja
  const cuerpo = new Group()
  cuerpo.position.y = -PUNTA
  raiz.add(cuerpo)
  const uBrillo = { value: [0, 0, 0, 0, 0] }
  const material = new MeshStandardMaterial({ vertexColors: true })
  material.onBeforeCompile = (s) => {
    s.uniforms.uBrillo = uBrillo
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aAcabado; varying vec3 vAcabado;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAcabado = aAcabado;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAcabado; uniform float uBrillo[5];')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vAcabado.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vAcabado.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * uBrillo[int(vAcabado.z + .5)];')
  }
  material.customProgramCacheKey = () => 'reverde-sonda'

  const piezas: Pieza[] = []
  /** `ancho` y `alto`: dónde queda la pieza al desarmar, según la forma de la ventana. */
  const pieza = (a: Armador, casa: Trio, ancho: Destino, altoD: Destino, interna = false, texto?: string) => {
    const malla = new Mesh(a.unir(), material)
    malla.castShadow = alto; malla.receiveShadow = alto
    malla.position.set(...casa)
    malla.geometry.computeBoundingBox()
    cuerpo.add(malla)
    piezas.push({ malla, casa: malla.position.clone(), ancho, alto: altoD, interna, texto, bajo: malla.geometry.boundingBox!.min.y })
  }
  const nueva = () => new Armador(true)
  const lados = alto ? 4 : 2
  const W = 0.92, H = 1.5, D = 0.44

  // placas electrónicas: se modelan ya de frente (+z)
  const placa = (a: Armador, w: number, h: number, ac: Acabado) => {
    a.add(caja(w, h, 0.02), ac)
    for (const x of [-1, 1]) for (const y of [-1, 1]) a.add(cil(0.012, 0.012, 0.024, 8), A.oro, [x * (w / 2 - 0.022), y * (h / 2 - 0.022), 0], FRENTE)
    return a
  }
  const esp = placa(nueva(), 0.28, 0.51, A.pcb)
    .add(caja(0.18, 0.255, 0.016), A.pcbVerde, [0, 0.1, 0.016]).add(caja(0.16, 0.17, 0.026), A.blindaje, [0, 0.065, 0.036])
    .add(caja(0.075, 0.055, 0.03), A.blindaje, [0, -0.235, 0.023]).add(caja(0.05, 0.05, 0.014), A.negro, [-0.05, -0.12, 0.016]).add(caja(0.02, 0.014, 0.012), { color: '#ff5a3c', brillo: 0 }, [0.09, -0.13, 0.014])
  for (let k = 0; k < 4; k++) esp.add(caja(0.014, 0.034, 0.004), A.oro, [-0.05 + k * 0.034, 0.195, 0.026])
  for (const x of [-0.125, 0.125]) { esp.add(caja(0.024, 0.37, 0.024), A.negro, [x, -0.01, -0.02]); for (let k = 0; k < 13; k++) esp.add(caja(0.012, 0.01, 0.01), A.oro, [x, -0.17 + k * 0.0265, 0.013]) }
  for (const x of [-0.08, 0.08]) esp.add(caja(0.036, 0.03, 0.02), A.aluminio, [x, -0.2, 0.018])
  const gps = placa(nueva(), 0.27, 0.27, A.pcbVerde).add(caja(0.18, 0.18, 0.04), A.ceramica, [0, 0, 0.028]).add(caja(0.12, 0.12, 0.006), A.blindaje, [0, 0, 0.05])
  const carga = placa(nueva(), 0.26, 0.17, A.pcbAzul).add(caja(0.09, 0.075, 0.032), A.blindaje, [0.09, 0, 0.024]).add(caja(0.05, 0.05, 0.014), A.negro, [-0.04, 0, 0.016])
  const ampli = placa(nueva(), 0.33, 0.2, A.pcbVerde).add(caja(0.1, 0.06, 0.018), A.negro, [0, 0, 0.018])
  for (let k = 0; k < 4; k++) ampli.add(caja(0.014, 0.014, 0.05), A.oro, [-0.13, -0.04 + k * 0.027, 0.02])
  const pila = nueva().add(caja(0.74, 0.2, 0.08), A.negro, [0, 0, -0.02]).add(cil(0.09, 0.09, 0.65, 24), A.celda, [0, 0, 0.07], [0, 0, Math.PI / 2])
    .add(cil(0.0915, 0.0915, 0.05, 24), A.blanco, [0.22, 0, 0.07], [0, 0, Math.PI / 2]).add(cil(0.045, 0.045, 0.02, 14), A.acero, [0.335, 0, 0.07], [0, 0, Math.PI / 2])
    .add(caja(0.012, 0.12, 0.13), A.acero, [-0.355, 0, 0.05]).add(caja(0.012, 0.12, 0.13), A.acero, [0.355, 0, 0.05])
  const zumbador = nueva().add(cil(0.06, 0.06, 0.05, 20), A.negro, [0, 0, 0], FRENTE).add(cil(0.014, 0.014, 0.054, 10), A.sombra, [0, 0, 0], FRENTE)
  const celdaCarga = nueva().add(caja(0.8, 0.127, 0.127), A.aluminio).add(cil(0.04, 0.04, 0.131, 16), A.sombra, [-0.09, 0, 0], FRENTE).add(cil(0.04, 0.04, 0.131, 16), A.sombra, [0.09, 0, 0], FRENTE)
    .add(caja(0.1, 0.004, 0.06), A.blanco, [0, 0.066, 0]).add(caja(0.14, 0.09, 0.004), A.rojo, [0.29, 0, 0.066])

  // sensor de suelo: tres púas y un aro que se enciende con el estado
  const suelo = nueva().add(cil(0.17, 0.17, 0.3, 28), A.negro).add(cil(0.18, 0.18, 0.05, 28), { ...A.amarillo, brillo: 4 }, [0, 0.08, 0])
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.5, x = Math.cos(a) * 0.1, z = Math.sin(a) * 0.1; suelo.add(cil(0.022, 0.022, 0.7, 10), A.acero, [x, -0.5, z]).add(new ConeGeometry(0.022, 0.05, 10), A.acero, [x, -0.875, z], [Math.PI, 0, 0]) }
  const aguja = nueva().add(cil(0.055, 0.055, 1.75, 24), A.acero, [0, -0.875, 0]).add(new ConeGeometry(0.055, 0.28, 24), A.acero, [0, -1.89, 0], [Math.PI, 0, 0]).add(cil(0.06, 0.06, 0.08, 24), A.blanco, [0, -1.62, 0])
  const color = placa(nueva(), 0.16, 0.16, A.pcb).add(caja(0.05, 0.05, 0.022), A.blanco, [0, 0, 0.018]).add(cil(0.016, 0.016, 0.02, 12), A.amarillo, [0.045, -0.04, 0.018], FRENTE)

  const trasera = nueva().add(new RoundedBoxGeometry(W, H, D / 2, lados, 0.07), A.cuerpo).add(caja(W - 0.12, H - 0.14, 0.02), A.goma, [0, 0, D / 4 + 0.002])
  for (const x of [-1, 1]) for (const y of [-1, 1]) trasera.add(cil(0.03, 0.03, 0.03, 10), A.oro, [x * 0.3, y * 0.55, D / 4 + 0.012], FRENTE)
  const junta = nueva()
  for (const k of [-1, 1]) junta.add(caja(0.035, H - 0.1, 0.035), A.goma, [k * (W / 2 - 0.05), 0, 0]).add(caja(W - 0.1, 0.035, 0.035), A.goma, [0, k * (H / 2 - 0.05), 0])
  const frontal = nueva().add(new RoundedBoxGeometry(W, H, D / 2, lados, 0.07), A.cuerpo).add(caja(0.66, 0.42, 0.012), A.aluminio, [0, 0.4, D / 4 + 0.004])
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) frontal.add(caja(0.097, 0.088, 0.008), A.solar, [-0.2625 + i * 0.105, 0.256 + j * 0.096, D / 4 + 0.011])
  frontal.add(new RoundedBoxGeometry(0.62, 0.22, 0.04, 2, 0.02), A.negro, [0, -0.04, D / 4 + 0.005])
  const LUCES = ['#D2483A', '#E3B341', '#2F9E5B']
  LUCES.forEach((c, k) => frontal.add(cil(0.07, 0.07, 0.06, 20), { color: c, rough: 0.25, brillo: k + 1 }, [-0.19 + k * 0.19, -0.04, D / 4 + 0.014], FRENTE))
  frontal.add(cil(0.15, 0.15, 0.02, 28), A.negro, [0, -0.42, D / 4 + 0.006], FRENTE).add(cil(0.12, 0.12, 0.06, 28), A.amarillo, [0, -0.42, D / 4 + 0.02], FRENTE)
  const tornillos = nueva()
  for (const x of [-0.36, 0.36]) for (const y of [-0.64, 0.64]) tornillos.add(cil(0.03, 0.03, 0.02, 14), A.acero, [x, y, 0.05], FRENTE).add(cil(0.013, 0.01, 0.12, 8), A.acero, [x, y, -0.01], FRENTE).add(caja(0.04, 0.008, 0.004), A.sombra, [x, y, 0.061])
  const mango = nueva().add(new CapsuleGeometry(0.17, 1.05, 6, alto ? 24 : 14), A.crema, [0, 0, 0], [0, 0, Math.PI / 2]).add(new RoundedBoxGeometry(0.5, 0.3, 0.32, lados, 0.08), A.crema, [0, -0.24, 0])
  for (let k = 0; k < 5; k++) mango.add(new TorusGeometry(0.172, 0.01, 5, 24), { color: '#cdbf98', rough: 0.7 }, [-0.36 + k * 0.18, 0, 0], [0, Math.PI / 2, 0])
  const cables = nueva()
  const cable = (pts: Trio[], ac: Acabado) => cables.add(new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p))), 20, 0.014, 5, false), ac)
  cable([[0.06, -0.7, 0.05], [0.12, -0.78, 0.16], [0.1, -0.86, 0.14]], A.rojo)
  cable([[-0.06, -0.7, 0.05], [-0.12, -0.78, 0.16], [-0.1, -0.86, 0.14]], A.cable)

  pieza(trasera, [0, 0, -D / 4], { p: [-1.42, 0.05, -0.3], r: [0, 0.4, 0] }, { p: [-1.25, 0.1, -0.3], r: [0, 0.4, 0] }, false, tr('Carcasa', 'Case'))
  pieza(esp, [0.02, 0.2, 0.04], { p: [0, 0.38, 0], s: 1.9 }, { p: [0, 0.42, 0], s: 1.7 }, true, 'ESP32')
  pieza(gps, [-0.24, 0.48, 0.04], { p: [-0.6, 0.62, 0], s: 1.6 }, { p: [-0.5, 0.62, 0], s: 1.4 }, true, 'GPS')
  pieza(pila, [0, -0.46, 0.04], { p: [0, -0.72, 0], s: 1.45 }, { p: [0, -0.66, 0], s: 1.25 }, true, tr('Batería 18650', '18650 battery'))
  pieza(carga, [0.25, -0.15, 0.04], { p: [0.6, 0.02, 0], s: 1.5 }, { p: [0.5, 0.05, 0], s: 1.35 }, true, tr('Carga', 'Charger'))
  pieza(ampli, [-0.2, -0.13, 0.04], { p: [0.6, 0.66, 0], s: 1.45 }, { p: [0.5, 0.66, 0], s: 1.2 }, true, tr('Amplificador', 'Amplifier'))
  pieza(zumbador, [0.3, 0.14, 0.04], { p: [-0.6, 0.02, 0], s: 2 }, { p: [-0.5, 0.05, 0], s: 1.8 }, true, tr('Zumbador', 'Buzzer'))
  pieza(celdaCarga, [0, 1.04, 0], { p: [0.72, 1.5, 0], s: 1.2, r: [0.25, -0.2, 0] }, { p: [0, 1.42, 0], s: 1.1, r: [0.25, -0.2, 0] }, true, tr('Celda de carga', 'Load cell'))
  pieza(suelo, [0, -0.95, 0], { p: [-2.45, 0.62, 0], s: 1.35, r: [0.15, 0, 0] }, { p: [-0.75, -1.35, 0], s: 1.25, r: [0.15, 0, 0] }, false, tr('Sensor de suelo', 'Soil sensor'))
  pieza(aguja, [0, -1.05, 0], { p: [2.68, 1.3, 0] }, { p: [0.35, -1.12, 0] }, false, tr('Aguja', 'Needle'))
  pieza(color, [0, -2.67, 0], { p: [2.02, 1.55, 0], s: 1.8 }, { p: [0.95, -1.7, 0], s: 1.8 }, true, tr('Sensor de color', 'Color sensor'))
  pieza(junta, [0, 0, 0], { p: [-1.3, 0.05, -0.02], r: [0, 0.4, 0] }, { p: [-1.13, 0.1, -0.02], r: [0, 0.4, 0] }, true)
  pieza(frontal, [0, 0, D / 4], { p: [1.42, 0.05, 0], r: [0, -0.4, 0] }, { p: [1.25, 0.1, 0], r: [0, -0.4, 0] }, false, tr('Panel solar y luces', 'Solar panel and lights'))
  pieza(tornillos, [0, 0, D / 2 - 0.03], { p: [1.31, 0.05, 0.46], r: [0, -0.4, 0] }, { p: [1.14, 0.1, 0.46], r: [0, -0.4, 0] })
  pieza(mango, [0, 1.04, 0], { p: [-0.72, 1.62, 0] }, { p: [0, 2.12, 0] }, false, tr('Mango', 'Handle'))
  pieza(cables, [0, 0, 0], { p: [0, 0, 0], s: 0.001 }, { p: [0, 0, 0], s: 0.001 })

  // etiquetas: un solo atlas y una sola malla
  const conTexto = piezas.filter((p) => p.texto), FILA = 64, ANCHO = 512
  const lienzo = document.createElement('canvas')
  lienzo.width = ANCHO; lienzo.height = FILA * conTexto.length
  const g = lienzo.getContext('2d')!
  g.font = '600 38px "Segoe UI", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
  const medidas = conTexto.map((p, i) => {
    const w = Math.min(ANCHO - 4, g.measureText(p.texto!).width + 40)
    g.fillStyle = '#0F2A22'; g.beginPath(); g.roundRect((ANCHO - w) / 2, i * FILA + 5, w, FILA - 10, 26); g.fill()
    g.fillStyle = '#f7f3dc'; g.fillText(p.texto!, ANCHO / 2, i * FILA + FILA / 2 + 1)
    return w
  })
  const textura = new CanvasTexture(lienzo)
  textura.colorSpace = SRGBColorSpace; textura.anisotropy = 4
  const gEt = new BufferGeometry(), nE = conTexto.length
  gEt.setAttribute('position', new BufferAttribute(new Float32Array(nE * 12), 3))
  const uv = new Float32Array(nE * 8), ind: number[] = []
  medidas.forEach((w, i) => {
    const u0 = (ANCHO - w) / 2 / ANCHO, v1 = 1 - i / nE, v0 = 1 - (i + 1) / nE, o = i * 4
    uv.set([u0, v0, 1 - u0, v0, 1 - u0, v1, u0, v1], i * 8); ind.push(o, o + 1, o + 2, o, o + 2, o + 3)
  })
  gEt.setAttribute('uv', new BufferAttribute(uv, 2)); gEt.setIndex(ind)
  const etiquetas = new Mesh(gEt, new MeshBasicMaterial({ map: textura, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }))
  etiquetas.frustumCulled = false; etiquetas.renderOrder = 5; etiquetas.visible = false
  cuerpo.add(etiquetas)

  /** Medidas de la vista desarmada, en unidades de la sonda. */
  const marco = { ancho: 6.1, alto: 3.7, centro: 0.42 }
  let ancha = true
  /** En ventanas chicas solo se rotulan las piezas principales. */
  const PRINCIPALES = ['ESP32', 'GPS', tr('Batería 18650', '18650 battery'), tr('Sensor de suelo', 'Soil sensor'), tr('Aguja', 'Needle'), tr('Panel solar y luces', 'Solar panel and lights')]
  const formato = (esAncha: boolean, altoTexto: number, todas = true) => {
    ancha = esAncha
    Object.assign(marco, ancha ? { ancho: 6.3, alto: 3.9, centro: 0.3 } : { ancho: 3.7, alto: 6, centro: -0.52 })
    const p = gEt.getAttribute('position') as BufferAttribute
    conTexto.forEach((z, i) => {
      const d = ancha ? z.ancho : z.alto, h = todas || PRINCIPALES.includes(z.texto!) ? altoTexto : 0, w = (h * medidas[i]!) / FILA, x = d.p[0], y = d.p[1] + z.bajo * (d.s ?? 1) - h * 0.8
      const q = [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]]
      q.forEach(([a, b], k) => p.setXYZ(i * 4 + k, a!, b!, 0.5))
    })
    p.needsUpdate = true
  }
  formato(true, 0.17)

  const QA = new Quaternion(), EU = new Euler(), VA = new Vector3()
  let ultimo = -1, ultimaForma = true
  /** 0 armada, 1 desarmada. Las piezas salen una tras otra. */
  const desarmar = (e: number) => {
    if (e === ultimo && ancha === ultimaForma) return
    ultimo = e; ultimaForma = ancha
    piezas.forEach((p, i) => {
      const d = ancha ? p.ancho : p.alto, t = sstep((i / piezas.length) * 0.35, 0.65 + (i / piezas.length) * 0.35, e)
      p.malla.position.lerpVectors(p.casa, VA.set(...d.p), t)
      p.malla.position.z += Math.sin(t * Math.PI) * 0.5
      const r = d.r ?? [0, 0, 0]
      p.malla.quaternion.identity().slerp(QA.setFromEuler(EU.set(r[0], r[1] + Math.sin(t * Math.PI) * 0.5, r[2])), t)
      p.malla.scale.setScalar(MathUtils.lerp(1, d.s ?? 1, t))
      p.malla.visible = !p.interna || e > 0.001
    })
    const o = sstep(0.82, 1, e)
    etiquetas.visible = o > 0; etiquetas.material.opacity = o
  }
  desarmar(0)
  const proyectar = (si: boolean) => { for (const p of piezas) p.malla.castShadow = si && alto }
  return {
    raiz, brillo: uBrillo.value, marco, formato, desarmar, proyectar,
    dispose() { for (const p of piezas) p.malla.geometry.dispose(); material.dispose(); gEt.dispose(); textura.dispose(); etiquetas.material.dispose() },
  }
}
