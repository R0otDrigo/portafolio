// Dibuja la escena de un proyecto en una textura y la muestra en el plano de su ventana 3D.
import { HalfFloatType, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, WebGLRenderTarget, type WebGLRenderer } from 'three'
import type { WorkspaceId } from '../data/content'
import { sceneLoaders } from '../scenes/registry'
import type { ProjectScene, SceneEnv, SceneFrame } from '../scenes/types'

export class SceneHost {
  readonly plane: Mesh<PlaneGeometry, MeshBasicMaterial>
  scene: ProjectScene | null = null
  private target: WebGLRenderTarget
  private loading: Promise<void> | null = null
  private entered = false
  private width = 1
  private height = 1

  constructor(readonly id: WorkspaceId, private viewport: HTMLElement, private env: SceneEnv, private onGrab: (on: boolean) => void) {
    this.target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: env.quality === 'high' ? 4 : 2 })
    this.plane = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: this.target.texture }))
    this.plane.matrixAutoUpdate = false
    this.plane.frustumCulled = false
    this.plane.visible = false
    this.listen()
  }

  load(): Promise<void> {
    return (this.loading ??= (async () => {
      const make = await sceneLoaders[this.id]!()
      const scene = make(this.env)
      scene.resize(this.width, this.height)
      await this.env.renderer.compileAsync(scene.scene, scene.camera)
      this.scene = scene
      if (this.entered) scene.enter?.()
    })().catch((error) => {
      this.loading = null
      console.error(`No se pudo cargar la escena ${this.id}`, error)
    }))
  }

  resize(w: number, h: number, pixelRatio: number): void {
    this.width = w
    this.height = h
    this.target.setSize(Math.round(w * pixelRatio), Math.round(h * pixelRatio))
    this.scene?.resize(w, h)
  }

  setActive(on: boolean): void {
    if (on === this.entered) return
    this.entered = on
    if (on) this.scene?.enter?.()
    else this.scene?.leave?.()
  }

  render(renderer: WebGLRenderer, frame: SceneFrame): void {
    if (!this.scene) return
    this.scene.update(frame)
    renderer.setRenderTarget(this.target)
    renderer.clear()
    renderer.render(this.scene.scene, this.scene.camera)
    renderer.setRenderTarget(null)
    this.viewport.classList.add('ready')
  }

  /** Botón de la ventana de controles. */
  act(id: string): void {
    this.viewport.classList.add('used')
    this.scene?.action?.(id)
  }

  place(matrix: Matrix4, visible: boolean): void {
    this.plane.visible = visible && !!this.scene
    this.plane.matrix.copy(matrix).multiply(scale.makeScale(this.width, this.height, 1))
    this.plane.matrixWorldNeedsUpdate = true
  }

  private listen(): void {
    const el = this.viewport
    let grabbed = false
    const send = (type: 'move' | 'down' | 'up' | 'leave', e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      return this.scene?.pointer?.({ type, x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2 })
    }
    const release = (e: PointerEvent) => {
      if (!grabbed) return
      grabbed = false
      el.classList.remove('grabbing')
      this.onGrab(false)
      send('up', e)
    }
    el.addEventListener('pointerdown', (e) => {
      el.classList.add('used')
      if (send('down', e) !== true) return
      grabbed = true
      el.setPointerCapture(e.pointerId)
      el.classList.add('grabbing')
      this.onGrab(true)
    })
    el.addEventListener('pointermove', (e) => { el.classList.toggle('grab', send('move', e) === true) })
    el.addEventListener('pointerup', release)
    el.addEventListener('pointercancel', release)
    el.addEventListener('pointerleave', (e) => { if (!grabbed) send('leave', e) })
    // Sin esto, en el celular el arrastre se convierte en scroll.
    el.addEventListener('touchstart', (e) => { if (grabbed) e.preventDefault() }, { passive: false })
  }
}
const scale = new Matrix4()
