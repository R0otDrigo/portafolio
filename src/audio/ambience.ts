import {
  clap, clubKick, conga, driveCurve, electroBass, hiss, lead, note, pad, rim, riser, roundBass, snare, stab, superSaw, synthPluck, type Hit,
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
  /** Paso en el que arranca si no hay otra pieza a la que seguir. */
  from?: number
}

const families = new WeakMap<BaseAudioContext, Map<string, { owner: Stage; n: number; next: number }>>()

function score(s: Stage, { bpm, swing = 0, family, from = 0 }: Song, play: (m: Moment) => void) {
  const length = 15 / bpm
  let shared = families.get(s.ctx)
  if (!shared) families.set(s.ctx, (shared = new Map()))
  const last = family ? shared.get(family) : undefined
  let n = from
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

// ---------- Batería ----------

const KIT = {
  kick: clubKick,
  clap,
  snare: snare(210, 0.6, 0.12, 2400),
  hat: hiss('highpass', 8200, 0.6, 0.04, 0.001, 0.15),
  open: hiss('highpass', 7200, 0.6, 0.17, 0.003, 0.1),
  ride: hiss('bandpass', 9500, 1.2, 0.22, 0.002, 0.3),
  shaker: hiss('bandpass', 5600, 0.8, 0.07, 0.016, -0.25),
  crash: hiss('highpass', 5200, 0.4, 1.6),
  low: conga(196, 0.22, -0.3), high: conga(294, 0.15, 0.3),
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

/** Aula: french house en Fa mayor. Cada acorde lleva séptima y novena. */
const AULA = {
  chords: [[57, 60, 62, 65], [55, 57, 60, 64], [58, 62, 65, 69], [58, 62, 64, 69], [57, 60, 64, 67], [54, 60, 63, 69], [58, 62, 65, 69], [58, 62, 65, 67]],
  roots: [34, 33, 31, 36, 29, 38, 31, 36],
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
}

/** Solcito: un huayno en Sol mayor que se fue a la pista. */
const SOL = {
  // Bajo, y tres cuerdas agudas.
  chords: [[43, 59, 62, 67], [42, 57, 62, 66], [40, 59, 64, 67], [48, 60, 64, 67], [47, 59, 62, 67], [45, 57, 60, 64], [48, 60, 64, 67], [43, 59, 62, 67]],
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

/** Plaza: una figura de marimba 3-3-2 que no cambia y un piano encima. Escrita en Re; suena un tono abajo para mezclar con las demás. */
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

/** Toda la web es un solo set: mismo tempo y mismo compás en cada escritorio. */
const BPM = 126
/** Vueltas de ocho compases: groove, subida, drop y segundo drop. */
type Part = 'groove' | 'subida' | 'drop' | 'drop2'
const PARTS: readonly Part[] = ['groove', 'subida', 'drop', 'drop2']

/** Lo que cada pieza le pone encima a la batería común. */
interface Track {
  chords: readonly (readonly number[])[]
  roots: readonly number[]
  /** [paso, intervalo sobre la tónica, largo] */
  bass: readonly Note[]
  tone: 'electro' | 'redondo'
  /** De 0 a 1: brillo y saturación del bajo. */
  grit?: number
  bassLevel?: number
  drums?: 'club' | 'suave'
  /** Prepara los canales de la melodía. `s` ya viene con el sidechain puesto. */
  play(s: Stage, send: AudioNode): (m: Moment, part: Part, chord: readonly number[]) => void
}

function club(s: Stage, t: Track) {
  // Todo menos la batería pasa por aquí y se agacha con cada bombo.
  const duck = s.bed.gain(1, s.dry), duckRoom = s.bed.gain(1, s.room)
  const pumped: Stage = { ...s, dry: duck, room: duckRoom }
  const grit = t.grit ?? 0.5, soft = t.drums === 'suave'
  const beat = channel(s, soft ? 0.44 : 0.56, { room: 0 })
  const tops = channel(s, soft ? 1.5 : 2.1, { room: 0.1 })
  const claps = channel(s, soft ? 0.7 : 1.15, { room: 0.35 })
  const pads = channel(pumped, 0.075, { room: 0.4 })
  const noises = channel(s, 0.6, { room: 0.35 })
  const low = channel(pumped, (t.bassLevel ?? 1) * (t.tone === 'electro' ? 0.4 : 0.5), { room: 0 })
  const bass = t.tone === 'electro' ? s.bed.add(new WaveShaperNode(s.ctx, { curve: driveCurve(1 + grit * 3) }), low) : low
  const send = echo(pumped, 45 / BPM, 0.36, 0.35, 3000)
  const voice = t.play(pumped, send)

  // Arranca a mitad de la subida: a los ocho segundos ya cayó el drop.
  score(s, { bpm: BPM, family: 'set', from: 12 * 16 }, (m) => {
    const { at, step, bar } = m
    const part = PARTS[m.round % 4]!, up = part === 'subida', drop = part === 'drop' || part === 'drop2'
    const chord = t.chords[bar]!
    const beatOn = !up || bar < 4
    // El último tiempo antes del drop queda casi en silencio.
    const gap = up && bar === 7 && step >= 12
    const fill = drop && bar === 7 && step >= 12

    if (step % 4 === 0) {
      if (beatOn) {
        KIT.kick(s.ctx, beat, at, 0.62)
        for (const g of [duck.gain, duckRoom.gain]) { g.setTargetAtTime(soft ? 0.45 : 0.22, at, 0.005); g.setTargetAtTime(1, at + 0.07, 0.085) }
      }
      if (beatOn && step % 8 === 4 && (part !== 'groove' || m.bar >= 4)) KIT.clap(s.ctx, claps, at, 0.4)
    }
    if (!up || bar < 6) {
      if (step % 4 === 2) KIT.open(s.ctx, tops, at, drop ? 0.24 : 0.17)
      else KIT.hat(s.ctx, tops, at, human(step % 2 ? 0.07 : 0.11, 0.2))
      if (step % 2) KIT.shaker(s.ctx, tops, at, human(0.14, 0.25))
    }
    if (part === 'drop2' && step % 4 === 0) KIT.ride(s.ctx, tops, at, 0.12)
    if (drop && bar === 0 && step === 0) KIT.crash(s.ctx, noises, at, 0.5)
    if (fill) KIT.snare(s.ctx, claps, at, 0.2 + (step - 12) * 0.08)
    if (up) {
      if (bar === 0 && step === 0) pad(s.ctx, pads, at, chord, m.s * 15.5, 1, 1600)
      else if (step === 0) pad(s.ctx, pads, at, chord, m.s * (bar === 7 ? 11 : 15.5), 1, 1600 + bar * 500, 0.3)
      if (bar === 4 && step === 0) riser(s.ctx, noises, at, m.s * 60, 0.75)
      // Redoble: negras, corcheas y semicorcheas.
      const every = bar < 6 ? 4 : bar === 6 ? 2 : 1
      if (bar >= 4 && !gap && step % every === 0) KIT.snare(s.ctx, claps, at, 0.12 + ((bar - 4) * 16 + step) * 0.0058)
    } else if (step === 0 && !soft) pad(s.ctx, pads, at, chord, m.s * 15.5, drop ? 0.9 : 0.6, drop ? 2600 : 1400, 0.05)

    if (beatOn && !fill) for (const [when, interval, length] of t.bass) {
      if (when !== step) continue
      const midi = t.roots[bar]! + interval
      if (t.tone === 'electro') electroBass(s.ctx, bass, at, midi, length * m.s, 0.5, (drop ? 2300 : 900) * (0.7 + grit * 0.9) * (part === 'drop2' ? 1.35 : 1))
      else roundBass(s.ctx, bass, at, midi, length * m.s, 0.42)
    }
    if (!gap) voice(m, part, chord)
  })
}

/** Bajo a contratiempo: el hueco lo deja el bombo. */
const OFF: readonly Note[] = [[2, 0, 1.7], [6, 0, 1.7], [10, 0, 1.7], [14, 0, 1.7]]
/** Bajo que rueda en semicorcheas y salta la octava. */
const ROLL: readonly Note[] = [[2, 0, 0.8], [3, 0, 0.8], [6, 0, 0.8], [7, 12, 0.8], [10, 0, 0.8], [11, 0, 0.8], [14, 12, 0.8], [15, 7, 0.8]]
/** El riff de Ghostshell: aquí el bajo es la melodía. */
const RIFF: readonly Note[] = [[0, 0, 1.4], [2, 0, 0.7], [3, 12, 0.7], [5, 0, 0.7], [6, 3, 1.5], [8, 0, 0.8], [10, 10, 0.8], [11, 12, 0.8], [13, 7, 0.7], [14, 5, 1.6]]
const FUNK: readonly Note[] = [[0, 0, 1.2], [3, 12, 0.7], [6, 0, 1.3], [8, 0, 0.8], [10, 12, 0.7], [11, 10, 0.7], [14, 7, 1.4]]
/** Ritmo de los acordes en el drop. */
const CHOP = [0, 3, 6, 8, 11, 14]

const scenes: Record<AmbienceId, (s: Stage) => void> = {
  /** El himno: el tema de la web sobre acordes cortados. */
  inicio: (s) => club(s, {
    chords: NIGHT.chords, roots: NIGHT.roots.map((n) => n - 12 < 28 ? n : n - 12), bass: ROLL, tone: 'electro', grit: 0.5,
    play(s, send) {
      const saws = channel(s, 0.125, { room: 0.25 }), tune = channel(s, 0.315, { room: 0.35, send }), arps = channel(s, 0.23, { room: 0.3, pan: -0.3, send })
      return (m, part, chord) => {
        const { at, step, bar } = m
        if (part === 'groove' && step % 2 === 0) synthPluck(s.ctx, arps, at, chord[[0, 2, 1, 3, 2, 1, 3, 2][step / 2]!]! + 12, human(0.8), 900 + 320 * bar, 0.25)
        if (part.startsWith('drop') && CHOP.includes(step)) superSaw(s.ctx, saws, at, chord, m.s * 1.5, 1, part === 'drop' ? 4200 : 6500)
        if (part === 'subida' || part === 'drop2') line(m, THEME, (midi, hold, t) => {
          lead(s.ctx, tune, t, midi, hold, part === 'subida' ? 0.8 : 1, 1500 + (part === 'subida' ? bar * 500 : 4500))
          if (part === 'drop2') lead(s.ctx, tune, t, midi + 12, hold, 0.4, 7000)
        })
      }
    },
  }),

  /** Deep house: piano eléctrico a contratiempo y el tema en vibráfono. */
  perfil: (s) => club(s, {
    chords: NIGHT.chords, roots: NIGHT.roots, bass: [[2, 0, 1.6], [5, 0, 0.8], [6, 12, 1.2], [10, 0, 1.6], [13, 7, 0.8], [14, 0, 1.4]], tone: 'redondo', drums: 'suave',
    play(s, send) {
      s.warm('epiano', 57, 72); s.warm('vibes', 69, 81)
      const keys = channel(s, 0.323, { room: 0.25, pan: -0.1, cut: 6500, send }), tune = channel(s, 0.462, { room: 0.35, pan: 0.2, send })
      return (m, part, chord) => {
        if ([3, 6, 11, 14].includes(m.step)) strum(s, keys, m.at, 'epiano', chord, m.step === 6 ? 0.95 : 0.7, m.s * 1.6, 0.003)
        if (part !== 'groove') line(m, THEME, (midi, hold, t) => note(s.ctx, tune, t, 'vibes', midi, human(0.7), hold, 0.4))
      }
    },
  }),

  /** Charango en la pista: huayno sobre bombo de club. */
  solcito: (s) => club(s, {
    chords: SOL.chords.map((c) => c.slice(1)), roots: [31, 38, 28, 36, 35, 33, 36, 31], bass: OFF, tone: 'electro', grit: 0.25,
    play(s, send) {
      s.warm('charango', 66, 82); s.warm('nylon', 57, 68)
      const high = channel(s, 0.76, { room: 0.3, pan: 0.15, cut: 7500, send }), guitar = channel(s, 0.432, { room: 0.2, pan: -0.25 }), saws = channel(s, 0.112, { room: 0.25 })
      const drums = channel(s, 0.6, { room: 0.2 })
      return (m, part, chord) => {
        const { at, step } = m
        if ([0, 3, 4, 7, 8, 11, 12, 15].includes(step)) strum(s, guitar, at, 'nylon', chord, step % 4 ? 0.45 : 0.7, m.s * 1.2, 0.004)
        if (step === 6 || step === 14) KIT.bombo(s.ctx, drums, at, 0.4)
        if (part !== 'groove') line(m, SOL.tune, (midi, hold, t) => {
          note(s.ctx, high, t, 'charango', midi, human(0.9, 0.08), hold, 0.2)
          if (part === 'drop2') note(s.ctx, high, t + 0.008, 'charango', midi - 12, 0.5, hold, 0.2)
        })
        if (part.startsWith('drop') && step % 4 === 2) superSaw(s.ctx, saws, at, chord, m.s * 1.6, 1, 3800)
      }
    },
  }),

  /** French house: un acorde con séptimas detrás de un filtro que se abre. */
  aula: (s) => club(s, {
    chords: AULA.chords, roots: AULA.roots, bass: FUNK, tone: 'redondo',
    play(s, send) {
      s.warm('jazz', 66, 80)
      const sweep = channel(s, 0.168, { room: 0.2, cut: 700 }) as BiquadFilterNode, tune = channel(s, 0.882, { room: 0.3, pan: 0.18, send })
      return (m, part, chord) => {
        const { at, step, bar } = m, turn = (bar + step / 16) / 8
        const open = part === 'groove' ? 500 + 900 * turn : part === 'subida' ? 700 + 6500 * turn ** 2 : 3200 + 2600 * Math.sin(Math.PI * turn)
        sweep.frequency.setTargetAtTime(open, at, 0.04)
        if ([0, 2, 5, 7, 10, 13].includes(step)) superSaw(s.ctx, sweep, at, chord, m.s * 1.3, human(1, 0.08), 8000)
        if (part !== 'groove') line(m, AULA.tune, (midi, hold, t) => note(s.ctx, tune, t, 'jazz', midi, human(0.85), hold))
      }
    },
  }),

  /** Complextro de consola: arpegios cuadrados que suben de liga. */
  kchimbos: (s) => club(s, {
    chords: [[60, 64, 67, 72], [60, 64, 67, 72], [57, 60, 64, 69], [57, 60, 64, 69], [53, 57, 60, 65], [53, 57, 60, 65], [55, 59, 62, 67], [55, 59, 62, 67]], roots: [36, 36, 33, 33, 29, 29, 31, 31], bass: ROLL, tone: 'electro', grit: 0.7,
    play(s, send) {
      const chip = channel(s, 0.156, { room: 0.15, pan: 0.2, send }), saws = channel(s, 0.112, { room: 0.2 })
      const beep = (at: number, midi: number, level: number, length: number) => stab(s.ctx, chip, at, [midi], length, level, 6000, 'square')
      return (m, part, chord) => {
        const { at, step, bar } = m
        const order = [0, 1, 2, 3, 2, 1, 3, 2]
        if (part !== 'groove' || step % 2 === 0) beep(at, chord[order[(step + (bar % 2) * 3) % 8]!]! + (step >= 8 && part !== 'groove' ? 24 : 12), human(step % 4 ? 0.6 : 1), m.s * 0.6)
        if (part.startsWith('drop') && [0, 3, 6, 10, 12].includes(step)) superSaw(s.ctx, saws, at, chord, m.s * 1.2, 1, 5200)
        if (part === 'drop2' && bar % 2 && step >= 8 && step % 2 === 0) beep(at, [84, 81, 79, 76][(step - 8) / 2]!, 1.1, m.s * 1.4)
      }
    },
  }),

  /** Tropical: la marimba lleva la figura y el piano canta en el drop. */
  plaza: (s) => club(s, {
    chords: PLAZA.figure.map((c) => c.map((n) => n - 2)), roots: PLAZA.roots.map((n) => n - 2), bass: [[0, 0, 2.4], [3, 0, 1.6], [6, 0, 1.6], [8, 0, 2.4], [11, 0, 1.6], [14, 7, 1.6]], tone: 'redondo',
    play(s, send) {
      s.warm('marimba', 57, 75); s.warm('piano', 66, 78)
      const wood = channel(s, 0.646, { room: 0.25, pan: -0.2, send }), keys = channel(s, 0.608, { room: 0.35, pan: 0.1 }), saws = channel(s, 0.088, { room: 0.3 })
      return (m, part, chord) => {
        const { at, step } = m, place = CHOP.indexOf(step)
        if (place >= 0) {
          note(s.ctx, wood, at, 'marimba', chord[[0, 2, 1, 3, 2, 1][place]!]! + (part === 'drop2' && place % 2 ? 12 : 0), human(place % 3 ? 0.7 : 1, 0.08), 0.6)
          if (part.startsWith('drop')) superSaw(s.ctx, saws, at, chord, m.s * 1.4, 1, 3000)
        }
        if (part !== 'groove') line(m, PLAZA.tune, (midi, hold, t) => {
          note(s.ctx, keys, t, 'piano', midi - 2, human(0.85, 0.08), hold, 0.4)
          if (part === 'drop2') note(s.ctx, keys, t, 'piano', midi + 10, 0.4, hold, 0.4)
        })
      }
    },
  }),

  /** La más dura: el bajo saturado es la melodía y los acordes le contestan. */
  ghostshell: (s) => club(s, {
    chords: ROD.chords, roots: [33, 33, 33, 33, 29, 29, 31, 28], bass: RIFF, tone: 'electro', grit: 1, bassLevel: 1.1,
    play(s, send) {
      const saws = channel(s, 0.138, { room: 0.2, send }), arps = channel(s, 0.299, { room: 0.25, pan: -0.25, send }), tune = channel(s, 0.273, { room: 0.35, pan: 0.1, send })
      return (m, part, chord) => {
        const { at, step, bar } = m
        if (part === 'subida') {
          const cell = [0, 2, 1, 3][step % 4]!
          synthPluck(s.ctx, arps, at, chord[cell]! + 12, human(step % 4 ? 0.6 : 0.9, 0.08), 700 + 560 * bar, 0.22)
          line(m, ROD.tune, (midi, hold, t) => lead(s.ctx, tune, t, midi, hold, 1, 1800 + 500 * bar))
        }
        if (part.startsWith('drop') && bar % 2 && [4, 7, 10, 12].includes(step)) superSaw(s.ctx, saws, at, chord.map((n) => n + 12), m.s * 0.9, 1, 7000)
        if (part === 'drop2') line(m, ROD.tune, (midi, hold, t) => lead(s.ctx, tune, t, midi + 12, hold, 0.7, 6000))
      }
    },
  }),

  /** El cierre: las mismas notas del inicio, al piano, y aquí sí llegan a Do. */
  contacto: (s) => club(s, {
    chords: [...NIGHT.chords.slice(0, 6), [55, 60, 64, 69], [60, 62, 64, 67]], roots: [29, 31, 28, 33, 29, 31, 36, 36], bass: OFF, tone: 'electro', grit: 0.3,
    play(s, send) {
      const ending: Bars<Note> = [...THEME.slice(0, 5), [[2, 79, 4], [6, 74, 4], [10, 76, 2], [12, 74, 4]], [[0, 72, 14]], [[4, 67, 2], [6, 72, 2], [8, 76, 4]]]
      s.warm('piano', 57, 80)
      const keys = channel(s, 0.57, { room: 0.35, cut: 9000 }), tune = channel(s, 0.714, { room: 0.35, pan: 0.1, send }), saws = channel(s, 0.112, { room: 0.35 })
      return (m, part, chord) => {
        const { at, step } = m
        if ([0, 3, 6, 10, 13].includes(step)) strum(s, keys, at, 'piano', chord, part === 'groove' ? 0.45 : 0.65, m.s * 2, 0.002)
        if (part !== 'groove') line(m, ending, (midi, hold, t) => note(s.ctx, tune, t, 'piano', midi, human(0.9, 0.08), hold, 0.5))
        if (part.startsWith('drop') && CHOP.includes(step)) superSaw(s.ctx, saws, at, chord, m.s * 1.8, 1, part === 'drop2' ? 6000 : 3800)
      }
    },
  }),

  /** Los platos ponen la música; aquí solo la aguja sobre el disco. */
  dj(s) {
    s.bed.buffer(vinyl(), s.bed.filter('lowpass', 6000, 0.5, s.bed.gain(0.05, s.dry)), s.start)
  },

  /** House orgánico: congas y kalimba, con la selva detrás. */
  reverde(s) {
    wind(s, 520, 0.05, 0.13, -0.4)
    insects(s, 4300, 0.03, 23, 0.55)
    s.every(1.5, (at) => { bird(s, at); return rand(3, 8) })
    s.every(0.6, (at) => { drop(s, at, rand(0.02, 0.05)); return rand(0.6, 2.4) })
    club(s, {
      chords: [[57, 60, 64, 67], [57, 60, 64, 67], [53, 57, 60, 64], [53, 57, 60, 64], [60, 64, 67, 71], [60, 64, 67, 71], [55, 59, 62, 69], [55, 59, 62, 69]], roots: [33, 33, 41, 41, 36, 36, 43, 43], bass: [[2, 0, 1.4], [6, 0, 1.4], [9, 0, 0.8], [10, 7, 1.4], [14, 12, 1.4]], tone: 'redondo', drums: 'suave',
      play(s, send) {
        const drums = channel(s, 0.85, { room: 0.25 }), thumbs = channel(s, 4.08, { room: 0.3, send })
        return (m, part, chord) => {
          const { at, step, bar } = m
          if ([3, 6, 11].includes(step)) KIT.low(s.ctx, drums, at, human(0.4))
          if ([4, 7, 14, 15].includes(step)) KIT.high(s.ctx, drums, at, human(0.28))
          if (step % 8 === 4) KIT.rim(s.ctx, drums, at, 0.14)
          const cell = [0, -1, 2, 1, -1, 3, -1, 2, 0, -1, 3, -1, 1, 2, -1, 3][step]!
          if (cell >= 0 && (part !== 'groove' || step < 8)) kalimba({ ...s, dry: thumbs }, at, chord[cell]! + (part === 'drop2' && bar % 2 ? 24 : 12), human(0.06), Math.sin(step) * 0.4)
        }
      },
    })
  },
}

/** Iguala el volumen percibido entre ambientes (medido, no a ojo). */
const TRIM: Record<AmbienceId, number> = {
  inicio: 0.5, perfil: 0.53, solcito: 0.54, aula: 0.59, kchimbos: 0.51, dj: 0.7, plaza: 0.5, reverde: 0.68, ghostshell: 0.48, contacto: 0.44,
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
