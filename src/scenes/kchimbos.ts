import { t as tr } from '../data/lang'
import {
  BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, Color, ConeGeometry, CylinderGeometry,
  DataTexture, DataUtils, DirectionalLight, DoubleSide, DynamicDrawUsage, EquirectangularReflectionMapping, ExtrudeGeometry,
  Fog, Group, HalfFloatType, HemisphereLight, IcosahedronGeometry, InstancedMesh, LatheGeometry, LinearFilter, MathUtils, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, OctahedronGeometry,
  PerspectiveCamera, PlaneGeometry, Raycaster, RepeatWrapping, Scene, ShaderMaterial, Shape, ShapePath, SphereGeometry,
  SRGBColorSpace, TorusGeometry, Vector2, Vector3,
} from 'three'
import type { Material, Texture } from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { SceneFactory } from './types'

/* ---------------------------------------------------------------- datos */

const C = {
  cyan: '#19B4FF', cobalt: '#3D6BFF', violet: '#7B5CFF', star: '#FFC933', flame: '#FF8A1F', ember: '#FF4F3A',
  good: '#2FD99B', bad: '#FF4D5E', indigo: '#1A1640', indigoUp: '#251F52', text: '#F4F2FF', muted: '#B3AED6',
}

interface League { name: string; color: string; glow: string; metal: number; rough: number; gem: boolean }
const LEAGUES: League[] = [
  { name: tr('Bronce', 'Bronze'), color: '#C47A45', glow: '#5E2A0C', metal: 0.7, rough: 0.34, gem: false },
  { name: tr('Plata', 'Silver'), color: '#D3E0F7', glow: '#5F7CC0', metal: 0.4, rough: 0.24, gem: false },
  { name: tr('Oro', 'Gold'), color: '#FFCF2B', glow: '#B87800', metal: 0.5, rough: 0.22, gem: false },
  { name: tr('Zafiro', 'Sapphire'), color: '#1E55F0', glow: '#1436C8', metal: 0.25, rough: 0.12, gem: true },
  { name: tr('Rubí', 'Ruby'), color: '#E8123E', glow: '#B00428', metal: 0.25, rough: 0.12, gem: true },
  { name: tr('Esmeralda', 'Emerald'), color: '#0DB869', glow: '#047A42', metal: 0.25, rough: 0.12, gem: true },
  { name: tr('Amatista', 'Amethyst'), color: '#9B4BF0', glow: '#6418C0', metal: 0.25, rough: 0.12, gem: true },
  { name: tr('Perla', 'Pearl'), color: '#FFF1E6', glow: '#C98F86', metal: 0, rough: 0.2, gem: false },
  { name: tr('Diamante', 'Diamond'), color: '#C4F1FF', glow: '#4FB4DC', metal: 0.35, rough: 0.05, gem: true },
  { name: 'Elite Cachimbo', color: '#FFFFFF', glow: '#FFFFFF', metal: 0.15, rough: 0.25, gem: false },
]
const TOP = LEAGUES.length - 1

/** La primera opción es la correcta; el orden se baraja al preguntar. */
const QUESTIONS = tr<[string, string, string, string][]>([
  ['¿Cuánto es 15 % de 80?', '12', '15', '18'],
  ['Si 3x + 5 = 20, ¿cuánto vale x?', '5', '3', '6'],
  ['¿Cuánto suman los ángulos interiores de un triángulo?', '180°', '90°', '360°'],
  ['¿Qué número primo sigue después del 13?', '17', '15', '19'],
  ['¿Qué palabra es esdrújula?', 'brújula', 'camión', 'árbol'],
  ['¿Cuál es el antónimo de «efímero»?', 'duradero', 'breve', 'fugaz'],
  ['En «El cóndor vuela alto», ¿cuál es el verbo?', 'vuela', 'cóndor', 'alto'],
  ['¿Cuál es el símbolo químico del sodio?', 'Na', 'So', 'S'],
  ['¿Qué gas toman las plantas para la fotosíntesis?', 'CO₂', 'O₂', 'N₂'],
  ['¿Cuál es la montaña más alta del Perú?', 'Huascarán', 'Coropuna', 'Misti'],
  ['¿Qué lago comparten Perú y Bolivia?', 'Titicaca', 'Junín', 'Poopó'],
  ['¿En qué año se proclamó la independencia del Perú?', '1821', '1810', '1879'],
  ['¿A quién llaman el Caballero de los Mares?', 'Grau', 'Bolognesi', 'Ugarte'],
], [
  ['What is 15% of 80?', '12', '15', '18'],
  ['If 3x + 5 = 20, what is x?', '5', '3', '6'],
  ['What do the interior angles of a triangle add up to?', '180°', '90°', '360°'],
  ['What prime number comes after 13?', '17', '15', '19'],
  ['Which Spanish word is stressed on the third-to-last syllable?', 'brújula', 'camión', 'árbol'],
  ['What is the opposite of “ephemeral”?', 'lasting', 'brief', 'fleeting'],
  ['In “The condor flies high”, which word is the verb?', 'flies', 'condor', 'high'],
  ['What is the chemical symbol for sodium?', 'Na', 'So', 'S'],
  ['Which gas do plants take in for photosynthesis?', 'CO₂', 'O₂', 'N₂'],
  ['What is the highest mountain in Peru?', 'Huascarán', 'Coropuna', 'Misti'],
  ['Which lake do Peru and Bolivia share?', 'Titicaca', 'Junín', 'Poopó'],
  ['In what year was Peru’s independence declared?', '1821', '1810', '1879'],
  ['Which Peruvian hero is called the Knight of the Seas?', 'Grau', 'Bolognesi', 'Ugarte'],
])
const LETTERS = ['A', 'B', 'C']

/* -------------------------------------------------------- medidas y hélice */

const STEP_W = 2.2, STEP_H = 0.5, STEP_D = 1.7, SHEAR = 0.2
const RADIUS = 9, TURN = 0.17, RISE = 0.72
const CARD_W = 1.06, CARD_H = 1.3
const PAWN_X = -0.02, PAWN_Z = 0.28

/** Punto en el sistema local del escalón `s` (admite decimales): x a lo largo de la subida, z hacia afuera. */
function stepPoint(s: number, x: number, y: number, z: number, out: Vector3) {
  const a = s * TURN, r = RADIUS + z
  return out.set(Math.sin(a) * r + Math.cos(a) * x, s * RISE + y, Math.cos(a) * r - Math.sin(a) * x)
}

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function shuffle<T>(list: T[], random: () => number) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const swap = list[i]!
    list[i] = list[j]!
    list[j] = swap
  }
  return list
}
const smooth = (t: number) => t * t * (3 - 2 * t)
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

/* ------------------------------------------------------------ geometrías */

/** Paralelogramo de esquinas suaves: el corte diagonal de la app. */
function slantShape(w: number, h: number, shear: number, r: number) {
  const p = [[-w / 2 - shear / 2, -h / 2], [w / 2 - shear / 2, -h / 2], [w / 2 + shear / 2, h / 2], [-w / 2 + shear / 2, h / 2]].map(([x, y]) => new Vector2(x, y))
  const shape = new Shape()
  const a = new Vector2(), b = new Vector2()
  p.forEach((corner, i) => {
    const prev = p[(i + 3) % 4]!, next = p[(i + 1) % 4]!
    a.copy(prev).sub(corner).setLength(r).add(corner)
    b.copy(next).sub(corner).setLength(r).add(corner)
    if (i === 0) shape.moveTo(a.x, a.y)
    else shape.lineTo(a.x, a.y)
    shape.quadraticCurveTo(corner.x, corner.y, b.x, b.y)
  })
  shape.closePath()
  return shape
}

function slab(w: number, h: number, d: number, shear: number, radius: number, bevel: number, faceted: boolean): BufferGeometry {
  const geo = new ExtrudeGeometry(slantShape(w, h, shear, radius), {
    depth: d - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel,
    bevelSegments: faceted ? 1 : 3, curveSegments: faceted ? 1 : 5,
  })
  geo.translate(0, 0, -d / 2 + bevel)
  return faceted ? geo : toCreasedNormals(geo, 0.7)
}

/** Deja todas las piezas sin índice y con los mismos atributos para poder unirlas. */
function flat(geo: BufferGeometry, faceted = false) {
  const g = geo.index ? geo.toNonIndexed() : geo
  if (faceted) g.computeVertexNormals()
  return g
}
function place(geo: BufferGeometry, x: number, y: number, z: number, ry = 0, rz = 0) {
  return geo.rotateY(ry).rotateZ(rz).translate(x, y, z)
}
function merge(parts: BufferGeometry[]) {
  const out = mergeGeometries(parts)
  parts.forEach((p) => p.dispose())
  return out
}

function starShape(size: number) {
  const s = new Shape(), k = size * 0.2
  s.moveTo(0, size)
  s.quadraticCurveTo(k * 0.55, k * 1.6, k * 1.35, k * 1.35)
  s.quadraticCurveTo(k * 1.6, k * 0.55, size * 0.9, 0)
  s.quadraticCurveTo(k * 1.6, -k * 0.55, k * 1.35, -k * 1.35)
  s.quadraticCurveTo(k * 0.55, -k * 1.6, 0, -size)
  s.quadraticCurveTo(-k * 0.55, -k * 1.6, -k * 1.35, -k * 1.35)
  s.quadraticCurveTo(-k * 1.6, -k * 0.55, -size * 0.9, 0)
  s.quadraticCurveTo(-k * 1.6, k * 0.55, -k * 1.35, k * 1.35)
  s.quadraticCurveTo(-k * 0.55, k * 1.6, 0, size)
  return s
}
const starGeometry = (size: number, depth: number) =>
  new ExtrudeGeometry(starShape(size), { depth, bevelThickness: depth * 0.4, bevelSize: size * 0.05, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, -depth / 2)

function medal(x: number, z: number, turn: number) {
  return place(merge([
    flat(new CylinderGeometry(0.33, 0.33, 0.09, 28).rotateX(Math.PI / 2)),
    flat(new TorusGeometry(0.33, 0.055, 8, 28)),
    flat(starGeometry(0.21, 0.13)),
  ]), x, 0.36, z, turn)
}
const brilliant = (scale: number) =>
  flat(new LatheGeometry([new Vector2(0, -0.42), new Vector2(0.36, 0.08), new Vector2(0.36, 0.12), new Vector2(0.2, 0.27), new Vector2(0, 0.27)], 8), true).scale(scale, scale, scale)
const octa = (r: number) => flat(new OctahedronGeometry(r), true).scale(0.8, 1.45, 0.8)
const prism = (top: number, bottom: number, h: number) => flat(new CylinderGeometry(top, bottom, h, 6), true)
const crystal = (r: number, h: number) => merge([
  prism(r, r * 0.86, h).translate(0, h / 2, 0),
  flat(new ConeGeometry(r, r * 1.7, 6, 1), true).translate(0, h + r * 0.85, 0),
])
const ball = (r: number) => flat(new SphereGeometry(r, 22, 14))

/** Adorno de cada liga, apoyado en y = 0. */
function ornament(i: number): BufferGeometry[] {
  switch (i) {
    case 0: return [medal(0, 0, 0.2)]
    case 1: return [medal(-0.2, 0.1, 0.25), medal(0.18, -0.18, 0.25)]
    case 2: return [medal(-0.28, 0.22, 0.3), medal(0, 0, 0.3), medal(0.28, -0.22, 0.3)]
    case 3: return [place(brilliant(1.1), 0, 0.46, 0), place(brilliant(0.55), 0.42, 0.22, 0.2, 0.4, 0.3)]
    case 4: return [place(octa(0.32), 0, 0.44, 0), place(octa(0.2), 0.32, 0.27, 0.16, 0.5, -0.25), place(octa(0.17), -0.3, 0.23, 0.18, 0.2, 0.3)]
    case 5: return [place(prism(0.2, 0.27, 0.14), 0, 0.72, 0), place(prism(0.27, 0.27, 0.66), 0, 0.32, 0), place(prism(0.12, 0.17, 0.42), 0.38, 0.2, 0.14, 0.4, -0.12)]
    case 6: return [place(crystal(0.16, 0.5), 0, -0.02, 0), place(crystal(0.12, 0.36), 0.14, -0.02, 0.05, 0.3, -0.5), place(crystal(0.12, 0.38), -0.14, -0.02, 0.05, 0.8, 0.5), place(crystal(0.1, 0.24), 0.04, -0.02, 0.2, 0.2, -0.15)]
    case 7: return [place(ball(0.32), 0, 0.3, 0), place(ball(0.18), 0.42, 0.16, 0.2), place(ball(0.13), -0.3, 0.11, 0.34)]
    case 8: return [place(brilliant(1.45), 0, 0.6, 0, 0, 0.16)]
    default: return [place(flat(starGeometry(0.52, 0.14)), 0, 0.56, 0, 0.2)]
  }
}

/** Grieta: tiras finas ordenadas desde el punto de impacto, sobre la cara frontal y la superior. */
function crackGeometry() {
  const front = [
    [[0.02, 0.25], [-0.08, 0.12], [0.05, 0.03], [-0.06, -0.09], [0.03, -0.25]],
    [[0.05, 0.03], [0.24, -0.03], [0.34, -0.13], [0.5, -0.12]],
    [[-0.08, 0.12], [-0.27, 0.07], [-0.36, -0.06], [-0.55, -0.1]],
    [[-0.36, -0.06], [-0.33, -0.19]],
  ]
  const top = [
    [[0.02, 0], [-0.07, 0.2], [0.1, 0.38], [0.02, 0.6], [0.14, 0.85]],
    [[-0.07, 0.2], [-0.3, 0.33], [-0.42, 0.55]],
    [[0.1, 0.38], [0.34, 0.45], [0.5, 0.7]],
  ]
  const out: number[] = []
  const ribbon = (line: number[][], toLocal: (x: number, y: number) => [number, number, number]) => {
    for (let i = 0; i < line.length - 1; i++) {
      const [x0, y0] = line[i]! as [number, number], [x1, y1] = line[i + 1]! as [number, number]
      const len = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / len, ny = (x1 - x0) / len
      const w0 = 0.036 * (1 - i / line.length), w1 = 0.036 * (1 - (i + 1) / line.length)
      const a = toLocal(x0 + nx * w0, y0 + ny * w0), b = toLocal(x0 - nx * w0, y0 - ny * w0)
      const c = toLocal(x1 + nx * w1, y1 + ny * w1), d = toLocal(x1 - nx * w1, y1 - ny * w1)
      out.push(...a, ...b, ...c, ...b, ...d, ...c)
    }
  }
  front.forEach((line, i) => {
    if (top[i]) ribbon(top[i], (x, y) => [x, STEP_H / 2 + 0.012, STEP_D / 2 - y])
    ribbon(line, (x, y) => [x, y, STEP_D / 2 + 0.012])
  })
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(new Float32Array(out), 3))
  return geo
}

/** Los dos trazos del logo, calcados de assets/icons/Logo Sin fondo.png (coordenadas de imagen). */
function logoShapes() {
  const path = new ShapePath()
  const x = (v: number) => (v - 985) / 330, y = (v: number) => (985 - v) / 330
  const M = (a: number, b: number) => path.moveTo(x(a), y(b))
  const L = (...n: number[]) => { for (let i = 0; i < n.length; i += 2) path.lineTo(x(n[i]!), y(n[i + 1]!)) }
  const Q = (a: number, b: number, c: number, d: number) => path.quadraticCurveTo(x(a), y(b), x(c), y(d))
  M(740, 499); L(972, 499); Q(1000, 500, 992, 524); L(886, 812); Q(880, 832, 862, 845); L(645, 993)
  Q(624, 1008, 650, 1014); L(725, 1036, 726, 1095); Q(705, 1114, 727, 1132); Q(716, 1165, 711, 1213)
  Q(738, 1226, 762, 1213); Q(757, 1165, 745, 1132); Q(766, 1114, 744, 1095); L(745, 1044, 836, 1085, 846, 1103, 789, 1076, 792, 1130)
  Q(840, 1165, 870, 1202); Q(880, 1215, 868, 1227); L(545, 1522); Q(492, 1571, 440, 1571); L(420, 1571); Q(398, 1568, 403, 1545)
  Q(500, 1080, 620, 592); Q(645, 502, 740, 499)
  M(738, 993); L(925, 875, 1330, 528); Q(1410, 455, 1481, 406); Q(1460, 465, 1410, 548); Q(1480, 508, 1523, 462)
  Q(1495, 645, 1370, 770); L(1109, 1019, 1558, 1545); Q(1575, 1570, 1550, 1571); L(1270, 1571); Q(1195, 1571, 1145, 1515)
  L(908, 1229); Q(892, 1205, 925, 1175); L(1035, 1097, 1032, 1037, 902, 1124); Q(889, 1132, 872, 1124); L(848, 1108, 838, 1086, 876, 1106)
  Q(889, 1115, 904, 1106); L(1117, 962, 1115, 953, 945, 894, 934, 895, 738, 993)
  return path.subPaths.map((sub) => new Shape(sub.getPoints(8)))
}

/** Reasigna las UV para leer un degradado: columna fija y altura (o ancho) como posición. */
function gradientUv(geo: BufferGeometry, column: number, from: number, to: number, axis: 'x' | 'y' = 'y') {
  const pos = geo.getAttribute('position'), uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (column + 0.5) / 4
    uv[i * 2 + 1] = 0.01 + 0.98 * clamp01(((axis === 'y' ? pos.getY(i) : pos.getX(i)) - from) / (to - from))
  }
  geo.setAttribute('uv', new BufferAttribute(uv, 2))
  return geo
}
function vertexColor(geo: BufferGeometry, color: string) {
  const c = new Color(color), n = geo.getAttribute('position').count, data = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.toArray(data, i * 3)
  geo.setAttribute('color', new BufferAttribute(data, 3))
  return geo
}
const profile = (points: [number, number][]) => points.map(([x, y]) => new Vector2(x, y))

/* --------------------------------------------------------------- texturas */

/** Columnas: 0 estudio, 1 llama, 2 logo completo, 3 blanco. */
function gradientTexture() {
  const stops = [
    [C.violet, C.cobalt, C.cyan], [C.ember, C.flame, C.star],
    [C.cyan, C.cobalt, C.violet, C.ember, C.flame, C.star], ['#ffffff', '#ffffff'],
  ].map((list) => list.map((hex) => new Color(hex).convertLinearToSRGB()))
  const rows = 64, data = new Uint8Array(rows * 4 * 4), c = new Color()
  for (let y = 0; y < rows; y++) for (let x = 0; x < 4; x++) {
    const list = stops[x]!, t = (y / (rows - 1)) * (list.length - 1), k = Math.min(Math.floor(t), list.length - 2)
    c.lerpColors(list[k]!, list[k + 1]!, t - k)
    data.set([c.r * 255, c.g * 255, c.b * 255, 255], (y * 4 + x) * 4)
  }
  const tex = new DataTexture(data, 4, rows)
  tex.colorSpace = SRGBColorSpace
  tex.magFilter = tex.minFilter = LinearFilter
  tex.needsUpdate = true
  return tex
}

/** Entorno para los reflejos: el mismo atardecer con tres paneles de luz. three lo filtra solo. */
function environmentTexture() {
  const w = 64, h = 32, data = new Uint16Array(w * h * 4)
  const low = new Color('#5a3fc0'), horizon = new Color('#ffb27c'), high = new Color('#4a78ff'), panel = new Color('#fff2dc'), c = new Color()
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = (y + 0.5) / h, u = (x + 0.5) / w
    if (v < 0.5) c.lerpColors(low, horizon, smooth(v * 2))
    else c.lerpColors(horizon, high, smooth(clamp01((v - 0.5) * 2.6)))
    let boost = 1
    if (v > 0.58 && v < 0.82 && ((u > 0.1 && u < 0.2) || (u > 0.3 && u < 0.34) || (u > 0.62 && u < 0.72))) { boost = 5; c.lerp(panel, 0.8) }
    data.set([c.r * boost, c.g * boost, c.b * boost, 1].map((n) => DataUtils.toHalfFloat(n)), (y * w + x) * 4)
  }
  const tex = new DataTexture(data, w, h)
  tex.type = HalfFloatType
  tex.mapping = EquirectangularReflectionMapping
  tex.wrapS = RepeatWrapping
  tex.magFilter = tex.minFilter = LinearFilter
  tex.needsUpdate = true
  return tex
}

const CELL_W = 256, CELL_H = 314
type Mark = 'sealed' | 'right' | 'wrong' | 'answer' | 'other'

function drawCard(g: CanvasRenderingContext2D, col: number, row: number, letter: string, text: string, mark: Mark) {
  const x = col * CELL_W, y = row * CELL_H, cx = x + CELL_W / 2
  const fill = mark === 'right' ? C.good : mark === 'wrong' ? C.bad : mark === 'sealed' ? C.indigo : C.indigoUp
  const ink = mark === 'right' || mark === 'wrong' ? C.indigo : C.text
  g.save()
  g.beginPath(); g.rect(x, y, CELL_W, CELL_H); g.clip()
  g.fillStyle = fill
  g.fillRect(x, y, CELL_W, CELL_H)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const font = (px: number, weight = 800) => { g.font = `${weight} ${px}px "Onest Variable", system-ui, sans-serif` }

  if (mark === 'sealed') {
    // Letra en un paralelogramo, como el botón principal de la app.
    const w = 104, h = 76, s = 22, top = y + 34
    const grad = g.createLinearGradient(cx - w / 2, top, cx + w / 2, top + h)
    grad.addColorStop(0, C.cobalt); grad.addColorStop(1, C.violet)
    g.fillStyle = grad
    g.beginPath(); g.moveTo(cx - w / 2 + s / 2, top); g.lineTo(cx + w / 2 + s / 2, top); g.lineTo(cx + w / 2 - s / 2, top + h); g.lineTo(cx - w / 2 - s / 2, top + h); g.closePath(); g.fill()
    g.fillStyle = '#fff'; font(60); g.fillText(letter, cx, top + h / 2 + 4)
  } else {
    const top = y + 72
    g.strokeStyle = mark === 'answer' ? C.good : mark === 'other' ? C.muted : ink
    g.lineWidth = 18; g.lineCap = g.lineJoin = 'round'
    g.beginPath()
    if (mark === 'right' || mark === 'answer') { g.moveTo(cx - 40, top + 2); g.lineTo(cx - 12, top + 30); g.lineTo(cx + 42, top - 30) }
    else if (mark === 'wrong') { g.moveTo(cx - 30, top - 30); g.lineTo(cx + 30, top + 30); g.moveTo(cx + 30, top - 30); g.lineTo(cx - 30, top + 30) }
    else { g.moveTo(cx - 24, top); g.lineTo(cx + 24, top) }
    g.stroke()
  }

  let px = 76
  font(px)
  const width = g.measureText(text).width
  if (width > CELL_W - 44) px = Math.floor((px * (CELL_W - 44)) / width)
  font(px)
  g.fillStyle = mark === 'other' ? C.muted : ink
  g.fillText(text, cx, y + 178)

  if (mark === 'sealed') {
    // Candado: la respuesta la guarda el servidor.
    const ly = y + 262
    g.strokeStyle = g.fillStyle = C.star
    g.lineWidth = 7
    g.beginPath(); g.arc(cx, ly - 12, 13, Math.PI, 0); g.stroke()
    g.beginPath(); g.roundRect(cx - 22, ly - 10, 44, 33, 7); g.fill()
    g.fillStyle = C.indigo
    g.beginPath(); g.arc(cx, ly + 6, 5, 0, Math.PI * 2); g.fill()
  } else {
    font(40, 700)
    g.fillText(letter, cx, y + 262)
  }
  g.restore()
}

/* ----------------------------------------------------------------- escena */

type Phase = 'ask' | 'flip' | 'good' | 'bad' | 'jump' | 'win' | 'back'
/** Encuadre: objetivo en cilíndricas (ángulo, radio, y), azimut, elevación y media ventana que debe entrar. */
type Pose = [theta: number, radius: number, y: number, azimuth: number, elevation: number, halfW: number, halfH: number]

export const createKchimbosScene: SceneFactory = (env) => {
  const high = env.quality === 'high'
  const still = env.reducedMotion
  const random = mulberry32(2026)
  const scene = new Scene()
  const camera = new PerspectiveCamera(36, 1, 0.1, 260)
  const textures: Texture[] = []
  const keep = <T extends Texture>(t: T) => { textures.push(t); return t }

  const gradient = keep(gradientTexture())
  scene.background = new Color('#ffb98f')
  scene.environment = keep(environmentTexture())
  scene.environmentIntensity = 0.8
  scene.fog = new Fog(new Color('#ffc5a0').multiplyScalar(1.25), 22, 74)

  scene.add(new HemisphereLight('#dbe4ff', '#d99ae0', 1.4))
  const sun = new DirectionalLight('#fff0da', 2.2)
  sun.position.set(-3, 15, 21)
  sun.target.position.set(4.5, 3, 6)
  if (high) {
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 8, bottom: -7, near: 4, far: 36 })
    sun.shadow.bias = -0.0006
    sun.shadow.normalBias = 0.03
  }
  scene.add(sun, sun.target)

  /* Cielo, sol y mar de nubes */
  const skyGeo = new SphereGeometry(110, 24, 72)
  {
    const pos = skyGeo.getAttribute('position'), data = new Float32Array(pos.count * 3), c = new Color()
    const stops: [number, Color][] = [
      [-1, new Color('#f7a99a')], [-0.12, new Color('#ffb9a0')], [-0.03, new Color('#ffc590')], [0.03, new Color('#ffbfa0')], [0.1, new Color('#dcaaf0')],
      [0.18, new Color('#88a0ff')], [0.3, new Color('#4d77ff')], [1, new Color('#3460f2')]]
    for (let i = 0; i < pos.count; i++) {
      const h = pos.getY(i) / 110
      let k = 0
      while (k < stops.length - 2 && h > stops[k + 1]![0]) k++
      const [h0, c0] = stops[k]!, [h1, c1] = stops[k + 1]!
      c.lerpColors(c0, c1, clamp01((h - h0) / (h1 - h0))).multiplyScalar(1.3).toArray(data, i * 3)
    }
    skyGeo.setAttribute('color', new BufferAttribute(data, 3))
  }
  const sky = new Mesh(skyGeo, new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false }))
  sky.renderOrder = -2
  const sunDisc = new Mesh(new SphereGeometry(6, 24, 16), new MeshBasicMaterial({ color: '#ffe9b0', fog: false }))
  sunDisc.position.set(-34, 5, -78)
  scene.add(sky, sunDisc)

  const dummy = new Object3D()
  const cloudCount = high ? 150 : 70
  const clouds = new InstancedMesh(new IcosahedronGeometry(1, 3), new MeshLambertMaterial({ color: '#ffeae0' }), cloudCount)
  for (let i = 0; i < cloudCount; i++) {
    const ring = i / cloudCount, a = i * 2.39996, r = 3 + 44 * Math.sqrt(ring), s = 2.2 + random() * 1.8 + ring * 4.5
    // Una de cada tres es una bolita sobre las grandes, para que el borde se vea esponjoso.
    const puff = i % 3 === 0 ? 0.5 : 1
    dummy.position.set(Math.sin(a) * r + 2, -3.9 - s * 0.28 * puff + random() * 0.5, Math.cos(a) * r + 2)
    dummy.scale.set(s * 1.45 * puff, s * (puff < 1 ? 0.5 : 0.62), s * 1.2 * puff)
    dummy.rotation.set(0, random() * 3, 0)
    dummy.updateMatrix()
    clouds.setMatrixAt(i, dummy.matrix)
  }
  clouds.frustumCulled = false
  scene.add(clouds)

  /* Escalones */
  const steps = LEAGUES.map((league, i) => {
    const parts = [flat(slab(STEP_W, STEP_H, STEP_D, SHEAR, league.gem ? 0.1 : 0.12, league.gem ? 0.1 : 0.07, league.gem))]
    for (const p of ornament(i)) parts.push(flat(p).translate(-0.62, STEP_H / 2, -0.42))
    if (i === TOP) parts.forEach((p, k) => (k ? gradientUv(p, 1, -0.4, 1) : gradientUv(p, 2, -STEP_W / 2, STEP_W / 2, 'x')))
    const geo = merge(parts)
    const base = { color: league.color, metalness: league.metal, roughness: league.rough, flatShading: league.gem, emissive: league.glow, emissiveIntensity: 0 }
    const mat = high && i >= 7
      ? new MeshPhysicalMaterial({ ...base, clearcoat: 0.8, clearcoatRoughness: 0.15, iridescence: i === TOP ? 0 : 0.7, iridescenceIOR: 1.6 })
      : new MeshStandardMaterial(base)
    if (i === TOP) mat.map = mat.emissiveMap = gradient
    const mesh = new Mesh(geo, mat)
    mesh.castShadow = mesh.receiveShadow = high
    mesh.rotation.y = i * TURN
    scene.add(mesh)
    const full = new Color(league.color)
    return { mesh, mat, full, dim: full.clone().lerp(new Color('#7a74cc'), 0.16).multiplyScalar(0.9), lit: 0, target: 0, dy: 0, vy: 0 }
  })

  // Zócalo índigo y franja que marca lo ganado.
  const baseMesh = new InstancedMesh(slab(STEP_W * 0.86, 0.18, STEP_D * 0.86, SHEAR * 0.36, 0.05, 0.03, false), new MeshStandardMaterial({ color: '#3a3190', roughness: 0.5 }), LEAGUES.length)
  const barMesh = new InstancedMesh(slab(STEP_W * 0.8, 0.08, 0.05, 0.05, 0.03, 0.01, false), new MeshBasicMaterial(), LEAGUES.length)
  baseMesh.castShadow = high
  baseMesh.frustumCulled = barMesh.frustumCulled = false
  const barOff = new Color('#5b52b0'), barOn = new Color(C.star), tint = new Color()
  scene.add(baseMesh, barMesh)

  const crack = new Mesh(crackGeometry(), new MeshBasicMaterial({ color: '#170b2c', transparent: true, side: DoubleSide }))
  const crackVertices = crack.geometry.getAttribute('position').count
  crack.visible = false
  scene.add(crack)

  /* Meta: la K del logo con su estrella */
  const logo = new Group()
  const [leftShape, rightShape] = logoShapes()
  const extrude = { depth: 0.46, bevelThickness: 0.05, bevelSize: 0.03, bevelSegments: 2, curveSegments: 4 }
  const logoGeo = merge([
    gradientUv(new ExtrudeGeometry(leftShape, extrude), 0, -1.78, 1.47),
    gradientUv(new ExtrudeGeometry(rightShape, extrude), 1, -1.78, 1.75),
  ]).translate(0, 0, -0.23)
  const logoMat = new MeshStandardMaterial({ map: gradient, emissiveMap: gradient, emissive: '#ffffff', emissiveIntensity: 0.3, roughness: 0.32, metalness: 0.1 })
  const logoMesh = new Mesh(logoGeo, logoMat)
  logoMesh.castShadow = high
  const star = new Mesh(gradientUv(starGeometry(0.34, 0.16), 1, -0.9, 0.3), logoMat)
  star.position.set(1.66, 1.97, 0)
  logo.add(logoMesh, star)
  stepPoint(10.55, 0, 1.35, -0.2, logo.position)
  const logoY = logo.position.y
  scene.add(logo)

  /* Ficha */
  const pawn = new Group()
  const pawnBody = new Mesh(
    gradientUv(new LatheGeometry(profile([
      [0, 0], [0.3, 0], [0.33, 0.04], [0.33, 0.1], [0.27, 0.15], [0.2, 0.24], [0.155, 0.38], [0.15, 0.48], [0.2, 0.52], [0.2, 0.56],
      [0.16, 0.585], [0.25, 0.66], [0.295, 0.78], [0.285, 0.9], [0.22, 1.01], [0.11, 1.07], [0, 1.085],
    ]), high ? 32 : 20), 0, 0, 0.95),
    new MeshStandardMaterial({ map: gradient, emissiveMap: gradient, emissive: '#ffffff', emissiveIntensity: 0.18, roughness: 0.28 }))
  pawnBody.castShadow = high
  const eyeGeo = () => flat(new CapsuleGeometry(0.036, 0.06, 4, 10))
  const eyes = new Mesh(merge([eyeGeo().translate(-0.1, 0, 0.268), eyeGeo().translate(0.1, 0, 0.268)]), new MeshBasicMaterial({ color: C.indigo }))
  eyes.position.y = 0.81
  pawn.add(pawnBody, eyes)
  scene.add(pawn)

  const blobAlpha = { value: 0.4 }
  const blob = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { alpha: blobAlpha },
    vertexShader: 'varying vec2 p; void main(){ p = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 p; uniform float alpha; void main(){ gl_FragColor = vec4(.03, .02, .1, alpha * smoothstep(1., .25, length(p))); }',
  }))
  blob.renderOrder = 1
  scene.add(blob)

  /* Llama de la racha */
  const flameUniforms = {
    time: { value: 0 }, heat: { value: 0 },
    ember: { value: new Color(C.ember) }, mid: { value: new Color(C.flame) }, core: { value: new Color('#ffd95a') },
  }
  const flame = new Mesh(
    new LatheGeometry(profile([[0, 0], [0.12, 0.02], [0.23, 0.09], [0.29, 0.2], [0.285, 0.32], [0.235, 0.46], [0.165, 0.6], [0.095, 0.75], [0.04, 0.89], [0, 1]]), 24),
    new ShaderMaterial({
      uniforms: flameUniforms,
      vertexShader: `
        uniform float time, heat; varying vec3 n; varying vec3 v; varying float h;
        void main() {
          vec3 q = position; h = q.y; float k = h * h;
          q.x += (sin(time * 6.3 + h * 5.5) * .11 + sin(time * 10.7 - h * 8.) * .05) * k;
          q.z += cos(time * 5.1 + h * 6.) * .08 * k;
          q.xz *= 1. + .07 * sin(time * 8. - h * 9.) + .18 * heat * h * (1. - h);
          q.y *= 1. + .06 * sin(time * 7.);
          vec4 m = modelViewMatrix * vec4(q, 1.);
          n = normalMatrix * normal; v = -m.xyz; gl_Position = projectionMatrix * m;
        }`,
      fragmentShader: `
        uniform vec3 ember, mid, core; varying vec3 n; varying vec3 v; varying float h;
        void main() {
          float f = dot(normalize(n), normalize(v)) + .18 - h * .75;
          vec3 c = mix(ember, mid, smoothstep(.0, .22, f));
          c = mix(c, core, smoothstep(.5, .72, f));
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }))
  scene.add(flame)

  /* Birrete: espera sobre el último escalón y cae en la cabeza al llegar */
  const cap = new Mesh(merge([
    vertexColor(flat(new CylinderGeometry(0.27, 0.3, 0.2, 24)).translate(0, 0.02, 0), C.indigoUp),
    vertexColor(flat(new BoxGeometry(0.72, 0.05, 0.72)).rotateY(Math.PI / 4).translate(0, 0.14, 0), '#2d2670'),
    vertexColor(flat(new CylinderGeometry(0.05, 0.05, 0.04, 12)).translate(0, 0.185, 0), C.star),
    vertexColor(flat(new CylinderGeometry(0.014, 0.014, 0.5, 6)).rotateZ(Math.PI / 2).translate(0.25, 0.178, 0), C.star),
    vertexColor(flat(new CylinderGeometry(0.014, 0.014, 0.26, 6)).translate(0.5, 0.05, 0), C.star),
    vertexColor(flat(new SphereGeometry(0.045, 10, 8)).translate(0.5, -0.08, 0), C.star),
    vertexColor(flat(new CylinderGeometry(0.03, 0.075, 0.2, 10)).translate(0.5, -0.2, 0), C.flame),
  ]), new MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }))
  cap.castShadow = high
  scene.add(cap)

  /* Tarjetas */
  const canvas = document.createElement('canvas')
  canvas.width = CELL_W * 3
  canvas.height = CELL_H * 2
  const ctx = canvas.getContext('2d')!
  const cardTex = keep(new CanvasTexture(canvas))
  cardTex.colorSpace = SRGBColorSpace
  cardTex.anisotropy = 4
  const cardMat = new MeshBasicMaterial({ map: cardTex, fog: false })
  const cardsRoot = new Group()
  const cards = LETTERS.map((_, j) => {
    const geo = new ExtrudeGeometry(slantShape(CARD_W, CARD_H, 0.1, 0.13), { depth: 0.05, bevelThickness: 0.015, bevelSize: 0.015, bevelOffset: -0.015, bevelSegments: 1, curveSegments: 5 }).translate(0, 0, -0.025)
    const pos = geo.getAttribute('position'), uv = geo.getAttribute('uv')
    for (let i = 0; i < pos.count; i++) {
      const back = pos.getZ(i) < 0
      const u = MathUtils.clamp(0.5 + (pos.getX(i) / (CARD_W + 0.1)) * (back ? -1 : 1), 0.01, 0.99), v = MathUtils.clamp(0.5 + pos.getY(i) / CARD_H, 0.01, 0.99)
      uv.setXY(i, (j + u) / 3, (v + (back ? 0 : 1)) / 2)
    }
    const mesh = new Mesh(geo, cardMat)
    mesh.castShadow = high
    cardsRoot.add(mesh)
    return { mesh, show: 0, hover: 0 }
  })
  scene.add(cardsRoot)

  /* Confeti, chispas y esquirlas comparten una sola malla */
  const BITS = high ? 220 : 90
  const bits = new InstancedMesh(new PlaneGeometry(1, 0.55), new MeshBasicMaterial({ side: DoubleSide }), BITS)
  bits.instanceMatrix.setUsage(DynamicDrawUsage)
  bits.frustumCulled = false
  bits.visible = false
  const bit = { life: new Float32Array(BITS), size: new Float32Array(BITS), drag: new Float32Array(BITS), p: new Float32Array(BITS * 3), v: new Float32Array(BITS * 3), r: new Float32Array(BITS * 2), next: 0 }
  const colors = (...list: string[]) => list.map((c) => new Color(c))
  const party = colors(C.cobalt, C.violet, C.star, C.flame, C.ember, C.good, C.cyan), fire = colors(C.star, C.flame, C.ember), chips = colors(C.indigo, C.indigoUp, C.bad)
  scene.add(bits)
  function burst(at: Vector3, count: number, palette: Color[], speed: number, up: number, size: number, life: number, drag: number) {
    if (still) return
    for (let n = 0; n < count; n++) {
      const i = bit.next, k = i * 3
      bit.next = (i + 1) % BITS
      const a = random() * Math.PI * 2, s = speed * (0.3 + random() * 0.7)
      bit.life[i] = life * (0.6 + random() * 0.4)
      bit.size[i] = size * (0.6 + random() * 0.6)
      bit.drag[i] = drag
      at.toArray(bit.p, k)
      bit.v[k] = Math.cos(a) * s
      bit.v[k + 1] = up * (0.5 + random() * 0.6)
      bit.v[k + 2] = Math.sin(a) * s
      bit.r[i * 2] = random() * 6
      bit.r[i * 2 + 1] = random() * 6
      bits.setColorAt(i, palette[n % palette.length]!)
    }
    if (bits.instanceColor) bits.instanceColor.needsUpdate = true
    bits.visible = true
  }
  function updateBits(dt: number) {
    if (!bits.visible) return
    let alive = 0
    for (let i = 0; i < BITS; i++) {
      const life = (bit.life[i] = Math.max(0, bit.life[i]! - dt)), k = i * 3, fade = Math.exp(-bit.drag[i]! * dt)
      if (life > 0) alive++
      bit.v[k + 1] = bit.v[k + 1]! - 6 * dt
      for (let n = k; n < k + 3; n++) { bit.v[n] = bit.v[n]! * fade; bit.p[n] = bit.p[n]! + bit.v[n]! * dt }
      const sway = bit.r[i * 2]! + life * 5
      dummy.position.set(bit.p[k]! + Math.sin(sway) * 0.05, bit.p[k + 1]!, bit.p[k + 2]!)
      dummy.rotation.set(sway, bit.r[i * 2 + 1]! + life * 3, sway * 0.6)
      dummy.scale.setScalar(bit.size[i]! * Math.min(1, life * 3))
      dummy.updateMatrix()
      bits.setMatrixAt(i, dummy.matrix)
    }
    bits.instanceMatrix.needsUpdate = true
    bits.visible = alive > 0
  }

  /* ---------------------------------------------------------------- juego */

  let phase: Phase = 'ask'
  let clock = 0
  let level = 0
  let streak = 0
  let wins = 0
  let picked = 0
  let correct = 0
  let options: string[] = []
  let deck: number[] = []
  let asked = -1
  let message = ''
  let playing = false
  let answeredAt = 0
  let progress = 0
  let hovered = -1
  let popped = 0

  // Animación
  let pawnS = 0
  const squash = { x: 1, v: 0 }
  const at = new Vector3(), pawnPos = new Vector3(), flamePos = new Vector3(), goal = new Vector3(), look = new Vector3()
  const ray = new Raycaster(), ndc = new Vector2()
  let flameSize = 0.5, flameV = 0, flameSide = 0, capDrop = 0, cardYaw = 0, winW = 0, playW = 0, aspect = 1, small = 0
  let snap = true
  const damp = (from: number, to: number, speed: number, dt: number) => (still || snap ? to : MathUtils.damp(from, to, speed, dt))

  const emitAll = () => env.emit({ pregunta: message, liga: LEAGUES[level]!.name, racha: String(streak) })
  const say = (text: string) => { message = text; env.emit({ pregunta: text }) }
  const go = (next: Phase) => { phase = next; clock = 0 }

  function redraw() {
    options.forEach((text, j) => {
      drawCard(ctx, j, 0, LETTERS[j]!, text, 'sealed')
      // El reverso queda vacío hasta responder: el teléfono tampoco conoce la respuesta.
      if (phase === 'ask') {
        ctx.fillStyle = C.indigoUp
        ctx.fillRect(j * CELL_W, CELL_H, CELL_W, CELL_H)
      } else drawCard(ctx, j, 1, LETTERS[j]!, text, j === picked ? (j === correct ? 'right' : 'wrong') : j === correct ? 'answer' : 'other')
    })
    cardTex.needsUpdate = true
  }

  function ask() {
    if (!deck.length) {
      deck = shuffle(QUESTIONS.map((_, i) => i), random)
      if (deck[deck.length - 1] === asked) deck.reverse()
    }
    asked = deck.pop()!
    const [text, ...answers] = QUESTIONS[asked]!
    options = shuffle([...answers], random)
    correct = options.indexOf(answers[0])
    for (const card of cards) card.show = 0
    go('ask')
    redraw()
    say(`${text}  ${options.map((o, j) => `${LETTERS[j]}) ${o}`).join('  ')}`)
  }

  function answer(choice: number) {
    if (phase === 'win' && clock > 1.6) { restart(); return }
    if (phase !== 'ask' || (!still && clock < 0.25)) return
    picked = choice
    playing = true
    answeredAt = progress
    hovered = -1
    env.sound.play('tick')
    go('flip')
    redraw()
  }

  function resolve() {
    if (picked === correct) {
      streak++
      steps[level]!.target = 1
      squash.v += 5
      env.sound.play('good', { pitch: 1 + Math.min(streak - 1, 9) * 0.08 })
      env.emit({ racha: String(streak) })
      burst(stepPoint(level, PAWN_X, STEP_H / 2 + 0.2, PAWN_Z, at), high ? 22 : 10, fire, 2.4, 3.6, 0.09, 0.9, 1.4)
      go('good')
    } else {
      streak = 0
      env.sound.play('bad')
      env.emit({ racha: '0' })
      say(`${tr('No era esa. La respuesta es', 'Not that one. The answer is')} ${LETTERS[correct]}) ${options[correct]}.`)
      burst(stepPoint(level, 0, 0, STEP_D / 2 + 0.05, at), high ? 16 : 8, chips, 1.3, 1.6, 0.1, 0.8, 0.8)
      go('bad')
    }
  }

  function land() {
    level++
    pawnS = level
    squash.v -= 6
    steps[level]!.vy = still ? 0 : -2.2
    env.emit({ liga: LEAGUES[level]!.name })
    if (level < TOP) { ask(); return }
    steps[TOP]!.target = 1
    wins++
    popped = 0
    go('win')
    say(tr(`¡Llegaste a Elite Cachimbo${wins > 1 ? ' otra vez' : ''}! Toca A, B o C para empezar de nuevo.`, `You reached Elite Cachimbo${wins > 1 ? ' again' : ''}! Press A, B or C to start over.`))
  }

  function restart() {
    streak = 0
    level = 0
    answeredAt = progress
    for (const s of steps) s.target = 0
    env.sound.play('switch')
    emitAll()
    go('back')
  }

  function updateGame(dt: number) {
    clock += dt
    if (phase === 'flip' && (still || clock >= 0.5)) resolve()
    else if (phase === 'good' && clock >= (still ? 1.1 : 0.62)) {
      if (still) land()
      else go('jump')
    } else if (phase === 'bad' && clock >= 1.9) ask()
    else if (phase === 'jump') {
      const t = clamp01((clock - 0.14) / 0.62)
      pawnS = level + smooth(t)
      if (t >= 1) land()
    } else if (phase === 'back') {
      const t = still ? 1 : clamp01(clock / 1.5)
      pawnS = TOP * (1 - smooth(t))
      if (t >= 1) { squash.v -= 6; ask() }
    } else if (phase === 'win' && popped < 3 && (still || clock >= 0.35 + popped * 0.45)) {
      if (!still || popped === 0) env.sound.play('good', { pitch: 1.5 + popped * 0.25 })
      stepPoint(TOP, popped === 1 ? 1.5 : popped === 2 ? -1.3 : 0.2, 1.6, 0.9, at)
      burst(at, Math.floor(BITS / 3), party, 5, 7, 0.2, 3.2, 1)
      popped++
    }
  }

  /* ------------------------------------------------------------ animación */

  const pose: Pose = [0, 0, 0, 0, 0, 1, 1]
  const wanted: Pose = [0, 0, 0, 0, 0, 1, 1]
  /** Mezcla tres encuadres: recorrido libre por el scroll, escalón actual y celebración. */
  function cameraPose(p: number) {
    const tall = clamp01((1.3 - aspect) / 0.6)
    const k0 = (1 - p) * (1 - 2 * p), k1 = 4 * p * (1 - p), k2 = p * (2 * p - 1)
    const away = MathUtils.smoothstep(Math.abs(p - answeredAt), 0.25, 0.7)
    // En ventanas chicas se empieza cerca del escalón para que las tarjetas se puedan tocar.
    const near = 0.8 * small * (1 - MathUtils.smoothstep(p, 0.05, 0.4))
    const w = Math.max(near, playW * (1 - 0.03 * away)), won = winW, open = 1 + 0.3 * away
    const set = (i: number, start: number, middle: number, finish: number, play: number, win: number) => {
      const free = start * k0 + middle * k1 + finish * k2
      wanted[i] = MathUtils.lerp(MathUtils.lerp(free, play, w), win, won)
    }
    const th = pawnS * TURN, end = TOP * TURN, by = (wide: number, narrow: number) => MathUtils.lerp(wide, narrow, tall)
    set(0, by(0.37, 0.27), 0.95, end + 0.11, th + 0.02, end + 0.13)
    set(1, RADIUS - 0.5, RADIUS - 0.5, RADIUS, RADIUS + 0.6, RADIUS)
    set(2, by(2.8, 2.75), 4.4, 8.1, pawnS * RISE + 0.1, 8)
    set(3, by(-0.28, -0.5), 0.72, end - 0.12, th - 0.2, end - 0.15)
    set(4, 0.1, 0.2, 0.06, 0.17, 0.08)
    set(5, by(5.2, 3.4), 4.2, 3.9, 2.15 * open, 3.8)
    set(6, by(6.05, 6.6), 3.4, 3.1, 2.45 * open, 3)
  }

  function updateCamera(p: number, view: { x: number; y: number }, dt: number) {
    playW = damp(playW, playing ? 1 : 0, 2.4, dt)
    winW = damp(winW, phase === 'win' || (phase === 'jump' && level === TOP - 1) ? 1 : 0, 2.6, dt)
    cameraPose(p)
    for (let i = 0; i < pose.length; i++) pose[i] = damp(pose[i]!, wanted[i]!, 5, dt)
    const [theta, radius, y, azimuth, elevation, halfW, halfH] = pose
    const t = Math.tan((camera.fov * Math.PI) / 360)
    const distance = Math.max(halfH / t, halfW / (t * aspect))
    const a = azimuth + view.x * 0.07, e = elevation + view.y * 0.04
    look.set(Math.sin(theta) * radius, y, Math.cos(theta) * radius)
    camera.position.set(look.x + Math.sin(a) * Math.cos(e) * distance, look.y + Math.sin(e) * distance, look.z + Math.cos(a) * Math.cos(e) * distance)
    camera.lookAt(look)
    sky.position.copy(camera.position)
  }

  function updateActors(time: number, dt: number) {
    // Escalones: encendido, resorte vertical y temblor.
    const shaking = phase === 'bad' && !still ? Math.max(0, 1 - clock / 0.55) : 0
    dummy.scale.setScalar(1)
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i]!
      s.lit = damp(s.lit, s.target, 6, dt)
      if (!still) { s.vy += (-s.dy * 130 - s.vy * 11) * dt; s.dy += s.vy * dt }
      const shake = i === level && shaking ? Math.sin(clock * 70) * 0.06 * shaking : 0
      stepPoint(i, shake, s.dy, 0, s.mesh.position)
      s.mat.color.lerpColors(s.dim, s.full, s.lit)
      s.mat.emissiveIntensity = s.lit * 0.4
      dummy.rotation.set(0, i * TURN, 0)
      stepPoint(i, shake - 0.03, s.dy - 0.345, 0, dummy.position)
      dummy.updateMatrix()
      baseMesh.setMatrixAt(i, dummy.matrix)
      stepPoint(i, shake - 0.03, s.dy - 0.345, STEP_D * 0.43 + 0.01, dummy.position)
      dummy.updateMatrix()
      barMesh.setMatrixAt(i, dummy.matrix)
      barMesh.setColorAt(i, tint.lerpColors(barOff, barOn, s.lit))
    }
    baseMesh.instanceMatrix.needsUpdate = barMesh.instanceMatrix.needsUpdate = true
    if (barMesh.instanceColor) barMesh.instanceColor.needsUpdate = true

    crack.visible = phase === 'bad'
    if (crack.visible) {
      crack.position.copy(steps[level]!.mesh.position)
      crack.rotation.y = level * TURN
      crack.geometry.setDrawRange(0, still ? crackVertices : Math.floor((crackVertices * clamp01(clock / 0.28)) / 6) * 6)
      crack.material.opacity = still ? 1 : 1 - smooth(clamp01((clock - 1.3) / 0.55))
    }

    // Ficha: arco en el salto y resorte para estirar y aplastar.
    let hop = 0, out = 0
    if (phase === 'jump') { const t = clamp01((clock - 0.14) / 0.62); hop = 4.4 * t * (1 - t) }
    if (phase === 'back' && !still) { const t = clamp01(clock / 1.5); hop = 5 * t * (1 - t); out = 9 * t * (1 - t) }
    if (!still) {
      const rest = phase === 'jump' ? (clock < 0.14 ? 0.72 : 1.14) : 1
      squash.v += ((rest - squash.x) * 260 - squash.v * 15) * dt
      squash.x = MathUtils.clamp(squash.x + squash.v * dt, 0.6, 1.4)
    }
    stepPoint(pawnS, PAWN_X, STEP_H / 2 + hop + (hop ? 0 : steps[Math.round(pawnS)]!.dy), PAWN_Z + out, pawnPos)
    pawn.position.copy(pawnPos)
    pawn.scale.set(1 / Math.sqrt(squash.x), squash.x, 1 / Math.sqrt(squash.x))
    pawn.rotation.y = pose[3] * 0.75 + pawnS * TURN * 0.25
    pawn.rotation.z = phase === 'bad' && !still ? Math.sin(clock * 22) * 0.12 * Math.max(0, 1 - clock / 0.7) : 0
    const blink = still ? 1 : 1 - Math.max(0, 1 - Math.abs(((time * 0.29) % 1) - 0.5) * 60)
    eyes.scale.y = phase === 'bad' ? 0.35 : Math.max(0.1, blink)
    blob.position.copy(pawnPos)
    blob.position.y -= hop - 0.012
    blob.visible = phase !== 'back'
    blob.scale.setScalar(0.95 + hop * 0.3)
    blobAlpha.value = 0.42 / (1 + hop * 2)

    // Llama: crece con la racha y sigue a la ficha con un poco de retraso.
    const size = 0.5 + Math.min(streak, 9) * 0.085
    if (still || snap) flameSize = size
    else { flameV += ((size - flameSize) * 120 - flameV * 11) * dt; flameSize = Math.max(0.2, flameSize + flameV * dt) }
    flameSide = damp(flameSide, phase === 'win' || (phase === 'jump' && level === TOP - 1) ? 1 : 0, 6, dt)
    goal.copy(pawnPos)
    goal.y += 1.2 * squash.x + (still ? 0 : Math.sin(time * 1.4) * 0.015) - flameSide * 0.5
    goal.x -= Math.cos(pose[3]) * 0.78 * flameSide
    goal.z += Math.sin(pose[3]) * 0.78 * flameSide
    flamePos.set(damp(flamePos.x, goal.x, 13, dt), damp(flamePos.y, goal.y, 13, dt), damp(flamePos.z, goal.z, 13, dt))
    flame.position.copy(flamePos)
    flame.scale.setScalar(flameSize)
    flameUniforms.time.value = still ? 0.4 : time
    flameUniforms.heat.value = streak / 9

    // Birrete.
    capDrop = damp(capDrop, phase === 'win' ? 1 : 0, phase === 'win' ? 7 : 4, dt)
    stepPoint(TOP, PAWN_X, 2.35 + (still ? 0 : Math.sin(time * 1) * 0.025), PAWN_Z, goal)
    look.copy(pawnPos)
    look.y += 1.03 * squash.x
    cap.position.lerpVectors(goal, look, capDrop)
    cap.rotation.set(0.1 * capDrop, pawn.rotation.y + 0.35 + (still ? 0 : (1 - capDrop) * Math.sin(time * 0.5) * 0.15), capDrop * -0.08)
    cap.scale.setScalar(1.25 - capDrop * 0.12)

    // La K mira siempre hacia quien visita.
    logo.rotation.y = pose[3] * 0.92 + 0.02 + (still ? 0 : Math.sin(time * 0.4) * 0.02)
    logo.position.y = logoY + (still ? 0 : Math.sin(time * 0.6) * 0.025)
    star.rotation.y = still ? 0 : time * 0.9
    star.scale.setScalar(1 + 0.25 * winW)
    if (!still) clouds.rotation.y = Math.sin(time * 0.02) * 0.12
  }

  function updateCards(dt: number) {
    const visible = phase === 'ask' || phase === 'flip' || phase === 'good' || phase === 'bad'
    stepPoint(level, 0.02, -1.22, STEP_D / 2 + 0.75, cardsRoot.position)
    cardYaw = damp(cardYaw, pose[3], 8, dt)
    cardsRoot.rotation.set(-0.06, cardYaw, 0, 'YXZ')
    let any = false
    for (let j = 0; j < cards.length; j++) {
      const card = cards[j]!, order = clock - j * 0.07
      const leaving = !visible || (phase === 'bad' && clock > 1.55 + j * 0.05)
      if (still) card.show = visible ? 1 : 0
      else if (leaving) card.show = MathUtils.damp(card.show, 0, 14, dt)
      else if (order > 0.05 || phase !== 'ask') card.show = MathUtils.damp(card.show, 1, 9, dt)
      card.hover = damp(card.hover, hovered === j ? 1 : 0, 14, dt)
      const turn = phase === 'ask' ? 0 : phase === 'flip' && !still ? smooth(clamp01(order / 0.36)) : 1
      const chosen = phase !== 'ask' && j === picked ? 1 : 0
      const m = card.mesh
      m.visible = card.show > 0.02
      any ||= m.visible
      m.position.set(
        (j - 1) * 1.2,
        (card.show - 1) * 1.1 - Math.abs(j - 1) * 0.04 + card.hover * 0.08,
        Math.sin(turn * Math.PI) * 0.5 + card.hover * 0.12 + chosen * 0.12)
      m.rotation.set(0, Math.PI * turn - (j - 1) * 0.1, -(j - 1) * 0.035)
      m.scale.setScalar(Math.max(0.02, card.show) * (1 + card.hover * 0.05 + chosen * 0.05))
    }
    cardsRoot.visible = any
  }

  function pick(x: number, y: number) {
    if (phase !== 'ask' || !cardsRoot.visible) return -1
    ray.setFromCamera(ndc.set(x, y), camera)
    const hit = ray.intersectObjects(cardsRoot.children, false)[0]
    return hit ? cardsRoot.children.indexOf(hit.object) : -1
  }

  ask()
  // Si la tipografía de la web llega tarde, se vuelven a dibujar las tarjetas.
  let disposed = false
  document.fonts?.load('800 60px "Onest Variable"').then(() => { if (!disposed) redraw() }, () => {})

  return {
    scene, camera,
    resize(width, height) {
      aspect = width / Math.max(1, height)
      small = clamp01((480 - Math.min(height, width * 1.2)) / 120)
      camera.aspect = aspect
      camera.updateProjectionMatrix()
      snap = true
    },
    update({ time, dt, progress: p, view }) {
      progress = p
      updateGame(dt)
      updateCamera(p, view, dt)
      updateActors(time, dt)
      updateCards(dt)
      updateBits(dt)
      snap = false
    },
    pointer({ type, x, y }) {
      if (type === 'leave' || type === 'up') { hovered = -1; return false }
      const j = pick(x, y)
      if (type === 'move') { hovered = j; return j >= 0 }
      if (j < 0) return false
      answer(j)
      return true
    },
    action(id) {
      const j = ['a', 'b', 'c'].indexOf(id)
      if (j >= 0) answer(j)
    },
    enter() { snap = true; emitAll() },
    leave() { hovered = -1 },
    dispose() {
      disposed = true
      const materials = new Set<Material>()
      scene.traverse((o) => {
        if (!(o instanceof Mesh)) return
        o.geometry.dispose()
        materials.add(o.material as Material)
        if (o instanceof InstancedMesh) o.dispose()
      })
      materials.forEach((m) => m.dispose())
      textures.forEach((t) => t.dispose())
      sun.dispose()
    },
  }
}
