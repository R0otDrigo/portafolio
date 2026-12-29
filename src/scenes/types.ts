import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import type { Sound } from '../audio/types'
import type { Scheme } from '../data/content'

/** Lo que recibe cada escena en cada cuadro. */
export interface SceneFrame {
  /** Segundos desde que arrancó la web. */
  time: number
  /** Segundos desde el cuadro anterior, limitado a 0.05. */
  dt: number
  /** Avance del scroll dentro del escritorio del proyecto, de 0 a 1. */
  progress: number
  /** Puntero suavizado en toda la pantalla, de -1 a 1. Sirve para el paralaje de la cámara. */
  view: { x: number; y: number }
}

export interface ScenePointer {
  type: 'move' | 'down' | 'up' | 'leave'
  /** Coordenadas dentro de la ventana, de -1 a 1, listas para Raycaster.setFromCamera. */
  x: number
  y: number
}

export interface SceneEnv {
  renderer: WebGLRenderer
  /** 'low' en celulares y equipos lentos: menos instancias y sin sombras. */
  quality: 'high' | 'low'
  /** Si es true, nada se mueve solo; las acciones saltan al estado final. */
  reducedMotion: boolean
  sound: Sound
  /** Actualiza los datos en vivo de la ventana de controles. Las claves son los id de `readouts` en content.ts. */
  emit(values: Record<string, string>): void
  /** Cambia los colores de toda la web mientras se está en este escritorio, como hace matugen con el fondo. */
  tint?(colors: Partial<Scheme>): void
}

/**
 * Escena de un proyecto. La web la dibuja en una textura y la muestra dentro de una ventana 3D,
 * así que cada escena maneja su propia cámara con libertad. No debe tocar el DOM ni el renderer.
 */
export interface ProjectScene {
  scene: Scene
  camera: PerspectiveCamera
  /** Tamaño de la ventana en px CSS. Puede ser vertical (celular) u horizontal. */
  resize(width: number, height: number): void
  update(frame: SceneFrame): void
  /** Devuelve true en 'down' si agarró algo: la web entonces no hace scroll con ese gesto. En 'move', true muestra cursor de mano. */
  pointer?(event: ScenePointer): boolean | void
  /** Botón de la ventana de controles. Los id son los de `controls` en content.ts. */
  action?(id: string): void
  enter?(): void
  leave?(): void
  dispose(): void
}

export type SceneFactory = (env: SceneEnv) => ProjectScene
