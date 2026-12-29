import type { WorkspaceId } from '../data/content'

export interface Rect { x: number; y: number; w: number; h: number }
export interface Workspace {
  id: WorkspaceId
  windows: { el: HTMLElement; kind: string; rect: Rect; pans: boolean }[]
  /** Cuánto sobresale el contenido por debajo de la pantalla, en px. */
  overflow: number
}

const GAP = 12
const BAR = 40

/** Mide la altura natural de una ventana con cierto ancho. */
function natural(el: HTMLElement, w: number): number {
  el.style.width = `${w}px`
  el.style.height = 'auto'
  return Math.ceil(el.offsetHeight)
}

/**
 * Reparte las ventanas como Hyprland: divide el espacio en dos y deja 12 px entre ellas.
 * Las coordenadas son px desde la esquina superior izquierda de la pantalla.
 */
export function tile(ws: Workspace, index: number, vw: number, vh: number): void {
  const get = (kind: string) => ws.windows.find((w) => w.kind === kind)
  const top = GAP * 2 + BAR
  const bottom = vh - GAP
  const full = vw - GAP * 2
  const wide = vw >= 900
  const scene = get('scene')
  const about = get('about')!
  let end = bottom

  if (scene) {
    const panel = get('panel')!
    if (wide) {
      const column = Math.max(400, Math.min(full * 0.44, 760))
      const sceneW = full - column - GAP
      const left = index % 2 === 1
      const cx = left ? GAP + sceneW + GAP : GAP
      scene.rect = { x: left ? GAP : GAP + column + GAP, y: top, w: sceneW, h: bottom - top }
      scene.pans = false
      const panelH = natural(panel.el, column)
      const aboutH = Math.max(natural(about.el, column), bottom - top - GAP - panelH)
      about.rect = { x: cx, y: top, w: column, h: aboutH }
      panel.rect = { x: cx, y: top + aboutH + GAP, w: column, h: panelH }
      end = top + aboutH + GAP + panelH
    } else {
      const sceneH = Math.round(Math.min(vh * 0.46, full * 1.05))
      scene.rect = { x: GAP, y: top, w: full, h: sceneH }
      const panelH = natural(panel.el, full)
      panel.rect = { x: GAP, y: top + sceneH + GAP, w: full, h: panelH }
      const aboutH = natural(about.el, full)
      about.rect = { x: GAP, y: panel.rect.y + panelH + GAP, w: full, h: aboutH }
      end = about.rect.y + aboutH
    }
  } else if (get('security')) {
    // Perfil: quién soy y con qué trabajo a la izquierda; seguridad a la derecha.
    const stack = get('stack')!, security = get('security')!
    if (wide) {
      const w = Math.round((full - GAP) * 0.52), w2 = full - GAP - w, room = bottom - top
      const stackH = natural(stack.el, w)
      const aboutH = Math.max(natural(about.el, w), room - GAP - stackH)
      const rightH = Math.max(natural(security.el, w2), aboutH + GAP + stackH)
      about.rect = { x: GAP, y: top, w, h: rightH - GAP - stackH }
      stack.rect = { x: GAP, y: top + rightH - stackH, w, h: stackH }
      security.rect = { x: GAP + w + GAP, y: top, w: w2, h: rightH }
      end = top + rightH
    } else {
      let y = top
      for (const win of [about, stack, security]) {
        win.rect = { x: GAP, y, w: full, h: natural(win.el, full) }
        y += win.rect.h + GAP
      }
      end = y - GAP
    }
  } else {
    const name = get('name')!
    const term = get('term')!
    const nameH = natural(name.el, full)
    if (wide) {
      const aboutW = Math.round(full * 0.48)
      const rowH = Math.max(natural(about.el, aboutW), natural(term.el, full - aboutW - GAP), Math.min(280, vh * 0.32))
      const y = Math.max(bottom - rowH, top + nameH + GAP)
      name.rect = { x: GAP, y: top + 8, w: full, h: nameH }
      about.rect = { x: GAP, y, w: aboutW, h: rowH }
      term.rect = { x: GAP + aboutW + GAP, y, w: full - aboutW - GAP, h: rowH }
      end = y + rowH
    } else {
      const aboutH = natural(about.el, full)
      const termH = Math.max(natural(term.el, full), 210)
      name.rect = { x: GAP, y: top + 8, w: full, h: nameH }
      const y = Math.max(top + nameH + 28, bottom - aboutH - GAP - termH)
      about.rect = { x: GAP, y, w: full, h: aboutH }
      term.rect = { x: GAP, y: y + aboutH + GAP, w: full, h: termH }
      end = term.rect.y + termH
    }
  }
  ws.overflow = Math.max(0, Math.ceil(end - bottom))
  for (const w of ws.windows) {
    w.el.style.width = `${w.rect.w}px`
    w.el.style.height = `${w.rect.h}px`
    w.el.style.marginLeft = `${-w.rect.w / 2}px`
    w.el.style.marginTop = `${-w.rect.h / 2}px`
  }
}
