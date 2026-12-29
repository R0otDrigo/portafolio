import {
  campana, clap, clubKick, conga, electroBass, guiro, hiss, kick, note, quena, roundBass, sing, snare, stab, synthPluck, type Hit,
} from './instruments'
import { clamp, glide, type Bus } from './kit'
import { sung, type Vowel } from './samples'
import type { Lane } from './types'

export type Deck = 'A' | 'B'
export const LANES: readonly Lane[] = ['drums', 'bass', 'melody', 'voice']
/** 8 compases de 16 pasos (semicorcheas). Cada vuelta cambia el arreglo, no la armonía. */
export const STEPS = 128

/** Posición musical sobre un reloj cualquiera. Cambiar tempo o reloj nunca mueve el beat actual. */
export class BeatClock {
  bpm = 96
  private beat0 = 0
  private time0 = 0

  anchor(beat: number, time: number) {
    this.beat0 = beat
    this.time0 = time
  }

  beatAt(time: number) { return this.beat0 + ((time - this.time0) * this.bpm) / 60 }
  timeOf(beat: number) { return this.time0 + ((beat - this.beat0) * 60) / this.bpm }

  setBpm(bpm: number, time: number) {
    this.anchor(this.beatAt(time), time)
    this.bpm = bpm
  }
}

// ---------- Partituras (composición original) ----------
// A es una cumbia electrónica andina; B, un house. Las dos recorren los mismos acordes,
// La menor · Do · Sol · La menor · Fa · Do · Sol · La menor, así cualquier mezcla de carriles encaja.

type Note = readonly [step: number, midi: number, length: number]
type Sung = readonly [step: number, midi: number, length: number, vowel: Vowel]

const CHORDS = [[57, 60, 64], [55, 60, 64], [55, 59, 62], [57, 60, 64], [57, 60, 65], [55, 60, 64], [55, 59, 62], [57, 60, 64]]

/** Tema de la cumbia. Dos compases preguntan y dos responden; el hueco del final es para el coro. */
const A_THEME: readonly (readonly Note[])[] = [
  [[0, 76, 2], [2, 76, 1], [3, 74, 1], [4, 72, 2], [6, 69, 2], [8, 72, 2], [10, 74, 2], [12, 76, 3]],
  [[0, 79, 3], [4, 76, 2], [6, 74, 2], [8, 76, 5]],
  [[0, 74, 2], [2, 74, 1], [3, 76, 1], [4, 74, 2], [6, 71, 2], [8, 67, 2], [10, 71, 2], [12, 74, 3]],
  [[0, 76, 2], [2, 74, 2], [4, 72, 1], [5, 74, 1], [6, 72, 2], [8, 69, 5]],
  [[0, 77, 2], [2, 77, 1], [3, 76, 1], [4, 72, 2], [6, 69, 2], [8, 72, 2], [10, 74, 2], [12, 77, 3]],
  [[0, 79, 3], [4, 76, 2], [6, 72, 2], [8, 76, 5]],
  [[0, 79, 2], [2, 77, 1], [3, 76, 1], [4, 74, 2], [6, 71, 2], [8, 74, 2], [10, 76, 1], [11, 74, 1], [12, 71, 3]],
  [[0, 72, 2], [2, 67, 2], [4, 69, 6]],
]
/** Segunda voz de la guitarra cuando canta la quena: adornos en los huecos. */
const A_REPLY: readonly (readonly Note[])[] = [
  [], [[10, 67, 1], [11, 69, 1], [12, 72, 1], [13, 74, 1], [14, 76, 2]],
  [], [[10, 64, 1], [11, 67, 1], [12, 69, 1], [13, 72, 1], [14, 69, 2]],
  [], [[10, 67, 1], [11, 69, 1], [12, 72, 1], [13, 74, 1], [14, 72, 2]],
  [], [[8, 76, 1], [9, 74, 1], [10, 72, 1], [11, 74, 1], [12, 72, 1], [13, 69, 1], [14, 69, 2]],
]
/** Bajo de cumbia: tónica larga, y quinta y octava que empujan al compás siguiente. */
const A_BASS: readonly (readonly Note[])[] = [
  [[0, 45, 5], [6, 40, 1], [8, 40, 3], [12, 45, 2], [14, 45, 2]],
  [[0, 48, 5], [8, 43, 3], [12, 48, 2], [14, 43, 2]],
  [[0, 43, 5], [6, 38, 1], [8, 38, 3], [12, 43, 2], [14, 43, 2]],
  [[0, 45, 5], [8, 40, 3], [12, 45, 3]],
  [[0, 41, 5], [6, 36, 1], [8, 36, 3], [12, 41, 2], [14, 41, 2]],
  [[0, 48, 5], [8, 43, 3], [12, 48, 2], [14, 43, 2]],
  [[0, 43, 5], [6, 38, 1], [8, 38, 3], [12, 43, 2], [14, 43, 2]],
  [[0, 45, 4], [6, 45, 1], [8, 40, 3], [12, 45, 1], [13, 45, 1], [14, 40, 2]],
]
/** El coro contesta donde la guitarra descansa. */
const A_VOICE: readonly (readonly Sung[])[] = [
  [], [[10, 67, 1.6, 'e'], [12, 64, 1.4, 'o'], [14, 67, 1.8, 'o']],
  [], [[10, 69, 1.6, 'e'], [12, 64, 1.4, 'o'], [14, 69, 1.8, 'o']],
  [], [[10, 67, 1.6, 'e'], [12, 64, 1.4, 'o'], [14, 67, 1.8, 'o']],
  [], [[8, 64, 1.6, 'e'], [10, 67, 1.6, 'e'], [12, 69, 3.6, 'o']],
]
/** Voz cortada del house: ocupa los compases donde el coro calla. */
const B_VOICE: readonly (readonly Sung[])[] = [
  [[2, 69, 1.5, 'e'], [6, 64, 2.4, 'o'], [10, 67, 0.9, 'e'], [11, 69, 1.2, 'e'], [14, 64, 1.8, 'o']], [],
  [[2, 67, 1.5, 'e'], [6, 62, 2.4, 'o'], [10, 67, 0.9, 'e'], [11, 67, 1.2, 'e'], [14, 62, 1.8, 'o']], [],
  [[2, 69, 1.5, 'e'], [6, 65, 2.4, 'o'], [10, 69, 0.9, 'e'], [11, 69, 1.2, 'e'], [14, 65, 1.8, 'o']], [],
  [[2, 71, 1.5, 'e'], [6, 67, 2.4, 'o'], [10, 71, 0.9, 'e'], [11, 71, 1.2, 'e'], [14, 67, 1.8, 'o']], [[0, 69, 5, 'o']],
]
/** Riff del house: la nota de arriba de cada acorde es la melodía. */
const B_RIFF: readonly (readonly (readonly [step: number, top: number])[])[] = [
  [[0, 69], [3, 69], [6, 72], [10, 67], [13, 69]],
  [[0, 67], [3, 67], [6, 72], [10, 69], [13, 67]],
  [[0, 67], [3, 67], [6, 71], [10, 69], [13, 67]],
  [[0, 69], [3, 69], [6, 72], [10, 74], [13, 72]],
  [[0, 69], [3, 69], [6, 72], [10, 67], [13, 69]],
  [[0, 67], [3, 67], [6, 72], [10, 69], [13, 67]],
  [[0, 67], [3, 67], [6, 71], [10, 74], [13, 71]],
  [[0, 72], [3, 67], [6, 69]],
]
/** Campanitas de sintetizador que contestan al riff en las vueltas pares. */
const B_SPARK: readonly (readonly Note[])[] = [
  [], [[8, 84, 1], [10, 79, 1], [11, 81, 1], [14, 76, 1]],
  [], [[8, 84, 1], [10, 81, 1], [11, 79, 1], [14, 81, 1]],
  [], [[8, 84, 1], [10, 79, 1], [11, 81, 1], [14, 84, 1]],
  [], [[8, 81, 1], [9, 84, 1], [10, 81, 1], [11, 79, 1], [12, 76, 1], [14, 81, 1]],
]
const B_ROOTS = [33, 36, 31, 33, 29, 36, 31, 33]
/** [paso, intervalo sobre la tónica, largo] */
const B_BASS: readonly Note[] = [[2, 0, 1.6], [6, 0, 1], [7, 12, 0.8], [10, 0, 1.6], [13, 0, 0.8], [14, 12, 1.4]]

// ---------- Batería ----------

const HIT = {
  bombo: kick(55, 0.26), kick: clubKick,
  long: guiro(0.17), short: guiro(0.065),
  low: conga(220, 0.22, -0.2), high: conga(330, 0.15, -0.35),
  timbal: snare(330, 1, 0.09, 3200), roll: snare(220, 0.7, 0.11, 2600),
  shaker: hiss('bandpass', 6200, 0.9, 0.06, 0.012, -0.25),
  hat: hiss('highpass', 7800, 0.6, 0.045), open: hiss('highpass', 6800, 0.6, 0.2),
  crash: hiss('highpass', 5200, 0.4, 1.3),
} satisfies Record<string, Hit>

// ---------- Mezclador ----------

/** Equilibrio entre carriles con todos los controles al máximo (medido). */
const MIX: Record<Deck, Record<Lane, number>> = {
  A: { drums: 1.25, bass: 0.48, melody: 1, voice: 1 },
  B: { drums: 1, bass: 0.75, melody: 2.3, voice: 1.1 },
}
/** Qué carriles del house se agachan con cada bombo, y hasta dónde. */
const PUMP: Partial<Record<Lane, number>> = { bass: 0.3, melody: 0.55 }

/** Un arranque de las dos canciones. Al detener se descarta entero, con lo que ya estuviera programado. */
export class DeckRun {
  private lanes = {} as Record<Deck, Record<Lane, GainNode>>
  private levels: Record<Deck, Record<Lane, number>>
  private nodes: AudioNode[] = []
  private out: GainNode
  private pumps: { gain: AudioParam; low: number }[] = []
  private echo: DelayNode
  private pending = [
    ...A_VOICE.flat().map(([, midi, , vowel]) => () => sung('grupo', vowel, midi)),
    ...B_VOICE.flat().map(([, midi, , vowel]) => () => sung('solista', vowel, midi)),
  ]

  constructor(readonly ctx: BaseAudioContext, bus: Bus, levels: Record<Deck, Record<Lane, number>>, bpm: number) {
    this.levels = { A: { ...levels.A }, B: { ...levels.B } }
    const node = <T extends AudioNode>(n: T, ...to: AudioNode[]): T => {
      for (const t of to) n.connect(t)
      this.nodes.push(n)
      return n
    }
    this.out = node(new GainNode(ctx), bus.dry)
    const room = node(new GainNode(ctx, { gain: 0.14 }), bus.room)
    this.out.connect(room)
    this.echo = node(new DelayNode(ctx, { maxDelayTime: 2, delayTime: 45 / bpm }), this.out)
    const damp = node(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2300 }))
    this.echo.connect(damp)
    damp.connect(node(new GainNode(ctx, { gain: 0.32 }), this.echo))
    const send = node(new GainNode(ctx, { gain: 0.24 }), this.echo)
    for (const deck of ['A', 'B'] as const) {
      this.lanes[deck] = {} as Record<Lane, GainNode>
      for (const lane of LANES) {
        let to = this.out
        const low = deck === 'B' ? PUMP[lane] : undefined
        if (low !== undefined) {
          to = node(new GainNode(ctx), this.out)
          this.pumps.push({ gain: to.gain, low })
        }
        const g = node(new GainNode(ctx, { gain: levels[deck][lane] * MIX[deck][lane] }), to)
        if (lane === 'melody' || lane === 'voice') g.connect(send)
        this.lanes[deck][lane] = g
      }
    }
  }

  setLane(deck: Deck, lane: Lane, level: number, at: number) {
    if (this.levels[deck][lane] === level) return
    this.levels[deck][lane] = level
    glide(this.lanes[deck][lane].gain, level * MIX[deck][lane], at, 0.08)
  }

  tempo(bpm: number, at: number) {
    glide(this.echo.delayTime, 45 / bpm, at, 0.4)
  }

  /** Programa todo lo que cae en un paso. `s` es lo que dura una semicorchea. */
  step(n: number, at: number, s: number) {
    const pass = Math.floor(n / STEPS)
    const bar = Math.floor(n / 16) % 8
    const step = n % 16
    this.songA(pass, bar, step, at, s)
    this.songB(pass, bar, step, at, s)
  }

  stop(at: number) {
    glide(this.out.gain, 0, at, 0.06)
  }

  free() {
    for (const n of this.nodes) n.disconnect()
    this.nodes = []
  }

  /** Genera de a una las sílabas que vendrán, para no frenar la escena cuando toque cantarlas. */
  warm() {
    this.pending.shift()?.()
  }

  /** Un carril cerrado no gasta procesador. */
  private lane(deck: Deck, lane: Lane) {
    return this.levels[deck][lane] > 0 ? this.lanes[deck][lane] : null
  }

  private songA(pass: number, bar: number, step: number, at: number, s: number) {
    const { ctx } = this
    const drums = this.lane('A', 'drums')
    if (drums) {
      const beat = step % 4
      const fill = bar === 7 && step >= 10
      // chu · chucu-chu: el raspado largo cae en el pulso y los cortos empujan al siguiente.
      if (beat === 0) HIT.long(ctx, drums, at, 0.26)
      else if (beat > 1) HIT.short(ctx, drums, at, beat === 2 ? 0.17 : 0.23)
      if (step === 0 || step === 8) HIT.bombo(ctx, drums, at, 0.36)
      if (step === 14 && bar % 2) HIT.bombo(ctx, drums, at, 0.2)
      if (beat === 0) campana(ctx, drums, at, step % 8 === 0 ? 0.1 : 0.07)
      if (fill) HIT.timbal(ctx, drums, at, [0.1, 0.13, 0, 0.13, 0.17, 0.2][step - 10])
      else if (bar === 3 && step >= 13) HIT.timbal(ctx, drums, at, 0.1 + (step - 13) * 0.03)
      else if (step === 4 || step === 12) HIT.high(ctx, drums, at, 0.2)
      else if (step === 6 || step === 7 || step === 14) HIT.low(ctx, drums, at, step === 7 ? 0.17 : 0.26)
      if (bar === 0 && step === 0 && pass) HIT.crash(ctx, drums, at, 0.09)
    }
    const bass = this.lane('A', 'bass')
    if (bass) for (const [when, midi, length] of A_BASS[bar]) if (when === step) roundBass(ctx, bass, at, midi, length * s * 0.92, 0.3)
    const melody = this.lane('A', 'melody')
    if (melody) {
      // Vuelta 1: guitarra. 2: quena con adornos de guitarra. 3: las dos, guitarra una octava abajo.
      const who = pass % 3
      for (const [when, midi, length] of A_THEME[bar]) {
        if (when !== step) continue
        if (who !== 1) this.chicha(melody, at, midi - (who === 2 ? 12 : 0), length * s, 0.3)
        if (who !== 0) quena(ctx, melody, at, midi, length * s * 0.94, 0.1)
      }
      if (who === 1) for (const [when, midi, length] of A_REPLY[bar]) if (when === step) this.chicha(melody, at, midi, length * s, 0.2)
      // Teclado a contratiempo, el "chac" de la cumbia.
      if (step % 4 === 2) stab(ctx, melody, at, CHORDS[bar], s * 0.7, 0.03, 1900, 'square')
    }
    const voice = this.lane('A', 'voice')
    if (voice) for (const [when, midi, length, vowel] of A_VOICE[bar]) if (when === step) sing(ctx, voice, at, 'grupo', vowel, midi, 0.3, length * s)
  }

  /** Guitarra chicha: cuerda brillante; el eco lo pone el carril. */
  private chicha(out: AudioNode, at: number, midi: number, hold: number, level: number) {
    note(this.ctx, out, at, 'charango', midi, level, Math.max(0.16, hold), 0.12)
    note(this.ctx, out, at, 'jazz', midi, level * 0.7, Math.max(0.16, hold), 0.12)
  }

  private songB(pass: number, bar: number, step: number, at: number, s: number) {
    const { ctx } = this
    const drums = this.lane('B', 'drums')
    const fill = bar === 7 && step >= 12
    if (step % 4 === 0) {
      for (const { gain, low } of this.pumps) {
        gain.setTargetAtTime(drums ? low : 1, at, 0.006)
        gain.setTargetAtTime(1, at + 0.05, 0.07)
      }
    }
    if (drums) {
      if (step % 4 === 0) HIT.kick(ctx, drums, at, 0.26)
      if (step === 4 || step === 12) clap(ctx, drums, at, 0.36)
      if (step % 4 === 2) HIT.open(ctx, drums, at, 0.17)
      else HIT.hat(ctx, drums, at, step % 2 ? 0.07 : 0.1)
      if (step % 2) HIT.shaker(ctx, drums, at, step % 4 === 3 ? 0.15 : 0.1)
      if (bar % 4 === 3 && (step === 11 || step === 14)) clap(ctx, drums, at, 0.15)
      if (fill) HIT.roll(ctx, drums, at, 0.09 + (step - 12) * 0.035)
      if (bar === 0 && step === 0 && pass) HIT.crash(ctx, drums, at, 0.09)
    }
    const bass = this.lane('B', 'bass')
    if (bass) for (const [when, up, length] of B_BASS) if (when === step) electroBass(ctx, bass, at, B_ROOTS[bar] + up, length * s, 0.19, up ? 2100 : 1500)
    const melody = this.lane('B', 'melody')
    if (melody) {
      for (const [when, top] of B_RIFF[bar]) {
        if (when !== step) continue
        // El filtro se abre a lo largo de la vuelta.
        stab(ctx, melody, at, [...CHORDS[bar].map((m) => (m > 60 ? m - 12 : m)), top, top + 12], s * 1.7, 0.075, 2600 + 260 * bar)
      }
      if (pass % 2) for (const [when, midi] of B_SPARK[bar]) if (when === step) synthPluck(ctx, melody, at, midi, 0.05, 3200, 0.3)
    }
    const voice = this.lane('B', 'voice')
    if (voice) for (const [when, midi, length, vowel] of B_VOICE[bar]) if (when === step) sing(ctx, voice, at, 'solista', vowel, midi, 0.24, length * s)
  }
}

export const clampBpm = (bpm: number) => (Number.isFinite(bpm) ? clamp(bpm, 40, 220) : 96)
