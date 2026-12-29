// Reproduce la música y los efectos ya producidos (ver musica/). Aquí no se sintetiza nada.
import type { AmbienceId, Lane, Sfx } from './types'

const files = import.meta.glob<string>('./pistas/*', { eager: true, query: '?url', import: 'default' })
const url = (name: string) => files[`./pistas/${name}`]!

/** Cada archivo trae un margen antes y después del bucle: así la vuelta no depende del relleno que agrega el códec. */
const MARGIN = 0.2
/** 64 compases a 120 BPM. Todas las pistas miden lo mismo y van con el mismo reloj. */
const LOOP = 128

/** Descarga y decodifica. Si falla, se podrá volver a intentar. */
class Shelf {
  private kept = new Map<string, Promise<AudioBuffer>>()
  constructor(private ctx: BaseAudioContext, private size: number) {}

  get(name: string): Promise<AudioBuffer> {
    let p = this.kept.get(name)
    if (p) this.kept.delete(name)
    else {
      p = fetch(url(name)).then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.arrayBuffer() }).then((b) => this.ctx.decodeAudioData(b))
      p.catch(() => this.kept.delete(name))
    }
    this.kept.set(name, p)
    // Una pista abierta ocupa unos 45 MB: solo se guardan las últimas.
    while (this.kept.size > this.size) this.kept.delete(this.kept.keys().next().value!)
    return p
  }
}

const ramp = (param: AudioParam, to: number, at: number, seconds: number) => {
  param.cancelScheduledValues(at)
  param.setTargetAtTime(to, at, seconds / 4)
}

function loop(ctx: AudioContext, buffer: AudioBuffer, out: AudioNode, length: number, at: number, position: number, rate = 1) {
  const source = new AudioBufferSourceNode(ctx, { buffer, loop: true, loopStart: MARGIN, loopEnd: MARGIN + length, playbackRate: rate })
  source.connect(out)
  source.start(at, MARGIN + (position % length))
  return source
}

// ---------- Música de cada escritorio ----------

export class Music {
  private shelf: Shelf
  private zero: number
  private wanted: AmbienceId | null = null
  private now: { id: AmbienceId; source: AudioBufferSourceNode; gain: GainNode } | null = null

  constructor(private ctx: AudioContext, private out: AudioNode) {
    this.shelf = new Shelf(ctx, 2)
    // Empieza en el compás 12: a los ocho segundos entra el tema.
    this.zero = ctx.currentTime - 24
  }

  /** La pista anterior sigue sonando hasta que la nueva está lista; el cambio cae en el mismo compás. */
  async play(id: AmbienceId | null): Promise<void> {
    this.wanted = id
    if (this.now?.id === id) return
    // El escritorio del DJ pone su propia música.
    if (!id || id === 'dj') return this.leave(0.8)
    let buffer: AudioBuffer
    try { buffer = await this.shelf.get(`${id}.mp3`) } catch (error) { console.warn('No se pudo cargar la música', error); return }
    if (this.wanted !== id || this.now?.id === id) return
    this.leave(2.4)
    const at = this.ctx.currentTime + 0.03
    const gain = new GainNode(this.ctx, { gain: 0 })
    gain.connect(this.out)
    ramp(gain.gain, 1, at, 1.6)
    this.now = { id, gain, source: loop(this.ctx, buffer, gain, LOOP, at, at - this.zero) }
  }

  private leave(seconds: number) {
    const old = this.now
    if (!old) return
    this.now = null
    const at = this.ctx.currentTime
    ramp(old.gain.gain, 0, at, seconds)
    old.source.stop(at + seconds * 1.6)
    old.source.onended = () => old.gain.disconnect()
  }
}

// ---------- Platos del DJ ----------

export type Deck = 'A' | 'B'
export const LANES: readonly Lane[] = ['drums', 'bass', 'melody', 'voice']
/** Tempo con el que se grabó cada canción. Al mezclar cambia la velocidad, como en un plato de verdad. */
const NATIVE: Record<Deck, number> = { A: 118, B: 122 }
const BEATS = 64

/** Posición musical sobre un reloj cualquiera. Cambiar tempo o reloj nunca mueve el beat actual. */
export class BeatClock {
  bpm = NATIVE.A
  private beat0 = 0
  private time0 = 0

  anchor(beat: number, time: number) {
    this.beat0 = beat
    this.time0 = time
  }

  beatAt(time: number) { return this.beat0 + ((time - this.time0) * this.bpm) / 60 }

  setBpm(bpm: number, time: number) {
    this.anchor(this.beatAt(time), time)
    this.bpm = bpm
  }
}

export const clampBpm = (bpm: number) => (Number.isFinite(bpm) ? Math.min(220, Math.max(40, bpm)) : NATIVE.A)

/** Ocho carriles en marcha. Se descarta entero al detener. */
export class DeckRun {
  private out: GainNode
  private parts: { deck: Deck; source: AudioBufferSourceNode }[] = []
  private gains = {} as Record<Deck, Record<Lane, GainNode>>
  private dead = false

  constructor(private ctx: AudioContext, out: AudioNode, levels: Record<Deck, Record<Lane, number>>, private clock: BeatClock, shelf: Shelf) {
    this.out = new GainNode(ctx, { gain: 0 })
    this.out.connect(out)
    const names: [Deck, Lane][] = []
    for (const deck of ['A', 'B'] as const) {
      this.gains[deck] = {} as Record<Lane, GainNode>
      for (const lane of LANES) {
        const g = new GainNode(ctx, { gain: levels[deck][lane] })
        g.connect(this.out)
        this.gains[deck][lane] = g
        names.push([deck, lane])
      }
    }
    Promise.all(names.map(([deck, lane]) => shelf.get(`plato-${deck.toLowerCase()}-${lane}.mp3`))).then((buffers) => {
      if (this.dead) return
      const at = ctx.currentTime + 0.03, beat = clock.beatAt(at)
      names.forEach(([deck, lane], i) => {
        const native = NATIVE[deck]
        this.parts.push({ deck, source: loop(ctx, buffers[i]!, this.gains[deck][lane], (BEATS * 60) / native, at, (Math.max(0, beat) % BEATS) * (60 / native), clock.bpm / native) })
      })
      ramp(this.out.gain, 1, at, 0.4)
    }, (error) => console.warn('No se pudieron cargar los platos', error))
  }

  setLane(deck: Deck, lane: Lane, level: number) { ramp(this.gains[deck][lane].gain, level, this.ctx.currentTime, 0.08) }
  tempo() { for (const { deck, source } of this.parts) source.playbackRate.setValueAtTime(this.clock.bpm / NATIVE[deck], this.ctx.currentTime) }

  stop() {
    this.dead = true
    const at = this.ctx.currentTime
    ramp(this.out.gain, 0, at, 0.12)
    for (const { source } of this.parts) source.stop(at + 0.25)
    setTimeout(() => this.out.disconnect(), 400)
  }
}
export const deckShelf = (ctx: AudioContext) => new Shelf(ctx, 8)

// ---------- Efectos ----------

/** Dónde está cada efecto dentro de efectos.flac: [inicio, duración]. */
const SPOTS: Record<Sfx, readonly [number, number]> = {
  tick: [0, 0.3], key: [0.35, 0.16], open: [0.56, 0.9], close: [1.51, 0.8], switch: [2.36, 1.1], good: [3.51, 1.4], bad: [4.96, 0.7], thud: [5.71, 0.7], beep: [6.46, 0.7],
}

export class Effects {
  private buffer: AudioBuffer | null = null
  constructor(private ctx: AudioContext, private out: AudioNode) {
    new Shelf(ctx, 1).get('efectos.flac').then((b) => { this.buffer = b }, (error) => console.warn('No se pudieron cargar los efectos', error))
  }

  /** Devuelve la fuente para saber cuándo termina, o null si todavía no cargó. */
  play(name: Sfx, { pitch = 1, pan = 0, gain = 1 }: { pitch?: number; pan?: number; gain?: number } = {}): AudioBufferSourceNode | null {
    if (!this.buffer) return null
    const [from, length] = SPOTS[name]
    const source = new AudioBufferSourceNode(this.ctx, { buffer: this.buffer, playbackRate: Math.min(4, Math.max(0.25, pitch)) })
    const side = new StereoPannerNode(this.ctx, { pan: Math.min(1, Math.max(-1, pan)) })
    const level = new GainNode(this.ctx, { gain: Math.min(1.5, Math.max(0, gain)) })
    source.connect(level).connect(side).connect(this.out)
    source.start(0, from, length)
    return source
  }
}
