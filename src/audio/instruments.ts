// Instrumentos que se tocan en vivo, comunes a los ambientes y a los platos del DJ.
import { Patch, hz, noise, pluckEnv } from './kit'
import { sung, tone, type Bank, type Choir, type Vowel } from './samples'

type Ctx = BaseAudioContext
export type Hit = (ctx: Ctx, out: AudioNode, at: number, level: number) => void

/** Toca una muestra. `hold` son los segundos hasta soltar la nota; `release`, lo que tarda en apagarse. */
export function note(ctx: Ctx, out: AudioNode, at: number, bank: Bank, midi: number, level: number, hold: number, release = 0.18) {
  const { buffer, rate } = tone(bank, midi)
  const p = new Patch(ctx, out)
  const g = p.gain(level)
  g.gain.setValueAtTime(level, at)
  g.gain.setTargetAtTime(0, at + hold, release / 4)
  p.buffer(buffer, g, at, at + hold + release * 1.8, rate, 0).loop = false
}

export function sing(ctx: Ctx, out: AudioNode, at: number, choir: Choir, vowel: Vowel, midi: number, level: number, hold: number) {
  const p = new Patch(ctx, out)
  const g = p.gain(level)
  g.gain.setValueAtTime(level, at)
  g.gain.setTargetAtTime(0, at + hold, 0.03)
  p.buffer(sung(choir, vowel, midi), g, at, Math.min(at + hold + 0.22, at + 0.92), 1, 0.02).loop = false
}

// ---------- Batería ----------

/** `click` es cuánto sube el tono al golpear: más alto, más seco. */
export const kick = (low: number, length: number, click = 3): Hit => (ctx, out, at, level) => {
  const p = new Patch(ctx, out)
  const g = p.gain(0)
  const o = p.osc('sine', low * click, g, at, pluckEnv(g.gain, at, level, 0.002, length))
  o.frequency.setValueAtTime(low * click, at)
  o.frequency.setTargetAtTime(low, at, 0.022)
}

export const hiss = (type: BiquadFilterType, f: number, q: number, length: number, attack = 0.002, pan = 0): Hit => (ctx, out, at, level) => {
  const p = new Patch(ctx, out)
  const g = p.gain(0, pan ? p.pan(pan) : out)
  p.buffer(noise('white'), p.filter(type, f, q, g), at, pluckEnv(g.gain, at, level, attack, length))
}

/** Caja: cuerpo con tono y bordonera de ruido. */
export const snare = (f: number, body: number, length: number, bright: number): Hit => (ctx, out, at, level) => {
  const p = new Patch(ctx, out)
  const skin = p.gain(0)
  const o = p.osc('triangle', f * 1.4, skin, at, pluckEnv(skin.gain, at, level * body, 0.001, 0.13))
  o.frequency.setTargetAtTime(f, at, 0.012)
  const wires = p.gain(0)
  p.buffer(noise('pink'), p.filter('bandpass', bright, 0.6, wires), at, pluckEnv(wires.gain, at, level * 1.6, 0.002, length))
}

/** Aro: madera corta. */
export const rim: Hit = (ctx, out, at, level) => {
  const p = new Patch(ctx, out)
  const g = p.gain(0)
  const end = pluckEnv(g.gain, at, level, 0.001, 0.07)
  p.osc('triangle', 820, g, at, end)
  p.osc('sine', 1730, p.gain(0.4, g), at, end)
}

export const clap: Hit = (ctx, out, at, level) => {
  const p = new Patch(ctx, out)
  const g = p.gain(0)
  for (const d of [0, 0.011, 0.023]) {
    g.gain.setValueAtTime(level, at + d)
    g.gain.setTargetAtTime(level * 0.15, at + d + 0.001, 0.004)
  }
  g.gain.setValueAtTime(level * 0.8, at + 0.034)
  g.gain.setTargetAtTime(0, at + 0.035, 0.04)
  p.buffer(noise('white'), p.filter('bandpass', 1450, 0.8, g), at, at + 0.32)
}

/** Güiro: ruido raspado; las ranuras son una modulación cuadrada. */
export const guiro = (length: number): Hit => (ctx, out, at, level) => {
  const p = new Patch(ctx, out)
  const g = p.gain(0, p.pan(0.3))
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(level, at + length * 0.6)
  g.gain.linearRampToValueAtTime(0, at + length)
  const teeth = p.gain(0.55, g)
  p.lfo(length > 0.1 ? 62 : 85, 0.45, teeth.gain, at, at + length, 'square')
  p.buffer(noise('white'), p.filter('bandpass', 3900, 1.2, teeth), at, at + length)
}

export const conga = (f: number, length: number, pan: number): Hit => (ctx, out, at, level) => {
  const p = new Patch(ctx, out)
  const side = p.pan(pan)
  const g = p.gain(0, side)
  const o = p.osc('sine', f * 1.25, g, at, pluckEnv(g.gain, at, level, 0.002, length))
  o.frequency.setTargetAtTime(f, at, 0.012)
  const slap = p.gain(0, side)
  p.buffer(noise('pink'), p.filter('bandpass', f * 5, 1, slap), at, pluckEnv(slap.gain, at, level * 0.45, 0.001, 0.03))
}

export const campana: Hit = (ctx, out, at, level) => {
  const p = new Patch(ctx, out)
  const g = p.gain(0, p.filter('bandpass', 900, 1.4, p.pan(-0.3)))
  const end = pluckEnv(g.gain, at, level, 0.001, 0.13)
  p.osc('square', 562, g, at, end)
  p.osc('square', 845, g, at, end)
}

// ---------- Tonos ----------

/** Bajo redondo: seno con un poco de cuerpo para que también se note en parlantes chicos. */
export function roundBass(ctx: Ctx, out: AudioNode, at: number, midi: number, hold: number, level: number) {
  const p = new Patch(ctx, out)
  const g = p.gain(0)
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(level, at + 0.012)
  g.gain.setTargetAtTime(level * 0.55, at + 0.02, 0.22)
  g.gain.setTargetAtTime(0, at + hold, 0.03)
  const end = at + hold + 0.2
  p.osc('sine', hz(midi), g, at, end)
  const tone = p.filter('lowpass', 700, 0.6, p.gain(0.5, g))
  tone.frequency.setValueAtTime(700, at)
  tone.frequency.setTargetAtTime(280, at, 0.12)
  p.osc('triangle', hz(midi), tone, at, end)
  p.osc('triangle', hz(midi + 12), p.gain(0.35, tone), at, end)
}

/** Bajo de sintetizador, corto y con filtro. */
export function sawBass(ctx: Ctx, out: AudioNode, at: number, midi: number, hold: number, level: number, bright = 1000) {
  const p = new Patch(ctx, out)
  const g = p.gain(0)
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(level, at + 0.006)
  g.gain.setTargetAtTime(level * 0.7, at + 0.01, 0.1)
  g.gain.setTargetAtTime(0, at + hold, 0.018)
  const end = at + hold + 0.12
  const tone = p.filter('lowpass', bright, 2.5, g)
  tone.frequency.setValueAtTime(bright, at)
  tone.frequency.setTargetAtTime(bright * 0.24, at, 0.07)
  p.osc('sawtooth', hz(midi), tone, at, end)
  p.osc('sine', hz(midi), p.gain(0.5, g), at, end)
}

/** Colchón analógico: dos sierras por nota detrás de un filtro que se abre despacio. */
export function pad(ctx: Ctx, out: AudioNode, at: number, chord: readonly number[], hold: number, level: number, bright: number, attack = 0.7) {
  const p = new Patch(ctx, out)
  const g = p.gain(0)
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(level, at + attack)
  g.gain.setTargetAtTime(0, at + hold, 0.35)
  const end = at + hold + 1.9
  const tone = p.filter('lowpass', bright, 0.5, g)
  tone.frequency.setValueAtTime(bright * 0.6, at)
  tone.frequency.linearRampToValueAtTime(bright, at + hold * 0.6)
  tone.frequency.linearRampToValueAtTime(bright * 0.7, at + hold)
  const left = p.pan(-0.45, tone), right = p.pan(0.45, tone)
  chord.forEach((m, i) => {
    p.osc('sawtooth', hz(m), left, at, end, -6 - i)
    p.osc('sawtooth', hz(m), right, at, end, 6 + i)
  })
}

/** Nota corta de sintetizador para arpegios. */
export function synthPluck(ctx: Ctx, out: AudioNode, at: number, midi: number, level: number, bright: number, decay = 0.4) {
  const p = new Patch(ctx, out)
  const g = p.gain(0)
  const end = pluckEnv(g.gain, at, level, 0.004, decay)
  const tone = p.filter('lowpass', bright, 1.6, g)
  tone.frequency.setValueAtTime(bright, at)
  tone.frequency.setTargetAtTime(Math.min(420, bright * 0.5), at, 0.08)
  p.osc('sawtooth', hz(midi), tone, at, end, -5)
  p.osc('triangle', hz(midi), tone, at, end, 5)
}

/** Voz principal de sintetizador: suave, con vibrato que llega tarde. */
export function lead(ctx: Ctx, out: AudioNode, at: number, midi: number, hold: number, level: number, bright: number) {
  const p = new Patch(ctx, out)
  const g = p.gain(0)
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(level, at + 0.035)
  g.gain.setTargetAtTime(level * 0.7, at + 0.05, 0.3)
  g.gain.setTargetAtTime(0, at + hold, 0.09)
  const end = at + hold + 0.6
  const tone = p.filter('lowpass', bright, 0.8, g)
  const f = hz(midi)
  const a = p.osc('sawtooth', f, p.gain(0.5, tone), at, end, -4)
  const b = p.osc('triangle', f, tone, at, end, 4)
  const depth = p.gain(0, a.detune)
  depth.connect(b.detune)
  depth.gain.setValueAtTime(0, at + 0.2)
  depth.gain.linearRampToValueAtTime(9, at + 0.6)
  p.osc('sine', 5, depth, at, end)
}

/** Quena: soplo, tono casi puro y un quiebre breve desde la nota de abajo. */
export function quena(ctx: Ctx, out: AudioNode, at: number, midi: number, hold: number, level: number) {
  const p = new Patch(ctx, out)
  const f = hz(midi)
  const end = at + hold + 0.2
  const g = p.gain(0)
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(level, at + 0.03)
  g.gain.setTargetAtTime(level * 0.8, at + 0.05, 0.15)
  g.gain.setTargetAtTime(0, at + hold, 0.03)
  const o = p.osc('triangle', f, p.filter('lowpass', f * 2.6, 0.5, g), at, end)
  const over = p.osc('sine', f * 2, p.gain(0.16, g), at, end)
  for (const [osc, base] of [[o, f], [over, f * 2]] as const) {
    osc.frequency.setValueAtTime(base * 0.944, at)
    osc.frequency.setTargetAtTime(base, at + 0.012, 0.012)
  }
  if (hold > 0.25) {
    const depth = p.gain(0, o.detune)
    depth.connect(over.detune)
    depth.gain.setValueAtTime(0, at + 0.12)
    depth.gain.linearRampToValueAtTime(22, at + 0.35)
    p.osc('sine', 5.6, depth, at, end)
  }
  const air = p.gain(0.5, p.filter('bandpass', Math.min(f * 2, 3000), 2.2, g))
  air.gain.setValueAtTime(0.9, at)
  air.gain.setTargetAtTime(0.22, at + 0.02, 0.03)
  p.buffer(noise('pink'), air, at, end)
}

/** Acorde corto de teclado. `bright` alto muerde, bajo acompaña. */
export function stab(ctx: Ctx, out: AudioNode, at: number, chord: readonly number[], hold: number, level: number, bright: number, type: OscillatorType = 'sawtooth') {
  const p = new Patch(ctx, out)
  const g = p.gain(0)
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(level, at + 0.004)
  g.gain.setTargetAtTime(level * 0.5, at + 0.01, 0.08)
  g.gain.setTargetAtTime(0, at + hold, 0.03)
  const end = at + hold + 0.2
  const tone = p.filter('lowpass', bright, 1.1, g)
  tone.frequency.setValueAtTime(bright, at)
  tone.frequency.setTargetAtTime(bright * 0.35, at, 0.1)
  const left = p.pan(-0.3, tone), right = p.pan(0.3, tone)
  chord.forEach((m, i) => p.osc(type, hz(m), i % 2 ? left : right, at, end, i % 2 ? 6 : -6))
}

// ---------- Club ----------

/** Saturación suave: aplasta los picos y agrega armónicos. */
export function driveCurve(amount: number) {
  const curve = new Float32Array(1025), top = Math.tanh(amount)
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i / 512) - 1) * amount) / top
  return curve
}
const KICK_CURVE = driveCurve(2.4)

/** Bombo de club: golpe seco, cuerpo que baja a 47 Hz y un poco de saturación. */
export const clubKick: Hit = (ctx, out, at, level) => {
  const p = new Patch(ctx, out)
  const shape = p.add(new WaveShaperNode(ctx, { curve: KICK_CURVE }), p.gain(level))
  const g = p.gain(0, shape)
  g.gain.setValueAtTime(0.9, at)
  g.gain.setValueAtTime(0.9, at + 0.07)
  g.gain.setTargetAtTime(0, at + 0.07, 0.065)
  const o = p.osc('sine', 230, g, at, at + 0.5)
  o.frequency.setValueAtTime(230, at)
  o.frequency.setTargetAtTime(90, at, 0.008)
  o.frequency.setTargetAtTime(47, at + 0.025, 0.03)
  const click = p.gain(0)
  p.buffer(noise('white'), p.filter('highpass', 2500, 0.5, click), at, pluckEnv(click.gain, at, level * 0.35, 0.001, 0.018))
}

/** Bajo electro: sierras desafinadas y un filtro con resonancia que se abre y se cierra en cada nota. */
export function electroBass(ctx: Ctx, out: AudioNode, at: number, midi: number, hold: number, level: number, bright: number) {
  const p = new Patch(ctx, out)
  const g = p.gain(0)
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(level, at + 0.004)
  g.gain.setTargetAtTime(0, at + hold, 0.014)
  const end = at + hold + 0.1
  const tone = p.filter('lowpass', bright, 7, g)
  tone.frequency.setValueAtTime(bright * 0.3, at)
  tone.frequency.exponentialRampToValueAtTime(bright, at + 0.03)
  tone.frequency.setTargetAtTime(bright * 0.22, at + 0.03, 0.06)
  p.osc('sawtooth', hz(midi), tone, at, end, -9)
  p.osc('sawtooth', hz(midi), tone, at, end, 9)
  p.osc('square', hz(midi + 12), p.gain(0.3, tone), at, end)
  p.osc('sine', hz(midi), p.gain(0.7, g), at, end)
}

/** Supersaw: cada nota son tres sierras abiertas en estéreo. */
export function superSaw(ctx: Ctx, out: AudioNode, at: number, chord: readonly number[], hold: number, level: number, bright: number, attack = 0.004) {
  const p = new Patch(ctx, out)
  const g = p.gain(0)
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(level, at + attack)
  g.gain.setTargetAtTime(level * 0.6, at + attack, 0.12)
  g.gain.setTargetAtTime(0, at + hold, 0.035)
  const end = at + hold + 0.25
  const tone = p.filter('lowpass', bright, 0.9, g)
  const sides = [p.pan(-0.75, tone), tone, p.pan(0.75, tone)]
  chord.forEach((m, i) => sides.forEach((to, k) => p.osc('sawtooth', hz(m), to, at, end, (k - 1) * (13 + i * 2))))
}

/** Barrido de ruido que sube hasta el drop. */
export function riser(ctx: Ctx, out: AudioNode, at: number, length: number, level: number) {
  const p = new Patch(ctx, out)
  const g = p.gain(0)
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(level, at + length)
  g.gain.setTargetAtTime(0, at + length, 0.01)
  const tone = p.filter('bandpass', 500, 1.4, g)
  tone.frequency.setValueAtTime(500, at)
  tone.frequency.exponentialRampToValueAtTime(9000, at + length)
  p.buffer(noise('white'), tone, at, at + length + 0.08)
}
