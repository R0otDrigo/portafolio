// El escritorio 3D: convierte el scroll en un vuelo de cámara entre grupos de ventanas.
// Las ventanas de texto son HTML con matrix3d; las escenas y el fondo son WebGL con la misma cámara.
import Lenis from 'lenis'
import { gsap } from 'gsap'
import { Matrix4, MathUtils, PerspectiveCamera, Quaternion, Scene, Vector3, Euler, Color, NeutralToneMapping, NoToneMapping, type WebGLRenderer } from 'three'
import { contactScheme, homeScheme, profileScheme, projects, type Scheme, type WorkspaceId } from '../data/content'
import type { Sound } from '../audio/types'
import type { SceneEnv } from '../scenes/types'
import { tile, type Workspace } from './layout'
import { SceneHost } from './scenehost'
import { Wallpaper } from './wallpaper'

const FOV = 35
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

interface Stop { start: number; end: number }

export class Desktop {
  readonly ids: WorkspaceId[]
  active: WorkspaceId = 'inicio'
  onChange: (id: WorkspaceId) => void = () => {}
  private spaces: Workspace[] = []
  private hosts = new Map<WorkspaceId, SceneHost>()
  private stops: Stop[] = []
  private schemes: Scheme[]
  private wallpaper: Wallpaper
  private planes = new Scene()
  private camera = new PerspectiveCamera(FOV, 1, 10, 60000)
  private lenis: Lenis
  private track = document.querySelector<HTMLElement>('#track')!
  private vw = 0
  private vh = 0
  private distance = 1
  private pointer = { x: 0, y: 0 }
  private view = { x: 0, y: 0 }
  private boot = { t: 0 }
  private time = 0
  private count = 0
  private slow = 0
  private pixelRatio: number
  private idle = 0
  private pill = document.querySelector<HTMLElement>('.pill')!
  private links = [...document.querySelectorAll<HTMLAnchorElement>('[data-go]')]

  constructor(private renderer: WebGLRenderer, private env: SceneEnv, private sound: Sound) {
    const canvasRatio = env.quality === 'high' ? 2 : 1.5
    this.pixelRatio = Math.min(devicePixelRatio, canvasRatio)
    this.wallpaper = new Wallpaper(env.quality)
    this.spaces = [...document.querySelectorAll<HTMLElement>('.ws')].map((root) => ({
      id: root.dataset.ws as WorkspaceId,
      overflow: 0,
      windows: [...root.querySelectorAll<HTMLElement>('.win')].map((el) => ({ el, kind: el.dataset.win!, rect: { x: 0, y: 0, w: 0, h: 0 }, pans: true })),
    }))
    this.ids = this.spaces.map((s) => s.id)
    this.schemes = this.ids.map((id) => projects.find((p) => p.id === id)?.scheme ?? ({ contacto: contactScheme, perfil: profileScheme } as Partial<Record<WorkspaceId, Scheme>>)[id] ?? homeScheme)
    this.lenis = new Lenis({ lerp: env.reducedMotion ? 1 : 0.09, smoothWheel: !env.reducedMotion, prevent: (node) => node.classList.contains('term-log') && node.scrollHeight > node.clientHeight })

    for (const ws of this.spaces) {
      const root = document.getElementById(ws.id)!
      const viewport = root.querySelector<HTMLElement>('.viewport')
      if (!viewport) continue
      const outputs = new Map([...root.querySelectorAll<HTMLElement>('[data-readout]')].map((el) => [el.dataset.readout!, el]))
      const host = new SceneHost(ws.id, viewport, {
        ...env,
        tint: (colors) => this.tint(ws.id, colors),
        emit: (values) => { for (const [k, v] of Object.entries(values)) { const el = outputs.get(k); if (!el || el.textContent === v) continue; el.textContent = v; this.grown(el) } },
      }, (on) => (on ? this.lenis.stop() : this.lenis.start()))
      this.hosts.set(ws.id, host)
      this.planes.add(host.plane)
      root.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((b) => b.addEventListener('click', () => {
        sound.play('tick')
        host.act(b.dataset.action!)
      }))
    }

    this.resize()
    new ResizeObserver(() => this.resize()).observe(document.documentElement)
    document.fonts.addEventListener('loadingdone', () => this.layout())
    addEventListener('pointermove', (e) => { this.pointer.x = (e.clientX / this.vw) * 2 - 1; this.pointer.y = 1 - (e.clientY / this.vh) * 2 }, { passive: true })
    // Al tabular hacia una ventana de otro escritorio, la cámara va hasta ella.
    document.addEventListener('focusin', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('.ws')
      if (el && el.dataset.ws !== this.active) this.go(el.dataset.ws as WorkspaceId)
    })
    document.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]')
      const id = a?.hash.slice(1) as WorkspaceId | undefined
      if (!id || !this.ids.includes(id)) return
      e.preventDefault()
      this.go(id)
    })

    // Si la persona mueve el scroll, manda ella.
    this.lenis.on('virtual-scroll', ({ deltaX, deltaY }) => { if (deltaX || deltaY) this.goal = null })
    addEventListener('hashchange', () => this.go(this.asked() ?? 'inicio'))

    gsap.to(this.boot, { t: 1, duration: env.reducedMotion ? 0 : 0.9, ease: 'expo.out', delay: env.reducedMotion ? 0 : 0.15 })
    const from = this.asked()
    if (from) this.go(from, true)
    gsap.ticker.lagSmoothing(0)
    gsap.ticker.add((now, delta) => this.frame(now, delta))
  }

  /** Escritorio que pide la dirección. #rodfiles es el nombre que tenía Ghostshell en enlaces viejos. */
  private asked(): WorkspaceId | undefined {
    const id = location.hash.slice(1).replace('rodfiles', 'ghostshell') as WorkspaceId
    return this.ids.includes(id) ? id : undefined
  }

  /** Destino del vuelo en curso: si la página se recalcula en pleno vuelo, hay que retomarlo. */
  private goal: WorkspaceId | null = null
  private screen = [document.querySelector('#gl')!, document.querySelector('#stage')!]

  go(id: WorkspaceId, instant = this.env.reducedMotion, resume = false): void {
    const i = this.ids.indexOf(id)
    if (i < 0) return
    const target = this.stops[i]!.start
    this.goal = instant ? null : id
    this.lenis.start()
    // De lejos no se cruza todo el camino: un fundido corto deja la cámara a medio vuelo del destino.
    if (!instant && !resume && Math.abs(i - this.position().u) > 1.6) {
      const near = i ? MathUtils.lerp(this.stops[i - 1]!.end, target, 0.5) : MathUtils.lerp(this.stops[0]!.end, this.stops[1]!.start, 0.5)
      gsap.killTweensOf(this.screen)
      gsap.to(this.screen, { opacity: 0, duration: 0.16, ease: 'power1.in', onComplete: () => {
        gsap.to(this.screen, { opacity: 1, duration: 0.3, ease: 'power1.out' })
        if (this.goal !== id) return
        this.lenis.scrollTo(near, { immediate: true, force: true })
        this.go(id, false, true)
      } })
      return
    }
    this.lenis.scrollTo(target, {
      immediate: instant,
      force: true,
      duration: 1.1,
      // Al retomar un vuelo ya viene con velocidad: solo frena.
      easing: resume ? (t) => 1 - (1 - t) ** 3 : (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
      onComplete: () => { this.goal = null },
    })
  }
  step(delta: number): void {
    const i = MathUtils.clamp(this.ids.indexOf(this.active) + delta, 0, this.ids.length - 1)
    this.go(this.ids[i]!)
  }

  private resize(): void {
    const vw = document.documentElement.clientWidth, vh = innerHeight
    // En el celular la barra del navegador cambia el alto al hacer scroll: se ignora ese caso.
    if (vw === this.vw && Math.abs(vh - this.vh) < 120 && matchMedia('(pointer: coarse)').matches) return
    if (vw === this.vw && vh === this.vh) return
    this.vw = vw
    this.vh = vh
    this.distance = vh / 2 / Math.tan(MathUtils.degToRad(FOV / 2))
    this.camera.aspect = vw / vh
    this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(this.pixelRatio)
    this.renderer.setSize(vw, vh, false)
    this.wallpaper.resize(vw, vh, this.pixelRatio)
    this.layout()
  }

  private layout(): void {
    const current = this.stops.length ? this.position() : null
    let y = 0
    this.stops = []
    this.spaces.forEach((ws, i) => {
      tile(ws, i, this.vw, this.vh)
      const hasScene = this.hosts.has(ws.id)
      const start = y
      const end = start + Math.max(ws.overflow * 1.15, hasScene ? this.vh * 0.8 : 0) + this.vh * (i === this.spaces.length - 1 ? 0 : 0.2)
      this.stops.push({ start, end })
      y = end + this.vh * 0.75
      const rect = ws.windows.find((w) => w.kind === 'scene')?.rect
      if (rect) this.hosts.get(ws.id)!.resize(rect.w - 4, rect.h - 38, this.pixelRatio)
    })
    this.track.style.height = `${this.stops.at(-1)!.end + this.vh}px`
    this.lenis.resize()
    if (current) {
      const i = Math.floor(current.u), t = current.u - i, s = this.stops[i]!
      const y = t > 0 ? MathUtils.lerp(s.end, this.stops[i + 1]!.start, t) : MathUtils.lerp(s.start, s.end, current.local)
      const goal = this.goal
      this.lenis.scrollTo(y, { immediate: true, force: true })
      if (goal) this.go(goal, false, true)
    }
  }

  /** Si un dato nuevo no cabe en su ventana, se vuelve a repartir el espacio. */
  private grown(el: HTMLElement): void {
    const win = el.closest<HTMLElement>('.win')!
    if (this.pending) return
    this.pending = true
    requestAnimationFrame(() => { this.pending = false; if (win.scrollHeight > win.clientHeight + 1) this.layout() })
  }
  private pending = false
  private lastScroll = 0

  /** u: escritorio actual con decimales durante el vuelo. local: avance dentro del escritorio. */
  private position(): { u: number; local: number } {
    const y = this.lenis.scroll
    for (let i = 0; i < this.stops.length; i++) {
      const s = this.stops[i]!
      if (y <= s.end) {
        if (y >= s.start || i === 0) return { u: i, local: s.end > s.start ? MathUtils.clamp((y - s.start) / (s.end - s.start), 0, 1) : 0 }
        const before = this.stops[i - 1]!
        const t = (y - before.end) / (s.start - before.end)
        return { u: i - 1 + t, local: t < 0.5 ? 1 : 0 }
      }
    }
    return { u: this.stops.length - 1, local: 1 }
  }

  /** Pose de cada escritorio en el mundo: casi en fila, con un giro leve para que se note la profundidad. */
  private pose(i: number, p: Vector3, q: Quaternion): void {
    p.set(i * this.vw * 1.12, 0, 0)
    q.setFromEuler(euler.set(0, (i % 2 ? -1 : 1) * 0.07, 0))
  }

  private frame(now: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.05)
    this.time += dt
    this.count++
    this.lenis.raf(now * 1000)
    this.adapt(delta)
    this.view.x = MathUtils.damp(this.view.x, this.pointer.x, 4, dt)
    this.view.y = MathUtils.damp(this.view.y, this.pointer.y, 4, dt)

    let { u, local } = this.position()
    if (this.env.reducedMotion) u = Math.round(u)
    this.settle(u, dt)
    const i = Math.min(Math.floor(u), this.ids.length - 1)
    const t = smooth(u - i)
    const next = Math.min(i + 1, this.ids.length - 1)
    const lift = Math.sin(Math.PI * t)

    const active = this.ids[Math.round(u)]!
    if (active !== this.active) {
      this.active = active
      this.sound.play('switch', { pan: 0 })
      this.onChange(active)
      history.replaceState(null, '', active === 'inicio' ? location.pathname : `#${active}`)
    }

    // Cámara
    this.pose(i, p0, q0)
    this.pose(next, p1, q1)
    camQ.copy(q0).slerp(q1, t)
    back.set(0, 0, this.distance * (1 + lift * 0.22)).applyQuaternion(camQ)
    this.camera.position.copy(p0).lerp(p1, t).add(back)
    this.camera.quaternion.copy(camQ)
    this.camera.updateMatrixWorld()

    // Colores
    const a = this.schemes[i]!, b = this.schemes[next]!
    this.wallpaper.paint(a, b, t)
    this.theme(a, b, t)

    // Ventanas
    this.spaces.forEach((ws, k) => this.place(ws, k, u, t, i, k === Math.round(u) ? local : k < u ? 1 : 0))

    // Escenas
    const travel = (u + (local - 0.5) * 0.12) / (this.ids.length - 1)
    this.renderer.toneMapping = NoToneMapping
    for (const [id, host] of this.hosts) {
      const k = this.ids.indexOf(id)
      const near = Math.abs(k - u)
      if (near < 1.02) void host.load()
      host.setActive(active === id && near < 0.35)
      // En pleno vuelo hay dos escenas a la vista: se dibuja una por cuadro para no perder fluidez.
      const flying = near > 0.02
      if (near < 0.98 && !(flying && (k + this.count) % 2)) host.render(this.renderer, { time: this.time, dt: flying ? Math.min(dt * 2, 0.05) : dt, progress: k === Math.round(u) ? local : k < u ? 1 : 0, view: this.view })
    }
    this.renderer.autoClear = false
    this.renderer.clear()
    this.wallpaper.render(this.renderer, travel, lift * 0.35, this.view)
    this.renderer.clearDepth()
    this.renderer.toneMapping = NeutralToneMapping
    this.renderer.render(this.planes, this.camera)
  }

  private place(ws: Workspace, k: number, u: number, t: number, i: number, local: number): void {
    const away = k === i ? t : k === i + 1 ? 1 - t : 1
    const visible = Math.abs(k - u) < 0.999
    this.pose(k, p0, q0)
    base.compose(p0, q0, one)
    const booting = k === 0 ? 1 - this.boot.t : 0
    const spread = Math.min(1, away * 1.15) + booting
    ws.windows.forEach((w, n) => {
      w.el.classList.toggle('off', !visible)
      if (!visible) {
        if (w.kind === 'scene') this.hosts.get(ws.id)!.place(model, false)
        return
      }
      const pan = w.pans ? local * ws.overflow : 0
      const cx = w.rect.x + w.rect.w / 2 - this.vw / 2
      const cy = this.vh / 2 - (w.rect.y - pan + w.rect.h / 2)
      // Al salir, cada ventana se separa del mosaico en profundidad y gira a su manera.
      const s = this.env.reducedMotion ? 0 : spread
      const side = n % 2 ? -1 : 1
      offset.set(cx * (1 + s * 0.22), cy * (1 + s * 0.3) - booting * this.vh * 0.5 * (n + 1), s * this.distance * [0.16, -0.22, 0.34][n % 3]!)
      turn.setFromEuler(euler.set(s * 0.22 * side, s * 0.3 * -side, s * 0.07 * side))
      model.compose(offset, turn, one)
      model.premultiply(base)
      w.el.style.transform = this.css(model)
      w.el.style.zIndex = String(Math.round(offset.z) + 5000)
      if (w.kind === 'scene') {
        inner.makeTranslation(0, -17, 0)
        this.hosts.get(ws.id)!.place(inner.premultiply(model), true)
      }
    })
  }

  /** Pasa una matriz del mundo a CSS con la perspectiva de la cámara. En reposo no deja transformación en 3D y el texto queda nítido. */
  private css(world: Matrix4): string {
    mv.multiplyMatrices(this.camera.matrixWorldInverse, world)
    const e = mv.elements
    const z = e[14]! + this.distance
    if (Math.abs(e[0]! - 1) < 1e-5 && Math.abs(e[4]!) < 1e-5 && Math.abs(e[8]!) < 1e-5 && Math.abs(z) < 0.05) {
      return `translate(${e[12]!.toFixed(2)}px, ${(-e[13]!).toFixed(2)}px)`
    }
    const f = (n: number) => (Math.abs(n) < 1e-10 ? 0 : n).toFixed(6)
    return `perspective(${this.distance.toFixed(2)}px) matrix3d(${f(e[0]!)},${f(-e[1]!)},${f(e[2]!)},0,${f(-e[4]!)},${f(e[5]!)},${f(-e[6]!)},0,${f(e[8]!)},${f(-e[9]!)},${f(e[10]!)},0,${f(e[12]!)},${f(-e[13]!)},${f(z)},1)`
  }

  /** Lleva los colores de un escritorio a otros, o de vuelta a los suyos si `colors` viene vacío. */
  private tint(id: WorkspaceId, colors: Partial<Scheme>): void {
    const k = this.ids.indexOf(id), from = this.schemes[k]!, to: Scheme = { ...projects.find((p) => p.id === id)!.scheme, ...colors }
    const hex = (x: string, y: string, t: number) => `#${c0.set(x).lerp(c1.set(y), t).getHexString()}`
    const run = { t: 0 }
    gsap.killTweensOf(this.tinting)
    this.tinting = run
    gsap.to(run, { t: 1, duration: this.env.reducedMotion ? 0 : 0.9, ease: 'power2.out', onUpdate: () => {
      const next = { ...to }
      for (const key of ['skyTop', 'skyBottom', 'rockLight', 'rockShade', 'window', 'text', 'muted', 'accent'] as const) next[key] = hex(from[key], to[key], run.t)
      next.lamp = hex(from.lamp ?? from.accent, to.lamp ?? to.accent, run.t)
      next.night = MathUtils.lerp(from.night ?? 0, to.night ?? 0, run.t)
      this.schemes[k] = next
    } })
  }
  private tinting: object = {}

  private theme(a: Scheme, b: Scheme, t: number): void {
    const key = `${a.window}${a.accent}${b.window}${b.accent}${t.toFixed(3)}`
    if (key === this.themeKey) return
    this.themeKey = key
    const root = document.documentElement.style
    const mix = (x: string, y: string) => `#${c0.set(x).lerp(c1.set(y), t).getHexString()}`
    root.setProperty('--window', mix(a.window, b.window))
    root.setProperty('--text', mix(a.text, b.text))
    root.setProperty('--muted', mix(a.muted, b.muted))
    root.setProperty('--accent', mix(a.accent, b.accent))
    root.setProperty('--sky', mix(a.skyTop, b.skyTop))
  }
  private themeKey = ''

  /** Marca el avance en la barra como Ghostshell: el borde de adelante sale primero y el de atrás lo alcanza. */
  private settle(u: number, dt: number): void {
    const link = this.links[0]!
    const i = Math.floor(u), f = u - i, slot = link.offsetWidth
    const back = smooth(MathUtils.clamp((f - 0.3) / 0.7, 0, 1)), front = smooth(MathUtils.clamp(f / 0.7, 0, 1))
    this.pill.style.transform = `translateX(${((i + back) * slot).toFixed(1)}px)`
    this.pill.style.width = `${((1 + front - back) * slot - 4).toFixed(1)}px`
    const moving = Math.abs(this.lenis.scroll - this.lastScroll) > 0.3
    this.lastScroll = this.lenis.scroll
    this.links.forEach((l, k) => {
      if (k === Math.round(u)) l.setAttribute('aria-current', 'true')
      else l.removeAttribute('aria-current')
    })
    // Si el scroll se detiene a mitad de vuelo, aterriza en el escritorio más cercano.
    const flying = u % 1 > 0.001 && u % 1 < 0.999
    this.idle = flying && !moving ? this.idle + dt : 0
    if (this.idle > 0.22 && !this.lenis.isStopped) {
      this.idle = -2
      const k = Math.round(u)
      this.lenis.scrollTo(k > u ? this.stops[k]!.start : this.stops[k]!.end, { duration: 0.9, easing: (x) => 1 - (1 - x) ** 3 })
    }
  }

  /** Baja la resolución si el equipo no llega a unos 45 cuadros por segundo. */
  private adapt(delta: number): void {
    if (document.hidden || this.time < 4 || delta > 200) return
    this.slow = MathUtils.lerp(this.slow, delta > 22 ? 1 : 0, 0.02)
    if (this.slow < 0.7 || this.pixelRatio <= 0.8) return
    this.slow = 0
    this.pixelRatio = Math.max(0.8, this.pixelRatio * 0.75)
    this.renderer.setPixelRatio(this.pixelRatio)
    this.wallpaper.resize(this.vw, this.vh, this.pixelRatio)
    this.layout()
  }
}

const p0 = new Vector3(), p1 = new Vector3(), back = new Vector3(), offset = new Vector3(), one = new Vector3(1, 1, 1)
const q0 = new Quaternion(), q1 = new Quaternion(), camQ = new Quaternion(), turn = new Quaternion(), euler = new Euler()
const base = new Matrix4(), model = new Matrix4(), mv = new Matrix4(), inner = new Matrix4()
const c0 = new Color(), c1 = new Color()
