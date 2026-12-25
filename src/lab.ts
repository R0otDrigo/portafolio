// Banco de pruebas: /lab.html?scene=aula&w=900&h=640&low=1&reduce=1
// Desde la consola: lab.step(segundos) avanza la escena sin esperar cuadros reales.
import { NeutralToneMapping, WebGLRenderer } from 'three'
import { sound } from './audio/engine'
import { projects, type WorkspaceId } from './data/content'
import { sceneLoaders } from './scenes/registry'

const q = new URLSearchParams(location.search)
const id = (q.get('scene') ?? 'aula') as WorkspaceId
const width = Number(q.get('w') ?? 900)
const height = Number(q.get('h') ?? 600)
const project = projects.find((p) => p.id === id)!
const host = document.querySelector<HTMLDivElement>('#v')!
const ui = document.querySelector<HTMLDivElement>('#ui')!
host.style.width = `${width}px`
host.style.height = `${height}px`

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.toneMapping = NeutralToneMapping
renderer.shadowMap.enabled = !q.has('low')
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.setSize(width, height)
host.append(renderer.domElement)

const outputs = new Map<string, HTMLElement>()
for (const r of project.readouts) {
  const el = document.createElement('span')
  el.append(`${r.label}: `, Object.assign(document.createElement('b'), { textContent: r.initial }))
  outputs.set(r.id, el.querySelector('b')!)
  ui.append(el)
}
const factory = await sceneLoaders[id]!()
const scene = factory({
  renderer, sound,
  quality: q.has('low') ? 'low' : 'high',
  reducedMotion: q.has('reduce'),
  emit: (values) => { for (const [k, v] of Object.entries(values)) { const el = outputs.get(k); if (el) el.textContent = v; else console.error('readout desconocido', k) } },
})
scene.resize(width, height)
scene.enter?.()

const range = Object.assign(document.createElement('input'), { type: 'range', min: '0', max: '1', step: '0.001', value: q.get('p') ?? '0' })
const mute = Object.assign(document.createElement('button'), { textContent: 'Sonido' })
mute.onclick = async () => { await sound.setEnabled(!sound.enabled); sound.ambience(project.ambience); mute.textContent = sound.enabled ? 'Silenciar' : 'Sonido' }
ui.prepend(range, mute)
for (const c of project.controls) {
  const b = Object.assign(document.createElement('button'), { textContent: c.label })
  b.onclick = () => scene.action?.(c.id)
  ui.append(b)
}

const view = { x: 0, y: 0 }
const send = (type: 'move' | 'down' | 'up' | 'leave') => (e: PointerEvent) => {
  const r = host.getBoundingClientRect()
  view.x = ((e.clientX - r.left) / r.width) * 2 - 1
  view.y = -(((e.clientY - r.top) / r.height) * 2 - 1)
  const hit = scene.pointer?.({ type, x: view.x, y: view.y })
  if (type === 'move') host.style.cursor = hit ? 'grab' : ''
}
host.addEventListener('pointermove', send('move'))
host.addEventListener('pointerdown', send('down'))
window.addEventListener('pointerup', send('up'))
host.addEventListener('pointerleave', send('leave'))

let time = 0
const tick = (dt: number) => { time += dt; scene.update({ time, dt, progress: Number(range.value), view }) }
const draw = () => renderer.render(scene.scene, scene.camera)
let last = performance.now()
renderer.setAnimationLoop((now) => { tick(Math.min((now - last) / 1000, 0.05)); last = now; draw() })
Object.assign(window, {
  lab: {
    scene, renderer, range,
    step(seconds: number, progress?: number) {
      if (progress !== undefined) range.value = String(progress)
      for (let t = 0; t < seconds; t += 1 / 60) tick(1 / 60)
      draw()
      return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }
    },
  },
})
