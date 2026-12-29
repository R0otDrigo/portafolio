import type { WorkspaceId } from '../data/content'
import type { SceneFactory } from './types'

/** Cada escena va en su propio archivo y se descarga recién cuando hace falta. */
export const sceneLoaders: Partial<Record<WorkspaceId, () => Promise<SceneFactory>>> = {
  dj: () => import('./dj').then((m) => m.createDjScene),
  aula: () => import('./aula').then((m) => m.createAulaScene),
  kchimbos: () => import('./kchimbos').then((m) => m.createKchimbosScene),
  reverde: () => import('./reverde').then((m) => m.createReverdeScene),
  solcito: () => import('./solcito').then((m) => m.createSolcitoScene),
  plaza: () => import('./plaza').then((m) => m.createPlazaScene),
  ghostshell: () => import('./ghostshell').then((m) => m.createGhostshellScene),
}
