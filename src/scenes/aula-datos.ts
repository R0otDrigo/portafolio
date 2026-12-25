// Aula estándar de AulaVision (samples/aula_estandar.json) y su motor de visibilidad 2.5D,
// portado de backend/app/engine/visibility.py. Metros; y = 0 es la pared de la pizarra.

export const ROOM = { width: 8, depth: 6 }
export const GRID = { cols: 80, rows: 60, res: 0.1 }
/** Altura a la que se evalúa: el tablero de las mesas. */
export const TARGET_HEIGHT = 0.75
export const EYE_HEIGHT = 1.65
const FOV_DEG = 120
const THRESHOLD = 0.5
const RISK_FRACTION = 0.5
const EPS = 1e-9

export interface Box { x0: number; y0: number; x1: number; y1: number; z0: number; z1: number }
export interface Person { x: number; y: number; radius: number; height: number }

const box = (x0: number, y0: number, x1: number, y1: number, z0: number, z1: number): Box => ({ x0, y0, x1, y1, z0, z1 })
const grid6x5 = <T>(make: (col: number, row: number) => T): T[] =>
  Array.from({ length: 30 }, (_, i) => make(i % 6, Math.floor(i / 6)))

// Coordenadas literales del JSON: sumarlas en coma flotante movería celdas que caen justo en un borde.
const DESK_X = [[0.6, 1.2], [1.84, 2.44], [3.08, 3.68], [4.32, 4.92], [5.56, 6.16], [6.8, 7.4]]
const DESK_Y = [[1.4, 1.85], [2.3, 2.75], [3.2, 3.65], [4.1, 4.55], [5, 5.45]]
const CHAIR_X = [[0.7, 1.1], [1.94, 2.34], [3.18, 3.58], [4.42, 4.82], [5.66, 6.06], [6.9, 7.3]]
const CHAIR_Y = [[1.87, 2.27], [2.77, 3.17], [3.67, 4.07], [4.57, 4.97], [5.47, 5.87]]
const SEAT_X = [0.9, 2.14, 3.38, 4.62, 5.86, 7.1]
const SEAT_Y = [2.07, 2.97, 3.87, 4.77, 5.67]

export const desks = grid6x5((c, r) => box(DESK_X[c][0], DESK_Y[r][0], DESK_X[c][1], DESK_Y[r][1], 0, 0.75))
export const chairs = grid6x5((c, r) => box(CHAIR_X[c][0], CHAIR_Y[r][0], CHAIR_X[c][1], CHAIR_Y[r][1], 0, 0.85))
export const students = grid6x5((c, r): Person => ({ x: SEAT_X[c], y: SEAT_Y[r], radius: 0.23, height: 1.25 }))
export const board = box(1.5, 0, 6.5, 0.05, 0.9, 2.1)
export const teacherDesk = box(5.8, 0.3, 7.2, 1, 0, 0.76)
export const column = box(7.7, 3, 8, 3.3, 0, 3)
export const door = box(7, 5.95, 7.9, 6, 0, 2.1)
export const windowBox = box(0, 2, 0.05, 4, 1, 2.2)

/** Centro de los alumnos: hacia ahí orienta el optimizador al profesor. */
export const STUDENTS_CENTER = { x: 4, y: 3.87 }

/** Un punto donde se para el profesor, con la parte del tiempo que pasa ahí. */
export interface Stop { x: number; y: number; facing: number; weight: number }

export const INITIAL: Stop[] = [
  { x: 4, y: 0.8, facing: 90, weight: 0.7 },
  { x: 0.25, y: 3.5, facing: 0, weight: 0.3 },
]
/** Mejor variante del optimizador: mueve al profesor y suma una parada con la mitad del tiempo. */
export const OPTIMIZED: Stop[] = [
  { x: 0.75, y: 0.45, facing: 46.5, weight: 0.35 },
  { x: 0.25, y: 3.5, facing: 0, weight: 0.15 },
  { x: 7.65, y: 0.45, facing: 134.5, weight: 0.5 },
]

interface Obstacle {
  /** Polígono convexo antihorario [x, y, x, y…]; vacío si es cilindro. */
  poly: number[]
  cx: number; cy: number; r: number
  z0: number; z1: number
  bx0: number; by0: number; bx1: number; by1: number
  /** Celdas cuyo centro cae en la huella: el obstáculo que contiene al objetivo se ignora. */
  covers: Uint8Array
}

const COUNT = GRID.cols * GRID.rows
const cellX = Float64Array.from({ length: COUNT }, (_, i) => GRID.res * ((i % GRID.cols) + 0.5))
const cellY = Float64Array.from({ length: COUNT }, (_, i) => GRID.res * (Math.floor(i / GRID.cols) + 0.5))

function coversPoint(o: Obstacle, x: number, y: number): boolean {
  if (!o.poly.length) return (x - o.cx) ** 2 + (y - o.cy) ** 2 <= o.r * o.r + EPS
  const p = o.poly
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length
    if ((p[j] - p[i]) * (y - p[i + 1]) - (p[j + 1] - p[i + 1]) * (x - p[i]) < 0) return false
  }
  return true
}

function withCover(o: Obstacle): Obstacle {
  for (let i = 0; i < COUNT; i++) o.covers[i] = coversPoint(o, cellX[i], cellY[i]) ? 1 : 0
  return o
}

const fromBox = (b: Box) => withCover({
  poly: [b.x0, b.y0, b.x1, b.y0, b.x1, b.y1, b.x0, b.y1], cx: 0, cy: 0, r: 0, z0: b.z0, z1: b.z1,
  bx0: b.x0, by0: b.y0, bx1: b.x1, by1: b.y1, covers: new Uint8Array(COUNT),
})
const fromPerson = (p: Person) => withCover({
  poly: [], cx: p.x, cy: p.y, r: p.radius, z0: 0, z1: p.height,
  bx0: p.x - p.radius, by0: p.y - p.radius, bx1: p.x + p.radius, by1: p.y + p.radius, covers: new Uint8Array(COUNT),
})

// Los alumnos van primero: son los que más tapan y permiten salir antes del bucle.
// Las mesas no están: miden lo mismo que la altura evaluada, así que el motor las descarta siempre.
const obstacles = [...students.map(fromPerson), ...chairs.map(fromBox), ...[column, teacherDesk, board].map(fromBox)]
const active: Obstacle[] = []

/** Punto del rayo ojo→(tx, ty) donde lo tapa `o`, de 0 a 1; -1 si pasa libre. */
function blockedAt(o: Obstacle, ex: number, ey: number, tx: number, ty: number): number {
  const dx = tx - ex, dy = ty - ey
  let tIn = 0, tOut = 1
  if (o.poly.length) {
    // Cyrus–Beck contra cada borde.
    const p = o.poly
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length
      const nx = p[j + 1] - p[i + 1], ny = p[i] - p[j]
      const num = nx * (p[i] - ex) + ny * (p[i + 1] - ey)
      const den = dx * nx + dy * ny
      if (den < -EPS) { const t = num / den; if (t > tIn) tIn = t }
      else if (den > EPS) { const t = num / den; if (t < tOut) tOut = t }
      else if (num < 0) return -1
      if (tIn >= tOut - EPS) return -1
    }
  } else {
    const fx = ex - o.cx, fy = ey - o.cy
    const a = dx * dx + dy * dy
    const b = 2 * (fx * dx + fy * dy)
    const disc = b * b - 4 * a * (fx * fx + fy * fy - o.r * o.r)
    if (disc <= 0 || a <= EPS) return -1
    const sq = Math.sqrt(disc)
    tIn = Math.max((-b - sq) / (2 * a), 0)
    tOut = Math.min((-b + sq) / (2 * a), 1)
    if (tIn >= tOut - EPS) return -1
  }
  const slope = TARGET_HEIGHT - EYE_HEIGHT // el rayo siempre baja
  const zIn = EYE_HEIGHT + tIn * slope, zOut = EYE_HEIGHT + tOut * slope
  if (zOut >= o.z1 - EPS || zIn <= o.z0 + EPS) return -1
  return zIn <= o.z1 ? tIn : (o.z1 - EYE_HEIGHT) / slope
}

function prepare(ex: number, ey: number) {
  active.length = 0
  for (const o of obstacles) {
    if (o.z1 <= TARGET_HEIGHT + EPS || o.z0 >= EYE_HEIGHT - EPS || coversPoint(o, ex, ey)) continue
    active.push(o)
  }
}

function inView(s: Stop, x: number, y: number): boolean {
  const dx = x - s.x, dy = y - s.y
  if (dx * dx + dy * dy < EPS * EPS) return true
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI
  const diff = Math.abs(((((angle - s.facing + 180) % 360) + 360) % 360) - 180)
  return diff <= FOV_DEG / 2 + 1e-7
}

/** Celdas que se ven desde una parada (1 = visible). */
export function visibilityFrom(s: Stop, out: Uint8Array): void {
  prepare(s.x, s.y)
  for (let i = 0; i < COUNT; i++) {
    const tx = cellX[i], ty = cellY[i]
    out[i] = 0
    if (!inView(s, tx, ty)) continue
    const x0 = Math.min(s.x, tx), x1 = Math.max(s.x, tx), y0 = Math.min(s.y, ty), y1 = Math.max(s.y, ty)
    let free = 1
    for (let k = 0; k < active.length; k++) {
      const o = active[k]
      if (x0 > o.bx1 || x1 < o.bx0 || y0 > o.by1 || y1 < o.by0 || o.covers[i]) continue
      if (blockedAt(o, s.x, s.y, tx, ty) >= 0) { free = 0; break }
    }
    out[i] = free
  }
}

/** Hasta dónde llega la mirada hacia el centro de cada mesa: 1 = llega, menos = la tapan ahí, -1 = fuera de su campo. */
export function sightToDesks(s: Stop, out: Float32Array): void {
  prepare(s.x, s.y)
  desks.forEach((d, i) => {
    const tx = (d.x0 + d.x1) / 2, ty = (d.y0 + d.y1) / 2
    if (!inView(s, tx, ty)) { out[i] = -1; return }
    let reach = 1
    for (const o of active) {
      const t = blockedAt(o, s.x, s.y, tx, ty)
      if (t >= 0 && t < reach) reach = t
    }
    out[i] = reach
  })
}

const deskCells = desks.map((d) => {
  const cells: number[] = []
  for (let i = 0; i < COUNT; i++) {
    if (cellX[i] >= d.x0 && cellX[i] <= d.x1 && cellY[i] >= d.y0 && cellY[i] <= d.y1) cells.push(i)
  }
  return cells
})

export interface Summary { blindFraction: number; atRisk: number }

/** Junta las paradas según su tiempo. `values` queda de 0 (nunca se ve) a 1 (se ve siempre). */
export function combine(passes: Uint8Array[], weights: number[], values: Float64Array, risk: Uint8Array): Summary {
  const total = weights.reduce((a, b) => a + b, 0) || 1
  values.fill(0)
  weights.forEach((weight, k) => {
    const w = weight / total, pass = passes[k]
    if (w > 0) for (let i = 0; i < COUNT; i++) values[i] += w * pass[i]
  })
  let blind = 0
  for (let i = 0; i < COUNT; i++) if (values[i] < THRESHOLD) blind++
  let atRisk = 0
  deskCells.forEach((cells, k) => {
    let seen = 0
    for (const i of cells) if (values[i] >= THRESHOLD) seen++
    risk[k] = seen / cells.length < RISK_FRACTION ? 1 : 0
    atRisk += risk[k]
  })
  return { blindFraction: blind / COUNT, atRisk }
}

const MARGIN = 0.2 // espacio libre alrededor del profesor; cabe en los pasillos

/** Altura de lo más alto que hay bajo el profesor en ese punto; 0 si puede pararse. */
export function heightUnder(x: number, y: number, margin = MARGIN): number {
  let top = 0
  for (const b of [teacherDesk, column]) top = Math.max(top, near(b, x, y, margin) ? b.z1 : 0)
  for (let i = 0; i < 30; i++) {
    if (near(desks[i], x, y, margin)) top = Math.max(top, desks[i].z1)
    if (near(chairs[i], x, y, margin)) top = Math.max(top, students[i].height)
  }
  return top
}
const near = (b: Box, x: number, y: number, m: number) =>
  x > b.x0 - m && x < b.x1 + m && y > b.y0 - m && y < b.y1 + m

const STEP = 0.05
const freeSpots: number[] = []
for (let y = 0.25; y <= ROOM.depth - 0.25 + EPS; y += STEP) {
  for (let x = 0.25; x <= ROOM.width - 0.25 + EPS; x += STEP) if (!heightUnder(x, y)) freeSpots.push(x, y)
}

/** Lugar libre más cercano, sin pisar otras paradas. Escribe el resultado en `out`. */
export function nearestFree(x: number, y: number, others: { x: number; y: number }[], out: { x: number; y: number }): void {
  const taken = (px: number, py: number) => others.some((o) => (o.x - px) ** 2 + (o.y - py) ** 2 < 0.25)
  if (x >= 0.25 && x <= ROOM.width - 0.25 && y >= 0.25 && y <= ROOM.depth - 0.25 && !heightUnder(x, y) && !taken(x, y)) {
    out.x = x; out.y = y
    return
  }
  let best = Infinity
  for (let i = 0; i < freeSpots.length; i += 2) {
    const px = freeSpots[i], py = freeSpots[i + 1]
    const d = (px - x) ** 2 + (py - y) ** 2
    if (d < best && !taken(px, py)) { best = d; out.x = px; out.y = py }
  }
}

export const facingTo = (x: number, y: number, tx: number, ty: number) =>
  Math.round((Math.atan2(ty - y, tx - x) * 1800) / Math.PI) / 10
