// Piezas de la maqueta de Solcito: celular, puerta, riel, cesto, sobres y papelitos. Todo procedural.
import { t as tr } from '../data/lang'
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, CylinderGeometry, DataTexture, DataUtils, EquirectangularReflectionMapping,
  ExtrudeGeometry, Group, HalfFloatType, InstancedMesh, LinearFilter, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, Path, PlaneGeometry, RGBAFormat, Shape,
  ShapeGeometry, SRGBColorSpace, TorusGeometry, type Material, type MeshStandardMaterialParameters,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const CIELO = '#1f5b3a', SOL = '#ffc629', FONDO = '#a6cda0'
export const FUENTE = 'Onest Variable, "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif'

/** Base de la maqueta, alineada con el riel. La puerta está en x = 0. */
export const BASE = { x0: -2.95, x1: 4.05, z0: -1.75, z1: 1.2, alto: 0.62 }
export const PARADA = -1.06 // donde el sobre espera la revisión
export const CESTO = { x: PARADA, z: BASE.z1 + 0.82, ancho: 1.86, fondo: 1.36, alto: 0.6, cupo: 5 }
export const CEL = { ancho: 2.8, alto: 5.6, x: 2.55, y: 0.17, z: -0.3, giro: -0.5, echado: -0.13, horizonte: 2.42, borde: 0.13 }
export const RADIO_SOL = 0.6
export const PAPEL = { ancho: 2.24, alto: 0.56, y0: 1.96, paso: 0.65 }
export const MONEDA_X = -PAPEL.ancho / 2 + 0.31

/** Rectángulo de esquinas redondas; r2 permite otro radio abajo. */
function redondo<T extends Path>(s: T, x: number, y: number, w: number, h: number, r: number, r2 = r): T {
  s.moveTo(x + r2, y)
  s.lineTo(x + w - r2, y); s.absarc(x + w - r2, y + r2, r2, -Math.PI / 2, 0, false)
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false)
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false)
  s.lineTo(x, y + r2); s.absarc(x + r2, y + r2, r2, Math.PI, Math.PI * 1.5, false)
  return s
}
/** Extrusión con canto suavizado; z va de -fondo a 0. */
function placa(s: Shape, fondo: number, canto = 0.02, curvas = 8) {
  const g = new ExtrudeGeometry(s, { depth: fondo - canto * 2, bevelEnabled: canto > 0, bevelSize: canto, bevelThickness: canto, bevelOffset: -canto, bevelSegments: 2, curveSegments: curvas })
  g.translate(0, 0, -fondo + canto); g.clearGroups()
  return g
}
const unir = (...g: BufferGeometry[]) => {
  const planas = g.map((x) => (x.index ? x.toNonIndexed() : x))
  const r = mergeGeometries(planas)!
  g.forEach((x) => x.dispose()); planas.forEach((x) => x.dispose())
  return r
}
const caja = (w: number, h: number, d: number, x: number, y: number, z: number) => new BoxGeometry(w, h, d).translate(x, y, z)

/** Estudio claro con una ventana de luz: da reflejos suaves al marco y a las monedas. */
export function crearEstudio() {
  const W = 64, H = 32, d = new Uint16Array(W * H * 4)
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const v = j / (H - 1), base = 0.35 + v * 0.55, dx = Math.max(0, Math.abs(i - 16) - 5), dy = Math.max(0, Math.abs(j - 21) - 4)
    const luz = Math.exp(-(dx * dx + dy * dy) / 3) * 5, o = (j * W + i) * 4
    d[o] = DataUtils.toHalfFloat(base * 0.98 + luz); d[o + 1] = DataUtils.toHalfFloat(base + luz * 0.96); d[o + 2] = DataUtils.toHalfFloat(base * 0.9 + luz * 0.86); d[o + 3] = DataUtils.toHalfFloat(1)
  }
  const t = new DataTexture(d, W, H, RGBAFormat, HalfFloatType)
  t.mapping = EquirectangularReflectionMapping; t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true
  return t
}

function lienzo(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace; t.anisotropy = 4
  return { g: c.getContext('2d')!, t }
}

export function crearPiezas(alto: boolean) {
  const raiz = new Group(), texturas: { dispose(): void }[] = [], curvas = alto ? 10 : 5
  const mat = (color: string, extra: MeshStandardMaterialParameters = {}) => new MeshStandardMaterial({ color, roughness: 0.72, ...extra })
  /** El amarillo va sin brillo especular: así el mapa de tonos no lo lava. */
  const amarillo = (luz = 0.12) => new MeshLambertMaterial({ color: '#ffd02c', emissive: SOL, emissiveIntensity: luz })
  const pon = <M extends Material>(g: BufferGeometry, m: M, padre: Group = raiz, sombra = true) => {
    const x = new Mesh(g, m)
    x.castShadow = x.receiveShadow = alto && sombra
    padre.add(x)
    return x
  }

  // ---- suelo: solo una sombra de apoyo pintada, el color lo pone el fondo
  const apoyo = lienzo(512, 512)
  texturas.push(apoyo.t)
  const mide = 13, u = 512 / mide, cx = (BASE.x0 + BASE.x1) / 2
  const mancha = (x: number, z: number, w: number, d: number, blur: number, a: number) => {
    const g = apoyo.g // se dibuja fuera del lienzo y solo cae su sombra: funciona en todos los navegadores
    g.shadowColor = `rgba(30,66,44,${a})`; g.shadowBlur = blur * u; g.shadowOffsetX = 2000; g.fillStyle = '#000'
    g.fillRect((x - cx) * u + 256 - (w * u) / 2 - 2000, z * u + 256 - (d * u) / 2, w * u, d * u)
  }
  const bw = BASE.x1 - BASE.x0, bd = BASE.z1 - BASE.z0, bz = (BASE.z0 + BASE.z1) / 2
  mancha(cx + 0.35, bz + 0.05, bw, bd, 1.5, 0.42); mancha(cx, bz, bw, bd, 0.35, 0.5); mancha(CESTO.x, CESTO.z, CESTO.ancho, CESTO.fondo, 0.4, 0.55)
  apoyo.t.needsUpdate = true
  const suelo = pon(new PlaneGeometry(mide, mide).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: apoyo.t, transparent: true, depthWrite: false }), raiz, false)
  suelo.position.set(cx, -BASE.alto, 0)

  // ---- base, riel y desvío
  pon(placa(redondo(new Shape(), BASE.x0, -BASE.z1, bw, bd, 0.34), BASE.alto, 0.045, curvas).rotateX(-Math.PI / 2), mat('#d9e8d2'))
  // rotateX(-90°) lleva y a -z: por eso la forma se dibuja con z invertida
  const via = mat('#83aa8a', { roughness: 0.85 })
  const tira = (x: number, z: number, w: number, d: number) => new ShapeGeometry(redondo(new Shape(), x, -z - d, w, d, 0.09), 5).rotateX(-Math.PI / 2).translate(0, 0.004, 0)
  pon(unir(tira(BASE.x0 + 0.3, -0.13, 4.75, 0.26), tira(PARADA - 0.82, 0.22, 1.64, BASE.z1 - 0.3)), via, raiz)
  const guia = mat('#f8faf4')
  const guias = [caja(1.85, 0.07, 0.05, -1.72, 0.035, -0.16), caja(1.3, 0.07, 0.05, 1.1, 0.035, -0.16), caja(1.3, 0.07, 0.05, 1.1, 0.035, 0.16), caja(0.05, 0.07, 0.94, PARADA - 0.86, 0.035, 0.7), caja(0.05, 0.07, 0.94, PARADA + 0.86, 0.035, 0.7)]
  pon(unir(...guias), guia)

  // ---- puerta: una rendija que solo se abre con el sello del sol
  const arco = redondo(new Shape(), -0.62, 0, 1.24, 1.92, 0.6, 0.03)
  arco.holes.push(redondo(new Path(), -0.15, 0.03, 0.3, 1.2, 0.15, 0.01), new Path().absarc(0, 1.52, 0.2, 0, Math.PI * 2, true))
  const puerta = pon(placa(arco, 0.44, 0.03, curvas + 4).rotateY(-Math.PI / 2).translate(-0.22, 0, 0), mat('#fbfcf7'))
  const hoja = pon(caja(0.07, 1.22, 0.29, -0.06, 0.61, 0), mat(CIELO, { roughness: 0.5 }))
  const llave = pon(new CylinderGeometry(0.185, 0.185, 0.3, 28).rotateZ(Math.PI / 2).translate(0, 1.52, 0), amarillo(0))

  // ---- cesto de descartadas
  const { ancho: ca, fondo: cf, alto: ch } = CESTO
  const cesto = pon(unir(
    caja(ca, 0.05, cf, 0, 0.025, 0), caja(ca, ch, 0.06, 0, ch / 2, cf / 2 - 0.03), caja(ca, ch, 0.06, 0, ch / 2, -cf / 2 + 0.03),
    caja(0.06, ch, cf, ca / 2 - 0.03, ch / 2, 0), caja(0.06, ch, cf, -ca / 2 + 0.03, ch / 2, 0),
  ), mat('#5f8069'))
  cesto.position.set(CESTO.x, -BASE.alto, CESTO.z)

  // ---- celular: marco, cielo hundido, sol en una ranura y suelo por delante
  const cel = new Group()
  cel.position.set(CEL.x, CEL.y, CEL.z); cel.rotation.set(CEL.echado, CEL.giro, 0, 'YXZ')
  raiz.add(cel)
  const { ancho: w, alto: h, borde: b, horizonte } = CEL
  const marco = redondo(new Shape(), -w / 2, 0, w, h, 0.42)
  marco.holes.push(redondo(new Path(), -w / 2 + b, b, w - b * 2, h - b * 2, 0.31))
  pon(unir(placa(marco, 0.42, 0.035, curvas + 4).translate(0, 0, 0.04), placa(redondo(new Shape(), -w / 2 + 0.05, 0.05, w - 0.1, h - 0.1, 0.38), 0.05, 0.01, curvas).translate(0, 0, -0.33)), mat('#24352b', { roughness: 0.34, metalness: 0.55 }), cel)
  pon(new ShapeGeometry(redondo(new Shape(), -w / 2 + b - 0.01, b, w - b * 2 + 0.02, h - b * 2, 0.31), curvas).translate(0, 0, -0.31), mat('#164a2d', { roughness: 1, envMapIntensity: 0.5 }), cel)
  pon(placa(redondo(new Shape(), -w / 2 + b + 0.004, b + 0.004, w - b * 2 - 0.008, horizonte - b, 0.012, 0.3), 0.06, 0.012, curvas).translate(0, 0, -0.01), mat('#cadbc8'), cel)
  const pie = redondo(new Shape(), -1.62, 0, 3.24, 0.3, 0.1)
  const base = pon(placa(pie, 1.5, 0.03, 5), mat('#c3d6c0'))
  base.position.set(CEL.x, 0, CEL.z); base.rotation.y = CEL.giro; base.translateZ(0.42)

  const r = RADIO_SOL, sol = new Group(), rayos: BufferGeometry[] = []
  for (let k = 0; k < 8; k++) rayos.push(new CapsuleGeometry(r * 0.125, r * 0.24, 4, alto ? 12 : 7).translate(0, r * 1.44, 0).rotateZ((k * Math.PI) / 4))
  pon(unir(placa(new Shape().absarc(0, 0, r, 0, Math.PI * 2, false), 0.15, 0.04, alto ? 28 : 16).translate(0, 0, 0.075), ...rayos), amarillo(0.12), sol)
  pon(new TorusGeometry(r * 0.55, r * 0.08, 6, alto ? 28 : 16, Math.PI * 2 / 3).rotateZ(-Math.PI * 5 / 6).scale(1, 1, 0.35).translate(0, r * 0.12, 0.078), mat(CIELO), sol, false)
  sol.position.z = -0.165
  cel.add(sol)

  const cifras = lienzo(1024, 448)
  texturas.push(cifras.t)
  pon(new PlaneGeometry(2.5, 2.5 * 448 / 1024), new MeshBasicMaterial({ map: cifras.t, transparent: true, depthWrite: false }), cel, false).position.set(0, 4.85, -0.3)
  const escribirCielo = (entro: string, salio: string) => {
    const g = cifras.g
    g.clearRect(0, 0, 1024, 448)
    g.textBaseline = 'alphabetic'
    g.fillStyle = '#cfebd6'; g.font = `500 88px ${FUENTE}`; g.fillText(tr('Entró', 'In'), 70, 104)
    g.fillStyle = '#ffffff'; g.font = `700 ${entro.length > 9 ? 158 : 178}px ${FUENTE}`; g.fillText(entro, 64, 276)
    g.fillStyle = '#cfebd6'; g.font = `500 88px ${FUENTE}`; g.fillText(tr('Salió', 'Out'), 70, 400)
    const x = 70 + g.measureText(tr('Salió ', 'Out ')).width
    g.fillStyle = '#ffffff'; g.font = `600 88px ${FUENTE}`; g.fillText(salio, x, 400)
    cifras.t.needsUpdate = true
  }

  // ---- papelitos: salen del sobre y quedan como filas en la pantalla
  const gp = placa(redondo(new Shape(), -PAPEL.ancho / 2, -PAPEL.alto / 2, PAPEL.ancho, PAPEL.alto, 0.13), 0.045, 0.008, 5).translate(0, 0, 0.0225)
  const pos = gp.attributes.position!, nor = gp.attributes.normal!, uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    const frente = nor.getZ(i) > 0.9 // el canto y la espalda toman el blanco del borde
    uv[i * 2] = frente ? pos.getX(i) / PAPEL.ancho + 0.5 : 0.5; uv[i * 2 + 1] = frente ? pos.getY(i) / PAPEL.alto + 0.5 : 0.02
  }
  gp.setAttribute('uv', new BufferAttribute(uv, 2))
  const papeles = Array.from({ length: 5 }, () => {
    const l = lienzo(512, 128)
    texturas.push(l.t)
    const malla = pon(gp, mat('#ffffff', { map: l.t, roughness: 0.8 }))
    malla.visible = false
    let actual = ''
    const escribir = (texto: string, entra: boolean) => {
      if (actual === texto) return
      actual = texto
      const g = l.g
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 512, 128)
      g.fillStyle = entra ? '#ddebdd' : '#e4e9e2'; g.beginPath(); g.arc(71, 64, 42, 0, 7); g.fill()
      // flecha hacia abajo si entró, hacia arriba si salió
      g.save(); g.translate(71, 64); if (!entra) g.rotate(Math.PI)
      g.strokeStyle = entra ? '#17402a' : '#506056'; g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'
      g.beginPath(); g.moveTo(16, -16); g.lineTo(-15, 15); g.moveTo(-15, -9); g.lineTo(-15, 15); g.lineTo(9, 15); g.stroke(); g.restore()
      g.fillStyle = entra ? CIELO : '#17231b'; g.font = `700 74px ${FUENTE}`; g.textAlign = 'right'; g.textBaseline = 'middle'
      g.fillText(texto, 482, 69)
      l.t.needsUpdate = true
    }
    return { malla, escribir }
  })

  // ---- sobres (instancias): cuerpo, solapa con bisagra y sello
  const CUPO = 14
  const inst = (g: BufferGeometry, m: Material, n: number) => {
    const x = new InstancedMesh(g, m, n)
    x.frustumCulled = false; x.count = 0; x.castShadow = x.receiveShadow = alto
    raiz.add(x)
    return x
  }
  const cuerpo = inst(placa(redondo(new Shape(), -0.72, -0.5, 1.44, 1, 0.07), 0.07, 0.014, 4).translate(0, 0, 0.035), mat('#ffffff', { roughness: 0.85 }), CUPO)
  const tri = new Shape()
  tri.moveTo(-0.69, 0); tri.lineTo(0.69, 0); tri.lineTo(0.09, -0.52); tri.quadraticCurveTo(0, -0.59, -0.09, -0.52); tri.lineTo(-0.69, 0)
  const solapa = inst(placa(tri, 0.022, 0.005, 5).translate(0, 0, 0.022), mat('#ffffff', { roughness: 0.85 }), CUPO)
  const selloSol = inst(new CylinderGeometry(0.15, 0.15, 0.04, 24).rotateX(Math.PI / 2), amarillo(), CUPO)
  const selloOtro = inst(placa(redondo(new Shape(), -0.13, -0.13, 0.26, 0.26, 0.05), 0.04, 0.008, 4).translate(0, 0, 0.02), mat('#ffffff', { roughness: 0.5 }), CUPO)
  const monedas = inst(new CylinderGeometry(0.175, 0.175, 0.05, 28).rotateX(Math.PI / 2), amarillo(0.12), 6)

  raiz.updateMatrixWorld(true)
  return {
    raiz, cel, sol, hoja, llave, puerta, cesto, papeles, cuerpo, solapa, selloSol, selloOtro, monedas, CUPO, escribirCielo,
    dispose() {
      const cosas = new Set<{ dispose(): void }>(texturas)
      raiz.traverse((o) => {
        if (!(o instanceof Mesh)) return
        cosas.add(o.geometry)
        for (const m of ([] as Material[]).concat(o.material)) cosas.add(m)
        if (o instanceof InstancedMesh) o.dispose()
      })
      cosas.forEach((c) => c.dispose())
    },
  }
}
