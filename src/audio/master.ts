import { roomImpulse, type Bus } from './kit'

export interface Master {
  sfx: Bus
  ambience: Bus
  decks: Bus
  /** Encendido general, de 0 a 1. */
  fade: GainNode
  analyser: AnalyserNode
}

/** Recta hasta 0.7 y curva suave después: nunca pasa de 0.95. */
function ceiling() {
  const n = 2049
  const curve = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1
    const a = Math.abs(x)
    curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25))
  }
  return curve
}

/** buses → limitador → techo suave → encendido → analizador → salida */
export function createMaster(ctx: BaseAudioContext): Master {
  const analyser = new AnalyserNode(ctx, { fftSize: 1024 })
  analyser.connect(ctx.destination)
  const fade = new GainNode(ctx, { gain: 0 })
  fade.connect(analyser)
  const shaper = new WaveShaperNode(ctx, { curve: ceiling() })
  shaper.connect(fade)
  // El compresor de Web Audio sube el volumen por su cuenta; esta ganancia lo devuelve a su sitio.
  const makeup = new GainNode(ctx, { gain: 0.56 })
  makeup.connect(shaper)
  const limiter = new DynamicsCompressorNode(ctx, { threshold: -9, knee: 6, ratio: 14, attack: 0.003, release: 0.16 })
  limiter.connect(makeup)

  const room = new ConvolverNode(ctx, { buffer: roomImpulse(ctx.sampleRate) })
  room.connect(limiter)

  const bus = (level: number): Bus => {
    const dry = new GainNode(ctx, { gain: level })
    const wet = new GainNode(ctx, { gain: level })
    dry.connect(limiter)
    wet.connect(room)
    return { dry, room: wet }
  }
  return { sfx: bus(1.4), ambience: bus(1), decks: bus(0.7), fade, analyser }
}
