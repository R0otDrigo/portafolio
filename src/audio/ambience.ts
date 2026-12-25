import {
  conga, hiss, kick, lead, note, pad, rim, roundBass, sawBass, snare, stab, synthPluck, type Hit,
} from './instruments'
import { Patch, glide, hz, noise, pick, pluckEnv, rand, type Bus } from './kit'
import { spacing, tone, vinyl, type Bank } from './samples'
import type { AmbienceId } from './types'

/** Lo que tiene a mano cada ambiente: una base que suena siempre y sucesos sueltos. */
interface Stage {
  ctx: BaseAudioContext
  bed: Patch
  dry: AudioNode
  room: AudioNode
  start: number
  /** Deja listas las notas de un instrumento antes de que hagan falta, una por revisión. */
  warm(bank: Bank, from: number, to: number): void
  /** Repite un suceso; la función devuelve los segundos hasta el siguiente. */
  every(first: number, fire: (at: number) => number): void
}

export interface Ambience {
  /** Programa los sucesos que caen antes de `until`. */
  tick(now: number, until: number): void
  fade(to: number, at: number, seconds: number): void
  free(): void
}

// ---------- Partitura ----------

type Note = readonly [step: number, midi: number, length: number]
type Bars<T> = readonly (readonly T[])[]

interface Moment {
  at: number
  /** Duración de una semicorchea. */
  s: number
  step: number
  bar: number
  /** Vuelta de ocho compases en la que va la pieza. */
  round: number
}

interface Song {
  bpm: number
  /** Cuánto se retrasan las semicorcheas débiles, en fracción de paso. */
  swing?: number
  /** Las piezas de una misma familia siguen el compás de la otra al cambiar de escritorio. */
  family?: string
}

const families = new WeakMap<BaseAudioContext, Map<string, { owner: Stage; n: number; next: number }>>()

function score(s: Stage, { bpm, swing = 0, family }: Song, play: (m: Moment) => void) {
  const length = 15 / bpm
  let shared = families.get(s.ctx)
  if (!shared) families.set(s.ctx, (shared = new Map()))
  const last = family ? shared.get(family) : undefined
  let n = 0
  s.every(last && last.next > s.start - 0.4 ? 0.01 : 0.5, (at) => {
    if (family) {
      const other = shared.get(family)
      if (other && other.owner !== s && other.next > at - 0.4) {
        n = other.n
        other.owner = s
        if (other.next > at) return other.next - at
      }
    }
    const step = n % 16
    play({ at: at + (step % 2 ? swing * length : 0), s: length, step, bar: Math.floor(n / 16) % 8, round: Math.floor(n / 128) })
    n++
    if (family) shared.set(family, { owner: s, n, next: at + length })
    return length
  })
}

/** Recorre las notas de un compás que caen en este paso. */
function line(m: Moment, bars: Bars<Note>, play: (midi: number, seconds: number, at: number) => void) {
  for (const [step, midi, length] of bars[m.bar]) if (step === m.step) play(midi, length * m.s, m.at)
}

const human = (level: number, spread = 0.12) => level * rand(1 - spread, 1 + spread)

/** Entrada a un canal con su volumen, su filtro, su parte de sala y su envío al eco. */
function channel(s: Stage, level: number, { room = 0.25, pan = 0, cut = 0, send = null as AudioNode | null } = {}) {
  const out = s.bed.pan(pan, s.dry)
  if (room) out.connect(s.bed.gain(room, s.room))
  const g = s.bed.gain(level, out)
  if (send) g.connect(send)
  return cut ? s.bed.filter('lowpass', cut, 0.5, g) : g
}

/** Eco con repeticiones cada vez más opacas. Devuelve dónde enviarle sonido. */
function echo(s: Stage, seconds: number, feedback: number, level: number, tone = 2000) {
  const out = s.bed.pan(0.25, s.dry)
  out.connect(s.bed.gain(0.4, s.room))
  const delay = s.bed.add(new DelayNode(s.ctx, { maxDelayTime: 2, delayTime: seconds }), out)
  const damp = s.bed.filter('lowpass', tone, 0.5, s.bed.gain(feedback, delay))
  delay.connect(damp)
  return s.bed.gain(level, delay)
}

/** Acorde tocado por una mano: las notas no caen exactamente juntas. */
function strum(s: Stage, out: AudioNode, at: number, bank: Bank, chord: readonly number[], level: number, hold: number, spread = 0.011) {
  chord.forEach((midi, i) => note(s.ctx, out, at + i * spread, bank, midi, human(level, 0.1), hold, 0.3))
}

// ---------- Capas de paisaje ----------

function wind(s: Stage, center: number, level: number, speed: number, pan = 0) {
  const g = s.bed.gain(level, s.bed.pan(pan, s.dry))
  s.bed.lfo(speed, level * 0.55, g.gain, s.start)
  s.bed.lfo(speed * 2.7, level * 0.2, g.gain, s.start)
  const f = s.bed.filter('bandpass', center, 0.9, g)
  s.bed.lfo(speed * 0.8, center * 0.4, f.frequency, s.start)
  s.bed.buffer(noise('pink'), f, s.start)
}

function insects(s: Stage, f: number, level: number, trill: number, pan: number) {
  const swell = s.bed.gain(level, s.bed.pan(pan, s.dry))
  s.bed.lfo(rand(0.06, 0.1), level * 0.8, swell.gain, s.start)
  const chop = s.bed.gain(0.5, swell)
  s.bed.lfo(trill, 0.5, chop.gain, s.start)
  s.bed.buffer(noise('white'), s.bed.filter('bandpass', f, 14, chop), s.start)
}

function bird(s: Stage, at: number) {
  const p = new Patch(s.ctx, s.room)
  const pan = p.pan(rand(-0.8, 0.8), s.room)
  pan.connect(p.gain(0.35, s.dry))
  const g = p.gain(0, pan)
  g.gain.setValueAtTime(0, at)
  const o = p.osc('sine', 1500, g, at)
  const base = rand(1250, 2100)
  const level = rand(0.035, 0.06)
  const calls = pick([
    // [inicio, duración, tono inicial, tono final]
    [[0, 0.13, 1, 1.35], [0.2, 0.13, 1.05, 1.4], [0.42, 0.26, 1.5, 0.95]],
    [[0, 0.32, 1.1, 0.8], [0.45, 0.42, 0.82, 1.05]],
    [[0, 0.06, 1.2, 1.5], [0.09, 0.06, 1.2, 1.5], [0.18, 0.06, 1.2, 1.5], [0.27, 0.06, 1.2, 1.5], [0.36, 0.15, 1.4, 1]],
  ])
  let end = at
  for (const [delay, length, from, to] of calls as [number, number, number, number][]) {
    const t = at + delay
    end = t + length
    o.frequency.setValueAtTime(base * from, t)
    o.frequency.exponentialRampToValueAtTime(base * to, end)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(level, t + length * 0.3)
    g.gain.linearRampToValueAtTime(0, end)
  }
  o.stop(end + 0.05)
}

function drop(s: Stage, at: number, level: number) {
  const p = new Patch(s.ctx, s.dry)
  const pan = p.pan(rand(-0.5, 0.5))
  pan.connect(p.gain(0.5, s.room))
  const g = p.gain(0, pan)
  const f = rand(420, 800)
  const o = p.osc('sine', f, g, at, pluckEnv(g.gain, at, level, 0.004, 0.12))
  o.frequency.setValueAtTime(f, at)
  o.frequency.exponentialRampToValueAtTime(f * 1.9, at + 0.07)
}

function kalimba(s: Stage, at: number, midi: number, level: number, pan: number) {
  const p = new Patch(s.ctx, s.dry)
  const out = p.pan(pan)
  out.connect(p.gain(0.5, s.room))
  for (const [ratio, k, decay] of [[1, 1, 0.75], [3.02, 0.13, 0.16], [5.9, 0.05, 0.07]] as const) {
    const g = p.gain(0, out)
    p.osc('sine', hz(midi) * ratio, g, at, pluckEnv(g.gain, at, level * k, 0.004, decay))
  }
}

// ---------- Batería suave ----------

const KIT = {
  kick: kick(50, 0.26, 2.6),
  brush: snare(185, 0.45, 0.13, 1900),
  snare: snare(180, 0.55, 0.2, 1700),
  hat: hiss('highpass', 7600, 0.5, 0.04, 0.002, 0.2),
  open: hiss('highpass', 7000, 0.5, 0.16, 0.004, 0.2),
  shaker: hiss('bandpass', 5600, 0.8, 0.07, 0.016, -0.25),
  bombo: conga(92, 0.3, 0.1),
  rim,
} satisfies Record<string, Hit>

// ---------- Piezas ----------

/**
 * El tema de la web: sube tres notas y queda en el aire. En inicio y perfil termina sin resolver
 * (Sol suspendido); en contacto las mismas notas llegan por fin a Do.
 */
const THEME: Bars<Note> = [
  [[4, 72, 2], [6, 74, 2], [8, 76, 7]],
  [[2, 79, 4], [6, 74, 9]],
  [[4, 71, 2], [6, 74, 2], [8, 76, 7]],
  [[2, 72, 4], [6, 71, 2], [8, 69, 7]],
  [[4, 72, 2], [6, 74, 2], [8, 76, 7]],
  [[2, 79, 4], [6, 74, 4], [10, 76, 5]],
  [[2, 76, 4], [6, 74, 2], [8, 72, 7]],
  [[4, 72, 2], [6, 74, 10]],
]
/** Fa · Sol · Mi menor · La menor · Fa · Sol · La menor · Sol suspendido. */
const NIGHT = {
  chords: [[57, 60, 64, 67], [57, 59, 62, 67], [59, 62, 64, 67], [57, 60, 64, 67], [57, 60, 64, 67], [57, 59, 62, 67], [57, 60, 64, 67], [60, 62, 67, 69]],
  roots: [41, 43, 40, 45, 41, 43, 45, 43],
}
const NIGHT_SONG: Song = { bpm: 84, family: 'noche' }

function nightBass(s: Stage, out: AudioNode, m: Moment) {
  const root = NIGHT.roots[m.bar]
  if (m.step === 0) roundBass(s.ctx, out, m.at, root, m.s * 5.5, 0.3)
  if (m.step === 6) roundBass(s.ctx, out, m.at, root, m.s * 1.6, 0.2)
  if (m.step === 10) roundBass(s.ctx, out, m.at, root, m.s * 4, 0.25)
}

/** Aula: lo-fi en Fa mayor. Cada acorde lleva séptima y novena. */
const AULA = {
  chords: [[57, 60, 62, 65], [55, 57, 60, 64], [58, 62, 65, 69], [58, 62, 64, 69], [57, 60, 64, 67], [54, 60, 63, 69], [58, 62, 65, 69], [58, 62, 65, 67]],
  bass: [
    [[0, 34, 6], [7, 41, 2], [10, 46, 3], [14, 34, 2]],
    [[0, 33, 6], [7, 40, 2], [10, 33, 4], [15, 32, 1]],
    [[0, 31, 6], [7, 38, 2], [10, 43, 3], [14, 31, 2]],
    [[0, 36, 6], [7, 43, 2], [10, 36, 3], [14, 40, 2]],
    [[0, 41, 6], [7, 36, 2], [10, 41, 3], [14, 40, 2]],
    [[0, 38, 6], [7, 45, 2], [10, 38, 3], [14, 33, 2]],
    [[0, 31, 6], [7, 38, 2], [10, 43, 3], [14, 38, 2]],
    [[0, 36, 6], [8, 36, 2], [11, 43, 2], [14, 36, 2]],
  ] as Bars<Note>,
  /** Motivo: La-Do y un salto que cambia en cada acorde. */
  tune: [
    [[2, 69, 2], [4, 72, 2], [6, 74, 7]],
    [[2, 69, 2], [4, 72, 2], [6, 76, 5], [12, 72, 3]],
    [[2, 69, 2], [4, 72, 2], [6, 77, 4], [11, 76, 1], [12, 74, 4]],
    [[4, 72, 2], [6, 69, 2], [8, 67, 6]],
    [[2, 69, 2], [4, 72, 2], [6, 79, 7]],
    [[2, 78, 2], [4, 75, 2], [6, 72, 2], [8, 69, 6]],
    [[0, 70, 2], [2, 74, 2], [4, 77, 3], [7, 76, 1], [8, 74, 6]],
    [[2, 72, 2], [4, 70, 2], [6, 69, 2], [8, 67, 6]],
  ] as Bars<Note>,
  /** La respuesta: solo en los compases pares, más abajo y con aire. */
  answer: [
    [],
    [[6, 67, 1], [7, 69, 3], [10, 72, 2], [12, 76, 4]],
    [],
    [[6, 74, 1], [7, 72, 3], [10, 69, 2], [12, 67, 4]],
    [],
    [[6, 66, 1], [7, 69, 3], [10, 72, 2], [12, 75, 4]],
    [[0, 74, 6]],
    [[6, 65, 1], [7, 67, 3], [10, 70, 2], [12, 72, 4]],
  ] as Bars<Note>,
}

/** Solcito: rasgueo punteado en Sol mayor con aire de huayno. */
const SOL = {
  // Bajo, y tres cuerdas agudas.
  chords: [[43, 59, 62, 67], [42, 57, 62, 66], [40, 59, 64, 67], [48, 60, 64, 67], [47, 59, 62, 67], [45, 57, 60, 64], [48, 60, 64, 67], [43, 59, 62, 67]],
  /** Segundo bajo del compás: siempre otra nota del acorde. */
  low: [50, 45, 47, 43, 50, 40, 50, 50],
  tune: [
    [[0, 74, 2], [2, 76, 1], [3, 74, 1], [4, 71, 4], [8, 74, 2], [10, 76, 2], [12, 79, 4]],
    [[0, 78, 2], [2, 76, 2], [4, 74, 3], [7, 71, 1], [8, 69, 6]],
    [[0, 71, 2], [2, 74, 1], [3, 71, 1], [4, 67, 4], [8, 71, 2], [10, 74, 2], [12, 76, 4]],
    [[0, 74, 2], [2, 71, 2], [4, 67, 8]],
    [[0, 74, 2], [2, 76, 1], [3, 74, 1], [4, 71, 4], [8, 74, 2], [10, 76, 2], [12, 79, 4]],
    [[0, 81, 3], [3, 79, 1], [4, 76, 6], [12, 74, 2], [14, 76, 2]],
    [[0, 79, 2], [2, 76, 2], [4, 72, 4], [8, 74, 2], [10, 71, 2], [12, 69, 4]],
    [[0, 71, 2], [2, 69, 1], [3, 71, 1], [4, 67, 9]],
  ] as Bars<Note>,
}

/** Plaza: Re mayor, una figura de marimba 3-3-2 que no cambia y un piano que ordena encima. */
const PLAZA = {
  figure: [[62, 66, 69, 74], [62, 66, 69, 76], [62, 66, 71, 74], [61, 66, 71, 74], [62, 67, 71, 74], [62, 66, 71, 74], [59, 64, 67, 74], [62, 64, 69, 74]],
  roots: [38, 38, 47, 47, 43, 43, 40, 45],
  tune: [
    [[0, 78, 6], [6, 76, 2], [8, 74, 8]],
    [[0, 69, 4], [4, 74, 4], [8, 76, 8]],
    [[0, 78, 6], [6, 76, 2], [8, 74, 8]],
    [[0, 71, 4], [4, 73, 4], [8, 74, 8]],
    [[0, 79, 6], [6, 78, 2], [8, 74, 8]],
    [[0, 71, 4], [4, 74, 4], [8, 78, 8]],
    [[0, 76, 6], [6, 74, 2], [8, 71, 8]],
    [[0, 69, 4], [4, 71, 4], [8, 74, 8]],
  ] as Bars<Note>,
}

/** Rodfiles: el tema de la web, en La menor y con pulso. */
const ROD = {
  chords: [[57, 60, 64, 67], [57, 60, 64, 67], [57, 60, 64, 69], [57, 60, 64, 69], [57, 60, 62, 65], [57, 62, 65, 69], [55, 59, 62, 64], [55, 59, 62, 64]],
  roots: [45, 45, 41, 41, 38, 38, 40, 43],
  tune: [
    [[4, 72, 2], [6, 74, 2], [8, 76, 7]],
    [[2, 79, 4], [6, 76, 8]],
    [[4, 72, 2], [6, 74, 2], [8, 76, 4], [12, 72, 4]],
    [[0, 69, 10]],
    [[4, 69, 2], [6, 72, 2], [8, 74, 7]],
    [[2, 77, 4], [6, 74, 8]],
    [[4, 71, 2], [6, 74, 2], [8, 76, 7]],
    [[2, 74, 4], [6, 71, 8]],
  ] as Bars<Note>,
}

const scenes: Record<AmbienceId, (s: Stage) => void> = {
  /** Downtempo nocturno, 84 BPM: colchón analógico, bajo redondo y el tema con eco. */
  inicio(s) {
    const send = echo(s, 45 / 84, 0.38, 0.4)
    const pads = channel(s, 0.038, { room: 0.35 })
    const bass = channel(s, 0.4, { room: 0 })
    const drums = channel(s, 0.8, { room: 0.18 })
    const arps = channel(s, 0.18, { room: 0.35, pan: -0.25, send })
    const tune = channel(s, 0.14, { room: 0.4, pan: 0.1, send })
    score(s, NIGHT_SONG, (m) => {
      const r = m.round % 4
      const { at, step, bar } = m
      const chord = NIGHT.chords[bar]
      if (step === 0) pad(s.ctx, pads, at, chord, m.s * 15.5, 1, 1900 + 500 * (r % 2))
      nightBass(s, bass, m)
      // El arpegio descansa mientras el tema se estrena y vuelve para llenarlo.
      if (step % 2 === 0 && (r === 1 || r === 3 || step >= 8)) {
        synthPluck(s.ctx, arps, at, chord[[0, 1, 2, 3, 2, 1, 3, 2][step / 2]] + 12, human(0.8), 2800 + 300 * bar)
      }
      if (r !== 1) line(m, THEME, (midi, hold, t) => lead(s.ctx, tune, t, midi - (r === 3 ? 12 : 0), hold, 1, 4000))
      if (m.round && r !== 0) {
        if (step === 0 || (step === 10 && bar % 2)) KIT.kick(s.ctx, drums, at, 0.50)
        if (step === 8) KIT.snare(s.ctx, drums, at, 0.64)
        if (step % 4 === 2) KIT.hat(s.ctx, drums, at, human(0.24, 0.25))
      }
    })
  },

  /** La misma noche, más cerca: el tema pasa al piano eléctrico y entra una batería de escobillas. */
  perfil(s) {
    const send = echo(s, 45 / 84, 0.32, 0.4)
    const pads = channel(s, 0.025, { room: 0.35 })
    const bass = channel(s, 0.4, { room: 0 })
    const drums = channel(s, 0.7, { room: 0.18 })
    const keys = channel(s, 0.11, { room: 0.25, pan: -0.15, cut: 5500 })
    const tune = channel(s, 0.24, { room: 0.35, pan: 0.15, cut: 6500, send })
    s.warm('epiano', 57, 79)
    score(s, { ...NIGHT_SONG, swing: 0.1 }, (m) => {
      const r = m.round % 3
      const { at, step, bar } = m
      const chord = NIGHT.chords[bar]
      if (step === 0) pad(s.ctx, pads, at, chord, m.s * 15.5, 1, 1500)
      if (step === 0) strum(s, keys, at, 'epiano', chord, 0.8, m.s * 6)
      if (step === 10) strum(s, keys, at, 'epiano', chord.slice(1), 0.5, m.s * 4)
      nightBass(s, bass, m)
      if (r !== 1) line(m, THEME, (midi, hold, t) => note(s.ctx, tune, t, 'epiano', midi, human(0.85), hold, 0.4))
      else if (step % 4 === 2) note(s.ctx, tune, at, 'vibes', chord[[1, 3, 2, 3][(step - 2) / 4]] + 12, human(0.5), 0.8)
      if (step === 0 || step === 10) KIT.kick(s.ctx, drums, at, step ? 0.32 : 0.47)
      if (step === 4 || step === 12) KIT.brush(s.ctx, drums, at + 0.008, human(0.48))
      if (step % 2 === 0) KIT.shaker(s.ctx, drums, at, human(step % 4 ? 0.4 : 0.22, 0.2))
    })
  },

  /** Lo-fi de estudio, 80 BPM con swing. */
  aula(s) {
    const keys = s.bed.gain(1, channel(s, 0.14, { room: 0.22, cut: 5000 }))
    // Trémolo leve del piano eléctrico.
    s.bed.lfo(4.2, 0.12, keys.gain, s.start)
    const bass = channel(s, 0.4, { room: 0 })
    const drums = channel(s, 0.7, { room: 0.12, cut: 11000 })
    const tune = channel(s, 0.4, { room: 0.35, pan: 0.18, cut: 5500, send: echo(s, 45 / 80, 0.3, 0.3, 1500) })
    s.bed.buffer(vinyl(), s.bed.filter('lowpass', 5000, 0.5, s.bed.gain(0.022, s.dry)), s.start)
    s.warm('epiano', 54, 69)
    s.warm('jazz', 66, 78)
    score(s, { bpm: 80, swing: 0.24 }, (m) => {
      // 0 estreno · 1 respuesta · 2 tema con vibráfono · 3 respiro sin batería · 4 vuelve
      const r = m.round % 5
      const { at, step, bar } = m
      const chord = AULA.chords[bar]
      const quiet = r === 3
      if (quiet) {
        if (step % 2 === 0 && step < 14) note(s.ctx, keys, at, 'epiano', chord[[0, 2, 1, 3, 2, 1, 3][step / 2]], human(1), 1.4, 0.5)
      } else {
        if (step === 0) strum(s, keys, at, 'epiano', chord, 0.85, m.s * 6.5)
        if (step === (bar % 2 ? 10 : 7)) strum(s, keys, at, 'epiano', chord, 0.55, m.s * (bar % 2 ? 4 : 2))
        // El último compás cambia a mitad de camino: Do suspendido y luego con novena bemol.
        if (step === 14 && bar === 7) strum(s, keys, at, 'epiano', [58, 61, 64, 67], 0.6, m.s * 2)
      }
      if (!quiet || step === 0) line(m, AULA.bass, (midi, hold, t) => roundBass(s.ctx, bass, t, midi < 33 ? midi + 12 : midi, hold * 0.9, quiet ? 0.2 : 0.3))
      if (r === 1 || r === 4) line(m, AULA.answer, (midi, hold, t) => note(s.ctx, tune, t, 'jazz', midi, human(0.8), hold))
      else if (r !== 3) line(m, AULA.tune, (midi, hold, t) => note(s.ctx, tune, t + rand(0, 0.012), r ? 'vibes' : 'jazz', midi, human(r ? 0.5 : 0.85), hold, 0.3))
      if (quiet) return
      if (step === 0 || step === 10) KIT.kick(s.ctx, drums, at, human(0.50, 0.05))
      if (step === 7 && bar % 2) KIT.kick(s.ctx, drums, at, 0.29)
      if (step === 4 || step === 12) {
        // La caja llega un pelo tarde: ahí está la pereza del lo-fi.
        KIT.brush(s.ctx, drums, at + 0.014, human(0.67, 0.06))
        if (r !== 1) KIT.rim(s.ctx, drums, at + 0.014, 0.12)
      }
      if (step === 15 && bar % 4 === 3) KIT.brush(s.ctx, drums, at, 0.26)
      if (step % 2 === 0) KIT.hat(s.ctx, drums, at, human(step % 4 ? 0.28 : 0.18, 0.2))
      else if ((step === 3 || step === 11) && r !== 0) KIT.hat(s.ctx, drums, at, human(0.12, 0.3))
      if (step === 14 && bar % 2 && r > 1) KIT.open(s.ctx, drums, at, 0.13)
    })
  },

  /** Guitarra y charango, 92 BPM: mañana de mercado. */
  solcito(s) {
    const guitar = channel(s, 0.24, { room: 0.25, pan: -0.15, cut: 4000 })
    const bass = channel(s, 0.24, { room: 0 })
    const high = channel(s, 0.32, { room: 0.35, pan: 0.25, cut: 6000, send: echo(s, 45 / 92, 0.22, 0.2) })
    const drums = channel(s, 0.65, { room: 0.2 })
    s.warm('nylon', 42, 66)
    s.warm('charango', 66, 80)
    score(s, { bpm: 92, swing: 0.08 }, (m) => {
      const r = m.round % 4
      const { at, step, bar } = m
      const [low, a, b, c] = bar === 6 && step >= 8 ? [50, 57, 62, 66] : SOL.chords[bar]
      const strike = (midi: number, level: number, hold: number) => note(s.ctx, guitar, at + rand(0, 0.006), 'nylon', midi, human(level), hold * m.s, 0.3)
      if (step === 0) strike(low, 1, 7)
      if (step === 0) roundBass(s.ctx, bass, at, low, m.s * 6, 0.3)
      if (step === 8) strike(SOL.low[bar], 0.85, 7)
      const finger = [0, 0, a, 0, c, 0, b, a, 0, 0, a, 0, c, 0, b, 0][step]
      if (finger) strike(finger, step === 4 || step === 12 ? 0.7 : 0.5, 6)
      if (r !== 1) line(m, SOL.tune, (midi, hold, t) => {
        note(s.ctx, high, t, 'charango', midi, human(0.9, 0.08), hold, 0.2)
        // En la última vuelta se suma la voz de abajo en los apoyos.
        if (r === 3 && hold > 0.4) note(s.ctx, high, t + 0.01, 'charango', midi - 12, 0.5, hold, 0.2)
      })
      if (!m.round) return
      if (step === 0) KIT.bombo(s.ctx, drums, at, 0.6)
      if ((step === 6 || step === 8) && r !== 1) KIT.bombo(s.ctx, drums, at, step === 6 ? 0.3 : 0.45)
      if (step % 4 !== 1) KIT.shaker(s.ctx, drums, at, human(step % 4 === 0 ? 0.4 : 0.22, 0.2))
    })
  },

  /** Marimba y piano con fieltro, 92 BPM. */
  plaza(s) {
    const wood = channel(s, 0.26, { room: 0.3, pan: -0.25 })
    const keys = channel(s, 0.26, { room: 0.35, pan: 0.1, cut: 8000 })
    const drums = channel(s, 0.75, { room: 0.15 })
    s.warm('piano', 39, 78)
    s.warm('marimba', 60, 75)
    score(s, { bpm: 92 }, (m) => {
      const r = m.round % 4
      const { at, step, bar } = m
      const place = [0, 3, 6, 8, 11, 14].indexOf(step)
      if (place >= 0) note(s.ctx, wood, at, 'marimba', PLAZA.figure[bar][[0, 2, 1, 3, 2, 1][place]], human(place % 3 ? 0.65 : 0.9, 0.08), 0.7)
      const root = PLAZA.roots[bar]
      if (step === 0) {
        note(s.ctx, keys, at, 'piano', root, 0.75, m.s * 15, 0.5)
        note(s.ctx, keys, at + 0.01, 'piano', root + 12, 0.35, m.s * 15, 0.5)
      }
      if (step === 8) note(s.ctx, keys, at, 'piano', root + 7, 0.4, m.s * 8, 0.5)
      if (r !== 2) line(m, PLAZA.tune, (midi, hold, t) => {
        // Primero solo los compases impares; después, la frase entera.
        if (r === 1 && bar % 4 === 3) return
        note(s.ctx, keys, t, 'piano', midi, human(0.8, 0.08), hold, 0.5)
        if (r === 3 && step === 0) note(s.ctx, keys, t + 0.012, 'piano', midi + 12, 0.25, hold, 0.5)
      })
      else if (step % 4 === 2) note(s.ctx, wood, at, 'marimba', PLAZA.figure[bar][3 - ((step - 2) / 4) % 4] + 12, human(0.4), 0.5)
      if (!m.round) return
      if (step === 0 || step === 8) KIT.kick(s.ctx, drums, at, 0.29)
      if (step === 4 || step === 12) KIT.rim(s.ctx, drums, at, 0.12)
      if (step % 2 === 0) KIT.shaker(s.ctx, drums, at, human(0.26, 0.2))
    })
  },

  /** La noche del inicio con pulso, 96 BPM: arpegio de semicorcheas que se abre y se cierra. */
  rodfiles(s) {
    const send = echo(s, 45 / 96, 0.35, 0.3)
    const pads = channel(s, 0.033, { room: 0.35 })
    const bass = channel(s, 0.2, { room: 0 })
    const drums = channel(s, 0.6, { room: 0.12 })
    const arps = channel(s, 0.17, { room: 0.22, pan: -0.2, send })
    const tune = channel(s, 0.13, { room: 0.4, pan: 0.15, send })
    score(s, { bpm: 96 }, (m) => {
      const r = m.round % 4
      const { at, step, bar } = m
      const chord = ROD.chords[bar]
      if (step === 0) pad(s.ctx, pads, at, chord, m.s * 15.5, 1, 1800)
      const cell = [0, 2, 1, 3, 2, -1, 3, 1, 0, 2, 1, 3, -1, 2, 3, 2][step]
      if (cell >= 0) synthPluck(s.ctx, arps, at, chord[cell] + (step >= 8 && cell === 0 ? 24 : 12), human(step % 4 ? 0.6 : 0.85, 0.08), 1500 + 1900 * Math.sin((Math.PI * (bar + step / 16)) / 8), 0.3)
      const root = ROD.roots[bar]
      const hit = [0, 3, 6, 8, 11, 14].indexOf(step)
      if (hit >= 0) sawBass(s.ctx, bass, at, root + (step === 14 ? 12 : 0), m.s * 1.8, hit ? 0.7 : 0.9, 1100)
      if (r === 0 || r === 2) line(m, ROD.tune, (midi, hold, t) => lead(s.ctx, tune, t, midi, hold, 1, 4000))
      if (r === 3 && step % 8 === 4) stab(s.ctx, pads, at, chord, m.s, 1.2, 1600)
      if (step === 0 || step === 8 || (step === 14 && bar % 2)) KIT.kick(s.ctx, drums, at, step === 14 ? 0.29 : 0.50)
      if (step === 4 || step === 12) KIT.snare(s.ctx, drums, at, 0.58)
      if (step % 4 === 2) KIT.hat(s.ctx, drums, at, human(0.32, 0.15))
      else if (r && step % 2) KIT.hat(s.ctx, drums, at, human(0.12, 0.25))
    })
  },

  /** El mismo tema al piano, 72 BPM: aquí sí termina en Do. */
  contacto(s) {
    const chords = [...NIGHT.chords.slice(0, 6), [55, 60, 64, 69], [60, 62, 64, 67]]
    const roots = [...NIGHT.roots.slice(0, 6), 48, 36]
    const ending: Bars<Note> = [...THEME.slice(0, 5), [[2, 79, 4], [6, 74, 4], [10, 76, 2], [12, 74, 4]], [[0, 72, 14]], [[4, 67, 2], [6, 72, 2], [8, 76, 8]]]
    const pads = channel(s, 0.035, { room: 0.35 })
    const bass = channel(s, 0.33, { room: 0 })
    const keys = channel(s, 0.3, { room: 0.35, pan: 0.05, cut: 8000 })
    const drums = channel(s, 0.7, { room: 0.2 })
    const strings = channel(s, 0.28, { room: 0.4, pan: -0.25, cut: 7000 })
    s.warm('piano', 57, 78)
    score(s, { bpm: 72, swing: 0.06 }, (m) => {
      const r = m.round % 3
      const { at, step, bar } = m
      const chord = chords[bar]
      if (step === 0) {
        pad(s.ctx, pads, at, chord, m.s * 15.5, 1, 1500, 0.9)
        roundBass(s.ctx, bass, at, roots[bar], m.s * 13, 0.3)
        strum(s, keys, at, 'piano', chord, 0.3, m.s * 14, 0.02)
      }
      if (r !== 2) line(m, ending, (midi, hold, t) => note(s.ctx, keys, t, 'piano', midi, human(0.8, 0.08), hold, 0.6))
      if (r && step % 2 === 0) note(s.ctx, strings, at, 'nylon', chord[[0, 1, 2, 3, 2, 1, 2, 1][step / 2]] + (step === 6 ? 12 : 0), human(step ? 0.6 : 0.8), 1, 0.4)
      if (r) {
        if (step === 0) KIT.kick(s.ctx, drums, at, 0.36)
        if (step === 8) KIT.brush(s.ctx, drums, at, 0.48)
        if (step % 4 === 2) KIT.shaker(s.ctx, drums, at, human(0.3, 0.2))
      }
    })
  },

  /** Los platos ponen la música; aquí solo la aguja sobre el disco. */
  dj(s) {
    s.bed.buffer(vinyl(), s.bed.filter('lowpass', 6000, 0.5, s.bed.gain(0.05, s.dry)), s.start)
  },

  kchimbos(s) {
    const chords = [[60, 64, 67, 72], [57, 64, 69, 72], [65, 69, 72, 77], [55, 62, 67, 74]]
    const shape = [0, 2, 1, 3, 2, 1]
    let n = 0
    s.every(0.2, (at) => {
      const chord = chords[Math.floor(n / 12) % chords.length]
      const step = n % 12
      if (step === 0) kalimba(s, at, chord[0] - 12, 0.075, 0)
      if (step === 0 || Math.random() > 0.3) {
        const up = Math.random() < 0.12 ? 12 : 0
        kalimba(s, at, chord[shape[step % 6]] + up, rand(0.04, 0.065), Math.sin(n * 0.9) * 0.45)
      }
      n++
      return 0.27
    })
    s.bed.buffer(noise('pink'), s.bed.filter('lowpass', 500, 0.5, s.bed.gain(0.025, s.dry)), s.start)
  },

  reverde(s) {
    // Agua: un fondo grave y otro que burbujea más rápido.
    wind(s, 520, 0.16, 0.13, -0.4)
    const water = s.bed.gain(0.06, s.bed.pan(-0.3, s.dry))
    const f = s.bed.filter('bandpass', 1300, 1.6, water)
    s.bed.lfo(1.7, 320, f.frequency, s.start)
    s.bed.lfo(2.9, 210, f.frequency, s.start)
    s.bed.buffer(noise('pink'), f, s.start)
    insects(s, 4300, 0.09, 23, 0.55)
    insects(s, 3500, 0.06, 13, -0.6)
    s.every(1.5, (at) => { bird(s, at); return rand(3, 8) })
    s.every(0.6, (at) => { drop(s, at, rand(0.02, 0.05)); return rand(0.3, 1.8) })
  },
}

/** Iguala el volumen percibido entre ambientes (medido, no a ojo). */
const TRIM: Record<AmbienceId, number> = {
  inicio: 0.68, perfil: 0.68, solcito: 1.12, aula: 0.74, kchimbos: 4.2, dj: 0.7, plaza: 0.84, reverde: 2.8, rodfiles: 0.66, contacto: 0.84,
}

export function createAmbience(ctx: BaseAudioContext, bus: Bus, id: AmbienceId, start: number): Ambience {
  const dry = new GainNode(ctx, { gain: 0 })
  const room = new GainNode(ctx, { gain: 0 })
  dry.connect(bus.dry)
  room.connect(bus.room)
  const bed = new Patch(ctx, dry)
  const pending: (() => void)[] = []
  const events: { next: number; fire: (at: number) => number }[] = []
  scenes[id]({
    ctx, bed, dry, room, start,
    warm(bank, from, to) { for (let m = from; m <= to; m += spacing(bank)) pending.push(() => tone(bank, m)) },
    every: (first, fire) => events.push({ next: start + first, fire }),
  })
  return {
    tick(now, until) {
      pending.shift()?.()
      for (const e of events) {
        // Tras una pausa del hilo principal se sigue desde ahora, sin amontonar lo perdido.
        if (e.next < now) e.next = now + 0.02
        while (e.next < until) e.next += e.fire(e.next)
      }
    },
    fade(to, at, seconds) {
      glide(dry.gain, to * TRIM[id], at, seconds)
      glide(room.gain, to * TRIM[id], at, seconds)
    },
    free() {
      bed.free()
      dry.disconnect()
      room.disconnect()
    },
  }
}
