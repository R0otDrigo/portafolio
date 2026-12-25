// El reparto de bspwm: un árbol binario donde cada hoja es una ventana.
// Mismas reglas que mi bspwmrc: split_ratio 0.52, window_gap y corte por el lado más largo.
export interface Rect { x: number; y: number; w: number; h: number }
/** Lado por el que una ventana crece al abrirse y se pliega al cerrarse. */
export type Lado = 'izq' | 'der' | 'arriba' | 'abajo' | 'centro'

const RATIO = 0.52

interface Nodo { padre: Rama | null; rect: Rect }
interface Hoja extends Nodo { id: string }
interface Rama extends Nodo { vertical: boolean; a: Hoja | Rama; b: Hoja | Rama }

const esRama = (n: Hoja | Rama): n is Rama => 'a' in n
const masAncho = (r: Rect) => r.w > r.h

export class Arbol {
  private raiz: Hoja | Rama | null = null
  private hojas = new Map<string, Hoja>()
  private area: Rect = { x: 0, y: 0, w: 1, h: 1 }
  private hueco = 0

  /** Nuevo tamaño del escritorio: se vuelve a elegir por dónde cortar cada rama. */
  medir(area: Rect, hueco: number) {
    this.area = area; this.hueco = hueco
    this.repartir(true)
  }

  /** Parte en dos el espacio de `foco`; la nueva queda a la derecha o abajo. */
  insertar(id: string, foco: string | null) {
    const nueva: Hoja = { id, padre: null, rect: { ...this.area } }
    const vieja = foco ? this.hojas.get(foco) : undefined
    this.hojas.set(id, nueva)
    if (!vieja) this.raiz = nueva
    else {
      const padre = vieja.padre
      const rama: Rama = { padre, rect: vieja.rect, vertical: masAncho(vieja.rect), a: vieja, b: nueva }
      this.cambiar(padre, vieja, rama)
      vieja.padre = nueva.padre = rama
    }
    this.repartir()
  }

  /** Quita la ventana; el hermano ocupa el sitio de los dos. */
  quitar(id: string) {
    const hoja = this.hojas.get(id)
    if (!hoja) return
    this.hojas.delete(id)
    const rama = hoja.padre
    if (!rama) this.raiz = null
    else {
      const hermano = rama.a === hoja ? rama.b : rama.a
      hermano.padre = rama.padre
      if (esRama(hermano)) hermano.vertical = masAncho(rama.rect) // removal_adjustment
      this.cambiar(rama.padre, rama, hermano)
    }
    this.repartir()
  }

  lado(id: string): Lado {
    const h = this.hojas.get(id), p = h?.padre
    if (!p) return 'centro'
    return p.vertical ? (p.a === h ? 'izq' : 'der') : p.a === h ? 'arriba' : 'abajo'
  }

  /** Rectángulo visible, ya descontado el hueco entre ventanas. */
  rect(id: string): Rect {
    const r = this.hojas.get(id)!.rect
    return { x: r.x, y: r.y, w: Math.max(0, r.w - this.hueco), h: Math.max(0, r.h - this.hueco) }
  }

  private cambiar(padre: Rama | null, de: Hoja | Rama, a: Hoja | Rama) {
    if (!padre) this.raiz = a
    else if (padre.a === de) padre.a = a
    else padre.b = a
  }

  private repartir(elegir = false) {
    const g = this.hueco, t = this.area
    const bajar = (n: Hoja | Rama, r: Rect) => {
      n.rect = r
      if (!esRama(n)) return
      if (elegir) n.vertical = masAncho(r)
      if (n.vertical) {
        const w = r.w * RATIO
        bajar(n.a, { ...r, w }); bajar(n.b, { ...r, x: r.x + w, w: r.w - w })
      } else {
        const h = r.h * RATIO
        bajar(n.a, { ...r, h }); bajar(n.b, { ...r, y: r.y + h, h: r.h - h })
      }
    }
    if (this.raiz) bajar(this.raiz, { x: t.x + g, y: t.y + g, w: t.w - g, h: t.h - g })
  }
}
