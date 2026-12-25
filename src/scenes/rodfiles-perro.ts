// El schnauzer de papel de mi fastfetch, armado con cascos convexos de pocas caras y apoyado en la ventana.
import { BufferAttribute, Color, type BufferGeometry, IcosahedronGeometry, Matrix4, Vector3 } from 'three'
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type P = [x: number, y: number, z: number]
const PELO = '#767b85', PELO_CLARO = '#8b9099', PELO_OSCURO = '#5d626d', BLANCO = '#f4f5f7'

/** Medidas del relieve ya centrado: sirven para calzarlo en la ventana. */
export const PERRO = { ancho: 1, alto: 1 }

export function crearPerro(): BufferGeometry {
  const partes: BufferGeometry[] = []
  let semilla = 7
  const azar = () => { semilla = (semilla * 16807) % 2147483647; return semilla / 2147483647 }
  const pintar = (g: BufferGeometry, color: string, varia: number) => {
    const n = g.getAttribute('position').count, c = new Float32Array(n * 3), t = new Color(color)
    for (let i = 0; i < n; i += 3) {
      const k = 1 + (azar() - 0.5) * varia // cada cara, un tono apenas distinto
      for (let j = 0; j < 3; j++) c.set([t.r * k, t.g * k, t.b * k], (i + j) * 3)
    }
    g.setAttribute('color', new BufferAttribute(c, 3))
    g.deleteAttribute('normal'); g.deleteAttribute('uv')
    partes.push(g)
  }
  const casco = (puntos: P[], color: string, varia = 0.16) => pintar(new ConvexGeometry(puntos.map((p) => new Vector3(...p))), color, varia)
  /** x hacia el hocico, y arriba, z hacia un lado. */
  const doble = (puntos: P[]): P[] => puntos.flatMap(([x, y, z]) => (z ? [[x, y, z], [x, y, -z]] as P[] : [[x, y, z]] as P[]))

  casco(doble([[-0.2, 2.12, 0], [-0.75, 1.85, 0.42], [0.55, 1.82, 0.46], [-1.1, 1.2, 0.6], [0.75, 0.95, 0.6], [-0.95, 0.1, 0.72], [0.55, -0.1, 0.7]]), PELO)
  casco(doble([[-0.6, 1.45, 0.52], [-1.25, 1.15, 0.5], [-2.1, 0.75, 0.75], [-2.7, 0.1, 0.8], [-2.75, -1.15, 0.85], [-1.9, -1.75, 0.6], [-1.0, -1.35, 0.62], [0.1, -0.5, 0.66], [-1.5, -0.35, 1.02]]), PELO_OSCURO)
  // hocico ancho y barba cuadrada
  casco(doble([[0.7, 1.05, 0.36], [2.1, 0.78, 0.26], [2.42, 0.42, 0.24], [1.5, 0.66, 0.6], [0.6, 0.5, 0.8], [2.34, -0.3, 0.42], [0.7, -0.6, 0.74]]), PELO_CLARO)
  casco(doble([[2.36, 0.0, 0.3], [2.5, -0.75, 0.36], [2.3, -1.5, 0.36], [1.6, -1.98, 0.3], [0.9, -1.75, 0.4], [0.8, -0.1, 0.6], [1.6, -0.5, 0.7]]), PELO_OSCURO)
  for (const s of [1, -1]) {
    // mechones de la barba, montados uno sobre otro y de largo desparejo
    casco([[2.3, 0.3, 0.3 * s], [1.85, 0.62, 0.56 * s], [1.6, 0.1, 0.84 * s], [2.4, -0.55, 0.5 * s], [2.2, -1.35, 0.6 * s], [1.72, -0.9, 0.86 * s], [1.5, -0.2, 0.4 * s]], PELO)
    casco([[1.85, 0.66, 0.54 * s], [1.05, 0.62, 0.8 * s], [1.1, -0.3, 1.0 * s], [1.72, -0.35, 0.92 * s], [1.5, -1.62, 0.8 * s], [1.06, -1.15, 0.94 * s], [1.2, -0.2, 0.4 * s]], PELO_CLARO)
    casco([[1.08, 0.6, 0.78 * s], [0.45, 0.6, 0.82 * s], [0.5, -0.4, 1.02 * s], [1.05, -0.45, 0.98 * s], [0.72, -1.3, 0.88 * s], [0.4, -0.95, 0.9 * s], [0.6, -0.3, 0.3 * s]], PELO)
    casco([[0.5, 0.62, 0.8 * s], [-0.1, 0.45, 0.8 * s], [0.1, -0.4, 0.98 * s], [0.45, -0.5, 0.94 * s], [0.12, -0.98, 0.84 * s], [0.2, -0.3, 0.3 * s]], PELO_OSCURO)
    // cejas: la visera que le da el gesto
    casco([[0.25, 2.0, 0.12 * s], [1.25, 1.95, 0.32 * s], [1.72, 1.42, 0.16 * s], [1.6, 1.32, 0.72 * s], [0.3, 1.72, 0.74 * s], [0.1, 1.22, 0.8 * s], [0.7, 1.2, 0.12 * s]], PELO_CLARO)
    // orejas
    casco([[0.12, 1.95, 0.16 * s], [-0.95, 1.7, 0.26 * s], [-0.85, 1.25, 0.74 * s], [0.02, 1.6, 0.76 * s], [-0.2, 2.45, 0.74 * s], [-0.85, 2.5, 0.88 * s], [-0.78, 3.55, 0.62 * s]], PELO, 0.24)
    pintar(new IcosahedronGeometry(0.17, 0).applyMatrix4(new Matrix4().makeScale(0.8, 1.25, 0.8).setPosition(1.0, 1.04, 0.47 * s)), BLANCO, 0.1)
  }
  pintar(new IcosahedronGeometry(0.36, 0).applyMatrix4(new Matrix4().makeRotationZ(0.4).setPosition(2.52, 0.56, 0)), BLANCO, 0.1)

  const g = mergeGeometries(partes)
  partes.forEach((p) => p.dispose())
  // mirando a la izquierda y un poco hacia quien lo ve
  g.applyMatrix4(new Matrix4().makeRotationX(0.06).multiply(new Matrix4().makeRotationY(Math.PI + 0.66)))
  g.computeBoundingBox()
  const b = g.boundingBox!, alto = b.max.y - b.min.y
  g.translate(-(b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, 0.55)
  g.scale(1 / alto, 1 / alto, 0.8 / alto)
  PERRO.ancho = (b.max.x - b.min.x) / alto
  // lo que quedaría detrás de la ventana se aplasta contra ella
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.max(p.getZ(i), -0.004))
  g.computeVertexNormals(); g.computeBoundingSphere()
  return g
}
