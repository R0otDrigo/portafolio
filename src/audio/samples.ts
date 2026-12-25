// Instrumentos calculados una sola vez y tocados como muestras: suenan mejor que un puñado
// de osciladores y casi no gastan procesador al repetirse. Cada nota se genera cuando hace falta.
import { hz, memo, normalize, seeded, toBuffer } from './kit'

export type Bank = 'epiano' | 'piano' | 'marimba' | 'vibes' | 'nylon' | 'charango' | 'jazz'
interface Tone { buffer: AudioBuffer; rate: number }

const TAU = Math.PI * 2
const LOW = 22050
const HIGH = 44100

/** Baja los últimos milisegundos hasta cero para que el final no haga clic. */
function endSoft(data: Float32Array, samples: number) {
  const n = data.length
  for (let i = 0; i < samples; i++) data[n - 1 - i] *= i / samples
}

interface Partial { ratio: number; level: number; decay: number }

/** Suma de parciales con caída propia. Cada seno se calcula girando un vector, sin Math.sin. */
function additive(f: number, seconds: number, partials: Partial[], attack: number) {
  const data = new Float32Array(Math.floor(LOW * seconds))
  for (const { ratio, level, decay } of partials) {
    const w = (TAU * f * ratio) / LOW
    if (w > 2.7) continue
    const shrink = Math.exp(-decay / LOW)
    const c = Math.cos(w) * shrink, s = Math.sin(w) * shrink
    let x = level, y = 0
    for (let i = 0; i < data.length; i++) {
      data[i] += y
      const nx = x * c - y * s
      y = x * s + y * c
      x = nx
    }
  }
  const rise = Math.floor(LOW * attack)
  for (let i = 0; i < rise; i++) data[i] *= i / rise
  endSoft(data, 1500)
  return data
}

/** Piano eléctrico por FM: cuerpo redondo y una lengüeta que solo brilla en el ataque. */
function epiano(f: number) {
  const data = new Float32Array(Math.floor(LOW * 3))
  const w = (TAU * f) / LOW
  const tine = f * 14 < 8500 ? 14 : 7
  const slow = 0.75 + f / 700
  for (let i = 0; i < data.length; i++) {
    const t = i / LOW
    const body = Math.sin(w * i + (1.5 * Math.exp(-3.2 * t) + 0.3) * Math.sin(w * i))
    const bell = Math.sin(w * i + 0.75 * Math.exp(-9 * t) * Math.sin(w * tine * i))
    data[i] = (body * 0.72 + bell * 0.4) * Math.exp(-slow * t) * Math.min(1, t / 0.004)
  }
  endSoft(data, 2000)
  return data
}

/** Piano con fieltro: pocos armónicos, dos cuerdas casi iguales y el golpe sordo del macillo. */
function piano(f: number) {
  const partials: Partial[] = []
  for (let k = 1; k <= 9; k++) {
    const ratio = k * Math.sqrt(1 + 0.00035 * k * k)
    const level = k ** -1.1 * Math.exp((-k * f) / 3800)
    const decay = (0.75 + 0.42 * k) * (f / 260) ** 0.45
    partials.push({ ratio, level: level * 0.6, decay }, { ratio: ratio * 1.0007, level: level * 0.4, decay: decay * 0.55 })
  }
  const data = additive(f, 3, partials, 0.003)
  const random = seeded(Math.round(f))
  let low = 0
  for (let i = 0; i < 1800; i++) {
    low += (random() * 2 - 1 - low) * 0.09
    data[i] += low * 0.3 * Math.exp(-i / 380) * Math.min(1, i / 60)
  }
  return data
}

const marimba = (f: number) => additive(f, 1.3, [
  { ratio: 1, level: 1, decay: 3.4 + f / 260 },
  { ratio: 3.93, level: 0.3, decay: 15 },
  { ratio: 9.2, level: 0.12, decay: 40 },
], 0.002)

const vibes = (f: number) => additive(f, 3, [
  { ratio: 1, level: 1, decay: 1.5 },
  { ratio: 2, level: 0.05, decay: 2.4 },
  { ratio: 4, level: 0.24, decay: 4.5 },
  { ratio: 10, level: 0.05, decay: 20 },
], 0.003)

interface Plucked { seconds: number; sustain: number; bright: number; position: number; damp: number }

/** Cuerda pulsada (Karplus-Strong), con el hueco que deja el punto donde se pulsa. */
function pluck(period: number, seed: number, o: Plucked) {
  const data = new Float32Array(Math.floor(HIGH * o.seconds))
  const random = seeded(seed)
  const burst = new Float32Array(period)
  let a = 0, b = 0
  // Dos vueltas al filtro: la segunda ya empieza donde terminó la primera y no deja escalón.
  for (let turn = 0; turn < 2; turn++) {
    const again = seeded(seed)
    for (let i = 0; i < period; i++) {
      a += (again() * 2 - 1 - a) * o.bright
      b += (a - b) * o.bright
      burst[i] = b
    }
  }
  const gap = Math.max(1, Math.round(period * o.position))
  let mean = 0
  for (let i = 0; i < period; i++) mean += (data[i] = burst[i] - burst[(i + period - gap) % period]) / period
  for (let i = 0; i < period; i++) data[i] -= mean
  const f = HIGH / (period + o.damp)
  const loss = 10 ** (-3 / (f * o.sustain))
  for (let i = period; i < data.length; i++) {
    data[i] = loss * ((1 - o.damp) * data[i - period] + o.damp * (i > period ? data[i - period - 1] : 0))
  }
  // El dedo roza la cuerda al soltarla.
  let soft = 0
  for (let i = 0; i < 700; i++) data[i] += (soft += (random() * 2 - 1 - soft) * 0.2) * 0.004 * Math.exp(-i / 130)
  for (let i = 0; i < 40; i++) data[i] *= i / 40
  endSoft(data, 3000)
  return data
}

const STRINGS: Record<'nylon' | 'charango' | 'jazz', Plucked> = {
  nylon: { seconds: 2.2, sustain: 2.6, bright: 0.42, position: 0.22, damp: 0.5 },
  jazz: { seconds: 1.8, sustain: 2.2, bright: 0.24, position: 0.3, damp: 0.5 },
  charango: { seconds: 1.1, sustain: 1.1, bright: 0.52, position: 0.18, damp: 0.4 },
}

function string(bank: 'nylon' | 'charango' | 'jazz', midi: number): Tone {
  const near = midi - (midi % 2)
  const o = STRINGS[bank]
  const period = Math.round(HIGH / hz(near) - o.damp)
  const buffer = memo(`${bank}${near}`, () => {
    const data = pluck(period, near * 7 + 1, o)
    if (bank === 'charango') {
      // Cuerdas dobles: la segunda, una fracción de tono al lado.
      const twin = pluck(period, near * 7 + 2, o)
      for (let i = 0; i < data.length; i++) {
        const x = Math.max(0, i - 260) * 1.0035
        const k = Math.floor(x)
        if (k + 1 < twin.length) data[i] = data[i] * 0.6 + (twin[k] + (twin[k + 1] - twin[k]) * (x - k)) * 0.5
      }
    }
    normalize(data, 1)
    return toBuffer([data], HIGH)
  })
  return { buffer, rate: hz(midi) / (HIGH / (period + o.damp)) }
}

const MADE = { epiano, piano, marimba, vibes }

/** Nota de un instrumento. Se genera una de cada tres y las vecinas se afinan con la velocidad. */
export function tone(bank: Bank, midi: number): Tone {
  if (bank === 'nylon' || bank === 'charango' || bank === 'jazz') return string(bank, midi)
  const near = Math.round(midi / 3) * 3
  const buffer = memo(`${bank}${near}`, () => {
    const data = MADE[bank](hz(near))
    normalize(data, 1)
    return toBuffer([data], LOW)
  })
  return { buffer, rate: 2 ** ((midi - near) / 12) }
}

// ---------- Voces ----------

export type Vowel = 'e' | 'o' | 'a'
export type Choir = 'grupo' | 'solista'
interface Singer { size: number; octave: number; cents: number; late: number; side: number; level: number }

/** Resonancias [frecuencia, ancho] de cada vocal y desde dónde llega la boca. */
const MOUTH: Record<Vowel, { to: [number, number][]; from: number[] }> = {
  a: { to: [[790, 90], [1250, 100], [2650, 140], [3500, 200]], from: [560, 1350] },
  e: { to: [[500, 70], [1820, 110], [2520, 150], [3500, 200]], from: [420, 1500] },
  o: { to: [[470, 70], [860, 90], [2450, 150], [3300, 200]], from: [600, 1080] },
}
const SINGERS: Record<Choir, Singer[]> = {
  // Dos hombres abajo y una mujer arriba, nunca del todo juntos: gente, no un aparato.
  grupo: [
    { size: 0.95, octave: -12, cents: -7, late: 0, side: 0.35, level: 1 },
    { size: 1.02, octave: -12, cents: 9, late: 0.017, side: 0.7, level: 0.8 },
    { size: 1.15, octave: 0, cents: 3, late: 0.009, side: 0.5, level: 0.6 },
  ],
  solista: [
    { size: 1.14, octave: 0, cents: -4, late: 0, side: 0.35, level: 1 },
    { size: 1.17, octave: 0, cents: 7, late: 0.013, side: 0.65, level: 0.75 },
  ],
}

function voice(f: number, vowel: Vowel, who: Singer, seed: number, length: number) {
  const out = new Float32Array(length)
  const random = seeded(seed)
  const { to, from } = MOUTH[vowel]
  const state = to.map(() => [0, 0])
  const coef = to.map(() => [0, 0, 0])
  let last = 0, phase = 0, flow = 0, turn = 0, wander = 0, shake = 1, breath = 0
  const vibrato = 5.2 + random() * 0.5
  for (let i = 0; i < length; i++) {
    const t = i / LOW - who.late
    if (t < 0) continue
    // Lo que cambia despacio se recalcula cada 32 muestras.
    if (i % 32 === 0 && t < 0.4) {
      // La boca llega a la vocal en vez de aparecer ya puesta.
      const k = Math.exp(-t / 0.055)
      to.forEach(([centre, width], n) => {
        const c = (centre + (n < 2 ? (from[n] - centre) * k : 0)) * who.size
        const r = Math.exp((-Math.PI * width) / LOW)
        coef[n][2] = -r * r
        coef[n][1] = 2 * r * Math.cos((TAU * c) / LOW)
        coef[n][0] = 1 - coef[n][1] - coef[n][2]
      })
    }
    if (i % 32 === 0) {
      wander += (random() * 2 - 1 - wander) * 0.02
      const ease = Math.min(1, Math.max(0, (t - 0.2) / 0.3))
      const drift = -1.1 * Math.exp(-t / 0.04) + ease * 0.28 * Math.sin(TAU * vibrato * t) + wander * 0.5 + who.cents / 100
      turn = (f * 2 ** (drift / 12)) / LOW
    }
    const before = phase
    phase = (phase + turn * shake) % 1
    if (phase < before) shake = 1 + (random() - 0.5) * 0.012
    // Pulso de la glotis: abre despacio, cierra rápido y descansa.
    const open = phase < 0.42 ? 0.5 - 0.5 * Math.cos((Math.PI * phase) / 0.42) : phase < 0.62 ? Math.cos((Math.PI / 2) * ((phase - 0.42) / 0.2)) : 0
    breath += (random() * 2 - 1 - breath) * 0.7
    const h = t < 0.1 ? Math.exp(-(((t - 0.022) / 0.018) ** 2)) : 0
    const voiced = Math.min(1, Math.max(0, (t - 0.018) / 0.03))
    const now = open * voiced + breath * (0.012 + 0.03 * open * voiced + 0.1 * h)
    let x = now - flow
    flow = now
    for (let n = 0; n < coef.length; n++) {
      const s = state[n], c = coef[n]
      const y = c[0] * x + c[1] * s[0] + c[2] * s[1]
      s[1] = s[0]
      s[0] = y
      x = y
    }
    // Presencia: sin este realce la voz suena detrás de una puerta.
    out[i] = x - 0.82 * last
    last = x
  }
  return out
}

/** Distancia entre las notas que de verdad se generan; las demás salen de la vecina. */
export const spacing = (bank: Bank) => (bank in STRINGS ? 2 : 3)

/** Sílaba cantada por un grupo o por una solista doblada. Dura 0.95 s; quien la toca la corta. */
export const sung = (choir: Choir, vowel: Vowel, midi: number) => memo(`${choir}${vowel}${midi}`, () => {
  const length = Math.floor(LOW * 0.95)
  const left = new Float32Array(length)
  const right = new Float32Array(length)
  SINGERS[choir].forEach((who, n) => {
    const take = voice(hz(midi + who.octave), vowel, who, midi * 31 + n * 7 + vowel.charCodeAt(0), length)
    normalize(take, 1)
    for (let i = 0; i < length; i++) {
      left[i] += take[i] * who.level * (1 - who.side)
      right[i] += take[i] * who.level * who.side
    }
  })
  let max = 1e-9
  for (let i = 0; i < length; i++) max = Math.max(max, Math.abs(left[i]), Math.abs(right[i]))
  for (let i = 0; i < length; i++) { left[i] /= max; right[i] /= max }
  endSoft(left, 1500)
  endSoft(right, 1500)
  return toBuffer([left, right], LOW)
})

/** Polvo de vinilo: siseo opaco y chasquidos sueltos, en un bucle largo. */
export const vinyl = () => memo('vinilo', () => {
  const random = seeded(33)
  const seconds = 11
  const channels = [0, 1].map(() => {
    const data = new Float32Array(LOW * seconds)
    let low = 0
    for (let i = 0; i < data.length; i++) data[i] = (low += (random() * 2 - 1 - low) * 0.25) * 0.1
    // El siseo se une consigo mismo al dar la vuelta.
    const fade = 3000
    for (let i = 0; i < fade; i++) data[data.length - fade + i] = data[data.length - fade + i] * (1 - i / fade) + data[fade - i] * (i / fade)
    return data
  })
  for (let n = 0; n < seconds * 5; n++) {
    const at = Math.floor(random() * (LOW * seconds - 400))
    const loud = 0.12 + 0.88 * random() ** 4
    const side = 0.25 + random() * 0.5
    const f = 0.35 + random() * 0.5
    for (let i = 0; i < 200; i++) {
      const v = Math.sin(i * f) * Math.exp(-i / (9 + 14 * loud)) * loud
      channels[0][at + i] += v * (1 - side)
      channels[1][at + i] += v * side
    }
  }
  channels.forEach((c) => normalize(c, 1))
  return toBuffer(channels, LOW)
})
