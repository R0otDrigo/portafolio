import { t as tr } from '../data/lang'
import {
  BoxGeometry, type BufferGeometry, CapsuleGeometry, Color, ConeGeometry, DirectionalLight, DoubleSide, ExtrudeGeometry, Group,
  HemisphereLight, InstancedMesh, type Material, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, Path,
  PerspectiveCamera, Plane, PlaneGeometry, Raycaster, Scene, Shape, Vector2, Vector3,
} from 'three'
import type { Lane } from '../audio/types'
import type { SceneFactory } from './types'

/*
 * El puente: dos canciones, cuatro cintas cada una. El tiempo corre en X (en compases) y cada carril tiene su Z.
 * En su relevo, la cinta de A se hunde en el tablero y la de B sale por el mismo carril.
 */

const { clamp, damp, lerp, smoothstep } = MathUtils

const PAPER = '#f7f1e3', INK = '#131210', YELLOW = '#ffe12b', ORANGE = '#ff9a3c'
const GREEN = '#41e07f', SKY = '#45d3ee', CORAL = '#ff7565', RED = '#e3122d'

const BARS = 16
const BRIDGE_IN = 4
const BRIDGE_OUT = 12
const BPM_A = 96
const BPM_B = 104
const PLANS = 600

/** De atrás hacia adelante: las cintas altas al fondo para que no tapen a las bajas. */
const LANES: Lane[] = ['voice', 'melody', 'drums', 'bass']
const LANE_GAP = 1.2
const laneZ = (lane: number) => (lane - 1.5) * LANE_GAP
/** Altura de las cintas sobre el tablero y cuánto bajan al hundirse. */
const LIFT = 0.42
const DIVE = 1.5

const COLORS: Record<'A' | 'B', string[]> = {
  A: [ORANGE, CORAL, ORANGE, CORAL],
  B: [SKY, GREEN, SKY, GREEN],
}

/** Carga un poco los colores para compensar la luz blanca. */
const vivid = (hex: string, power = 1.06) => {
  const c = new Color(hex)
  return c.setRGB(c.r ** power, c.g ** power, c.b ** power)
}

const bpmAt = (bar: number) => lerp(BPM_A, BPM_B, smoothstep(bar, BRIDGE_IN, BRIDGE_OUT))

/** Ancho de un compás en el mundo. El cambio real es de 8 %; se exagera (al cubo) para que se note. */
const barWidth = (bar: number) => 2 * (BPM_A / bpmAt(bar)) ** 3
const STEPS = 16
const xTable = (() => {
  const table = [0]
  for (let i = 0; i < BARS * STEPS; i++) table.push(table[i] + barWidth((i + 0.5) / STEPS) / STEPS)
  const mid = table[(BARS / 2) * STEPS]
  return table.map((x) => x - mid)
})()
const xOf = (bar: number) => {
  const f = clamp(bar, 0, BARS) * STEPS
  const i = Math.min(Math.floor(f), BARS * STEPS - 1)
  return lerp(xTable[i], xTable[i + 1], f - i)
}
const barOf = (x: number) => {
  let lo = 0, hi = BARS
  for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (xOf(m) < x) lo = m; else hi = m }
  return lo
}

const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/** Ruido suave de una dimensión, con semilla. */
const noise = (seed: number) => {
  const r = random(seed)
  const v = Array.from({ length: 64 }, r)
  return (x: number) => { const i = Math.floor(x), f = x - i; return lerp(v[i & 63], v[(i + 1) & 63], f * f * (3 - 2 * f)) }
}

/** Relevos (en compases) por carril. El plan 1 es el de siempre: batería, melodía, bajo, voz. */
const planRelays = (n: number): number[] => {
  if (n === 1) return [11, 7, 5, 9]
  const r = random(n * 7919)
  const slots = [5, 7, 9, 11].map((s) => clamp(s + (Math.floor(r() * 3) - 1) * 0.5, 5, 11))
  for (let i = 3; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]] }
  return slots
}
const planOrder = (relays: number[]) => [0, 1, 2, 3].sort((a, b) => relays[a] - relays[b]).join('')

interface Note { deck: 0 | 1; lane: number; bar: number; x: number; width: number; height: number; swing: number }

/** Las notas de una canción en un carril. Cada instrumento tiene su propia silueta. */
const compose = (deck: 0 | 1, lane: number): Note[] => {
  const notes: Note[] = []
  const r = random(41 + deck * 100 + lane * 13)
  const n = noise(7 + deck * 31 + lane)
  const from = deck === 0 ? 0 : 3.5
  const to = deck === 0 ? 12.5 : BARS
  const add = (start: number, length: number, height: number, fill = 0.8) => {
    const bar = start + length / 2
    if (start < from || start + length > to + 0.001) return
    notes.push({ deck, lane, bar, x: xOf(bar), width: (xOf(start + length) - xOf(start)) * fill, height, swing: r() * 6.28 })
  }
  for (let bar = 0; bar < BARS; bar++) {
    if (LANES[lane] === 'drums') {
      // Golpes: bombo alto, caja media, platillos cortos.
      const pattern = deck === 0 ? 'K.hsK.s.K.hsK.s.' : 'K.h.S.h.K.hKS.hh'
      for (let i = 0; i < 16; i++) {
        const c = pattern[i]
        if (c !== '.') add(bar + i / 16, 1 / 16, c === 'K' ? 1.05 : c === 'h' ? 0.26 : 0.66, c === 'h' ? 0.55 : 0.8)
      }
    } else if (LANES[lane] === 'bass') {
      // Bloques graves: pocos, anchos y bajos.
      let at = 0
      for (const len of deck === 0 ? [3, 3, 2] : [4, 2, 2]) { add(bar + at / 8, len / 8, 0.2 + 0.32 * r(), 0.9); at += len }
    } else if (LANES[lane] === 'melody') {
      // Contorno continuo que sube y baja.
      for (let i = 0; i < 12; i++) add(bar + i / 12, 1 / 12, 0.18 + 1.0 * n((bar + i / 12) * (deck === 0 ? 1.5 : 2.1)) ** 1.25, 0.94)
    }
  }
  if (LANES[lane] === 'voice') {
    // Frases con silencios en medio.
    let at = from + 0.25
    while (at < to) {
      const length = 1.1 + Math.round(r() * 3) * 0.3
      const count = Math.round(length * 8)
      for (let i = 0; i < count; i++) {
        const u = (i + 0.5) / count
        add(at + i / 8, 1 / 8, 0.24 + 1.15 * Math.sin(Math.PI * u) ** 0.6 * (0.3 + 0.7 * r()), 0.7)
      }
      at += length + 0.5 + r() * 0.35
    }
  }
  return notes
}

/** Letra gruesa hecha con formas, centrada en X y apoyada en Y = 0. Mide 1 de alto. */
const letter = (which: 'A' | 'B', depth: number): BufferGeometry => {
  const s = new Shape()
  if (which === 'A') {
    s.setFromPoints([[-0.48, 0], [-0.18, 1], [0.18, 1], [0.48, 0], [0.2, 0], [0.145, 0.2], [-0.145, 0.2], [-0.2, 0]].map(([x, y]) => new Vector2(x, y)))
    s.holes.push(new Path([[-0.085, 0.41], [0.085, 0.41], [0, 0.74]].map(([x, y]) => new Vector2(x, y))))
  } else {
    s.moveTo(-0.38, 0); s.lineTo(-0.38, 1); s.lineTo(0.08, 1)
    s.absarc(0.08, 0.74, 0.26, Math.PI / 2, -Math.PI / 4, true)
    s.absarc(0.1, 0.29, 0.29, Math.PI / 3.2, -Math.PI / 2, true)
    s.lineTo(-0.38, 0)
    const hole = (y0: number, y1: number, x: number) => {
      const h = new Path(), c = (y0 + y1) / 2, rad = (y1 - y0) / 2
      h.moveTo(-0.13, y0); h.lineTo(x, y0); h.absarc(x, c, rad, -Math.PI / 2, Math.PI / 2, false); h.lineTo(-0.13, y1); h.lineTo(-0.13, y0)
      s.holes.push(h)
    }
    hole(0.2, 0.41, 0.07); hole(0.62, 0.82, 0.05)
  }
  const g = new ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 })
  g.translate(0, 0, -depth / 2)
  return g
}

export const createDjScene: SceneFactory = (env) => {
  const high = env.quality === 'high'
  const shadows = high && env.renderer.shadowMap.enabled
  const still = env.reducedMotion
  const scene = new Scene()
  scene.background = new Color('#4a2752')
  const camera = new PerspectiveCamera(30, 1, 0.5, 120)

  const trash: { dispose(): void }[] = []
  const keep = <T extends { dispose(): void }>(item: T) => { trash.push(item); return item }
  const matte = (color: string, roughness = 0.75) => keep(new MeshStandardMaterial({ color: vivid(color), roughness }))
  const instanced = (geometry: BufferGeometry, material: Material, count: number, parent: Scene | Group = scene) => {
    const mesh = keep(new InstancedMesh(geometry, material, count))
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = shadows
    parent.add(mesh)
    return mesh
  }
  /** Escala y posición directas en el búfer; `shear` inclina la caja en Y según X. */
  const put = (mesh: InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, shear = 0) => {
    const a = mesh.instanceMatrix.array, o = i * 16
    a[o] = sx; a[o + 1] = shear; a[o + 2] = a[o + 3] = a[o + 4] = 0
    a[o + 5] = sy; a[o + 6] = a[o + 7] = a[o + 8] = a[o + 9] = 0
    a[o + 10] = sz; a[o + 11] = 0; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1
  }

  const cube = keep(new BoxGeometry(1, 1, 1))
  const block = keep(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0))
  const white = matte('#ffffff', 0.62)

  // --- Luz
  scene.add(new HemisphereLight('#ffffff', '#ffd9c6', 2.3))
  const sun = new DirectionalLight('#fff3dc', 1.9)
  scene.add(sun, sun.target)
  if (shadows) {
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 8, bottom: -8, near: 1, far: 40 })
    sun.shadow.normalBias = 0.03
    sun.shadow.radius = 3
    keep(sun.shadow)
  }

  // --- Tablero: papel para las canciones, amarillo para el puente
  const X0 = xOf(0) - 0.7, X1 = xOf(BARS) + 0.7
  const Z0 = -4.1, Z1 = 5
  const board = new Mesh(cube, matte(PAPER, 0.9))
  board.scale.set(X1 - X0, 0.5, Z1 - Z0)
  board.position.set((X0 + X1) / 2, -0.25, (Z0 + Z1) / 2)
  const bridge = new Mesh(cube, matte(YELLOW, 0.9))
  const bx0 = xOf(BRIDGE_IN), bx1 = xOf(BRIDGE_OUT)
  bridge.scale.set(bx1 - bx0, 0.52, Z1 - Z0 + 0.02)
  bridge.position.set((bx0 + bx1) / 2, -0.25, (Z0 + Z1) / 2)
  const base = new Mesh(cube, matte(INK, 0.8))
  base.scale.set(X1 - X0 + 0.3, 0.3, Z1 - Z0 + 0.3)
  base.position.set((X0 + X1) / 2, -0.62, (Z0 + Z1) / 2)
  board.receiveShadow = bridge.receiveShadow = shadows
  scene.add(board, bridge, base)

  // --- Líneas de compás y de tiempo
  const lineMesh = instanced(cube, matte(INK, 0.9), BARS * 4 + 1)
  lineMesh.castShadow = false
  for (let i = 0; i <= BARS * 4; i++) {
    const strong = i % 4 === 0
    const depth = strong ? 6.5 : 5
    put(lineMesh, i, xOf(i / 4), 0.012, 0.05, strong ? 0.06 : 0.014, 0.012, depth)
  }

  // --- Notas: una malla por instrumento, con las dos canciones juntas
  const capsule = keep(new CapsuleGeometry(0.5, 1, high ? 3 : 2, high ? 10 : 6).scale(1, 0.5, 1))
  const color = new Color()
  const depthOf: Record<Lane, number> = { voice: 0.36, melody: 0.5, drums: 0.78, bass: 0.86 }
  const lanes = LANES.map((name, lane) => {
    const notes = [...compose(0, lane), ...compose(1, lane)]
    const mesh = instanced(name === 'voice' ? capsule : block, white, notes.length)
    notes.forEach((note, i) => {
      color.copy(vivid(COLORS[note.deck ? 'B' : 'A'][lane]))
      mesh.setColorAt(i, color.multiplyScalar(0.92 + 0.16 * Math.sin(note.swing) ** 2))
    })
    return { name, notes, mesh, depth: depthOf[name] }
  })

  // --- Cintas: tramos inclinados que siguen la bajada
  const SEG = 6 // tramos por compás
  const ribbon = instanced(cube, white, 8 * BARS * SEG)
  const shade = shadows ? null : instanced(cube, keep(new MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.16, depthWrite: false })), 8 * BARS * SEG)
  let ri = 0
  for (let deck = 0; deck < 2; deck++) for (let lane = 0; lane < 4; lane++) for (let s = 0; s < BARS * SEG; s++) {
    ribbon.setColorAt(ri++, color.copy(vivid(COLORS[deck ? 'B' : 'A'][lane])).multiplyScalar(0.6))
  }

  // --- Letras grandes
  const inkSide = matte(INK, 0.8)
  const bigLetters = (['A', 'B'] as const).map((which) => {
    const mesh = new Mesh(keep(letter(which, 0.32)), [matte(which === 'A' ? CORAL : SKY, 0.6), inkSide])
    mesh.scale.setScalar(2)
    mesh.scale.z = 1.4
    mesh.castShadow = shadows
    scene.add(mesh)
    return mesh
  })

  // --- Aguja: un marco que cruza los cuatro carriles
  const needle = new Group()
  const ink = matte(INK, 0.5)
  const frame = instanced(cube, ink, 4, needle)
  const GZ0 = -2.75, GZ1 = 2.75, GY = 2.15
  put(frame, 0, 0, GY / 2, GZ0, 0.15, GY, 0.15)
  put(frame, 1, 0, GY / 2, GZ1, 0.15, GY, 0.15)
  put(frame, 2, 0, GY, 0, 0.15, 0.15, GZ1 - GZ0 + 0.15)
  put(frame, 3, 0, 0.03, 0, 0.13, 0.03, GZ1 - GZ0)
  const veilMaterial = keep(new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, side: DoubleSide, depthWrite: false }))
  const veil = new Mesh(keep(new PlaneGeometry(GZ1 - GZ0, GY).rotateY(Math.PI / 2).translate(0, GY / 2, 0)), veilMaterial)
  const head = new Mesh(keep(new ConeGeometry(0.46, 0.66, 4).rotateX(Math.PI)), matte(YELLOW, 0.4))
  head.castShadow = shadows
  needle.add(veil, head)
  scene.add(needle)

  // --- Mixer de mcp-dj: viaja con la aguja y sus faders siguen los relevos
  const mixer = new Group()
  const MW = 3.3, MD = 1.7
  const body = new Mesh(cube, ink)
  body.scale.set(MW, 0.3, MD)
  body.castShadow = shadows
  const slots = instanced(cube, matte(PAPER, 0.8), 4, mixer)
  slots.castShadow = false
  const caps = instanced(cube, white, 4, mixer)
  const ROW = 0.36, TRAVEL = 0.62
  for (let i = 0; i < 4; i++) { put(slots, i, 0, 0.155, (i - 1.5) * ROW, TRAVEL * 2 + 0.3, 0.02, 0.07); caps.setColorAt(i, color.set(CORAL)) }
  for (const [i, which] of (['A', 'B'] as const).entries()) {
    const tag = new Mesh(keep(letter(which, 0.08).rotateX(-Math.PI / 2)), matte(which === 'A' ? CORAL : SKY, 0.6))
    tag.scale.set(0.62, 1, 0.62)
    tag.position.set((i ? 1 : -1) * 1.24, 0.17, 0.31)
    mixer.add(tag)
  }
  mixer.add(body)
  mixer.rotation.x = 0.16
  scene.add(mixer)

  // --- Sorteo: planes tenues en pila y el que se está examinando
  const GHOSTS = high ? 8 : 6
  const lottery = new Group()
  lottery.visible = false
  const ghostMaterial = keep(new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
  const ghosts = instanced(cube, ghostMaterial, GHOSTS * 8, lottery)
  ghosts.castShadow = ghosts.receiveShadow = false
  const exam = new Group()
  const examMaterial = keep(new MeshStandardMaterial({ roughness: 0.6, transparent: true }))
  const examBars = instanced(cube, examMaterial, 8, exam)
  const examTicks = instanced(cube, keep(new MeshStandardMaterial({ color: INK, transparent: true })), 4 * 17, exam)
  examBars.receiveShadow = examTicks.receiveShadow = examTicks.castShadow = false
  examBars.renderOrder = examTicks.renderOrder = 2
  lottery.add(exam)
  scene.add(lottery)
  for (let g = 0; g < GHOSTS; g++) for (let i = 0; i < 8; i++) ghosts.setColorAt(g * 8 + i, color.set(COLORS[i % 2 ? 'B' : 'A'][i >> 1]))

  /** Dibuja un plan como cuatro reglas: el tramo de A y el de B a cada lado del relevo. */
  const drawPlan = (mesh: InstancedMesh, first: number, relays: number[], y: number, thick: number, depth: number, offsets: number[] | null) => {
    for (let lane = 0; lane < 4; lane++) {
      const cut = xOf(relays[lane]), off = offsets ? offsets[lane] : 0, z = laneZ(lane)
      put(mesh, first + lane * 2, (bx0 + cut) / 2 + off - 0.03, y, z, cut - bx0 - 0.06, thick, depth)
      put(mesh, first + lane * 2 + 1, (cut + bx1) / 2 + off + 0.03, y, z, bx1 - cut - 0.06, thick, depth)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
  const setExam = (relays: number[], offsets: number[] | null) => {
    drawPlan(examBars, 0, relays, 0, 0.14, 0.82, offsets)
    for (let lane = 0; lane < 4; lane++) for (let i = 0; i <= 16; i++) {
      put(examTicks, lane * 17 + i, xOf(BRIDGE_IN + i / 2) + (offsets ? offsets[lane] : 0), 0.08, laneZ(lane), i % 2 ? 0.03 : 0.07, 0.03, 0.82)
    }
    examTicks.instanceMatrix.needsUpdate = true
    paintExam(null)
  }
  const paintExam = (one: string | null) => {
    for (let i = 0; i < 8; i++) examBars.setColorAt(i, color.copy(vivid(one ?? COLORS[i % 2 ? 'B' : 'A'][i >> 1])))
    if (examBars.instanceColor) examBars.instanceColor.needsUpdate = true
  }

  // --- Estado
  const dice = random(20261224)
  let plan = 1
  let relayTo = planRelays(1)
  const relays = [...relayTo]
  let nextPlan = 1
  let shuffle = -1 // segundos dentro del sorteo; -1 si no hay
  let badPlan = planRelays(77)
  const badOffsets = [0, 0, 0, 0]
  let lastDraw = 0
  let hush = 0
  let wide = 0
  let active = false
  let first = true
  let needleBar = 1
  let lastProgress = 0
  let dragBar: number | null = null
  let dragging = false
  let hoverNeedle = false
  let hoverLane = -1
  let tapLane = -1
  let tapX = 0, tapY = 0
  let solo = -1
  let kick = 0
  const laneLevel = [1, 1, 1, 1]
  const laneHop = [0, 0, 0, 0]
  const sent = { A: [-1, -1, -1, -1], B: [-1, -1, -1, -1] }
  let sentBpm = 0
  let shownBpm = ''
  let camX = 0
  const side = [0, 0, 0, 0] // 0 antes del relevo, 1 después

  const gainA = (bar: number, relay: number) => 1 - smoothstep(bar, relay - 0.8, relay + 0.1)
  const gainB = (bar: number, relay: number) => smoothstep(bar, relay - 0.1, relay + 0.8)
  const diveA = (bar: number, relay: number) => LIFT - DIVE * smoothstep(bar, relay - 0.7, relay + 0.9)
  const diveB = (bar: number, relay: number) => LIFT - DIVE * (1 - smoothstep(bar, relay - 0.9, relay + 0.7))

  const settle = () => {
    if (shuffle < 0) return
    shuffle = -1
    lottery.visible = false
    plan = nextPlan
    relayTo = planRelays(plan)
    env.emit({ plan: `${plan} ${tr('de', 'of')} ${PLANS}` })
  }

  // --- Encuadre
  const target = new Vector3()
  const dir = new Vector3()
  const right = new Vector3(), up = new Vector3(), corner = new Vector3()
  let aspect = 1
  let distance = 20
  let follow = 0.8
  let halfView = 9

  const fit = () => {
    // En vertical la cámara gira para que el tiempo se aleje; en horizontal lo ve de costado.
    const tall = 1 - smoothstep(aspect, 0.6, 1.45)
    dir.set(lerp(-0.3, -1.15, tall), lerp(0.95, 0.95, tall), 1).normalize()
    halfView = lerp(7.2, 5.6, tall)
    follow = lerp(0.72, 0.9, tall)
    right.set(0, 1, 0).cross(dir).normalize()
    up.copy(dir).cross(right)
    const ty = Math.tan(MathUtils.degToRad(camera.fov / 2)) * 0.96, tx = ty * aspect
    distance = 0
    for (const x of [-halfView, halfView]) for (const y of [0, 2.2]) for (const z of [-2.8, 4.4]) {
      corner.set(x, y - 0.55, z - 0.75)
      const near = corner.dot(dir)
      // En X se permite que el tablero salga de cuadro: la cinta sigue más allá.
      distance = Math.max(distance, near + Math.abs(corner.dot(right)) / tx, near + Math.abs(corner.dot(up)) / ty)
    }
  }

  // --- Puntero
  const ray = new Raycaster()
  const ndc = new Vector2()
  const floor = new Plane(new Vector3(0, 1, 0), -LIFT)
  const hit = new Vector3()
  const headAt = new Vector3()
  const aim = (x: number, y: number) => {
    ray.setFromCamera(ndc.set(x, y), camera)
    return ray.ray.intersectPlane(floor, hit) !== null
  }
  const overNeedle = (x: number, y: number) => {
    headAt.copy(head.position).add(needle.position).project(camera)
    if (Math.hypot((headAt.x - x) * aspect, headAt.y - y) < 0.16) return true
    return Math.abs(hit.x - needle.position.x) < 0.3 && hit.z > GZ0 && hit.z < GZ1
  }
  const laneAt = () => {
    const lane = Math.round(hit.z / LANE_GAP + 1.5)
    return lane >= 0 && lane < 4 && hit.x > X0 && hit.x < X1 ? lane : -1
  }

  const writeNotes = (pulse: number, time: number) => {
    const nx = needle.position.x
    for (let lane = 0; lane < 4; lane++) {
      const { notes, mesh, depth, name } = lanes[lane]
      const relay = relays[lane], z = laneZ(lane), level = laneLevel[lane], hop = laneHop[lane]
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i]
        const gain = n.deck ? gainB(n.bar, relay) : gainA(n.bar, relay)
        if (gain < 0.01) { put(mesh, i, n.x, -3, z, 0, 0, 0); continue }
        const d = (n.x - nx) / 0.9
        const near = Math.exp(-d * d)
        const quiet = n.bar > BRIDGE_IN && n.bar < BRIDGE_OUT ? 1 - 0.75 * hush : 1
        const sway = still ? 0 : 0.02 * Math.sin(time * 1.4 + n.swing)
        const h = Math.max(0.03, n.height * gain * level * quiet * (1 + sway + near * (0.12 + 0.4 * pulse)))
        const y = (n.deck ? diveB(n.bar, relay) : diveA(n.bar, relay)) + hop + 0.05
        // La voz flota como onda; lo demás se apoya en la cinta.
        if (name === 'voice') put(mesh, i, n.x, y + 0.72, z, n.width, h, depth)
        else put(mesh, i, n.x, y, z, n.width, h, depth)
      }
      mesh.instanceMatrix.needsUpdate = true
    }
  }

  const writeRibbons = () => {
    let i = 0
    for (let deck = 0; deck < 2; deck++) for (let lane = 0; lane < 4; lane++) {
      const relay = relays[lane], z = laneZ(lane), dive = deck ? diveB : diveA
      for (let s = 0; s < BARS * SEG; s++, i++) {
        const a = s / SEG, b = (s + 1) / SEG
        const ya = dive(a, relay), yb = dive(b, relay)
        const xa = xOf(a), xb = xOf(b)
        if (Math.max(ya, yb) < -0.1) { put(ribbon, i, xa, -3, z, 0, 0, 0); if (shade) put(shade, i, xa, -3, z, 0, 0, 0); continue }
        put(ribbon, i, (xa + xb) / 2, (ya + yb) / 2 + laneHop[lane], z, xb - xa, 0.1, 1, yb - ya)
        if (shade) put(shade, i, (xa + xb) / 2, 0.03, z + 0.2, ya > 0 ? xb - xa : 0, 0.004, 1)
      }
    }
    ribbon.instanceMatrix.needsUpdate = true
    if (shade) shade.instanceMatrix.needsUpdate = true
  }

  const sendSound = () => {
    if (!active) return
    for (let lane = 0; lane < 4; lane++) {
      const mute = solo >= 0 && solo !== lane ? 0.12 : 1
      const a = gainA(needleBar, relays[lane]) * mute, b = gainB(needleBar, relays[lane]) * mute
      for (const [deck, value] of [['A', a], ['B', b]] as const) {
        const last = sent[deck][lane]
        if (Math.abs(last - value) > 0.03 || (last !== value && (value === 0 || value === mute))) {
          sent[deck][lane] = value
          env.sound.decks.setLane(deck, LANES[lane], value)
        }
      }
    }
    const bpm = bpmAt(needleBar)
    if (Math.abs(bpm - sentBpm) > 0.2) { sentBpm = bpm; env.sound.decks.setBpm(bpm) }
    const text = `${Math.round(bpm)} BPM`
    if (text !== shownBpm) { shownBpm = text; env.emit({ bpm: text }) }
  }

  /** Guion del sorteo: pila de planes, uno falla, otro queda. */
  const runLottery = (dt: number) => {
    const before = shuffle
    shuffle += dt
    const t = shuffle
    const at = (moment: number) => before < moment && t >= moment
    // Pila de planes que cae pasando hojas.
    ghostMaterial.opacity = 0.42 * smoothstep(t, 0, 0.25) * (1 - smoothstep(t, 1.9, 2.4)) * (t > 1.1 && t < 1.7 ? 0.45 : 1)
    const tick = Math.floor(t * 16)
    if (tick !== lastDraw && t < 2.2) {
      lastDraw = tick
      if (t < 0.9 || t > 1.7) env.emit({ plan: `${1 + Math.floor(dice() * PLANS)} ${tr('de', 'of')} ${PLANS}` })
      if (t < 0.9 && tick % 3 === 0) env.sound.play('tick', { pitch: 1 + dice() * 0.5, gain: 0.35 })
    }
    for (let g = 0; g < GHOSTS; g++) {
      const slot = g - t * 8
      const turn = Math.floor(slot / GHOSTS)
      const y = 2.5 + (slot - turn * GHOSTS) * (3.6 / GHOSTS)
      drawPlan(ghosts, g * 8, ghostPlans[(((g + turn * 5) % ghostPlans.length) + ghostPlans.length) % ghostPlans.length], y, 0.03, 0.4, null)
    }
    if (at(0.6)) { exam.visible = true; setExam(badPlan, badOffsets) }
    if (at(1.1)) { paintExam(RED); env.sound.play('bad') }
    if (at(1.75)) setExam(planRelays(nextPlan), null)
    if (t < 1.75) {
      const fall = smoothstep(t, 0.6, 1.0), out = smoothstep(t, 1.4, 1.75) ** 2
      const shake = smoothstep(t, 1.08, 1.12) * (1 - smoothstep(t, 1.12, 1.45))
      exam.position.set(Math.sin(t * 70) * 0.12 * shake, lerp(4.6, 1.5, fall) - out * 0.8, out * 9)
      exam.rotation.set(out * 1.2, 0, out * 0.25)
      examMaterial.opacity = fall * (1 - out)
    } else {
      const fall = smoothstep(t, 1.75, 2.25)
      exam.position.set(0, lerp(4.6, 0.62, fall * fall), 0)
      exam.rotation.set(0, 0, 0)
      examMaterial.opacity = smoothstep(t, 1.75, 1.95) * (1 - smoothstep(t, 2.3, 2.6))
    }
    ;(examTicks.material as MeshStandardMaterial).opacity = examMaterial.opacity
    if (at(2.25)) {
      plan = nextPlan
      relayTo = planRelays(plan)
      env.emit({ plan: `${plan} ${tr('de', 'of')} ${PLANS}` })
      env.sound.play('good')
      kick = 1
    }
    if (t > 2.65) { shuffle = -1; lottery.visible = false }
  }
  const ghostPlans = Array.from({ length: 24 }, (_, i) => planRelays(i * 23 + 5))

  return {
    scene, camera,
    resize(width, height) {
      aspect = width / height
      camera.aspect = aspect
      fit()
      camera.updateProjectionMatrix()
      first = true
    },
    update({ time, dt, progress, view }) {
      const jump = first || still
      first = false
      const ease = (from: number, to: number, speed: number) => (jump ? to : damp(from, to, speed, dt))

      if (shuffle >= 0) runLottery(dt)

      // La aguja sigue al scroll, salvo que el visitante la haya llevado a otro lado.
      if (dragBar !== null && !dragging && Math.abs(progress - lastProgress) > 0.004) dragBar = null
      if (dragBar === null) lastProgress = progress
      needleBar = ease(needleBar, dragBar ?? lerp(1, BARS - 1, progress), dragging ? 22 : 9)
      needle.position.x = xOf(needleBar)

      const mixing = shuffle >= 0 && shuffle < 2.3 ? 1 : 0
      hush = ease(hush, mixing, 9)
      wide = ease(wide, mixing, 5)
      kick = still ? 0 : damp(kick, 0, 4, dt)
      for (let lane = 0; lane < 4; lane++) {
        relays[lane] = ease(relays[lane], relayTo[lane], 5)
        laneLevel[lane] = ease(laneLevel[lane], solo >= 0 && solo !== lane ? 0.14 : 1, 9)
        laneHop[lane] = ease(laneHop[lane], solo === lane ? 0.22 : hoverLane === lane ? 0.1 : 0, 12)
        const now = needleBar > relays[lane] ? 1 : 0
        if (now !== side[lane]) {
          side[lane] = now
          if (active && !jump && shuffle < 0) { kick = 0.7; env.sound.play('tick', { pitch: 0.8 + lane * 0.15, gain: 0.5 }) }
        }
        const mix = clamp((needleBar - relays[lane] + 0.8) / 1.6, 0, 1)
        put(caps, lane, lerp(-TRAVEL, TRAVEL, mix), 0.24, (lane - 1.5) * ROW, 0.24, 0.17, 0.27)
        caps.setColorAt(lane, color.copy(warmCap).lerp(coolCap, mix))
      }
      caps.instanceMatrix.needsUpdate = true
      if (caps.instanceColor) caps.instanceColor.needsUpdate = true

      const phase = env.sound.decks.beat()
      const pulse = still ? 0 : Math.exp(-4.5 * (phase - Math.floor(phase)))
      sendSound()
      writeNotes(Math.min(1.4, pulse + kick), time)
      writeRibbons()

      const lift = dragging || hoverNeedle ? 0.12 : 0
      head.position.set(0, GY + 0.42 + lift + pulse * 0.07, GZ1)
      head.scale.setScalar(1 + pulse * 0.1 + kick * 0.25)
      veilMaterial.opacity = 0.3 + 0.14 * pulse + 0.15 * kick

      // Cámara: acompaña a la aguja, pero en el sorteo se centra en el puente y se aleja.
      const [minX, maxX] = [X0 + halfView * 0.7, X1 - halfView * 1.05]
      const goal = clamp(needle.position.x * follow, minX, maxX) * (1 - wide)
      camX = ease(camX, goal, 6)
      const vx = still ? 0 : view.x, vy = still ? 0 : view.y
      target.set(camX, 0.55 + wide * 1.1, 0.75)
      camera.position.copy(dir).multiplyScalar(distance * (1 + wide * 0.2)).add(target)
      camera.position.addScaledVector(right, vx * 1.1).addScaledVector(up, vy * 0.6)
      camera.lookAt(target)
      camera.updateMatrixWorld()

      mixer.position.set(clamp(needle.position.x, X0 + MW / 2 + 0.2, X1 - MW / 2 - 0.2), 0.3, 4.05)
      bigLetters[0].position.set(xOf(3.8), 0, -3.4)
      bigLetters[1].position.set(xOf(12.6), 0, -3.4)
      sun.target.position.set(camX, 0, 0)
      sun.position.set(camX - 6, 14, 5)
    },
    pointer({ type, x, y }) {
      if (type === 'leave') { hoverLane = -1; hoverNeedle = false; tapLane = -1; return false }
      const on = aim(x, y)
      if (type === 'move') {
        if (dragging) { if (on) dragBar = clamp(barOf(hit.x), 0.2, BARS - 0.2); return true }
        hoverNeedle = on && overNeedle(x, y)
        hoverLane = on && !hoverNeedle ? laneAt() : -1
        return hoverNeedle || hoverLane >= 0
      }
      if (type === 'down') {
        if (!on) return false
        if (overNeedle(x, y)) { dragging = true; dragBar = needleBar; env.sound.play('tick'); return true }
        // Tocar un carril lo deja solo; se decide al soltar para no estorbar el scroll.
        tapLane = laneAt(); tapX = x; tapY = y
        return false
      }
      if (dragging) { dragging = false; return true }
      if (tapLane >= 0 && Math.hypot(x - tapX, y - tapY) < 0.05) {
        solo = solo === tapLane ? -1 : tapLane
        env.sound.play('tick', { pitch: solo < 0 ? 0.8 : 1.2 })
      }
      tapLane = -1
      return false
    },
    action(id) {
      if (id !== 'remix') return
      const order = planOrder(relayTo)
      do nextPlan = 2 + Math.floor(dice() * (PLANS - 1)); while (planOrder(planRelays(nextPlan)) === order)
      if (still) { shuffle = 0; settle(); env.sound.play('good'); return }
      badPlan = planRelays(2 + Math.floor(dice() * (PLANS - 1)))
      for (let i = 0; i < 4; i++) badOffsets[i] = (i % 2 ? 1 : -1) * (0.35 + dice() * 0.5)
      shuffle = 0
      lastDraw = -1
      exam.visible = false
      lottery.visible = true
    },
    enter() {
      active = true
      first = true
      sentBpm = 0
      shownBpm = ''
      sent.A.fill(-1); sent.B.fill(-1)
      env.emit({ plan: `${plan} ${tr('de', 'of')} ${PLANS}` })
      env.sound.decks.start()
    },
    leave() {
      active = false
      dragging = false
      dragBar = null
      tapLane = hoverLane = -1
      settle()
      env.sound.decks.stop()
    },
    dispose() {
      if (active) env.sound.decks.stop()
      for (const item of trash) item.dispose()
      scene.clear()
    },
  }
}

const warmCap = vivid(CORAL)
const coolCap = vivid(SKY)
