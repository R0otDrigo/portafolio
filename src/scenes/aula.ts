import { t as tr } from '../data/lang'
import {
  BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, CircleGeometry, Color,
  CylinderGeometry, DataTexture, DirectionalLight, DoubleSide, DynamicDrawUsage, Euler, Group, HemisphereLight,
  InstancedMesh, LatheGeometry, LinearFilter, LineBasicMaterial, LineSegments, Material, MathUtils, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Object3D, PerspectiveCamera, Plane, PlaneGeometry, Quaternion, Raycaster,
  RepeatWrapping, RGFormat, RingGeometry, Scene, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector2, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import {
  board, chairs, column, combine, desks, door, EYE_HEIGHT, facingTo, GRID, heightUnder, INITIAL, nearestFree,
  OPTIMIZED, ROOM, sightToDesks, students, STUDENTS_CENTER, TARGET_HEIGHT, teacherDesk, visibilityFrom, windowBox,
  type Box, type Stop,
} from './aula-datos'
import type { SceneFactory } from './types'

const { damp, clamp, lerp, degToRad, smoothstep } = MathUtils
const CELLS = GRID.cols * GRID.rows
const COLORS = {
  kraft: '#e6c08e', wood: '#ecca97', woodDark: '#a8733f', paper: '#fff6e2',
  ink: '#0d3438', teacher: '#ffb01f', calm: '#1f8fa6', risk: '#ff9a4a', skin: '#f0c39a',
}

// El aula usa x a lo ancho e y hacia el fondo; en three eso es (x, altura, -y), con el centro en el origen.
const wx = (x: number) => x - ROOM.width / 2
const wz = (y: number) => ROOM.depth / 2 - y

/** Pinta una geometría de un color para poder fundirla con otras. */
function tint(g: BufferGeometry, color: string): BufferGeometry {
  const c = new Color(color)
  const n = g.attributes.position.count
  const data = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) data.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new BufferAttribute(data, 3))
  return g.index ? g.toNonIndexed() : g
}
function merge(parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts)
  parts.forEach((p) => p.dispose())
  return g
}
const block = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) =>
  tint(new BoxGeometry(w, h, d).translate(x, y, z), color)
const roomBlock = (b: Box, color: string) =>
  block(b.x1 - b.x0, b.z1 - b.z0, b.y1 - b.y0, wx((b.x0 + b.x1) / 2), (b.z0 + b.z1) / 2, wz((b.y0 + b.y1) / 2), color)

/** Plancha de cartón: las dos caras grandes van a `faces` y el canto, con su onda, a `edges`. */
function cardboard(b: Box, faces: BufferGeometry[], edges: BufferGeometry[]) {
  const size = [b.x1 - b.x0, b.z1 - b.z0, b.y1 - b.y0]
  const low = [wx(b.x0), b.z0, wz(b.y1)]
  const thin = size.indexOf(Math.min(...size))
  const g = new BoxGeometry(size[0], size[1], size[2])
    .translate(low[0] + size[0] / 2, low[1] + size[1] / 2, low[2] + size[2] / 2).toNonIndexed()
  const pos = g.attributes.position, nor = g.attributes.normal
  const out = [0, 1].map(() => ({ p: [] as number[], n: [] as number[], u: [] as number[] }))
  for (let i = 0; i < pos.count; i++) {
    const n = [nor.getX(i), nor.getY(i), nor.getZ(i)]
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const axis = n.findIndex((v) => Math.abs(v) > 0.5)
    const along = [0, 1, 2].find((k) => k !== axis && k !== thin) ?? 0
    const o = out[axis === thin ? 0 : 1]
    o.p.push(...p)
    o.n.push(...n)
    o.u.push((p[along] - low[along]) / 0.28, (p[thin] - low[thin]) / size[thin])
  }
  g.dispose()
  out.forEach((o, i) => {
    const part = new BufferGeometry()
    part.setAttribute('position', new BufferAttribute(new Float32Array(o.p), 3))
    part.setAttribute('normal', new BufferAttribute(new Float32Array(o.n), 3))
    part.setAttribute('uv', new BufferAttribute(new Float32Array(o.u), 2))
    const list = i ? edges : faces
    list.push(part)
  })
}

function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const el = Object.assign(document.createElement('canvas'), { width: w, height: h })
  const ctx = el.getContext('2d')!
  draw(ctx)
  const texture = new CanvasTexture(el)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return { ctx, texture }
}

/** Plano con el mapa: uv = posición dentro del aula, así el piso y las mesas comparten material. */
function heatPlane(x0: number, y0: number, x1: number, y1: number, h: number): BufferGeometry {
  const g = new PlaneGeometry(x1 - x0, y1 - y0).rotateX(-Math.PI / 2)
    .translate(wx((x0 + x1) / 2), h, wz((y0 + y1) / 2)).toNonIndexed()
  const p = g.attributes.position, uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / ROOM.width + 0.5, 0.5 - p.getZ(i) / ROOM.depth)
  return g
}

/** Una parada del profesor: su figura, el anillo con la parte del tiempo y hacia dónde mira. */
interface Post {
  target: { x: number; y: number; facing: number }
  x: number; y: number; facing: number
  /** Peso que usa el motor y peso que muestra el anillo. */
  weight: number; shown: number
  on: boolean; leaving: boolean
  lift: number; glow: number; size: number
  /** Velocidad de seguimiento: rápida al arrastrar, lenta al optimizar. */
  speed: number
  pass: Uint8Array; dirty: boolean
  root: Group; figure: Mesh; arc: Mesh; floor: Group
}

export const createAulaScene: SceneFactory = (env) => {
  const high = env.quality === 'high'
  const still = env.reducedMotion
  const seg = high ? 20 : 10
  const ease = (from: number, to: number, speed: number, dt: number) => (still ? to : damp(from, to, speed, dt))

  const scene = new Scene()
  scene.background = new Color('#2ba38e')
  const camera = new PerspectiveCamera(30, 1, 0.05, 160)
  camera.rotation.order = 'YXZ'

  // ---------- Luz ----------
  const hemi = new HemisphereLight('#fffaf0', '#cbb68f', 2.3)
  const sun = new DirectionalLight('#fff0d2', 2.5)
  sun.position.set(-6, 10, -3.5)
  sun.castShadow = high
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -6.5, right: 6.5, top: 6, bottom: -6, near: 1, far: 26 })
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.03
  scene.add(hemi, sun)

  // ---------- Mesa de trabajo ----------
  const domeGeo = new SphereGeometry(70, 24, 16)
  {
    const p = domeGeo.attributes.position
    const top = new Color('#0f8f7e'), horizon = new Color('#9fdcb8'), c = new Color()
    const data = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      c.copy(horizon).lerp(top, smoothstep(Math.abs(p.getY(i)) / 70, 0, 0.55))
      data.set([c.r, c.g, c.b], i * 3)
    }
    domeGeo.setAttribute('color', new BufferAttribute(data, 3))
  }
  const dome = new Mesh(domeGeo, new MeshBasicMaterial({ vertexColors: true, side: BackSide, depthWrite: false }))
  dome.renderOrder = -2
  scene.add(dome)

  // Base de corte: cuadrícula de medio metro que se pierde hacia los bordes, con la sombra de la maqueta.
  const mat = canvas(1024, 1024, (c) => {
    const px = 1024 / 24
    const fade = c.createRadialGradient(512, 512, 120, 512, 512, 512)
    fade.addColorStop(0, 'rgba(10,104,96,1)')
    fade.addColorStop(0.55, 'rgba(14,122,110,.85)')
    fade.addColorStop(1, 'rgba(20,140,122,0)')
    c.fillStyle = fade
    c.fillRect(0, 0, 1024, 1024)
    c.globalCompositeOperation = 'source-atop'
    for (let i = 0; i <= 48; i++) {
      c.fillStyle = i % 2 ? 'rgba(214,255,226,.10)' : 'rgba(214,255,226,.26)'
      c.fillRect(i * px * 0.5, 0, 1.6, 1024)
      c.fillRect(0, i * px * 0.5, 1024, 1.6)
    }
    c.globalCompositeOperation = 'source-over'
    c.shadowColor = 'rgba(2,38,40,.75)'
    c.shadowBlur = 34
    c.fillStyle = 'rgba(2,38,40,.6)'
    c.fillRect(512 - 4.45 * px, 512 - 3.45 * px, 9 * px, 7 * px)
  })
  const matMesh = new Mesh(new PlaneGeometry(24, 24).rotateX(-Math.PI / 2).translate(0, -0.32, 0),
    new MeshBasicMaterial({ map: mat.texture, transparent: true, depthWrite: false }))
  matMesh.renderOrder = -1
  scene.add(matMesh)

  // ---------- Cartón: base y muros ----------
  const flute = canvas(64, 32, (c) => {
    c.fillStyle = '#8a5c30'
    c.fillRect(0, 0, 64, 32)
    c.strokeStyle = '#efcb98'
    c.lineWidth = 5
    c.beginPath()
    for (let x = -2; x <= 66; x += 2) c.lineTo(x, 16 + Math.sin((x / 32) * Math.PI) * 9)
    c.stroke()
    c.fillStyle = '#e3b983'
    c.fillRect(0, 0, 64, 5)
    c.fillRect(0, 27, 64, 5)
  })
  flute.texture.wrapS = flute.texture.wrapT = RepeatWrapping
  const faces: BufferGeometry[] = [], edges: BufferGeometry[] = []
  const T = 0.12
  const slab = (x0: number, y0: number, x1: number, y1: number, z0: number, z1: number) =>
    cardboard({ x0, y0, x1, y1, z0, z1 }, faces, edges)
  slab(-0.45, -0.45, 8.45, 6.45, -0.16, -0.01)
  slab(-0.45, -0.45, 8.45, 6.45, -0.32, -0.17)
  slab(-T, -T, 8 + T, 0, 0, 2.45) // pared de la pizarra
  slab(8, 0, 8 + T, 6, 0, 2.45)
  // Muro de la ventana, cortado bajo para que no tape la vista, y zócalo del fondo.
  slab(-T, 0, 0, 6, 0, 0.42)
  slab(-T, 6, door.x0, 6 + T, 0, 0.16)
  slab(door.x1, 6, 8 + T, 6 + T, 0, 0.16)
  const kraft = new Mesh(merge(faces), new MeshStandardMaterial({ color: COLORS.kraft, roughness: 0.95 }))
  const edge = new Mesh(merge(edges), new MeshStandardMaterial({ map: flute.texture, roughness: 1 }))
  kraft.castShadow = edge.castShadow = kraft.receiveShadow = edge.receiveShadow = true
  scene.add(kraft, edge)

  // ---------- Madera: lo que no se mueve ----------
  const fixed: BufferGeometry[] = [roomBlock(column, COLORS.woodDark)]
  {
    const cx = wx((teacherDesk.x0 + teacherDesk.x1) / 2), cz = wz((teacherDesk.y0 + teacherDesk.y1) / 2)
    fixed.push(
      block(1.4, 0.06, 0.7, cx, 0.73, cz, COLORS.woodDark),
      block(0.4, 0.7, 0.6, cx - 0.46, 0.35, cz, '#bd8850'), block(0.4, 0.7, 0.6, cx + 0.46, 0.35, cz, '#bd8850'),
      block(0.3, 0.05, 0.22, cx - 0.3, 0.785, cz + 0.05, '#e4572e'), block(0.26, 0.04, 0.2, cx - 0.28, 0.83, cz + 0.05, COLORS.paper),
      tint(new SphereGeometry(0.06, 12, 8).translate(cx + 0.4, 0.82, cz), '#d62828'),
    )
    // Marco de la pizarra, repisa y tiza.
    const bx = wx(4), bh = (board.z0 + board.z1) / 2, bz = wz(0.03)
    for (const s of [-1, 1]) {
      fixed.push(block(5.16, 0.08, 0.07, bx, bh + s * 0.64, bz, COLORS.woodDark), block(0.08, 1.36, 0.07, bx + s * 2.54, bh, bz, COLORS.woodDark))
    }
    fixed.push(block(1.4, 0.03, 0.12, bx, board.z0 - 0.08, wz(0.1), COLORS.woodDark), block(0.12, 0.035, 0.035, bx + 0.3, board.z0 - 0.05, wz(0.1), '#ffffff'))
    // Ventana: marco suelto apoyado en el muro bajo.
    const w = windowBox, wxm = wx(-0.06)
    for (const y of [w.y0, w.y1]) fixed.push(block(0.06, 1.82, 0.06, wxm, 1.32, wz(y), COLORS.paper))
    fixed.push(block(0.05, 1.2, 0.05, wxm, 1.6, wz(3), COLORS.paper))
    for (const z of [w.z0, w.z1]) fixed.push(block(0.06, 0.06, 2.06, wxm, z, wz(3), COLORS.paper))
    // Puerta entreabierta hacia afuera.
    fixed.push(tint(new BoxGeometry(0.9, 2.1, 0.05).translate(-0.45, 1.05, 0).rotateY(degToRad(68)).translate(wx(door.x1), 0, wz(6.06)), '#7fc8a9'))
    // Un lápiz da la escala de la maqueta.
    const pencil = [
      tint(new CylinderGeometry(0.13, 0.13, 4.4, 6), '#ffb01f'),
      tint(new CylinderGeometry(0.135, 0.135, 0.3, 12).translate(0, 2.35, 0), '#cfd8d3'),
      tint(new CylinderGeometry(0.13, 0.13, 0.3, 12).translate(0, 2.65, 0), '#ef7d8e'),
      tint(new CylinderGeometry(0.13, 0.035, 0.42, 6).translate(0, -2.41, 0), COLORS.wood),
      tint(new CylinderGeometry(0.036, 0, 0.13, 6).translate(0, -2.68, 0), COLORS.ink),
    ]
    for (const p of pencil) fixed.push(p.rotateZ(Math.PI / 2).rotateY(0.2).translate(1.2, -0.19, -4.2))
  }
  const paintMat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.72 })
  const props = new Mesh(merge(fixed), paintMat)
  props.castShadow = props.receiveShadow = true
  scene.add(props)

  // La pizarra muestra la cifra calculada, escrita con tiza.
  const chalk = canvas(1024, 240, () => {})
  const boardMesh = new Mesh(new PlaneGeometry(5, 1.2).rotateY(Math.PI).translate(wx(4), 1.5, wz(0.055)),
    new MeshStandardMaterial({ map: chalk.texture, roughness: 0.9 }))
  boardMesh.receiveShadow = true
  scene.add(boardMesh)

  // ---------- Mapa de visibilidad ----------
  // R = parte del tiempo que se ve la celda; G = 1 si es zona ciega.
  const heatData = new Uint8Array(CELLS * 2)
  const heat = new DataTexture(heatData, GRID.cols, GRID.rows, RGFormat)
  heat.minFilter = heat.magFilter = LinearFilter
  heat.unpackAlignment = 1
  const heatMat = new MeshStandardMaterial({ roughness: 0.95 })
  heatMat.defines = { ...heatMat.defines, USE_UV: '' }
  heatMat.onBeforeCompile = (s) => {
    s.uniforms.uHeat = { value: heat }
    s.uniforms.uRed = { value: new Color('rgb(220,38,38)') }
    s.uniforms.uYellow = { value: new Color('rgb(234,179,8)') }
    s.uniforms.uGreen = { value: new Color('rgb(22,163,74)') }
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uHeat;\nuniform vec3 uRed, uYellow, uGreen;')
      .replace('#include <map_fragment>', /* glsl */ `
        vec2 h = texture2D( uHeat, vUv ).rg;
        vec3 heatColor = h.r < .5 ? mix( uRed, uYellow, h.r * 2. ) : mix( uYellow, uGreen, h.r * 2. - 1. );
        // Rayado en la zona ciega y contorno: el mapa se lee también sin distinguir los colores.
        vec2 meters = vUv * vec2( 8., 6. );
        float d = ( meters.x + meters.y ) * 4.2;
        float aa = fwidth( d );
        float stripe = abs( fract( d ) - .5 );
        float hatch = smoothstep( .45, .55, h.g ) * ( 1. - smoothstep( .11, .11 + aa, stripe ) ) * ( 1. - smoothstep( .35, .8, aa ) );
        float line = 1. - smoothstep( .8, 1.9, abs( h.g - .5 ) / max( fwidth( h.g ), 1e-4 ) );
        heatColor = mix( heatColor, heatColor * .62, hatch * .7 );
        diffuseColor.rgb = mix( heatColor, vec3( 1., .95, .84 ), line * .85 );`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * .14;')
  }
  const heatMesh = new Mesh(
    merge([heatPlane(0, 0, 8, 6, 0.002), ...desks.map((d) => heatPlane(d.x0 + 0.035, d.y0 + 0.035, d.x1 - 0.035, d.y1 - 0.035, TARGET_HEIGHT + 0.004))]),
    heatMat,
  )
  heatMesh.receiveShadow = true
  scene.add(heatMesh)

  // ---------- Alumnos, mesas y sillas ----------
  const M = new Matrix4(), Q = new Quaternion(), P = new Vector3(), S = new Vector3(1, 1, 1), E = new Euler()
  function instances(parts: BufferGeometry[], material: Material, at: (i: number) => [number, number]) {
    const mesh = new InstancedMesh(merge(parts), material, 30)
    for (let i = 0; i < 30; i++) {
      const [x, y] = at(i)
      mesh.setMatrixAt(i, M.makeTranslation(wx(x), 0, wz(y)))
    }
    mesh.castShadow = high
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    scene.add(mesh)
    return mesh
  }
  const middle = (b: Box): [number, number] => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]
  const seat = (i: number): [number, number] => [students[i].x, students[i].y]

  instances([
    block(0.6, 0.05, 0.45, 0, 0.725, 0, COLORS.wood),
    block(0.045, 0.7, 0.4, -0.265, 0.35, 0, '#c8965b'), block(0.045, 0.7, 0.4, 0.265, 0.35, 0, '#c8965b'),
    block(0.5, 0.22, 0.03, 0, 0.56, 0.17, '#d9ab70'),
  ], paintMat, (i) => middle(desks[i]))
  // Los alumnos miran a la pizarra (+z), así que el respaldo queda atrás.
  instances([
    block(0.4, 0.04, 0.38, 0, 0.42, 0, '#b27c45'), block(0.4, 0.3, 0.035, 0, 0.7, -0.18, '#b27c45'),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => block(0.035, b < 0 ? 0.6 : 0.42, 0.035, a * 0.18, b < 0 ? 0.3 : 0.21, b * 0.17, '#8c5d30')),
  ], paintMat, (i) => middle(chairs[i]))

  const profile = (points: number[][]) => points.map(([x, y]) => new Vector2(x, y))
  const bodies = instances([
    tint(new LatheGeometry(profile([[0, 0.43], [0.19, 0.43], [0.205, 0.55], [0.19, 0.78], [0.15, 0.9], [0.06, 0.965], [0, 0.97]]), seg), '#ffffff'),
    tint(new CapsuleGeometry(0.052, 0.26, 3, 8).rotateX(1.15).translate(-0.19, 0.76, 0.13), '#ffffff'),
    block(0.11, 0.44, 0.12, -0.09, 0.22, 0.13, COLORS.ink), block(0.11, 0.44, 0.12, 0.09, 0.22, 0.13, COLORS.ink),
  ], paintMat, seat)
  const HAIR = ['#2b1b14', '#4a2c1a', '#1d1a1f', '#6b3f22', '#33211a']
  const heads = instances([
    tint(new SphereGeometry(0.14, seg, seg / 2).translate(0, 1.08, 0), COLORS.skin),
    ...[-1, 1].map((s) => tint(new SphereGeometry(0.017, 6, 5).translate(s * 0.05, 1.075, 0.129), COLORS.ink)),
    tint(new TorusGeometry(0.03, 0.006, 4, 8, Math.PI).rotateZ(Math.PI).rotateX(0.35).translate(0, 1.035, 0.13), '#a5492f'),
  ], paintMat, seat)
  const hair = instances([
    tint(new SphereGeometry(0.153, seg, seg / 2, 0, Math.PI * 2, 0, Math.PI * 0.53).rotateX(-0.72).translate(0, 1.093, -0.01), '#ffffff'),
  ], paintMat, seat)
  const arms = instances([
    tint(new CapsuleGeometry(0.05, 0.3, 3, 8).translate(0, 0.17, 0), '#ffffff'),
    tint(new SphereGeometry(0.066, 10, 8).translate(0, 0.4, 0), COLORS.skin),
  ], paintMat, seat)
  arms.instanceMatrix.setUsage(DynamicDrawUsage)
  const calm = new Color(COLORS.calm), risky = new Color(COLORS.risk), tone = new Color()
  for (let i = 0; i < 30; i++) {
    hair.setColorAt(i, tone.set(HAIR[(i * 7 + (i >> 2)) % HAIR.length]))
    // Cada cabeza gira un poco distinto para que no parezcan clonadas.
    const [x, y] = seat(i)
    M.makeRotationY(Math.sin(i * 12.9) * 0.3).setPosition(wx(x), 0, wz(y))
    heads.setMatrixAt(i, M)
    hair.setMatrixAt(i, M)
  }

  // Sombra de contacto pintada: asienta los muebles aunque no haya sombras reales.
  const blob = canvas(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 4, 32, 32, 32)
    g.addColorStop(0, 'rgba(40,14,4,.5)')
    g.addColorStop(0.55, 'rgba(40,14,4,.3)')
    g.addColorStop(1, 'rgba(40,14,4,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 64, 64)
  })
  const contact = instances([new PlaneGeometry(0.95, 1.15).rotateX(-Math.PI / 2).translate(0, 0.008, 0.12)],
    new MeshBasicMaterial({ map: blob.texture, transparent: true, depthWrite: false }), seat)
  contact.castShadow = contact.receiveShadow = false

  // ---------- Profesor ----------
  function teacherGeometry(plain?: string): BufferGeometry {
    const c = (color: string) => plain ?? color
    const face = EYE_HEIGHT - 0.03
    return merge([
      tint(new LatheGeometry(profile([[0, 0.02], [0.25, 0.02], [0.255, 0.07], [0.2, 0.55], [0.205, 1], [0.17, 1.24], [0.07, 1.36], [0, 1.37]]), seg + 4), c(COLORS.teacher)),
      tint(new SphereGeometry(0.185, seg + 4, seg).translate(0, 1.6, 0), c(COLORS.skin)),
      tint(new SphereGeometry(0.2, seg + 4, seg, 0, Math.PI * 2, 0, Math.PI * 0.54).rotateX(-0.55).translate(0, 1.62, -0.012), c('#f5f1ea')),
      ...[-1, 1].flatMap((s) => [
        tint(new TorusGeometry(0.058, 0.013, 6, 16).translate(s * 0.075, face, 0.178), c(COLORS.ink)),
        tint(new SphereGeometry(0.022, 8, 6).translate(s * 0.075, face, 0.17), c(COLORS.ink)),
        tint(new CapsuleGeometry(0.06, 0.46, 3, 8).rotateZ(s * 0.24).translate(s * 0.255, 0.96, 0.02), c('#f09a0c')),
        tint(new SphereGeometry(0.07, 10, 8).translate(s * 0.325, 0.69, 0.02), c(COLORS.skin)),
      ]),
      block(0.05, 0.014, 0.014, 0, face, 0.19, c(COLORS.ink)),
      tint(new CylinderGeometry(0.045, 0.03, 0.34, 4).translate(0, 1.13, 0.185), c('#c62f2f')),
    ])
  }
  const teacherGeo = teacherGeometry()
  // Las otras paradas son la misma figura en cartón: el mismo profesor en otro momento.
  const standGeo = teacherGeometry(COLORS.kraft)
  const teacherMat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })
  const ARC = 72
  const trackGeo = new RingGeometry(0.35, 0.48, ARC).rotateX(-Math.PI / 2)
  const coneGeo = new CircleGeometry(1.15, 24, degToRad(-60), degToRad(120)).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2)
  const trackMat = new MeshBasicMaterial({ color: COLORS.ink, transparent: true, opacity: 0.85, depthWrite: false })
  const arcMat = new MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, side: DoubleSide })
  const coneMat = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.3, depthWrite: false })

  const makePost = (stop: Stop, isMain: boolean): Post => {
    const root = new Group(), floor = new Group()
    const figure = new Mesh(isMain ? teacherGeo : standGeo, teacherMat)
    figure.castShadow = high
    const arc = new Mesh(new RingGeometry(0.375, 0.455, ARC, 1, Math.PI / 2, -Math.PI * 2).rotateX(-Math.PI / 2), arcMat)
    const cone = new Mesh(coneGeo, coneMat), track = new Mesh(trackGeo, trackMat)
    ;[cone, track, arc].forEach((m, i) => { m.position.y = 0.014 + i * 0.004; m.renderOrder = i + 1 })
    floor.add(cone, track, arc)
    root.add(figure, floor)
    scene.add(root)
    return {
      target: { x: stop.x, y: stop.y, facing: stop.facing }, x: stop.x, y: stop.y, facing: stop.facing,
      weight: stop.weight, shown: stop.weight, on: true, leaving: false, lift: 0, glow: 0, size: 1, speed: 12,
      pass: new Uint8Array(CELLS), dirty: true, root, figure, arc, floor,
    }
  }
  const main = makePost(INITIAL[0], true)
  const aisle = makePost(INITIAL[1], false)
  const extra = makePost({ ...INITIAL[0], weight: 0 }, false)
  extra.on = false
  extra.size = 0
  const posts = [main, aisle, extra]
  let active: Post = main

  // Hilos de la mirada: del ojo a cada mesa, cortados donde algo la tapa.
  const threadPos = new Float32Array(30 * 6), threadCol = new Float32Array(30 * 6)
  const threadGeo = new BufferGeometry()
  threadGeo.setAttribute('position', new BufferAttribute(threadPos, 3).setUsage(DynamicDrawUsage))
  threadGeo.setAttribute('color', new BufferAttribute(threadCol, 3).setUsage(DynamicDrawUsage))
  const threadMat = new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false })
  const threads = new LineSegments(threadGeo, threadMat)
  const beadMat = new MeshBasicMaterial({ transparent: true, opacity: 0 })
  const beads = new InstancedMesh(new SphereGeometry(0.045, 10, 8), beadMat, 30)
  threads.frustumCulled = beads.frustumCulled = false
  beads.instanceMatrix.setUsage(DynamicDrawUsage)
  scene.add(threads, beads)
  const reach = new Float32Array(30)
  const seenTone = new Color('#ffffff'), cutTone = new Color('#7d1010')

  // ---------- Estado ----------
  const values = new Float64Array(CELLS), shownHeat = new Float32Array(CELLS * 2)
  const risk = new Uint8Array(30), shownRisk = new Float32Array(30).fill(-1)
  let summary = { blindFraction: 0, atRisk: 0 }
  let soundMark = 1, soundAt = -10, now = 0
  let grabbed: Post | null = null, hover: Post | null = null
  const grab = { x: 0, y: 0 }
  let eyes = false, eyeMix = 0, optimized = false
  const look = { x: 0, y: 0, tx: 0, ty: 0 }
  let progress = -1
  let width = 900, height = 620
  let boardText = '', boardAt = -1, heatMoving = true, sent = ''

  const percent = () => (Math.round(summary.blindFraction * 1000) / 10).toFixed(1).replace('.', tr(',', '.')) + tr(' %', '%')
  function emit(force = false) {
    const next = { ciega: percent(), riesgo: `${summary.atRisk} ${tr('de', 'of')} 30` }
    const key = next.ciega + next.riesgo
    if (key === sent && !force) return
    sent = key
    env.emit(next)
  }
  function drawBoard() {
    const text = percent()
    if (text === boardText || (now - boardAt < 0.08 && boardAt >= 0)) return
    boardText = text
    boardAt = now
    const c = chalk.ctx
    c.fillStyle = '#1d5a4c'
    c.fillRect(0, 0, 1024, 240)
    c.fillStyle = 'rgba(255,255,255,.05)'
    for (let i = 0; i < 9; i++) c.fillRect(((i * 317) % 1000) - 80, (i * 53) % 230, 330, 9)
    c.fillStyle = '#f7fbef'
    c.textBaseline = 'middle'
    c.font = '700 150px "Trebuchet MS", "Segoe UI", sans-serif'
    c.fillText(text, 40, 128)
    c.font = '400 50px "Trebuchet MS", "Segoe UI", sans-serif'
    c.fillText(tr('sin ver', 'unseen'), 680, 74)
    // Barra de tiza con la misma cifra.
    c.strokeStyle = '#f7fbef'
    c.lineWidth = 5
    c.strokeRect(680, 122, 300, 50)
    c.save()
    c.beginPath()
    c.rect(683, 125, 294 * summary.blindFraction, 44)
    c.clip()
    c.lineWidth = 6
    c.strokeStyle = '#ff9c7d'
    c.beginPath()
    for (let x = 640; x < 990; x += 15) { c.moveTo(x, 172); c.lineTo(x + 46, 122) }
    c.stroke()
    c.restore()
    chalk.texture.needsUpdate = true
  }

  const passes = posts.map((p) => p.pass)
  const weights = [0, 0, 0]
  const sight: Stop = { x: 0, y: 0, facing: 0, weight: 1 }
  const from = (p: Post) => { sight.x = p.x; sight.y = p.y; sight.facing = p.facing; return sight }
  let stale = true
  function recompute() {
    let changed = stale
    for (const p of posts) {
      if (!p.on || !p.dirty) continue
      visibilityFrom(from(p), p.pass)
      p.dirty = false
      changed = true
    }
    if (!changed) return
    stale = false
    posts.forEach((p, i) => { weights[i] = p.on ? p.weight : 0 })
    summary = combine(passes, weights, values, risk)
    heatMoving = true
    emit()
    // Suena cuando se recupera una parte apreciable del aula, sin repetirse seguido.
    if (summary.blindFraction > soundMark) soundMark = summary.blindFraction
    else if (soundMark - summary.blindFraction > 0.05 && now - soundAt > 1.2) {
      if (soundMark < 1) env.sound.play('good', { pitch: 1 + (0.78 - summary.blindFraction) * 0.6 })
      soundMark = summary.blindFraction
      soundAt = now
    }
  }

  function goTo(p: Post, stop: Stop, speed: number) {
    p.target.x = stop.x
    p.target.y = stop.y
    p.target.facing = stop.facing
    p.speed = speed
  }
  function setWeights(list: Stop[]) {
    posts.forEach((p, i) => { p.weight = list[i]?.weight ?? 0 })
    stale = true
  }
  function optimize() {
    grabbed = null
    active = main
    if (optimized) {
      // Segunda pulsación: vuelve al inicio para poder comparar.
      goTo(main, INITIAL[0], 3.4)
      goTo(aisle, INITIAL[1], 3.4)
      goTo(extra, INITIAL[0], 3.4)
      extra.leaving = true
      optimized = false
      return
    }
    if (!extra.on) {
      // La parada nueva sale de donde está el profesor.
      extra.on = extra.dirty = true
      extra.x = main.x
      extra.y = main.y
      extra.facing = main.facing
    }
    extra.leaving = false
    goTo(main, OPTIMIZED[0], 3.4)
    goTo(aisle, OPTIMIZED[1], 3.4)
    goTo(extra, OPTIMIZED[2], 2.8)
    setWeights(OPTIMIZED)
    optimized = true
  }

  function movePost(p: Post, dt: number, time: number) {
    p.root.visible = p.on
    if (!p.on) return
    const t = p.target
    if (p.x !== t.x || p.y !== t.y || p.facing !== t.facing) {
      p.x = ease(p.x, t.x, p.speed, dt)
      p.y = ease(p.y, t.y, p.speed, dt)
      const turn = ((((t.facing - p.facing + 180) % 360) + 360) % 360) - 180
      p.facing = ease(p.facing, p.facing + turn, p.speed, dt)
      if (Math.hypot(t.x - p.x, t.y - p.y) < 0.004 && Math.abs(turn) < 0.2) {
        p.x = t.x
        p.y = t.y
        p.facing = t.facing
      }
      p.dirty = true
    }
    const left = Math.hypot(t.x - p.x, t.y - p.y)
    if (p.leaving && left === 0) {
      p.on = p.leaving = p.root.visible = false
      p.size = 0
      setWeights(INITIAL)
      return
    }
    const held = p === grabbed
    // Al pasar sobre mesas y alumnos la figura se levanta, como una pieza en la mano.
    const under = left === 0 ? 0 : heightUnder(p.x, p.y, 0.3)
    const idle = !still && !eyes && p === main && !held ? 0.035 + Math.sin(time * 1.4) * 0.012 : 0
    p.lift = ease(p.lift, Math.min(under, 1.3) + (held ? 0.16 : idle), 13, dt)
    p.glow = ease(p.glow, held ? 1 : p === hover ? 0.7 : 0, 12, dt)
    p.size = ease(p.size, p.leaving && left < 0.3 ? 0.01 : 1, 7, dt)
    p.shown = ease(p.shown, p.weight, 6, dt)
    p.root.position.set(wx(p.x), 0, wz(p.y))
    p.root.rotation.y = degToRad(p.facing + 90)
    p.figure.position.y = p.lift
    p.figure.scale.setScalar(Math.max(p.size, 0.01) * (1 + p.glow * 0.05))
    const pulse = p === main && !still && !held ? 1 + Math.sin(time * 1.4) * 0.015 : 1
    const ring = Math.max(p.size, 0.01) * pulse * (1 + p.glow * 0.14)
    p.floor.scale.set(ring, 1, ring)
    p.arc.geometry.setDrawRange(0, Math.round(clamp(p.shown, 0, 1) * ARC) * 6)
    // Con sus ojos: la propia figura no debe taparle la vista.
    p.figure.visible = p.floor.visible = !(p === active && eyeMix > 0.55)
  }

  function updateThreads(dt: number) {
    threadMat.opacity = ease(threadMat.opacity, eyes ? 0 : grabbed ? 0.95 : hover ? 0.6 : 0.32, 8, dt)
    beadMat.opacity = ease(beadMat.opacity, eyes ? 0 : grabbed ? 1 : 0.75, 8, dt)
    threads.visible = beads.visible = threadMat.opacity > 0.01
    if (!threads.visible) return
    sightToDesks(from(active), reach)
    const eyeY = EYE_HEIGHT + active.lift, ex = wx(active.x), ez = wz(active.y)
    for (let i = 0; i < 30; i++) {
      const d = desks[i], k = i * 6, t = Math.max(reach[i], 0)
      threadPos[k] = ex
      threadPos[k + 1] = eyeY
      threadPos[k + 2] = ez
      P.set(lerp(ex, wx((d.x0 + d.x1) / 2), t), lerp(eyeY, TARGET_HEIGHT, t), lerp(ez, wz((d.y0 + d.y1) / 2), t))
      P.toArray(threadPos, k + 3)
      const c = reach[i] >= 1 ? seenTone : cutTone
      c.toArray(threadCol, k)
      c.toArray(threadCol, k + 3)
      beads.setMatrixAt(i, M.compose(P, Q.identity(), S.setScalar(reach[i] < 0 ? 0 : 1)))
      beads.setColorAt(i, c)
    }
    threadGeo.attributes.position.needsUpdate = true
    threadGeo.attributes.color.needsUpdate = true
    beads.instanceMatrix.needsUpdate = true
    beads.instanceColor!.needsUpdate = true
  }

  function updateHeat(dt: number) {
    if (!heatMoving) return
    heatMoving = false
    const k = still ? 1 : 1 - Math.exp(-13 * dt)
    for (let i = 0; i < CELLS; i++) {
      const a = i * 2
      const dv = values[i] * 255 - shownHeat[a], db = (values[i] < 0.5 ? 255 : 0) - shownHeat[a + 1]
      if (Math.abs(dv) + Math.abs(db) > 1) heatMoving = true
      shownHeat[a] += dv * k
      shownHeat[a + 1] += db * k
      heatData[a] = shownHeat[a] + 0.5
      heatData[a + 1] = shownHeat[a + 1] + 0.5
    }
    heat.needsUpdate = true
  }

  function updateStudents(dt: number) {
    let moved = false
    for (let i = 0; i < 30; i++) {
      const before = shownRisk[i]
      if (before === risk[i]) continue
      let r = before < 0 ? risk[i] : ease(before, risk[i], 7 + (i % 5), dt)
      if (Math.abs(r - risk[i]) < 0.004) r = risk[i]
      shownRisk[i] = r
      moved = true
      bodies.setColorAt(i, tone.copy(calm).lerp(risky, r))
      arms.setColorAt(i, tone)
      // Brazo: de apoyado en la mesa a levantado.
      Q.setFromEuler(E.set(lerp(1.95, 0.12, r), 0, lerp(0, -0.16, r)))
      arms.setMatrixAt(i, M.compose(P.set(wx(students[i].x) + 0.185, 0.85, wz(students[i].y) + 0.02), Q, S.setScalar(1)))
    }
    if (!moved) return
    arms.instanceMatrix.needsUpdate = true
    bodies.instanceColor!.needsUpdate = true
    arms.instanceColor!.needsUpdate = true
  }

  // ---------- Cámara ----------
  const FOV = 28
  const corners = [
    [-0.5, -0.3, -0.45], [8.5, -0.3, -0.45], [-0.5, -0.3, 6.5], [8.5, -0.3, 6.5],
    [-0.12, 2.45, -0.12], [8.12, 2.45, -0.12], [8.12, 2.45, 6], [0, 1.6, 5.8],
  ].map(([x, h, y]) => new Vector3(wx(x), h, wz(y)))
  const right = new Vector3(), up = new Vector3(), fwd = new Vector3(), overview = new Vector3(), eyePos = new Vector3()

  /** Coloca la cámara lo más cerca posible sin cortar ninguna esquina del aula. */
  function fitOverview(azimuth: number, elevation: number) {
    fwd.set(-Math.sin(azimuth) * Math.cos(elevation), -Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation))
    right.set(-Math.cos(azimuth), 0, -Math.sin(azimuth))
    up.crossVectors(right, fwd)
    const ty = Math.tan(degToRad(FOV / 2)) * 0.95, tx = ty * (width / height)
    let a = -Infinity, b = -Infinity, c = -Infinity, d = -Infinity
    for (const p of corners) {
      const x = p.dot(right), y = p.dot(up), z = p.dot(fwd)
      a = Math.max(a, x - z * tx)
      b = Math.max(b, -x - z * tx)
      c = Math.max(c, y - z * ty)
      d = Math.max(d, -y - z * ty)
    }
    const z = Math.min(-(a + b) / (2 * tx), -(c + d) / (2 * ty))
    overview.set(0, 0, 0).addScaledVector(right, (a - b) / 2).addScaledVector(up, (c - d) / 2).addScaledVector(fwd, z)
  }

  function updateCamera(target: number, view: { x: number; y: number }, dt: number) {
    progress = progress < 0 ? target : ease(progress, target, 7, dt)
    eyeMix = ease(eyeMix, eyes ? 1 : 0, 3.6, dt)
    if (Math.abs(eyeMix - (eyes ? 1 : 0)) < 0.001) eyeMix = eyes ? 1 : 0
    const p = smoothstep(progress, 0, 1), m = smoothstep(eyeMix, 0, 1)
    const sway = still ? 0 : 1
    const azimuth = degToRad(lerp(0, -27, p)) + view.x * 0.07 * sway
    const elevation = degToRad(lerp(74, 37, p)) + view.y * 0.045 * sway
    fitOverview(azimuth, elevation)

    look.x = ease(look.x, look.tx, 6, dt)
    look.y = ease(look.y, look.ty, 6, dt)
    eyePos.set(wx(active.x), EYE_HEIGHT + active.lift, wz(active.y))
    camera.position.lerpVectors(overview, eyePos, m)
    camera.position.y += Math.sin(m * Math.PI) * 1.2
    const yaw0 = Math.PI - azimuth
    const yaw1 = degToRad(active.facing - 90) - look.x * 0.95
    const turn = Math.atan2(Math.sin(yaw1 - yaw0), Math.cos(yaw1 - yaw0))
    camera.rotation.set(lerp(-elevation, -0.33 + look.y * 0.4, m), yaw0 + turn * m, 0)
    const fov = lerp(FOV, width > height * 1.1 ? 58 : 70, m)
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
  }

  // ---------- Puntero ----------
  const ray = new Raycaster(), ndc = new Vector2(), hit = new Vector3(), foot = new Vector3(), head = new Vector3()
  const chest = new Plane(new Vector3(0, 1, 0), -0.8)
  function pick(): Post | null {
    let best: Post | null = null, bestD = 1
    for (const p of posts) {
      if (!p.on || p.leaving) continue
      foot.set(wx(p.x), 0, wz(p.y))
      head.copy(foot).setY(1.8 + p.lift)
      // Al menos 24 px de radio para que se pueda agarrar con el dedo.
      const pxPerMeter = height / (2 * camera.position.distanceTo(foot) * Math.tan(degToRad(camera.fov / 2)))
      const d = Math.sqrt(ray.ray.distanceSqToSegment(foot, head)) / Math.max(0.38, 24 / pxPerMeter)
      if (d < bestD) { best = p; bestD = d }
    }
    return best
  }
  const others: Post[] = []
  function drag() {
    if (!grabbed || !ray.ray.intersectPlane(chest, hit)) return
    const t = grabbed.target
    nearestFree(hit.x + ROOM.width / 2 - grab.x, ROOM.depth / 2 - hit.z - grab.y, others, t)
    // Mira a los alumnos, como hace el optimizador; encima de su centro conserva la dirección.
    if (Math.hypot(STUDENTS_CENTER.x - t.x, STUDENTS_CENTER.y - t.y) > 0.45) {
      t.facing = facingTo(t.x, t.y, STUDENTS_CENTER.x, STUDENTS_CENTER.y)
    }
  }

  return {
    scene,
    camera,
    resize(w, h) {
      width = Math.max(w, 1)
      height = Math.max(h, 1)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
    },
    update({ time, dt, progress: p, view }) {
      now = time
      for (const post of posts) movePost(post, dt, time)
      recompute()
      updateHeat(dt)
      updateStudents(dt)
      updateCamera(p, view, dt)
      updateThreads(dt)
      drawBoard()
    },
    pointer({ type, x, y }) {
      if (type === 'leave') {
        hover = null
        if (!grabbed) look.tx = look.ty = 0
        return false
      }
      if (type === 'up') {
        if (grabbed) env.sound.play('tick', { pitch: 0.8 })
        grabbed = null
        return false
      }
      if (eyes) {
        look.tx = clamp(x, -1, 1)
        look.ty = clamp(y, -1, 1)
        return type === 'down'
      }
      ray.setFromCamera(ndc.set(x, y), camera)
      if (type === 'move') {
        if (grabbed) drag()
        else hover = pick()
        return grabbed !== null || hover !== null
      }
      const p = pick()
      if (!p || !ray.ray.intersectPlane(chest, hit)) return false
      grabbed = active = p
      optimized = false
      p.speed = 13
      others.length = 0
      for (const o of posts) if (o !== p && o.on) others.push(o)
      grab.x = hit.x + ROOM.width / 2 - p.x
      grab.y = ROOM.depth / 2 - hit.z - p.y
      env.sound.play('tick', { pitch: 1.2 })
      return true
    },
    action(id) {
      if (id === 'optimizar') optimize()
      if (id === 'ojos') {
        eyes = !eyes
        grabbed = hover = null
        look.tx = look.ty = 0
        env.sound.play(eyes ? 'open' : 'close')
      }
    },
    enter() { emit(true) },
    leave() {
      grabbed = hover = null
      eyes = false
    },
    dispose() {
      const trash = new Set<{ dispose(): void }>([heat, mat.texture, flute.texture, chalk.texture, blob.texture])
      scene.traverse((o: Object3D) => {
        const m = o as Mesh
        if (m.geometry) trash.add(m.geometry)
        if (m.material) trash.add(m.material as Material)
        if (o instanceof InstancedMesh) trash.add(o)
      })
      sun.shadow.dispose()
      trash.forEach((d) => d.dispose())
    },
  }
}
