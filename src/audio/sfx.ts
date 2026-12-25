import { Patch, clamp, noise, pluckEnv, rand, type Bus } from './kit'
import type { Sfx } from './types'

export interface SfxOptions { pitch?: number; pan?: number; gain?: number }
export interface SfxVoice { readonly done: boolean; fadeOut(when: number): void }

// Una sola familia: madera (golpe corto), vidrio (parciales inarmónicos) y aire (ruido filtrado).

function wood(p: Patch, to: AudioNode, at: number, f: number, peak: number, decay = 0.09) {
  const body = p.gain(0, to)
  const end = pluckEnv(body.gain, at, peak, 0.0015, decay)
  const o = p.osc('sine', f * 1.35, body, at, end)
  o.frequency.setTargetAtTime(f, at, 0.008)
  const over = p.gain(0, to)
  p.osc('sine', f * 2.7, over, at, pluckEnv(over.gain, at, peak * 0.28, 0.001, decay * 0.45))
  const tap = p.gain(0, to)
  p.buffer(noise('white'), p.filter('bandpass', clamp(f * 3.2, 700, 4200), 1.1, tap), at, pluckEnv(tap.gain, at, peak * 0.5, 0.001, 0.028))
}

function glass(p: Patch, to: AudioNode, at: number, f: number, peak: number, decay = 0.6) {
  const partials = [[1, 1, 1], [2.01, 0.22, 0.6], [2.76, 0.16, 0.4], [5.4, 0.04, 0.16]] as const
  for (const [ratio, level, length] of partials) {
    const g = p.gain(0, to)
    p.osc('sine', f * ratio, g, at, pluckEnv(g.gain, at, peak * level, 0.003, decay * length))
  }
}

function air(p: Patch, to: AudioNode, at: number, from: number, end: number, peak: number, length: number, q = 1.1) {
  const g = p.gain(0, to)
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(peak, at + length * 0.35)
  g.gain.linearRampToValueAtTime(0, at + length)
  const f = p.filter('bandpass', from, q, g)
  f.frequency.setValueAtTime(from, at)
  f.frequency.exponentialRampToValueAtTime(end, at + length)
  p.buffer(noise('pink'), f, at, at + length)
}

const recipes: Record<Sfx, (p: Patch, to: AudioNode, at: number, k: number) => void> = {
  tick(p, to, at, k) {
    wood(p, to, at, 760 * k, 0.15, 0.05)
  },
  key(p, to, at, k) {
    const f = 430 * k * rand(0.88, 1.14)
    const level = rand(0.75, 1)
    wood(p, to, at, f, 0.12 * level, 0.045)
    // La tecla al volver, apenas perceptible.
    wood(p, to, at + rand(0.045, 0.065), f * 1.3, 0.03 * level, 0.025)
  },
  open(p, to, at, k) {
    air(p, to, at, 380 * k, 1500 * k, 0.24, 0.26)
    wood(p, to, at, 330 * k, 0.1)
    glass(p, to, at + 0.05, 659.3 * k, 0.07, 0.45)
    glass(p, to, at + 0.12, 880 * k, 0.075, 0.6)
  },
  close(p, to, at, k) {
    air(p, to, at, 1300 * k, 320 * k, 0.22, 0.2)
    glass(p, to, at, 659.3 * k, 0.06, 0.28)
    wood(p, to, at + 0.11, 262 * k, 0.17)
  },
  switch(p, to, at, k) {
    air(p, to, at, 260 * k, 1100 * k, 0.32, 0.5, 0.8)
    wood(p, to, at + 0.02, 196 * k, 0.13, 0.14)
    glass(p, to, at + 0.2, 440 * k, 0.055, 0.7)
    glass(p, to, at + 0.27, 659.3 * k, 0.05, 0.8)
  },
  good(p, to, at, k) {
    glass(p, to, at, 523.3 * k, 0.11, 0.5)
    glass(p, to, at + 0.085, 659.3 * k, 0.11, 0.6)
    glass(p, to, at + 0.17, 784 * k, 0.12, 0.95)
    wood(p, to, at, 392 * k, 0.07)
  },
  bad(p, to, at, k) {
    wood(p, to, at, 233 * k, 0.24, 0.17)
    wood(p, to, at + 0.13, 185 * k, 0.25, 0.24)
  },
  thud(p, to, at, k) {
    const g = p.gain(0, to)
    const o = p.osc('sine', 150 * k, g, at, pluckEnv(g.gain, at, 0.34, 0.003, 0.36))
    o.frequency.setTargetAtTime(54 * k, at, 0.035)
    const soil = p.gain(0, to)
    p.buffer(noise('brown'), p.filter('lowpass', 520 * k, 0.6, soil), at, pluckEnv(soil.gain, at, 0.4, 0.002, 0.16))
    const grit = p.gain(0, to)
    p.buffer(noise('pink'), p.filter('bandpass', 1900 * k, 0.8, grit), at + 0.01, pluckEnv(grit.gain, at + 0.01, 0.08, 0.004, 0.11))
  },
  beep(p, to, at, k) {
    // Dos toques redondos, como un aparato con parlante pequeño.
    const tone = p.filter('lowpass', 1700, 0.5, to)
    for (const [delay, f] of [[0, 698.5], [0.12, 880]] as const) {
      const t = at + delay
      const g = p.gain(0, tone)
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.12, t + 0.008)
      g.gain.setValueAtTime(0.12, t + 0.05)
      g.gain.setTargetAtTime(0, t + 0.05, 0.014)
      p.osc('triangle', f * k, g, t, t + 0.16)
    }
  },
}

export function playSfx(ctx: BaseAudioContext, bus: Bus, name: Sfx, at: number, options: SfxOptions = {}): SfxVoice {
  const p = new Patch(ctx, bus.dry)
  const out = p.pan(clamp(options.pan ?? 0, -1, 1))
  const level = p.gain(clamp(options.gain ?? 1, 0, 1.5), out)
  level.connect(p.gain(0.22, bus.room))
  recipes[name](p, level, at, clamp(options.pitch ?? 1, 0.25, 4))
  return {
    get done() { return p.done },
    /** Cede su lugar a un sonido nuevo sin hacer clic. */
    fadeOut(when) {
      if (p.done) return
      level.gain.setTargetAtTime(0, when, 0.01)
      p.kill(when + 0.06)
    },
  }
}
