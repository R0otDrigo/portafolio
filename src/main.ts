import { gsap } from 'gsap'
import { WebGLRenderer } from 'three'
import { sound } from './audio/engine'
import { Desktop } from './core/desktop'
import { setupIcons } from './core/icons'
import { setupLauncher, type Entry } from './core/launcher'
import { connection, probe } from './core/probe'
import { setupTerminal } from './core/terminal'
import { person } from './data/content'
import { lang, t } from './data/lang'
import { pages } from './data/pages'

const { home, projects } = pages(lang)

const root = document.documentElement
const clock = document.querySelector<HTMLTimeElement>('#clock')!
const format = new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Lima' })
const tickClock = () => { clock.textContent = format.format(new Date()) }
tickClock()
setInterval(tickClock, 15000)
clock.title = t('Hora de Arequipa', 'Time in Arequipa')
document.querySelector('#link-label')!.textContent = connection().label

let gpu = ''
document.querySelector('#probe')!.addEventListener('beforetoggle', () => {
  document.querySelector('#probe-list')!.replaceChildren(...probe(gpu).map(([k, v]) => {
    const row = document.createElement('div')
    row.append(Object.assign(document.createElement('dt'), { textContent: k }), Object.assign(document.createElement('dd'), { textContent: v }))
    return row
  }))
})

function start(): void {
  let renderer: WebGLRenderer
  try {
    renderer = new WebGLRenderer({ canvas: document.querySelector<HTMLCanvasElement>('#gl')!, antialias: true, powerPreference: 'high-performance' })
  } catch {
    return // Sin WebGL queda la página normal, que ya trae todo el contenido.
  }
  const gl = renderer.getContext()
  gpu = String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER))
  const small = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4
  renderer.shadowMap.enabled = !small
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  history.scrollRestoration = 'manual'
  root.classList.add('desk')
  const desktop = new Desktop(renderer, { renderer, sound, reducedMotion, quality: small ? 'low' : 'high', emit() {} }, sound)

  // Sonido
  const button = document.querySelector<HTMLButtonElement>('#sound')!
  const ambience = () => sound.ambience(projects.find((p) => p.id === desktop.active)?.ambience ?? (desktop.active as 'inicio' | 'perfil' | 'contacto'))
  const toggleSound = async () => {
    await sound.setEnabled(!sound.enabled)
    ambience()
    if (sound.enabled) sound.play('open')
    button.setAttribute('aria-pressed', String(sound.enabled))
    return sound.enabled
  }
  button.addEventListener('click', () => void toggleSound())
  const path = document.querySelector('#path')!
  const icons = setupIcons()
  const slugs = t<Record<string, string>>({}, { perfil: 'profile', contacto: 'contact' })
  // Cambiar de idioma te deja en el mismo escritorio.
  const others = document.querySelectorAll<HTMLAnchorElement>('[data-lang]')
  desktop.onChange = (id) => { icons.show(id === 'perfil'); ambience(); path.textContent = id === 'inicio' ? '' : `/${slugs[id] ?? id}`; for (const a of others) a.hash = id === 'inicio' ? '' : id }
  desktop.onChange(desktop.active)

  // Barra: cuadros por segundo de verdad y nivel del sonido.
  const fps = document.querySelector('#fps span')!
  let frames = 0, since = performance.now()
  gsap.ticker.add(() => {
    if (sound.enabled) button.style.setProperty('--level', sound.level().toFixed(2))
    frames++
    const now = performance.now()
    if (now - since < 1000) return
    fps.textContent = `${Math.round((frames * 1000) / (now - since))} fps`
    frames = 0
    since = now
  })

  const visit = (href: string) => () => { window.open(href, '_blank', 'noopener') }
  const labels: Record<string, [string, string]> = { inicio: [person.handle, home.lead], perfil: t(['Perfil', 'Quién soy, tecnologías y seguridad'], ['Profile', 'Who I am, my stack and security']), contacto: [t('Contacto', 'Contact'), person.email] }
  const menu = setupLauncher([
    ...desktop.ids.map((id, i): Entry => {
      const p = projects.find((x) => x.id === id)
      return { label: p?.name ?? labels[id]![0], hint: p ? p.stack.slice(0, 3).join(', ') : labels[id]![1], key: String((i + 1) % 10), run: () => desktop.go(id) }
    }),
    { label: t('Sonido', 'Sound'), hint: t('Enciende o apaga la música', 'Turn the music on or off'), key: 'M', run: () => void toggleSound() },
    { label: t('English', 'Español'), hint: t('This site in English', 'Esta web en español'), run: () => others[0]!.click() },
    { label: 'GitHub', hint: person.handle, run: visit(person.github) },
    { label: 'LinkedIn', hint: person.name, run: visit(person.linkedin) },
  ])
  setupTerminal({ go: (id) => desktop.go(id), toggleSound, key: () => sound.play('key'), win: () => sound.play('good'), probe: () => probe(gpu) })

  addEventListener('keydown', (e) => {
    const target = e.target as HTMLElement
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); return menu.open() }
    if (e.ctrlKey || e.metaKey || e.altKey || target.closest('input, textarea, dialog')) return
    // Del 1 al 9 y el 0 para el décimo, igual que en bspwm.
    const i = /^\d$/.test(e.key) ? (Number(e.key) + 9) % 10 : -1
    if (desktop.ids[i]) desktop.go(desktop.ids[i]!)
    else if (e.key === '/') { e.preventDefault(); menu.open() }
    else if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); desktop.step(1) }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); desktop.step(-1) }
    else if (e.key.toLowerCase() === 'm') void toggleSound()
  })
  if (import.meta.env.DEV) Object.assign(window, { desktop })
}
start()
