import { createAmbience, type Ambience } from './ambience'
import { BeatClock, DeckRun, clampBpm, type Deck } from './decks'
import { clamp, glide } from './kit'
import { createMaster, type Master } from './master'
import { playSfx, type SfxVoice } from './sfx'
import type { AmbienceId, Lane, Sfx, Sound } from './types'

const TICK = 40 // ms entre revisiones
const AHEAD = 0.18 // s que se programan por adelantado: aguanta tirones de la escena 3D
const MAX_SFX = 10
/** Segundos que tarda en irse un ambiente y en llegar el siguiente. */
const LEAVE = 1.2
const ARRIVE = 0.8
const PREFERENCE = 'sonido'

let ctx: AudioContext | null = null
let master: Master | null = null
let enabled = false
/** Cada orden de encender, apagar u ocultar anula lo que quedara pendiente de la anterior. */
let order = 0
let timer = 0

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

// ---------- Ambientes ----------

let currentAmbience: AmbienceId | null = null
const ambiences = new Map<AmbienceId, { run: Ambience; dies: number }>()

function applyAmbience() {
  if (!enabled || !ctx || !master || !timer || !currentAmbience) return
  const now = ctx.currentTime
  for (const [id, a] of ambiences) {
    if (id === currentAmbience || a.dies < Infinity) continue
    a.run.fade(0, now, LEAVE)
    a.dies = now + LEAVE * 1.7
  }
  let a = ambiences.get(currentAmbience)
  if (a && a.dies === Infinity) return
  // Si todavía se estaba yendo, vuelve la misma en lugar de crear otra.
  if (!a) ambiences.set(currentAmbience, (a = { run: createAmbience(ctx, master.ambience, currentAmbience, now), dies: Infinity }))
  a.dies = Infinity
  a.run.fade(1, now, ARRIVE)
}

// ---------- Platos ----------

const clock = new BeatClock()
const lanes: Record<Deck, Record<Lane, number>> = {
  A: { drums: 1, bass: 1, melody: 1, voice: 1 },
  B: { drums: 0, bass: 0, melody: 0, voice: 0 },
}
let playing = false
let frozenBeat = 0
let run: DeckRun | null = null
let nextStep = 0
let lastStepTime = 0
/** true mientras el beat se cuenta con el reloj del audio; si no, con el de la página. */
let onAudioClock = false

const clockTime = () => (onAudioClock && ctx ? ctx.currentTime : performance.now() / 1000)
const beatNow = () => (playing ? Math.max(0, clock.beatAt(clockTime())) : frozenBeat)

function dropRun() {
  if (!run || !ctx) return
  const old = run
  run = null
  old.stop(ctx.currentTime)
  setTimeout(() => old.free(), 250)
}

function startRun() {
  if (!ctx || !master || !playing || !onAudioClock || run) return
  run = new DeckRun(ctx, master.decks, lanes, clock.bpm)
  nextStep = Math.max(0, Math.ceil(clock.beatAt(ctx.currentTime) * 4))
  lastStepTime = 0
}

function moveClock(toAudio: boolean) {
  if (toAudio === onAudioClock) return
  const beat = clock.beatAt(clockTime())
  dropRun()
  onAudioClock = toAudio
  clock.anchor(beat, clockTime())
  startRun()
}

function scheduleDecks(now: number) {
  if (!run) return
  run.warm()
  for (;;) {
    const step = 15 / clock.bpm
    const at = clock.timeOf(nextStep / 4)
    if (at >= now + AHEAD) return
    // Los pasos ya perdidos se saltan; el beat sigue siendo el del reloj.
    if (at > now - 0.03) {
      lastStepTime = Math.max(at, now, lastStepTime + step * 0.4)
      run.step(nextStep, lastStepTime, step)
    }
    nextStep++
  }
}

// ---------- Efectos ----------

const active: SfxVoice[] = []
const lastPlayed = new Map<Sfx, number>()

function play(name: Sfx, options?: { pitch?: number; pan?: number; gain?: number }) {
  if (!enabled || !ctx || !master || !timer) return
  const now = ctx.currentTime
  if (now - (lastPlayed.get(name) ?? -1) < 0.028) return
  lastPlayed.set(name, now)
  for (let i = active.length - 1; i >= 0; i--) if (active[i]!.done) active.splice(i, 1)
  if (active.length >= MAX_SFX) active.shift()!.fadeOut(now)
  active.push(playSfx(ctx, master.sfx, name, now, options))
}

// ---------- Encendido ----------

function tick() {
  if (!ctx) return
  const now = ctx.currentTime
  scheduleDecks(now)
  for (const [id, a] of ambiences) {
    if (now > a.dies) {
      a.run.free()
      ambiences.delete(id)
    } else if (a.dies === Infinity) a.run.tick(now, now + AHEAD)
  }
}

function setTimer(on: boolean) {
  if (on === !!timer) return
  if (on) timer = window.setInterval(tick, TICK)
  else {
    clearInterval(timer)
    timer = 0
  }
}

/** Pone el audio en el estado que toca según el interruptor y la visibilidad de la pestaña. */
async function sync() {
  const mine = ++order
  if (enabled && !document.hidden) {
    try {
      ctx ??= createContext()
    } catch (error) {
      console.warn('Sin audio en este navegador', error)
      enabled = false
      return
    }
    // resume() va dentro del gesto, antes de cualquier espera. Sin permiso puede no responder nunca.
    await Promise.race([ctx.resume().catch(() => {}), wait(1500)])
    if (mine !== order) return
    if (ctx.state !== 'running') {
      // El navegador no lo permitió: mejor apagado que un botón que miente.
      enabled = false
      moveClock(false)
      setTimer(false)
      return
    }
    setTimer(true)
    moveClock(true)
    applyAmbience()
    glide(master!.fade.gain, 1, ctx.currentTime, 0.25)
    tick()
  } else {
    if (!enabled) moveClock(false)
    if (!ctx) return
    glide(master!.fade.gain, 0, ctx.currentTime, 0.12)
    await wait(170)
    if (mine !== order) return
    setTimer(false)
    if (!enabled) {
      for (const a of ambiences.values()) a.run.free()
      ambiences.clear()
    }
    await ctx.suspend().catch(() => {})
  }
}

function createContext() {
  const context = new AudioContext({ latencyHint: 'interactive' })
  master = createMaster(context)
  context.onstatechange = () => {
    // Una llamada u otro programa puede cortar el audio: el beat sigue con el reloj de la página.
    if (!enabled || document.hidden || !timer) return
    moveClock(context.state === 'running')
  }
  document.addEventListener('visibilitychange', () => { if (enabled) void sync() })
  return context
}

/** true si la última vez lo dejó encendido. Nada arranca solo: sirve para invitar a encenderlo. */
export function soundPreference() {
  try { return localStorage.getItem(PREFERENCE) === '1' } catch { return false }
}

// ---------- Nivel ----------

const samples = new Float32Array(1024)
let smooth = 0
let measured = 0

function level() {
  if (!enabled || !master || !timer) return (smooth = 0)
  const now = performance.now()
  const dt = Math.min(0.1, (now - measured) / 1000)
  if (dt < 0.004) return smooth
  measured = now
  master.analyser.getFloatTimeDomainData(samples)
  let sum = 0
  for (let i = 0; i < samples.length; i++) sum += samples[i]! * samples[i]!
  const target = Math.min(1, Math.sqrt(sum / samples.length) * 4.5) ** 0.7
  // Sube rápido y baja con calma.
  smooth += (target - smooth) * (1 - Math.exp(-dt / (target > smooth ? 0.025 : 0.16)))
  return smooth
}

export const sound: Sound = {
  get enabled() { return enabled },
  setEnabled(on) {
    if (on && typeof AudioContext === 'undefined') return Promise.resolve()
    enabled = on
    try { localStorage.setItem(PREFERENCE, on ? '1' : '0') } catch { /* sin almacenamiento */ }
    return sync()
  },
  play,
  ambience(id) {
    currentAmbience = id
    applyAmbience()
  },
  decks: {
    start() {
      if (playing) return
      playing = true
      clock.anchor(0, clockTime() + (onAudioClock ? 0.06 : 0))
      startRun()
    },
    stop() {
      if (!playing) return
      frozenBeat = beatNow()
      playing = false
      dropRun()
    },
    setLane(deck, lane, gain) {
      const value = clamp(gain, 0, 1)
      if (Number.isNaN(value)) return
      lanes[deck][lane] = value
      if (ctx) run?.setLane(deck, lane, value, ctx.currentTime)
    },
    setBpm(bpm) {
      const value = clampBpm(bpm)
      if (value === clock.bpm) return
      clock.setBpm(value, clockTime())
      if (ctx) run?.tempo(value, ctx.currentTime)
    },
    beat: beatNow,
  },
  level,
}
