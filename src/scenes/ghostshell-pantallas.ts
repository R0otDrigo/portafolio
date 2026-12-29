import { t as tr } from '../data/lang'
import type { Scheme } from '../data/content'
// Todo lo que se dibuja en canvas: el contenido de cada ventana, las barras, el fondo y las etiquetas de capa.
// Las medidas son px CSS; quien llama ya dejó el contexto escalado a la densidad de la pantalla.
/** Un fondo y la paleta que matugen saca de él. */
export interface Tema {
  nombre: string
  fondo: string; alterno: string; linea: string; texto: string; gris: string
  acento: string; segundo: string; rojo: string; verde: string; amarillo: string
  /** Pintura del Misti: cielo de arriba a abajo, vecinos, cara con sombra, cara con luz, nieve, primer plano y astro. */
  cielo: string[]; lejos: string; sombra: string; luz: string; nieve: string; medio: string; cerca: string; astro: string
  /** Los mismos colores para el escritorio de la web. */
  web: Partial<Scheme>
}
export const TEMAS: Tema[] = [
  {
    nombre: tr('Misti de noche', 'Misti, night'),
    fondo: '#05080c', alterno: '#141c25', linea: '#2c3a48', texto: '#e0e6ec', gris: '#8494a3',
    acento: '#8fb8d9', segundo: '#d9935f', rojo: '#e88b80', verde: '#93bfa0', amarillo: '#dcb877',
    cielo: ['#04070c', '#0c1a2b', '#1f3f5c', '#5b86a3'], lejos: '#1b3349', sombra: '#15273a', luz: '#41637f', nieve: '#e6eff6', medio: '#0d1a28', cerca: '#060c13', astro: '#eef5fa',
    web: {},
  },
  {
    nombre: tr('Misti al amanecer', 'Misti, dawn'),
    fondo: '#0c0806', alterno: '#241a14', linea: '#4a382c', texto: '#f0e3da', gris: '#a8968a',
    acento: '#e6a06c', segundo: '#7fb3bd', rojo: '#ee8f7f', verde: '#a9bd84', amarillo: '#e8c07a',
    cielo: ['#0f2a40', '#235667', '#b9785f', '#ffd9a0'], lejos: '#4f6f7c', sombra: '#4a4456', luz: '#c9825f', nieve: '#fff3e2', medio: '#2c3a44', cerca: '#121c22', astro: '#fff0cf',
    web: { skyTop: '#17394c', skyBottom: '#eaa477', rockLight: '#ffe3c6', rockShade: '#54465a', window: '#17100c', text: '#f6eae2', muted: '#bda99c', accent: '#eda871', lamp: '#ffdca8', night: 0.35 },
  },
  {
    nombre: tr('Campiña', 'Farmland'),
    fondo: '#060904', alterno: '#1a1f14', linea: '#3a4430', texto: '#e2e3d8', gris: '#8e9285',
    acento: '#b1d18a', segundo: '#a0d0cc', rojo: '#ffb4ab', verde: '#b1d18a', amarillo: '#d9c77e',
    cielo: ['#4f8a99', '#86b5ae', '#c9d9ae', '#eef0c8'], lejos: '#7fa295', sombra: '#4f6b5d', luz: '#93a67a', nieve: '#fbfdf0', medio: '#4d7038', cerca: '#22391c', astro: '#fffbe0',
    web: { skyTop: '#3f7a86', skyBottom: '#dfe8bd', rockLight: '#f7faea', rockShade: '#476657', window: '#0f150b', text: '#eef1e4', muted: '#aab59c', accent: '#b1d18a', lamp: '#ffe9a8', night: 0 },
  },
]
/** Colores en uso. usarTema() los cambia y después se vuelve a dibujar todo. */
export const C = { ...TEMAS[0]! }
export const usarTema = (t: Tema) => { Object.assign(C, t) }
export const LETRA = '"Martian Mono Variable", "JetBrains Mono", Consolas, monospace'

type Ctx = CanvasRenderingContext2D
type Tramo = [texto: string, color?: string, fuerte?: boolean]
type Linea = Tramo[]
export interface Hoja2D { ctx: Ctx; w: number; h: number; fs: number }
/** Dónde queda lo que se suma en 3D: el cursor y, en fastfetch, el logo. */
export interface Marcas { cursor?: { x: number; y: number; w: number; h: number }; logo?: { x: number; y: number; alto: number } }

class Consola {
  readonly cw: number
  readonly lh: number
  readonly pad: number
  constructor(readonly o: Hoja2D) {
    o.ctx.textBaseline = 'middle'
    o.ctx.font = `400 ${o.fs}px ${LETRA}`
    this.cw = o.ctx.measureText('mmmmmmmmmm').width / 10
    this.lh = o.fs * 1.62
    this.pad = o.fs * 0.85
  }
  get filas() { return Math.floor((this.o.h - this.pad * 1.6) / this.lh) }
  get cols() { return Math.floor((this.o.w - this.pad * 2) / this.cw) }
  y(fila: number) { return this.pad + (fila + 0.5) * this.lh }
  escribir(tramos: Linea, x: number, y: number) {
    const { ctx, fs } = this.o
    for (const [t, color = C.texto, fuerte] of tramos) {
      ctx.font = `${fuerte ? 700 : 400} ${fs}px ${LETRA}`
      ctx.fillStyle = color
      ctx.fillText(t, x, y)
      x += t.length * this.cw
    }
    return x
  }
  linea(fila: number, tramos: Linea, x = this.pad) { return this.escribir(tramos, x, this.y(fila)) }
  /** Mi prompt de Starship: dos líneas unidas por un trazo. */
  prompt(fila: number, ruta: string, orden: Linea) {
    this.linea(fila, [['╭─ ', C.gris], ['~/' + ruta, C.acento, true]])
    return this.linea(fila + 1, [['╰─', C.gris], ['❯ ', C.acento, true], ...orden])
  }
  cursor(x: number, fila: number) {
    const { ctx, fs } = this.o, m = { x, y: this.y(fila) - fs * 0.72, w: this.cw, h: fs * 1.4 }
    ctx.strokeStyle = C.gris; ctx.lineWidth = 1
    ctx.strokeRect(m.x + 0.5, m.y + 0.5, m.w - 1, m.h - 1)
    return m
  }
}

function fastfetch(o: Hoja2D): Marcas {
  const c = new Consola(o), { ctx, w, h } = o
  const datos: [string, string][] = [
    ['OS', 'Arch Linux'], ['WM', 'Hyprland'], ['Shell', 'Ghostshell'], ['Terminal', 'kitty'], ['Prompt', 'starship'], [tr('Archivos', 'Files'), 'yazi'], [tr('Colores', 'Colors'), 'matugen'], [tr('Fondo', 'Paper'), C.nombre],
  ]
  const largo = 25 * c.cw, alLado = w > largo + Math.max(h * 0.4, 84) + c.pad * 2
  const lineas = alLado ? Math.min(datos.length, c.filas - 4) : Math.min(datos.length, Math.floor((h * 0.52 - c.pad) / c.lh) - 3)
  const cabe = lineas >= 2 && (alLado || w > 15 * c.cw)
  const filasTexto = lineas + 3
  const zona = !cabe ? { x: 0, y: 0, w, h } : alLado ? { x: 0, y: 0, w: w - largo - c.pad, h } : { x: 0, y: 0, w, h: h - filasTexto * c.lh - c.pad }
  // sombra suave donde se apoya el relieve
  const cx = zona.x + zona.w / 2, cy = zona.y + zona.h / 2, r = Math.min(zona.w, zona.h) * 0.62
  const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r)
  g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
  const logo = { x: cx, y: cy + zona.h * 0.015, alto: Math.min(zona.h * 0.9, zona.w * 0.92) }
  if (!cabe) return { logo }
  const x = alLado ? w - largo : Math.max(c.pad, (w - largo) / 2)
  const y0 = alLado ? (h - filasTexto * c.lh) / 2 + c.lh / 2 : zona.h + c.lh / 2
  c.escribir([['rodx', C.acento, true], ['@', C.texto], ['archlinux', C.acento, true]], x, y0)
  c.escribir([['─'.repeat(14), C.gris]], x, y0 + c.lh * 0.85)
  datos.slice(0, lineas).forEach(([k, v], i) => c.escribir([[k.padEnd(10), C.acento], [v]], x, y0 + (i + 1.8) * c.lh))
  const s = c.lh * 0.62
  ;[C.linea, C.rojo, C.verde, C.amarillo, C.acento, C.segundo, C.gris, C.texto].forEach((col, i) => { ctx.fillStyle = col; ctx.fillRect(x + i * s * 1.35, y0 + (lineas + 1.8) * c.lh - s * 0.3, s, s) })
  return { logo }
}

/** aurora-theme: el script que pasa los colores del fondo a todo lo demás. */
function tema(o: Hoja2D): Marcas {
  const c = new Consola(o), { ctx } = o
  let f = 0
  c.prompt(f, '', [['aurora-theme', C.verde], [' misti.png']]); f += 2
  const s = c.lh * 0.8
  ;[C.acento, C.segundo, C.verde, C.amarillo, C.rojo, C.gris].forEach((col, i) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(c.pad + s / 2 + i * s * 1.3, c.y(f) + s * 0.1, s / 2, 0, 7); ctx.fill() })
  f += 1.3
  for (const [quien, que] of [['Ghostshell', 'colors.json'], ['Hyprland', 'colors.lua'], ['kitty', 'colors-aurora.conf'], ['greetd', 'theme/']] as const) {
    if (c.filas - f < 3) break
    c.linea(f++, [['✓ ', C.verde, true], [quien.padEnd(12)], [c.cols > 14 + que.length ? que : '', C.gris]])
  }
  const x = c.prompt(f, '', [])
  return { cursor: c.cursor(x, f + 1) }
}

/** yazi: carpeta de arriba, carpeta actual y vista previa. */
function archivos(o: Hoja2D): Marcas {
  const c = new Consola(o), { ctx, w, h } = o
  const tres = c.cols > 40, x1 = tres ? w * 0.24 : 0, x2 = tres ? w * 0.6 : w
  const fila = (t: string, x: number, ancho: number, i: number, carpeta: boolean, marcada: boolean) => {
    const y = c.y(i + 1.3)
    if (y > h - c.lh * 1.4) return
    if (marcada) { ctx.fillStyle = carpeta ? C.acento : C.alterno; ctx.beginPath(); ctx.roundRect(x + c.pad * 0.5, y - c.lh / 2, ancho - c.pad, c.lh, c.lh * 0.3); ctx.fill() }
    c.escribir([[t.slice(0, Math.floor((ancho - c.pad * 2) / c.cw)), marcada ? C.fondo : carpeta ? C.acento : C.texto, marcada]], x + c.pad, y)
  }
  c.linea(0, [['~/.config/', C.gris], ['quickshell', C.acento, true]])
  if (tres) ['hypr', 'kitty', 'matugen', 'quickshell', 'yazi'].forEach((t, i) => fila(t, 0, x1, i, true, t === 'quickshell'))
  ;['components', 'config', 'modules', 'services', 'shell.qml'].forEach((t, i) => fila(t, x1, x2 - x1, i, i < 4, i === 2))
  if (tres) ['background', 'bar', 'controlcenter', 'island', 'lock'].forEach((t, i) => fila(t, x2, w - x2, i, true, false))
  if (tres) { ctx.fillStyle = C.linea; for (const x of [x1, x2]) ctx.fillRect(x, c.lh * 1.6, 1, h - c.lh * 3.2) }
  c.escribir([[' 3/5 ', C.acento, true], ['modules', C.gris]], c.pad, h - c.lh * 0.8)
  return {}
}

const CLAVE = /^(local|function|return|import|property|readonly|id|true|false|Behavior|on)$/
/** Colorea una línea de Lua o QML, lo justo para que se lea como un editor. */
function colorear(t: string): Linea {
  if (/^\s*(--|\/\/)/.test(t)) return [[t, C.gris]]
  return t.split(/("[^"]*"|\s+|[{}()=,:.]+)/).filter(Boolean).map((p): Tramo => {
    if (p.startsWith('"')) return [p, C.verde]
    if (/^-?\d/.test(p)) return [p, C.amarillo]
    if (CLAVE.test(p)) return [p, C.segundo]
    if (/^[A-Z]/.test(p)) return [p, C.acento]
    return [p, /^[{}()=,:.]+$/.test(p) ? C.gris : C.texto]
  })
}

function editor(o: Hoja2D, nombre: string, texto: string[], marcada: number): Marcas {
  const c = new Consola(o), { ctx, w, h } = o, barra = c.lh * 1.15
  const n = Math.min(texto.length, Math.floor((h - barra - c.pad) / c.lh)), margen = c.pad + 2.8 * c.cw
  // si no entra todo, se queda a la vista la línea del cursor
  const desde = Math.max(0, Math.min(marcada - Math.floor(n / 2), texto.length - n))
  for (let i = 0; i < n; i++) {
    const k = desde + i, y = c.y(i)
    if (k === marcada) { ctx.fillStyle = C.alterno; ctx.fillRect(0, y - c.lh / 2, w, c.lh) }
    c.escribir([[String(k + 1).padStart(2), k === marcada ? C.acento : C.linea]], c.pad * 0.6, y)
    c.escribir(colorear(texto[k]!), margen, y)
  }
  ctx.fillStyle = C.alterno; ctx.fillRect(0, h - barra, w, barra)
  ctx.fillStyle = C.acento; ctx.fillRect(0, h - barra, 8 * c.cw, barra)
  c.escribir([['NORMAL', C.fondo, true]], c.cw, h - barra / 2)
  c.escribir([[nombre]], 9 * c.cw, h - barra / 2)
  const pos = `${marcada + 1}:1`
  if (c.cols > 11 + nombre.length + pos.length) c.escribir([[pos, C.gris]], w - (pos.length + 1) * c.cw, h - barra / 2)
  return {}
}

const HYPRLAND = [
  '-- terminal y launcher', 'hl.bind("SUPER + Return", kitty)', 'hl.bind("SUPER + Space", launcher)', 'hl.bind("SUPER + W", fondos)', 'hl.bind("SUPER + Q", cerrar)', '',
  '-- bordes con la paleta del fondo', 'local c = require("colors")', 'hl.config({', '  general = {', '    layout = "dwindle",', '    border_size = 2,', '    col = c.borders,', '  },', '})',
]
const ISLAND = [
  '// La isla cambia de forma', 'Rectangle {', '  id: root', '  width: targetWidth', '  height: targetHeight', '  color: Theme.island', '', '  Behavior on width {', '    Anim {', '      duration: Theme.slow', '    }', '  }', '}',
]

function htop(o: Hoja2D, t: number): Marcas {
  const c = new Consola(o), { ctx, w } = o
  const barra = (fila: number, nombre: string, v: number, dato: string) => {
    const n = Math.max(4, c.cols - 5), llenas = Math.round(n * v), hueco = Math.max(0, n - dato.length)
    c.linea(fila, [[nombre.padEnd(3), C.segundo], ['[', C.texto, true], ['|'.repeat(Math.min(llenas, hueco)), v > 0.6 ? C.amarillo : C.verde], [' '.repeat(Math.max(0, hueco - llenas))], [dato, C.gris], [']', C.texto, true]])
  }
  const uso = (i: number) => 0.09 + 0.07 * (1 + Math.sin(t * 1.7 + i * 2.1)) + 0.05 * (1 + Math.sin(t * 0.9 + i * 4.4))
  const nucleos = c.filas > 11 ? 4 : 2
  let f = 0
  for (let i = 0; i < nucleos; i++) barra(f++, String(i), uso(i), `${(uso(i) * 100).toFixed(1)}%`)
  barra(f++, 'Mem', 0.27, '8.0G/30G')
  f += 0.4
  ctx.fillStyle = C.verde; ctx.fillRect(0, c.y(f) - c.lh / 2, w, c.lh)
  const corta = c.cols < 28 // en una ventana angosta quedan solo CPU y nombre
  c.linea(f++, [[corta ? 'CPU%  Command' : '  PID  CPU%  MEM%  Command', C.fondo]])
  const tareas: [number, number, number, string][] = [[1204, uso(0) * 20, 1.4, 'qs'], [2310, uso(1) * 16, 2.4, 'kitty'], [3127, 1.3, 0.2, 'htop'], [1187, 0.7, 0.9, 'Hyprland'], [1190, 0, 0.1, 'hypridle'], [1766, 0.4, 0.4, 'pipewire'], [2318, 0, 0.3, 'zsh'], [1, 0, 0.3, 'systemd'], [845, 0, 0.1, 'greetd'], [2902, 0, 0.3, 'zsh']]
  tareas.slice(0, Math.max(0, Math.floor(c.filas - f))).forEach(([pid, cpu, mem, nombre], i) => {
    if (corta) c.linea(f + i, [[cpu.toFixed(1).padStart(4)], ['  ' + nombre, i === 0 ? C.segundo : C.verde]])
    else c.linea(f + i, [[String(pid).padStart(5), C.gris], [cpu.toFixed(1).padStart(6)], [mem.toFixed(1).padStart(6)], ['  ' + nombre, i === 0 ? C.segundo : C.verde]])
  })
  return {}
}

/** Las ventanas en el orden en que se abren. */
export const VENTANAS: { id: string; pintar(o: Hoja2D, tiempo: number): Marcas }[] = [
  { id: 'fastfetch', pintar: fastfetch },
  { id: 'aurora-theme', pintar: tema },
  { id: 'yazi', pintar: archivos },
  { id: 'hyprland.lua', pintar: (o) => editor(o, 'hyprland.lua', HYPRLAND, 1) },
  { id: 'Island.qml', pintar: (o) => editor(o, 'Island.qml', ISLAND, 3) },
  { id: 'htop', pintar: htop },
]

// ------------------------------------------------------------------ Ghostshell
type Icono = 'arch' | 'volumen' | 'wifi' | 'bateria' | 'campana'
/** Contorno del logo de Arch en una caja de 12 x 12. */
export const ARCH: [number, number][] = [[6, 0.4], [11.8, 11.6], [7.7, 9.6], [7.1, 7.4], [6, 6.6], [4.9, 7.4], [4.3, 9.6], [0.2, 11.6]]
function icono(ctx: Ctx, cual: Icono, x: number, y: number, s: number, color: string) {
  ctx.save(); ctx.translate(x, y - s / 2); ctx.scale(s / 12, s / 12)
  ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = 1.5; ctx.lineCap = ctx.lineJoin = 'round'
  const p = (d: string) => ctx.stroke(new Path2D(d)), f = (d: string) => ctx.fill(new Path2D(d))
  if (cual === 'arch') f('M' + ARCH.map((q) => q.join(' ')).join('L') + 'Z')
  else if (cual === 'volumen') { f('M1 4.4h2.2L6 2v8L3.2 7.6H1z'); p('M8 4.2a2.6 2.6 0 0 1 0 3.6 M9.7 2.6a4.9 4.9 0 0 1 0 6.8') }
  else if (cual === 'wifi') { p('M1 4.6a7.2 7.2 0 0 1 10 0 M3 6.9a4.3 4.3 0 0 1 6 0'); f('M6 8.2a1.1 1.1 0 1 0 .01 0z') }
  else if (cual === 'bateria') { p('M1 3.4h8.6v5.2H1z M11.2 5v2'); f('M2.4 4.8h4.4v2.4H2.4z') }
  else { f('M2 8.6c1.2-1 1-2.4 1.2-4A2.8 2.8 0 0 1 8.8 4.6c.2 1.6 0 3 1.2 4z'); p('M5.2 10.4h1.6') }
  ctx.restore()
}
/** Barras de los lados: logo con escritorios, y estado. La del centro es la isla. */
export const BARRAS: ((o: Hoja2D) => void)[] = [
  ({ ctx, w, h, fs }) => {
    icono(ctx, 'arch', h * 0.42, h / 2, fs * 1.2, C.acento)
    const n = Math.min(5, Math.floor((w - h * 1.4) / (fs * 1.35))), x0 = h * 0.42 + fs * 2
    ctx.fillStyle = C.acento; ctx.beginPath(); ctx.roundRect(x0, h / 2 - fs * 0.62, fs * 2.1, fs * 1.24, fs * 0.62); ctx.fill()
    ctx.fillStyle = C.fondo; ctx.beginPath(); ctx.arc(x0 + fs * 1.05, h / 2, fs * 0.2, 0, 7); ctx.fill()
    for (let i = 0; i < n - 1; i++) { ctx.fillStyle = i < 2 ? C.texto : C.gris; ctx.beginPath(); ctx.arc(x0 + fs * (3 + i * 1.3), h / 2, fs * (i < 2 ? 0.27 : 0.18), 0, 7); ctx.fill() }
  },
  ({ ctx, w, h, fs }) => {
    const lista: [Icono, string][] = [['wifi', C.texto], ['volumen', C.texto], ['bateria', C.verde], ['campana', C.texto]], paso = Math.min(fs * 2, (w - h * 0.8) / 4)
    lista.forEach(([q, col], i) => icono(ctx, q, w - h * 0.42 - fs * 1.15 - (3 - i) * paso, h / 2, fs * 1.15, col))
  },
]
/** La isla: reloj en reposo; al cambiar de fondo se abre y muestra los fondos. `abre` va de 0 a 1. */
export function pintarIsla({ ctx, w, h, fs }: Hoja2D, abre: number, elegido: number) {
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center'
  const a1 = Math.max(0, 1 - abre * 3), a2 = Math.max(0, (abre - 0.45) / 0.55)
  if (a1 > 0) {
    ctx.globalAlpha = a1; ctx.fillStyle = C.texto; ctx.font = `700 ${fs}px ${LETRA}`
    ctx.fillText('Ghostshell', w / 2, h / 2 + fs * 0.04)
  }
  if (a2 > 0) {
    ctx.globalAlpha = Math.min(1, a2)
    const m = fs * 0.9, n = TEMAS.length, tw = (w - m * (n + 1)) / n, th = Math.max(1, h - m * 2 - fs * 1.7)
    TEMAS.forEach((t, i) => {
      const x = m + i * (tw + m)
      ctx.save(); ctx.beginPath(); ctx.roundRect(x, m, tw, th, fs * 0.7); ctx.clip(); ctx.translate(x, m); pintarFondo(ctx, tw, th, t); ctx.restore()
      if (i === elegido) { ctx.strokeStyle = C.acento; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x - 2, m - 2, tw + 4, th + 4, fs * 0.85); ctx.stroke() }
      ctx.fillStyle = i === elegido ? C.acento : C.gris; ctx.font = `500 ${Math.min(fs * 0.82, tw / 11)}px ${LETRA}`
      ctx.fillText(t.nombre, x + tw / 2, h - m * 0.6 - fs * 0.5)
    })
  }
  ctx.globalAlpha = 1; ctx.textAlign = 'left'
}

export function etiqueta(o: Hoja2D, nombre: string, programa: string) {
  const { ctx, h, fs } = o
  ctx.textBaseline = 'middle'
  ctx.font = `600 ${fs}px ${LETRA}`; ctx.fillStyle = '#eef3f7'; ctx.fillText(nombre, 1, h / 2)
  const x = ctx.measureText(nombre + ' ').width
  ctx.font = `400 ${fs}px ${LETRA}`; ctx.fillStyle = C.gris; ctx.fillText(programa, x, h / 2)
}

// ------------------------------------------------------------------ fondo: el Misti con sus vecinos, dibujado en una caja de 1280 x 720
const azar = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v) }
/** Quiebra una línea en tramos cada vez más cortos, siempre igual para la misma semilla. */
function cresta(pts: [number, number][], rugoso: number, semilla: number): [number, number][] {
  let k = semilla
  for (let v = 0; v < 5; v++, rugoso *= 0.52) {
    const q: [number, number][] = [pts[0]!]
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1]!, b = pts[i]!; q.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + (azar(++k) * 2 - 1) * rugoso], b) }
    pts = q
  }
  return pts
}
const LEJOS = cresta([[-20, 540], [120, 480], [230, 452], [350, 478], [450, 456], [640, 550]], 20, 1)
const LEJOS2 = cresta([[960, 560], [1090, 500], [1170, 474], [1240, 488], [1300, 470]], 13, 2)
const IZQ = cresta([[330, 640], [560, 540], [700, 390], [806, 254]], 8, 3), DER = cresta([[868, 256], [965, 378], [1105, 520], [1300, 620]], 8, 4)
const CRATER = cresta([[806, 254], [836, 247], [868, 256]], 4, 5), LOMO = cresta([[840, 250], [822, 360], [868, 480], [836, 660]], 15, 6)
const MEDIO = cresta([[-20, 590], [250, 566], [530, 606], [800, 582], [1050, 606], [1300, 574]], 13, 7), CERCA = cresta([[-20, 676], [310, 654], [650, 684], [980, 660], [1300, 680]], 8, 8)
export function pintarFondo(ctx: Ctx, w: number, h: number, t: Tema = C) {
  const s = Math.max(w / 1280, h / 720)
  ctx.save(); ctx.translate((w - 1280 * s) * 0.62, h - 720 * s); ctx.scale(s, s)
  const g = ctx.createLinearGradient(0, 0, 0, 720)
  t.cielo.forEach((c, i) => g.addColorStop([0, 0.42, 0.74, 0.95][i]!, c))
  ctx.fillStyle = g; ctx.fillRect(-900, -900, 3200, 1700)
  ctx.fillStyle = t.astro
  if (t === TEMAS[0] || t.nombre === TEMAS[0]!.nombre) for (let i = 0; i < 90; i++) { ctx.globalAlpha = 0.25 + azar(i + 40) * 0.6; ctx.beginPath(); ctx.arc(azar(i + 300) * 1280, azar(i + 600) * 400, 0.8 + azar(i) * 1.1, 0, 7); ctx.fill() }
  ctx.globalAlpha = 1
  ctx.beginPath(); ctx.arc(1110, 190, 32, 0, 7); ctx.fill()
  const forma = (color: string, pts: [number, number][], baja = true) => {
    ctx.fillStyle = color; ctx.beginPath(); pts.forEach(([x, y]) => ctx.lineTo(x, y))
    if (baja) { ctx.lineTo(pts.at(-1)![0], 760); ctx.lineTo(pts[0]![0], 760) }
    ctx.fill()
  }
  forma(t.lejos, LEJOS); forma(t.lejos, LEJOS2)
  forma(t.sombra, [...IZQ, ...CRATER, ...DER])
  forma(t.luz, [...LOMO.slice().reverse(), ...CRATER.slice(CRATER.length >> 1), ...DER, [1300, 760], [836, 760]], false)
  const nieve = [...IZQ.filter((p) => p[1] < 340), ...CRATER, ...DER.filter((p) => p[1] < 330)], x0 = nieve[0]![0], x1 = nieve.at(-1)![0]
  for (let i = 2; i < 14; i++) { const e = 1 - Math.abs((2 * i) / 15 - 1); nieve.push([x1 + ((x0 - x1) * i) / 15, 306 + e * 14 + (i % 2 ? 14 + azar(i) * 46 : -azar(i) * 20) * (0.3 + e * 0.7)]) }
  forma(t.nieve, nieve, false)
  forma(t.medio, MEDIO); forma(t.cerca, CERCA)
  ctx.restore()
}
