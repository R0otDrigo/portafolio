// Piezas comunes de síntesis. Todo recibe un BaseAudioContext: sirve igual en vivo que con OfflineAudioContext.

type Target = AudioNode | AudioParam

const wire = (node: AudioNode, to: Target) => {
  if (to instanceof AudioParam) node.connect(to)
  else node.connect(to)
}

/** Salida seca y envío a la sala (reverberación compartida). */
export interface Bus {
  dry: AudioNode
  room: AudioNode
}

/**
 * Un sonido y todos sus nodos. Al terminar la última fuente se desconecta entero,
 * así no se acumula nada por más que se repita.
 */
export class Patch {
  /** Sonidos vivos en este momento; sirve para vigilar fugas. */
  static live = 0

  private nodes: AudioNode[] = []
  private sources: AudioScheduledSourceNode[] = []
  private playing = 0

  constructor(readonly ctx: BaseAudioContext, readonly out: Target) {
    Patch.live++
  }

  get done() { return this.nodes.length === 0 }

  add<T extends AudioNode>(node: T, to: Target = this.out): T {
    wire(node, to)
    this.nodes.push(node)
    return node
  }

  gain(value: number, to?: Target) {
    return this.add(new GainNode(this.ctx, { gain: value }), to)
  }

  filter(type: BiquadFilterType, frequency: number, Q = 0.7, to?: Target) {
    return this.add(new BiquadFilterNode(this.ctx, { type, frequency, Q }), to)
  }

  pan(value: number, to?: Target) {
    return this.add(new StereoPannerNode(this.ctx, { pan: value }), to)
  }

  osc(type: OscillatorType, frequency: number, to: Target, start: number, stop?: number, detune = 0) {
    return this.source(new OscillatorNode(this.ctx, { type, frequency, detune }), to, start, stop)
  }

  /** Sin `stop` queda en bucle hasta kill(). `offset` evita que el mismo ruido suene idéntico. */
  buffer(buffer: AudioBuffer, to: Target, start: number, stop?: number, rate = 1, offset = Math.random() * buffer.duration) {
    const node = this.add(new AudioBufferSourceNode(this.ctx, { buffer, loop: true, playbackRate: rate }), to)
    node.start(start, offset)
    this.track(node, stop)
    return node
  }

  /** Oscilador lento que mueve un parámetro alrededor de su valor. */
  lfo(frequency: number, depth: number, to: AudioParam, start: number, stop?: number, type: OscillatorType = 'sine') {
    return this.osc(type, frequency, this.gain(depth, to), start, stop)
  }

  kill(at: number) {
    if (!this.playing) this.free()
    else for (const s of this.sources) s.stop(at)
  }

  free() {
    if (this.done) return
    for (const s of this.sources) { s.onended = null; s.stop() }
    for (const n of this.nodes) n.disconnect()
    this.nodes = []
    this.sources = []
    this.playing = 0
    Patch.live--
  }

  private source<T extends AudioScheduledSourceNode>(node: T, to: Target, start: number, stop?: number): T {
    this.add(node, to)
    node.start(start)
    this.track(node, stop)
    return node
  }

  private track(node: AudioScheduledSourceNode, stop?: number) {
    if (stop !== undefined) node.stop(stop)
    this.sources.push(node)
    this.playing++
    node.onended = () => { if (--this.playing === 0) this.free() }
  }
}

/** Ataque lineal y caída natural. Devuelve el momento en que ya es inaudible. */
export function pluckEnv(param: AudioParam, at: number, peak: number, attack: number, decay: number) {
  param.setValueAtTime(0, at)
  param.linearRampToValueAtTime(peak, at + attack)
  param.setTargetAtTime(0, at + attack, decay / 7)
  return at + attack + decay
}

/** Lleva un parámetro a un valor desde donde esté, sin saltos y aunque ya venga en movimiento. */
export function glide(param: AudioParam, to: number, at: number, seconds: number) {
  param.setTargetAtTime(to, at, seconds / 4)
}

export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
export const rand = (min: number, max: number) => min + Math.random() * (max - min)
export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

// ---------- Memorias generadas una sola vez ----------
// Un AudioBuffer no pertenece a ningún contexto, así que se comparten.

const RATE = 44100

/** Azar que siempre sale igual: las muestras suenan idénticas en cada visita. */
export function seeded(seed: number) {
  let a = (seed * 2654435761) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const cache = new Map<string, AudioBuffer>()

export function memo(key: string, make: () => AudioBuffer) {
  let buffer = cache.get(key)
  if (!buffer) cache.set(key, (buffer = make()))
  return buffer
}

/** Funde el final con el principio para que el bucle no haga clic. */
function loopable(data: Float32Array<ArrayBuffer>, fade: number) {
  const length = data.length - fade
  const loop = data.slice(0, length)
  for (let i = 0; i < fade; i++) {
    const k = i / fade
    loop[i] = data[i]! * Math.sqrt(k) + data[length + i]! * Math.sqrt(1 - k)
  }
  return loop
}

export function normalize(data: Float32Array, peak: number) {
  let max = 1e-9
  for (const v of data) max = Math.max(max, Math.abs(v))
  for (let i = 0; i < data.length; i++) data[i]! *= peak / max
}

export function toBuffer(channels: Float32Array<ArrayBuffer>[], sampleRate = RATE) {
  const buffer = new AudioBuffer({ length: channels[0]!.length, numberOfChannels: channels.length, sampleRate })
  channels.forEach((c, i) => buffer.copyToChannel(c, i))
  return buffer
}

export const noise = (color: 'white' | 'pink' | 'brown') => memo(color, () => {
  const fade = 4000
  const data = new Float32Array(RATE * 4 + fade)
  let a = 0, b = 0, c = 0, brown = 0
  for (let i = 0; i < data.length; i++) {
    const w = Math.random() * 2 - 1
    if (color === 'white') data[i] = w
    else if (color === 'pink') {
      a = 0.99765 * a + w * 0.099046
      b = 0.963 * b + w * 0.2965164
      c = 0.57 * c + w * 1.0526913
      data[i] = a + b + c + w * 0.1848
    } else data[i] = brown = (brown + 0.02 * w) / 1.02
  }
  const loop = loopable(data, fade)
  normalize(loop, 1)
  return toBuffer([loop])
})

/** Respuesta de una sala mediana y opaca. ConvolverNode exige la misma frecuencia que su contexto. */
export const roomImpulse = (rate: number) => memo(`sala${rate}`, () => {
  const channels = [0, 1].map(() => {
    const data = new Float32Array(Math.floor(rate * 1.7))
    let low = 0
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length
      low += (Math.random() * 2 - 1 - low) * (0.5 - 0.42 * t)
      data[i] = low * (1 - t) ** 2 * Math.exp(-4.5 * t) * Math.min(1, i / 300)
    }
    return data
  })
  return toBuffer(channels, rate)
})
