import { BeatClock, DeckRun, Effects, Music, clampBpm, deckShelf, type Deck } from './player'
import type { AmbienceId, Lane, Sfx, Sound } from './types'

const MAX_SFX = 10
const PREFERENCE = 'sonido'
/** Volumen de cada parte. Las pistas vienen a -14 LUFS: aquí quedan de fondo. */
const LEVEL = { music: 0.5, decks: 0.5, sfx: 0.5 }

interface Master {
  music: Music
  effects: Effects
  decks: GainNode
  shelf: ReturnType<typeof deckShelf>
  /** Encendido general, de 0 a 1. */
  fade: GainNode
  analyser: AnalyserNode
}

let ctx: AudioContext | null = null
let master: Master | null = null
let enabled = false
/** Cada orden de encender, apagar u ocultar anula lo que quedara pendiente de la anterior. */
let order = 0
/** El audio está en marcha: encendido y con la pestaña a la vista. */
let live = false

const glide = (param: AudioParam, to: number, at: number, seconds: number) => { param.setTargetAtTime(to, at, seconds / 4) }
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

// ---------- Música ----------

let currentAmbience: AmbienceId | null = null
const applyAmbience = () => { if (enabled && live && master) void master.music.play(currentAmbience) }

// ---------- Platos ----------

const clock = new BeatClock()
const lanes: Record<Deck, Record<Lane, number>> = {
  A: { drums: 1, bass: 1, melody: 1, voice: 1 },
  B: { drums: 0, bass: 0, melody: 0, voice: 0 },
}
let playing = false
let frozenBeat = 0
let run: DeckRun | null = null
/** true mientras el beat se cuenta con el reloj del audio; si no, con el de la página. */
let onAudioClock = false

const clockTime = () => (onAudioClock && ctx ? ctx.currentTime : performance.now() / 1000)
const beatNow = () => (playing ? Math.max(0, clock.beatAt(clockTime())) : frozenBeat)

function dropRun() {
  run?.stop()
  run = null
}

function startRun() {
  if (!ctx || !master || !playing || !onAudioClock || run) return
  run = new DeckRun(ctx, master.decks, lanes, clock, master.shelf)
}

function moveClock(toAudio: boolean) {
  if (toAudio === onAudioClock) return
  const beat = clock.beatAt(clockTime())
  dropRun()
  onAudioClock = toAudio
  clock.anchor(beat, clockTime())
  startRun()
}

// ---------- Efectos ----------

let voices = 0
const lastPlayed = new Map<Sfx, number>()

function play(name: Sfx, options?: { pitch?: number; pan?: number; gain?: number }) {
  if (!enabled || !ctx || !master || !live) return
  const now = ctx.currentTime
  if (voices >= MAX_SFX || now - (lastPlayed.get(name) ?? -1) < 0.028) return
  lastPlayed.set(name, now)
  const source = master.effects.play(name, options)
  if (!source) return
  voices++
  source.onended = () => { voices-- }
}

// ---------- Encendido ----------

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
      live = false
      return
    }
    live = true
    moveClock(true)
    applyAmbience()
    glide(master!.fade.gain, 1, ctx.currentTime, 0.25)
  } else {
    if (!enabled) moveClock(false)
    if (!ctx) return
    glide(master!.fade.gain, 0, ctx.currentTime, 0.12)
    await wait(170)
    if (mine !== order) return
    live = false
    await ctx.suspend().catch(() => {})
  }
}

function createContext() {
  const context = new AudioContext({ latencyHint: 'interactive' })
  const analyser = new AnalyserNode(context, { fftSize: 1024 })
  analyser.connect(context.destination)
  const fade = new GainNode(context, { gain: 0 })
  fade.connect(analyser)
  const bus = (gain: number) => { const g = new GainNode(context, { gain }); g.connect(fade); return g }
  master = { music: new Music(context, bus(LEVEL.music)), effects: new Effects(context, bus(LEVEL.sfx)), decks: bus(LEVEL.decks), shelf: deckShelf(context), fade, analyser }
  context.onstatechange = () => {
    // Una llamada u otro programa puede cortar el audio: el beat sigue con el reloj de la página.
    if (!enabled || document.hidden || !live) return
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
  if (!enabled || !master || !live) return (smooth = 0)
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
      const value = Math.min(1, Math.max(0, gain))
      if (Number.isNaN(value)) return
      lanes[deck][lane] = value
      run?.setLane(deck, lane, value)
    },
    setBpm(bpm) {
      const value = clampBpm(bpm)
      if (value === clock.bpm) return
      clock.setBpm(value, clockTime())
      run?.tempo()
    },
    beat: beatNow,
  },
  level,
}
