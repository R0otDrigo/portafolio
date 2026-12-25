// Todo lo que se dibuja en canvas: el contenido de cada ventana, las barras, el fondo y las etiquetas de capa.
// Las medidas son px CSS; quien llama ya dejó el contexto escalado a la densidad de la pantalla.
export const C = {
  fondo: '#1a1b26', alterno: '#24283b', texto: '#c0caf5', azul: '#7aa2f7', rojo: '#f7768e', verde: '#9ece6a', linea: '#414868',
  gris: '#6b759f', celeste: '#7dcfff', morado: '#bb9af7', amarillo: '#e0af68',
} as const
export const LETRA = '"Martian Mono Variable", "JetBrains Mono", Consolas, monospace'

type Ctx = CanvasRenderingContext2D
type Tramo = [texto: string, color?: string, fuerte?: boolean]
type Linea = Tramo[]
export interface Hoja2D { ctx: Ctx; w: number; h: number; fs: number }
/** Dónde queda lo que se suma en 3D: el cursor y, en fastfetch, el perro. */
export interface Marcas { cursor?: { x: number; y: number; w: number; h: number }; perro?: { x: number; y: number; alto: number } }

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
  /** El prompt de Starship: tramos azules que se van apagando y ❯ en la línea de abajo. */
  prompt(fila: number, ruta: string, orden: Linea) {
    const { ctx } = this.o, y = this.y(fila), h = this.lh * 0.9, punta = h * 0.36
    const partes: [string, string][] = [[this.cols > 26 ? 'rodx@kali' : 'rodx', '#336699'], [ruta, '#2b4a70'], ['', '#232f44']]
    let x = this.pad
    partes.forEach(([t, fondo], i) => {
      const w = t ? (t.length + 1.6) * this.cw : this.cw * 1.4, entra = i ? punta : 0
      ctx.fillStyle = fondo
      ctx.beginPath(); ctx.moveTo(x, y - h / 2); ctx.lineTo(x + w, y - h / 2); ctx.lineTo(x + w + punta, y); ctx.lineTo(x + w, y + h / 2); ctx.lineTo(x, y + h / 2)
      if (entra) ctx.lineTo(x + entra, y)
      ctx.fill()
      if (t) this.escribir([[t, '#f2f2f2']], x + this.cw * 0.8 + entra * 0.6, y)
      x += w + 1.2
    })
    return this.linea(fila + 1, [['❯ ', '#769ff0', true], ...orden])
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
    ['OS', 'Kali GNU/Linux'], ['Kernel', 'Linux x86_64'], ['Shell', 'zsh'], ['WM', 'bspwm'], ['Terminal', 'kitty'], [tr('Barra', 'Bar'), 'polybar'], ['Prompt', 'starship'], [tr('Tema', 'Theme'), 'Tokyo Night'],
  ]
  const largo = 25 * c.cw, alLado = w > largo + Math.max(h * 0.4, 84) + c.pad * 2
  const lineas = alLado ? Math.min(datos.length, c.filas - 4) : Math.min(datos.length, Math.floor((h * 0.52 - c.pad) / c.lh) - 3)
  const cabe = lineas >= 2 && (alLado || w > 15 * c.cw)
  const filasTexto = lineas + 3
  const zona = !cabe ? { x: 0, y: 0, w, h } : alLado ? { x: 0, y: 0, w: w - largo - c.pad, h } : { x: 0, y: 0, w, h: h - filasTexto * c.lh - c.pad }
  // sombra suave donde se apoya el relieve
  const cx = zona.x + zona.w / 2, cy = zona.y + zona.h / 2, r = Math.min(zona.w, zona.h) * 0.62
  const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r)
  g.addColorStop(0, 'rgba(9,10,16,.75)'); g.addColorStop(1, 'rgba(9,10,16,0)')
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
  const perro = { x: cx, y: cy + zona.h * 0.015, alto: Math.min(zona.h * 0.9, zona.w * 0.92) }
  if (!cabe) return { perro }
  const x = alLado ? w - largo : Math.max(c.pad, (w - largo) / 2)
  const y0 = alLado ? (h - filasTexto * c.lh) / 2 + c.lh / 2 : zona.h + c.lh / 2
  c.escribir([['rodx', C.azul, true], ['@', C.texto], ['kali', C.azul, true]], x, y0)
  c.escribir([['─'.repeat(9), C.gris]], x, y0 + c.lh * 0.85)
  datos.slice(0, lineas).forEach(([k, v], i) => c.escribir([[k.padEnd(10), C.azul], [v]], x, y0 + (i + 1.8) * c.lh))
  const s = c.lh * 0.62
  ;['#414868', C.rojo, C.verde, C.amarillo, C.azul, C.morado, C.celeste, C.texto].forEach((col, i) => { ctx.fillStyle = col; ctx.fillRect(x + i * s * 1.35, y0 + (lineas + 1.8) * c.lh - s * 0.3, s, s) })
  return { perro }
}

function laboratorio(o: Hoja2D): Marcas {
  const c = new Consola(o), ancha = c.cols >= 44
  let f = 0
  c.prompt(f, '~/lab', [['ls', C.verde]]); f += 2
  c.linea(f++, [['apuntes  ', C.azul], ['capturas  ', C.azul], ['lab.ovpn']])
  c.prompt(f, '~/lab', [['ip', C.verde], [' -br addr show '], ['tun0', C.amarillo]]); f += 2
  c.linea(f++, ancha ? [['tun0   '], ['UNKNOWN   ', C.gris], ['10.8.0.6/24', C.celeste]] : [['tun0  '], ['10.8.0.6/24', C.celeste]])
  if (c.filas - f >= 5) {
    c.prompt(f, '~/lab', [['ping', C.verde], [' -c 2 10.8.0.1']]); f += 2
    for (const [i, ms] of ['41.8', '42.3'].entries()) c.linea(f++, ancha ? [[`64 bytes from 10.8.0.1: seq=${i + 1} `], [`${ms} ms`, C.verde]] : [[`10.8.0.1  seq=${i + 1}  `], [`${ms} ms`, C.verde]])
  }
  const x = c.prompt(f, '~/lab', [])
  return { cursor: c.cursor(x, f + 1) }
}

const esMod = /^(super|alt|shift|ctrl)$/
/** Colorea una línea de sxhkdrc o de shell, lo justo para que se lea como un editor. */
function colorear(t: string, atajos: boolean): Linea {
  if (t.trimStart().startsWith('#')) return [[t, C.gris]]
  if (atajos && t && !t.startsWith(' ')) return t.split(/(\s+|\+)/).map((p): Tramo => [p, p === '+' ? C.gris : esMod.test(p) ? C.morado : C.amarillo])
  let primera = true
  return t.split(/("[^"]*"|\s+)/).filter(Boolean).map((p): Tramo => {
    if (/^\s+$/.test(p)) return [p]
    if (p.startsWith('"')) return [p, C.verde]
    if (/^-?[\d.]+$/.test(p)) return [p, '#ff9e64']
    if (primera) { primera = false; return [p, C.azul] }
    return [p, p.startsWith('-') || p === 'config' || p === 'rule' ? C.celeste : C.texto]
  })
}

function editor(o: Hoja2D, nombre: string, texto: string[], marcada: number, atajos = false): Marcas {
  const c = new Consola(o), { ctx, w, h } = o, barra = c.lh * 1.15
  const n = Math.min(texto.length, Math.floor((h - barra - c.pad) / c.lh)), margen = c.pad + 2.8 * c.cw
  // si no entra todo, se queda a la vista la línea del cursor
  const desde = Math.max(0, Math.min(marcada - Math.floor(n / 2), texto.length - n))
  for (let i = 0; i < n; i++) {
    const k = desde + i, y = c.y(i)
    if (k === marcada) { ctx.fillStyle = C.alterno; ctx.fillRect(0, y - c.lh / 2, w, c.lh) }
    c.escribir([[String(k + 1).padStart(2), k === marcada ? C.azul : '#4a5178']], c.pad * 0.6, y)
    c.escribir(colorear(texto[k]!, atajos), margen, y)
  }
  ctx.fillStyle = C.alterno; ctx.fillRect(0, h - barra, w, barra)
  ctx.fillStyle = C.azul; ctx.fillRect(0, h - barra, 8 * c.cw, barra)
  c.escribir([['NORMAL', C.fondo, true]], c.cw, h - barra / 2)
  c.escribir([[nombre]], 9 * c.cw, h - barra / 2)
  const pos = `${marcada + 1}:1`
  if (c.cols > 11 + nombre.length + pos.length) c.escribir([[pos, C.gris]], w - (pos.length + 1) * c.cw, h - barra / 2)
  return {}
}

const BSPWMRC = [
  '#! /bin/sh', '', 'pgrep -x sxhkd || sxhkd &', '', 'bspc monitor -d I II III IV V VI VII VIII IX X', '', 'bspc config border_width 2', 'bspc config window_gap 12', '', 'bspc config split_ratio 0.52', '',
  'bspc config focused_border_color "#7aa2f7"', 'bspc config normal_border_color "#24283b"', '', '# Wallpaper', 'feh --bg-scale fondo.png', '', '# Polybar', '~/.config/polybar/launch.sh &',
]
const SXHKDRC = [
  '# terminal', 'super + Return', '    kitty', '', '# launcher', 'super + d', '    rofi -show drun', '', '# cerrar', 'super + {_,shift + }w', '    bspc node -{c,k}', '',
  '# escritorios', 'super + {1-9,0}', '    bspc desktop -f ^{1-10}', '', '# navegador', 'super + b', '    firefox',
]

function htop(o: Hoja2D, t: number): Marcas {
  const c = new Consola(o), { ctx, w } = o
  const barra = (fila: number, nombre: string, v: number, dato: string) => {
    const n = Math.max(4, c.cols - 5), llenas = Math.round(n * v), hueco = Math.max(0, n - dato.length)
    c.linea(fila, [[nombre.padEnd(3), C.celeste], ['[', C.texto, true], ['|'.repeat(Math.min(llenas, hueco)), v > 0.6 ? C.amarillo : C.verde], [' '.repeat(Math.max(0, hueco - llenas))], [dato, C.gris], [']', C.texto, true]])
  }
  const uso = (i: number) => 0.09 + 0.07 * (1 + Math.sin(t * 1.7 + i * 2.1)) + 0.05 * (1 + Math.sin(t * 0.9 + i * 4.4))
  const nucleos = c.filas > 11 ? 4 : 2
  let f = 0
  for (let i = 0; i < nucleos; i++) barra(f++, String(i), uso(i), `${(uso(i) * 100).toFixed(1)}%`)
  barra(f++, 'Mem', 0.34, '1.3G/3.8G')
  f += 0.4
  ctx.fillStyle = C.verde; ctx.fillRect(0, c.y(f) - c.lh / 2, w, c.lh)
  const corta = c.cols < 28 // en una ventana angosta quedan solo CPU y nombre
  c.linea(f++, [[corta ? 'CPU%  Command' : '  PID  CPU%  MEM%  Command', C.fondo]])
  const tareas: [number, number, number, string][] = [[1204, uso(0) * 20, 1.1, 'polybar'], [2310, uso(1) * 16, 2.4, 'kitty'], [3127, 1.3, 0.2, 'htop'], [1187, 0.7, 0.3, 'bspwm'], [1190, 0, 0.1, 'sxhkd'], [1766, 0.4, 0.4, 'openvpn'], [2318, 0, 0.3, 'zsh'], [1, 0, 0.3, 'systemd'], [845, 0, 0.5, 'Xorg'], [2902, 0, 0.3, 'zsh']]
  tareas.slice(0, Math.max(0, Math.floor(c.filas - f))).forEach(([pid, cpu, mem, nombre], i) => {
    if (corta) c.linea(f + i, [[cpu.toFixed(1).padStart(4)], ['  ' + nombre, i === 0 ? C.celeste : C.verde]])
    else c.linea(f + i, [[String(pid).padStart(5), C.gris], [cpu.toFixed(1).padStart(6)], [mem.toFixed(1).padStart(6)], ['  ' + nombre, i === 0 ? C.celeste : C.verde]])
  })
  return {}
}

// las letras del banner de install.sh, a bloques
const RODX = ['####. .###. ####. #...#', '#...# #...# #...# .#.#.', '####. #...# #...# ..#..', '#..#. #...# #...# .#.#.', '#...# .###. ####. #...#']
function instalar(o: Hoja2D): Marcas {
  const c = new Consola(o), { ctx, w, h } = o
  let f = 0
  c.linea(f++, [['❯ ', '#769ff0', true], ['./install.sh', C.verde]])
  const p = Math.min((w - c.pad * 2) / 23, c.lh * 0.62, h * 0.05), y0 = c.y(f) - c.lh * 0.1
  ctx.fillStyle = C.celeste
  RODX.forEach((fila, j) => [...fila].forEach((v, i) => { if (v === '#') ctx.fillRect(c.pad + i * p, y0 + j * p, p * 0.9, p * 0.9) }))
  f += (p * 5.6) / c.lh + 0.2
  const pasos = tr(['Paquetes desde APT', 'JetBrainsMono Nerd Font', 'Starship', 'Carpetas del sistema', 'Configuraciones', 'Permisos de los scripts'], ['Packages from APT', 'JetBrainsMono Nerd Font', 'Starship', 'System folders', 'Config files', 'Script permissions'])
  c.linea(f++, [['DOTFILES SETUP', C.verde, true]])
  const caben = Math.floor(c.filas - f - 1)
  if (caben < 1) return {}
  pasos.slice(0, caben).forEach((t) => c.linea(f++, [['[+] ', C.azul], [t]]))
  if (caben >= pasos.length) c.linea(f++, [['[✔] ', C.verde], [tr('Instalación completada', 'Install finished'), C.verde]])
  return { cursor: c.cursor(c.linea(f, [['❯ ', '#769ff0', true]]), f) }
}

/** Las ventanas en el orden en que se abren. */
export const VENTANAS: { id: string; pintar(o: Hoja2D, tiempo: number): Marcas }[] = [
  { id: 'fastfetch', pintar: fastfetch },
  { id: tr('laboratorio', 'lab'), pintar: laboratorio },
  { id: 'sxhkdrc', pintar: (o) => editor(o, 'sxhkdrc', SXHKDRC, 1, true) },
  { id: 'bspwmrc', pintar: (o) => editor(o, 'bspwmrc', BSPWMRC, 9) },
  { id: 'htop', pintar: htop },
  { id: 'install.sh', pintar: instalar },
]

// ------------------------------------------------------------------ polybar
type Icono = 'logo' | 'red' | 'vpn' | 'cpu' | 'ram' | 'disco' | 'volumen' | 'wifi' | 'apagar' | 'pacman'
function icono(ctx: Ctx, cual: Icono, x: number, y: number, s: number, color: string) {
  ctx.save(); ctx.translate(x, y - s / 2); ctx.scale(s / 12, s / 12)
  ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = 1.5; ctx.lineCap = ctx.lineJoin = 'round'
  const p = (d: string) => ctx.stroke(new Path2D(d)), f = (d: string) => ctx.fill(new Path2D(d))
  if (cual === 'logo') { ctx.lineWidth = 2; p('M1.5 2 L6 6 L1.5 10 M7 10.5 H11') }
  else if (cual === 'red') { p('M4.2 1.5h3.6v3H4.2z M1 8h3.4v3H1z M7.6 8H11v3H7.6z M6 4.5v1.8 M2.7 8V6.3h6.6V8') }
  else if (cual === 'vpn') { p('M3.4 5.5V3.8a2.6 2.6 0 0 1 5.2 0v1.7'); f('M2 5.3h8v6H2z') }
  else if (cual === 'cpu') { p('M3 3h6v6H3z M4.6 1v2 M7.4 1v2 M4.6 9v2 M7.4 9v2 M1 4.6h2 M1 7.4h2 M9 4.6h2 M9 7.4h2') }
  else if (cual === 'ram') { p('M1 3.5h10v4.5H1z M3 8v2 M6 8v2 M9 8v2 M4 3.7v2 M8 3.7v2') }
  else if (cual === 'disco') { p('M1.5 3 a4.5 1.7 0 0 0 9 0 a4.5 1.7 0 0 0 -9 0 V9 a4.5 1.7 0 0 0 9 0 V3 M1.5 6 a4.5 1.7 0 0 0 9 0') }
  else if (cual === 'volumen') { f('M1 4.4h2.2L6 2v8L3.2 7.6H1z'); p('M8 4.2a2.6 2.6 0 0 1 0 3.6 M9.7 2.6a4.9 4.9 0 0 1 0 6.8') }
  else if (cual === 'wifi') { p('M1 4.6a7.2 7.2 0 0 1 10 0 M3 6.9a4.3 4.3 0 0 1 6 0'); f('M6 8.2a1.1 1.1 0 1 0 .01 0z') }
  else if (cual === 'apagar') { p('M6 1v4.6 M3.4 2.9a4.4 4.4 0 1 0 5.2 0') }
  else { f('M6 6 L10.4 3.4 A5 5 0 1 0 10.4 8.6z') }
  ctx.restore()
}

/** Módulo de la barra: [icono, texto, color del icono, prioridad (los de número alto se van primero)]. */
type Modulo = [Icono, string, string, number]
function modulos(o: Hoja2D, lista: Modulo[], derecha: boolean) {
  const { ctx, w, h, fs } = o, s = fs * 1.15, aire = fs * 0.95
  const ancho = (m: Modulo) => s + (m[1] ? fs * 0.4 + ctx.measureText(m[1]).width : 0) + (m[0] === 'vpn' ? fs * 1.1 : 0)
  let quedan = lista
  const total = () => quedan.reduce((a, m) => a + ancho(m) + aire, -aire)
  while (quedan.length > 1 && total() > w - h * 0.8) { const peor = Math.max(...quedan.map((m) => m[3])); quedan = quedan.filter((m) => m[3] !== peor) }
  let x = derecha ? w - h * 0.4 - total() : h * 0.42
  for (const m of quedan) {
    let ix = x
    if (m[0] === 'vpn') { ctx.fillStyle = C.alterno; ctx.fillRect(x, 0, ancho(m), h); ix += fs * 0.55 }
    icono(ctx, m[0], ix, h / 2, s, m[2])
    if (m[1]) { ctx.fillStyle = C.texto; ctx.fillText(m[1], ix + s + fs * 0.4, h / 2 + fs * 0.04) }
    x += ancho(m) + aire
  }
}
export const BARRAS: ((o: Hoja2D) => void)[] = [
  (o) => modulos(o, [['logo', '', C.azul, 1], ['red', '10.0.2.15', C.azul, 2], ['vpn', '10.8.0.6', C.azul, 0]], false),
  (o) => {
    const { ctx, w, h, fs } = o, n = w > fs * 21 ? 10 : 5, paso = Math.min(fs * 1.95, (w - h * 0.5) / n)
    ctx.textAlign = 'center'
    for (let i = 0; i < n; i++) {
      const x = w / 2 + (i - (n - 1) / 2) * paso
      ctx.fillStyle = i === 0 ? C.azul : C.gris
      if (i < 9) ctx.fillText(String(i + 1), x, h / 2 + fs * 0.04)
      else ctx.fillText('0', x, h / 2 + fs * 0.04)
      if (i === 0) ctx.fillRect(x - fs * 0.5, h - 2, fs, 2)
    }
    ctx.textAlign = 'left'
  },
  (o) => modulos(o, [['pacman', '', C.azul, 6], ['cpu', '7%', C.azul, 1], ['ram', '34%', C.azul, 2], ['disco', '41%', C.azul, 4], ['volumen', '60%', C.azul, 5], ['wifi', '', C.azul, 3], ['apagar', '', C.rojo, 0]], true),
]
export function prepararBarra(o: Hoja2D) { o.ctx.textBaseline = 'middle'; o.ctx.font = `500 ${o.fs}px ${LETRA}` }

export function etiqueta(o: Hoja2D, nombre: string, programa: string) {
  const { ctx, h, fs } = o
  ctx.textBaseline = 'middle'
  ctx.font = `600 ${fs}px ${LETRA}`; ctx.fillStyle = '#dfe5ff'; ctx.fillText(nombre, 1, h / 2)
  const x = ctx.measureText(nombre + ' ').width
  ctx.font = `400 ${fs}px ${LETRA}`; ctx.fillStyle = '#93a0d0'; ctx.fillText(programa, x, h / 2)
}

// ------------------------------------------------------------------ fondo: las dunas oscuras, pintadas a mano
type B = [number, number, number, number, number, number, number, number] // bézier cúbica
export function pintarFondo(ctx: Ctx, w: number, h: number) {
  const s = Math.max(w / 2000, h / 1449)
  ctx.save()
  ctx.translate(w / 2 - 1290 * s, h - 1449 * s); ctx.scale(s, s)
  const grad = (x0: number, y0: number, x1: number, y1: number, ...cs: string[]) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); cs.forEach((c, i) => g.addColorStop(i / (cs.length - 1), c)); return g }
  ctx.fillStyle = grad(0, 0, 0, 1300, '#1c2a35', '#212e39', '#36434d', '#525c65'); ctx.fillRect(-900, -900, 4400, 2400)
  const forma = (d: string, relleno: CanvasGradient, dibujar?: () => void) => {
    const p = new Path2D(d)
    ctx.fillStyle = relleno; ctx.fill(p)
    if (!dibujar) return
    ctx.save(); ctx.clip(p); dibujar(); ctx.restore()
  }
  /** Vetas de arena: curvas intermedias entre dos bordes. */
  const vetas = (a: B, b: B, n: number, color: string, alfa: number) => {
    ctx.strokeStyle = color; ctx.lineWidth = 2.4
    for (let i = 0; i <= n; i++) {
      const t = i / n, q = a.map((v, k) => v + (b[k]! - v) * t) as B
      ctx.globalAlpha = alfa * (0.35 + 0.65 * Math.abs(Math.sin(i * 2.4) * Math.cos(i * 0.7)))
      ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.bezierCurveTo(q[2], q[3], q[4], q[5], q[6], q[7]); ctx.stroke()
    }
    ctx.globalAlpha = 1
  }
  // ladera en sombra
  forma('M1200 464 C1250 460 1270 495 1310 485 C1370 510 1450 540 1495 550 C1650 660 1800 730 1900 800 C2150 960 2400 1090 2700 1230 V1460 H900 L1225 612 Z', grad(1300, 520, 1900, 1350, '#17293a', '#101d2b', '#0a121c', '#070b12'),
    () => vetas([1500, 560, 1750, 700, 2100, 950, 2700, 1240], [1230, 620, 1500, 800, 1800, 1200, 2100, 1460], 60, '#4a6880', 0.2))
  // cara iluminada
  forma('M300 975 C520 860 680 740 800 632 C880 600 930 575 1050 545 C1110 505 1150 468 1200 464 C1250 460 1270 495 1310 485 C1370 530 1450 540 1495 550 C1470 600 1420 606 1390 606 C1330 608 1270 604 1225 612 C1080 710 860 830 480 990 L300 1100 Z', grad(900, 520, 1040, 860, '#a5b9c0', '#6d8390', '#33485a', '#1d2e3d'), () => {
    vetas([1200, 455, 1120, 560, 900, 760, 420, 990], [1500, 545, 1380, 600, 1240, 620, 1000, 780], 70, '#dbe8ec', 0.2)
    vetas([1050, 540, 980, 640, 800, 790, 560, 930], [1230, 480, 1130, 600, 950, 760, 700, 900], 26, '#0e1a26', 0.18)
  })
  // farallón oscuro de la izquierda, con el borde quebrado
  forma('M912 608 L880 628 L862 622 L838 650 L806 668 L792 700 L752 716 L742 744 L700 768 L676 800 L636 818 L600 856 L556 880 L500 936 C580 912 640 884 690 846 C720 836 742 806 772 782 C800 764 812 730 846 706 C872 684 900 650 924 616 Z', grad(880, 620, 540, 930, '#0e1620', '#1a2835', '#2b3d4c'),
    () => vetas([912, 600, 800, 660, 640, 800, 500, 930], [960, 660, 880, 740, 760, 850, 560, 960], 26, '#8ba1ad', 0.16))
  // segunda duna, con la cresta en S
  forma('M1225 612 C1080 700 860 830 480 990 C560 1040 660 1090 735 1130 C900 1080 1050 1020 1160 940 C1230 900 1310 876 1400 872 C1470 872 1530 890 1570 880 C1610 850 1580 790 1540 760 C1470 690 1340 630 1225 612 Z', grad(890, 720, 1190, 1010, '#8fa5ae', '#5a7180', '#2a4052', '#182432', '#111824'), () => {
    vetas([1225, 612, 1080, 700, 860, 830, 480, 990], [1570, 880, 1400, 872, 1100, 980, 735, 1130], 60, '#d5e3e8', 0.13)
  })
  forma('M735 1130 C900 1080 1050 1020 1160 940 C1140 980 1140 1020 1160 1056 C1060 1090 930 1130 800 1168 Z', grad(900, 1040, 1000, 1130, '#7d939e', '#3a4f60'), () => vetas([735, 1130, 900, 1080, 1050, 1020, 1160, 940], [800, 1168, 930, 1130, 1060, 1090, 1160, 1056], 18, '#e3edf0', 0.14))
  // la hondonada y su sombra
  forma('M1160 940 C1230 900 1310 876 1400 872 C1700 1000 2000 1200 2300 1460 H1500 L1258 1045 L1200 1028 L1160 1056 C1140 1020 1140 980 1160 940 Z', grad(1200, 930, 1700, 1400, '#2a303b', '#151d29', '#090d14'), () => vetas([1160, 950, 1300, 1000, 1600, 1200, 1900, 1460], [1400, 872, 1700, 1000, 2000, 1200, 2300, 1460], 44, '#8696a3', 0.13))
  forma('M800 1168 C940 1130 1080 1080 1200 1028 C1225 1028 1250 1036 1258 1045 C1180 1120 1080 1190 970 1252 Z', grad(1020, 1080, 1060, 1210, '#a9bbc1', '#71868f'), () => vetas([800, 1168, 940, 1130, 1080, 1080, 1200, 1028], [970, 1252, 1080, 1190, 1180, 1120, 1258, 1045], 20, '#e3edf0', 0.16))
  forma('M970 1252 C1080 1190 1180 1120 1258 1045 C1500 1180 1700 1320 1900 1460 H1200 Z', grad(1200, 1090, 1500, 1460, '#20242e', '#101824', '#070a10'), () => vetas([1258, 1045, 1500, 1180, 1700, 1320, 1900, 1460], [970, 1252, 1050, 1300, 1150, 1380, 1250, 1460], 40, '#5d7687', 0.16))
  // primer plano
  forma('M-900 520 C-400 640 0 785 0 785 C350 910 700 1090 1000 1270 C1120 1340 1250 1410 1365 1460 H-900 Z', grad(560, 1010, 330, 1420, '#1e303f', '#0c141d', '#06090e'), () => vetas([0, 785, 350, 910, 700, 1090, 1365, 1460], [-200, 1100, 100, 1180, 400, 1320, 700, 1460], 46, '#6d8a9c', 0.14))
  ctx.restore()
}import { t as tr } from '../data/lang'

