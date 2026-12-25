// "Los avisos": cada notificación llega cerrada a una puerta. Las de pago llevan el sello del sol, pasan y se anotan;
// las demás caen al cesto sin abrirse. El scroll recorre un día de ventas y los botones agregan avisos propios.
import { Color, DirectionalLight, HemisphereLight, MathUtils, Matrix4, Object3D, PerspectiveCamera, Quaternion, Raycaster, Scene, Vector2, Vector3 } from 'three'
import type { SceneFactory } from './types'
import { BASE, CEL, CESTO, FONDO, MONEDA_X, PAPEL, PARADA, RADIO_SOL, crearEstudio, crearPiezas } from './solcito-piezas'

type Tipo = 'pago' | 'otra' | 'gasto'
interface Aviso {
  tipo: Tipo
  centimos: number
  /** Momento del scroll en que ocurre, o -1 si lo pidió el visitante. */
  en: number
  /** Segundos dentro de su propia secuencia. */
  t: number
  /** Orden de llegada; decide filas y lugar en el cesto. */
  orden: number
  hecho: boolean
  /** Puesto animado: fila de la pantalla o lugar en el cesto. */
  puesto: number
  tono: number
}

const DURA: Record<Tipo, number> = { pago: 2.25, otra: 1.55, gasto: 0.85 }
/** Instante en que el aviso ya cuenta en las cifras. */
const CUENTA: Record<Tipo, number> = { pago: 2.12, otra: 1.5, gasto: 0.2 }
const EN_FILA = 1.42 // el papelito sale rumbo a la pantalla
const RIEL_LIBRE = 1.25 // desde aquí puede entrar el siguiente aviso
const FILAS = 3

/** Un día de ventas. Lo que tiene en = 0 ya pasó cuando se abre la escena. */
const DIA: [Tipo, number, number][] = [
  ['otra', 0, 0], ['pago', 3850, 0],
  ['pago', 1200, 0.1], ['otra', 0, 0.2], ['pago', 2550, 0.3], ['gasto', 1500, 0.42], ['pago', 1890, 0.53], ['otra', 0, 0.63], ['pago', 4500, 0.73], ['pago', 2800, 0.86],
]
const PAGOS = [2550, 800, 1490, 3200, 650, 4000], GASTOS = [1200, 550, 900, 2000]

const soles = (c: number) => `S/ ${Math.floor(c / 100).toLocaleString('en-US')}.${String(c % 100).padStart(2, '0')}`
const tramo = (a: number, b: number, t: number) => MathUtils.clamp((t - a) / (b - a), 0, 1)
const suave = (a: number, b: number, t: number) => { const k = tramo(a, b, t); return k * k * (3 - 2 * k) }
const frena = (a: number, b: number, t: number) => 1 - (1 - tramo(a, b, t)) ** 3

export const createSolcitoScene: SceneFactory = (env) => {
  const alto = env.quality === 'high', quieto = env.reducedMotion
  const scene = new Scene()
  const fondo = new Color(FONDO), manana = new Color(FONDO), tarde = new Color('#ead897')
  scene.background = fondo
  const estudio = crearEstudio()
  scene.environment = estudio
  scene.environmentIntensity = 0.55
  const camera = new PerspectiveCamera(26, 1, 0.5, 80)

  const luz = new DirectionalLight('#fff8ea', 2.5), luzManana = new Color('#fffaf0'), luzTarde = new Color('#ffe8bd')
  luz.position.set(-5.5, 9, 6.5)
  if (alto) {
    luz.castShadow = true
    luz.shadow.mapSize.set(1024, 1024)
    Object.assign(luz.shadow.camera, { left: -5, right: 5, top: 5.5, bottom: -4.5, near: 1, far: 24 })
    luz.shadow.bias = -0.0005; luz.shadow.normalBias = 0.025; luz.shadow.radius = 4
  }
  scene.add(luz, luz.target, new HemisphereLight('#ffffff', '#a9c2a2', 0.85))
  luz.target.position.set(0.6, 1.2, 0)

  const p = crearPiezas(alto)
  scene.add(p.raiz)

  // ---------------------------------------------------------------- avisos y cuentas
  let orden = 0
  const nuevo = (tipo: Tipo, centimos: number, en: number): Aviso => ({ tipo, centimos, en, t: 0, orden: 0, hecho: false, puesto: 0, tono: 0 })
  const avisos: Aviso[] = DIA.map((d) => nuevo(...d))
  // apps imaginarias: tonos apagados, para que solo el sello del sol destaque
  const TONOS = ['#5f86a6', '#c97f63', '#7f8d95', '#4f9a8f'].map((c) => new Color(c))
  const PAPEL_OTRO = new Color('#c8d3d6'), SOLAPA_OTRO = new Color('#b7c5c9'), PAPEL_PAGO = new Color('#f3e6c4'), SOLAPA_PAGO = new Color('#e6d6ab')
  let otras = 0
  for (const a of avisos) if (a.tipo === 'otra') a.tono = otras++ % TONOS.length

  // lo que ya no cabe en memoria queda sumado aquí
  const previo = { entro: 0, salio: 0, descartadas: 0 }
  let saldo = 0, nivel = 0
  const contar = () => {
    let { entro, salio, descartadas } = previo
    for (const a of avisos) if (a.hecho) { if (a.tipo === 'pago') entro += a.centimos; else if (a.tipo === 'gasto') salio += a.centimos; else descartadas++ }
    saldo = entro - salio
    p.escribirCielo(soles(entro), soles(salio))
    env.emit({ entro: soles(entro), salio: soles(salio), descartadas: String(descartadas) })
  }
  /** El sol sube con el saldo; cerca del tope cada pago lo mueve menos. */
  const metaSol = () => 1 - Math.exp(-Math.max(0, saldo) / 7600)

  const quiere = (a: Aviso, progress: number) => a.en < 0 || a.en === 0 || progress >= a.en
  const enRiel = (a: Aviso) => a.tipo !== 'gasto' && a.t > 0 && a.t < RIEL_LIBRE
  const sonar = (a: Aviso) => {
    if (a.tipo === 'pago') env.sound.play('good', { gain: 0.55, pan: 0.25 })
    else if (a.tipo === 'otra') env.sound.play('thud', { gain: 0.35, pitch: 1.3, pan: -0.35 })
    else env.sound.play('tick', { gain: 0.6, pitch: 0.8, pan: 0.25 })
  }
  let primera = true, vivo = 0
  /** Avanza o rebobina cada aviso. Devuelve true si algo se movió. */
  const avanzar = (dt: number, progress: number) => {
    const salto = primera || quieto
    let movio = false, cambio = primera, espera = 0
    for (const a of avisos) if (quiere(a, progress) ? a.t === 0 : a.t > 0) espera++
    const paso = dt * (1 + Math.min(1.6, Math.max(0, espera - 1) * 0.5))
    const mover = (a: Aviso, sube: boolean) => {
      const fin = DURA[a.tipo], antes = a.t
      if (sube ? a.t >= fin : a.t <= 0) return
      if (salto) a.t = sube ? fin : 0
      else {
        const t = sube ? Math.min(fin, a.t + paso) : Math.max(0, a.t - paso * 2.4)
        const entra = sube ? a.t === 0 : a.t >= RIEL_LIBRE && t < RIEL_LIBRE
        // un aviso a la vez en el riel
        if (a.tipo !== 'gasto' && entra && avisos.some((o) => o !== a && enRiel(o))) return
        a.t = t
      }
      if (antes === 0) { a.orden = ++orden; a.puesto = a.tipo === 'otra' ? -1 : 0 }
      movio = true
      const hecho = a.t >= CUENTA[a.tipo]
      if (hecho !== a.hecho) { a.hecho = hecho; cambio = true; if (hecho && !primera) sonar(a) }
      if (a.tipo === 'pago' && sube && !salto && antes < 0.72 && a.t >= 0.72) env.sound.play('tick', { gain: 0.25, pan: -0.1 })
    }
    for (const a of avisos) if (quiere(a, progress)) mover(a, true)
    for (let i = avisos.length - 1; i >= 0; i--) if (!quiere(avisos[i]!, progress)) mover(avisos[i]!, false)
    if (cambio) contar()
    return movio || cambio
  }

  // ---------------------------------------------------------------- poses
  const M = new Matrix4(), N = new Matrix4(), S = new Vector3(), V = new Vector3(), W = new Vector3(), Q = new Quaternion(), R = new Quaternion(), UNO = new Vector3(1, 1, 1)
  const EJE_X = new Vector3(1, 0, 0), EJE_Z = new Vector3(0, 0, 1), RECTO = new Quaternion()
  const qCel = p.cel.getWorldQuaternion(new Quaternion())
  const ALTO_SOBRE = 0.52, APERTURA = 1.2
  const LLEGA = [new Vector3(-6.4, 3.9, -1.2), new Vector3(-3.1, ALTO_SOBRE, 0), new Vector3(PARADA, ALTO_SOBRE, 0)] as const
  let sobres = 0, soles_ = 0, otros = 0, sueltas = 0

  const poner = (a: Aviso, pos: Vector3, giro: Quaternion, escala: number, abre: number) => {
    if (sobres >= p.CUPO || escala < 0.002) return
    const pago = a.tipo === 'pago', i = sobres++
    M.compose(pos, giro, S.setScalar(escala))
    p.cuerpo.setMatrixAt(i, M); p.cuerpo.setColorAt(i, pago ? PAPEL_PAGO : PAPEL_OTRO)
    // la solapa gira sobre el borde de arriba, primero hacia el frente y después hacia atrás
    N.compose(V.set(0, 0.485, 0.037), R.setFromAxisAngle(EJE_X, -abre * Math.PI * 1.12), UNO)
    M.multiply(N)
    p.solapa.setMatrixAt(i, M); p.solapa.setColorAt(i, pago ? SOLAPA_PAGO : SOLAPA_OTRO)
    N.makeTranslation(0, -0.42, 0.034)
    M.multiply(N)
    if (pago) p.selloSol.setMatrixAt(soles_++, M)
    else { p.selloOtro.setMatrixAt(otros, M); p.selloOtro.setColorAt(otros++, TONOS[a.tono]!) }
  }
  const llegar = (t: number, pos: Vector3, giro: Quaternion) => {
    const k = frena(0, 0.6, t), j = 1 - k
    pos.set(0, 0, 0).addScaledVector(LLEGA[0], j * j).addScaledVector(LLEGA[1], 2 * j * k).addScaledVector(LLEGA[2], k * k)
    giro.setFromAxisAngle(EJE_Z, -0.3 * j)
    return tramo(0, 0.12, t)
  }
  /** Punto de la fila en la pantalla, en coordenadas del mundo. */
  const enFila = (fila: number, x: number, z: number, sale: Vector3) => p.cel.localToWorld(sale.set(x, PAPEL.y0 - fila * PAPEL.paso, z))
  const horizonte = (sale: Vector3) => p.cel.localToWorld(sale.set(0, CEL.horizonte - 0.24, -0.15))

  const pos = new Vector3(), giro = new Quaternion(), desde = new Vector3(), hasta = new Vector3()
  const filas: Aviso[] = [], pila: Aviso[] = []
  const ponerMoneda = (en: Vector3, q: Quaternion, escala: number) => {
    if (sueltas < 6 && escala > 0.01) p.monedas.setMatrixAt(sueltas++, M.compose(en, q, S.setScalar(escala)))
  }
  const porOrden = (a: Aviso, b: Aviso) => a.orden - b.orden

  const posar = (dt: number) => {
    sobres = soles_ = otros = sueltas = 0
    filas.length = pila.length = 0
    for (const a of avisos) {
      if (a.tipo === 'otra' ? a.t >= 1.2 : a.t > (a.tipo === 'pago' ? EN_FILA : 0)) (a.tipo === 'otra' ? pila : filas).push(a)
    }
    filas.sort(porOrden).reverse(); pila.sort(porOrden)
    const mueve = (a: Aviso, meta: number) => { a.puesto = quieto || primera ? meta : MathUtils.damp(a.puesto, meta, 11, dt) }
    filas.forEach(mueve)
    pila.forEach((a, i) => { const meta = i - Math.max(0, pila.length - CESTO.cupo); if (a.puesto < 0 && a.t < DURA.otra) a.puesto = meta; else mueve(a, meta) })

    let abre = 0
    for (const a of avisos) {
      if (a.tipo === 'gasto' || a.t <= 0) continue
      let escala = llegar(a.t, pos, giro), solapa = 0
      if (a.tipo === 'pago') {
        abre = Math.max(abre, suave(0.66, 0.8, a.t) * (1 - suave(1.2, 1.4, a.t)))
        pos.x = MathUtils.lerp(pos.x, APERTURA, suave(0.78, 1.2, a.t))
        solapa = suave(1.12, 1.4, a.t)
        // vacío, el sobre se guarda en la base
        const baja = suave(1.6, 1.95, a.t)
        pos.y -= baja * 1.15; escala *= baja >= 1 ? 0 : 1
      } else {
        // se queda cerrado: resbala por el desvío y cae al cesto
        pos.z = suave(0.86, 1.22, a.t) * (BASE.z1 - 0.12)
        const cae = tramo(1.2, CUENTA.otra, a.t), lugar = Math.max(0, a.puesto), torcido = ((a.orden * 7) % 5 - 2) * 0.028
        hasta.set(CESTO.x + torcido * 2.2, -BASE.alto + 0.56, CESTO.z - 0.42 + lugar * 0.205)
        pos.set(MathUtils.lerp(pos.x, hasta.x, cae), MathUtils.lerp(pos.y, hasta.y, cae * cae), MathUtils.lerp(pos.z, hasta.z, cae))
        giro.multiply(Q.setFromAxisAngle(EJE_X, -0.2 * cae)).multiply(Q.setFromAxisAngle(EJE_Z, torcido * cae))
        escala *= a.t >= 1.2 && a.puesto < 0 ? Math.max(0, 1 + a.puesto * 1.02) : 1
      }
      poner(a, pos, giro, escala, solapa)
    }

    // papelitos y monedas
    p.papeles.forEach(({ malla, escribir }, i) => {
      const a = filas[i]
      malla.visible = false
      if (!a) return
      const cabe = 1 - suave(FILAS - 0.85, FILAS - 0.35, a.puesto)
      if (cabe <= 0) return
      malla.visible = true
      escribir((a.tipo === 'pago' ? '+' : '−') + soles(a.centimos), a.tipo === 'pago')
      enFila(a.puesto, 0, 0.015, hasta)
      if (a.tipo === 'gasto') {
        const k = suave(0.05, 0.4, a.t)
        malla.position.copy(hasta); malla.quaternion.copy(qCel); malla.scale.set(MathUtils.lerp(0.9, 1, k), Math.max(0.001, k * cabe), 1)
        // la moneda sale del horizonte y se posa en la fila
        const v = suave(0.12, 0.7, a.t)
        if (v > 0 && v < 1) { horizonte(desde); enFila(a.puesto, MONEDA_X, 0.09, hasta); pos.lerpVectors(desde, hasta, v); empujar(pos, Math.sin(v * Math.PI) * 0.4); ponerMoneda(pos, qCel, 1 - suave(0.82, 1, v)) }
        return
      }
      const sale = suave(EN_FILA, 1.56, a.t), vuela = suave(1.52, 1.86, a.t), k = MathUtils.lerp(0.58, 1, vuela)
      desde.set(APERTURA, ALTO_SOBRE + 0.12 + sale * 0.62, 0)
      malla.position.lerpVectors(desde, hasta, vuela); empujar(malla.position, Math.sin(vuela * Math.PI) * 0.35)
      malla.quaternion.slerpQuaternions(RECTO, qCel, vuela); malla.scale.set(k, k * cabe, k)
      if (a.t < 2.2) {
        // la moneda viaja sobre el papelito y salta a la ranura del horizonte
        const v = suave(1.84, 2.18, a.t)
        W.set(MONEDA_X * k, 0, 0.06).applyQuaternion(malla.quaternion).add(malla.position)
        horizonte(hasta)
        pos.lerpVectors(W, hasta, v); empujar(pos, Math.sin(v * Math.PI) * 0.32); pos.y += Math.sin(v * Math.PI) * 0.35
        ponerMoneda(pos, malla.quaternion, MathUtils.lerp(0.75, 1, vuela))
      }
    })

    p.hoja.position.y = -abre * 1.2
    p.llave.material.emissiveIntensity = 0.12 + abre * 0.75
    p.cuerpo.count = p.solapa.count = sobres; p.selloSol.count = soles_; p.selloOtro.count = otros; p.monedas.count = sueltas
    for (const m of [p.cuerpo, p.solapa, p.selloSol, p.selloOtro, p.monedas]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true }
  }
  /** Separa un punto de la pantalla, hacia quien mira. */
  const FRENTE = new Vector3(0, 0, 1).applyQuaternion(qCel)
  const empujar = (v: Vector3, cuanto: number) => v.addScaledVector(FRENTE, cuanto)

  // ---------------------------------------------------------------- cámara: distancia justa para que todo entre
  const LIMITES: Vector3[] = []
  for (const x of [BASE.x0, BASE.x1]) for (const z of [BASE.z0, BASE.z1]) LIMITES.push(new Vector3(x * 0.98, 0, z * 0.98), new Vector3(x * 0.96, -BASE.alto, z * 0.96))
  for (const x of [-1, 1]) for (const y of [0, CEL.alto]) LIMITES.push(p.cel.localToWorld(new Vector3((x * CEL.ancho) / 2, y, 0)))
  for (const x of [-0.5, 0.5]) LIMITES.push(new Vector3(CESTO.x + x * CESTO.ancho, -BASE.alto, CESTO.z + CESTO.fondo / 2))
  const VISTAS = 3, vistas = Array.from({ length: VISTAS }, () => ({ d: 20, x: 0, y: 0 }))
  const der = new Vector3(), arr = new Vector3(), atras = new Vector3()
  const mirar = (q: number, dx = 0, dy = 0) => {
    const az = MathUtils.degToRad(MathUtils.lerp(-37, -27, q)) + dx, el = MathUtils.degToRad(MathUtils.lerp(23, 17, q)) + dy
    atras.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
    der.set(Math.cos(az), 0, -Math.sin(az)); arr.crossVectors(atras, der)
  }
  const encuadrar = () => {
    const ty = Math.tan(MathUtils.degToRad(camera.fov / 2)) * 0.93, tx = ty * camera.aspect
    vistas.forEach((v, i) => {
      mirar(i / (VISTAS - 1)); v.x = v.y = 0
      for (let k = 0; k < 6; k++) {
        v.d = 0
        for (const q of LIMITES) { const z = q.dot(atras); v.d = Math.max(v.d, z + Math.abs(q.dot(der) - v.x) / tx, z + Math.abs(q.dot(arr) - v.y) / ty) }
        let x0 = 9, x1 = -9, y0 = 9, y1 = -9
        for (const q of LIMITES) { const w = v.d - q.dot(atras), a = (q.dot(der) - v.x) / w, b = (q.dot(arr) - v.y) / w; x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b) }
        v.x += ((x0 + x1) / 2) * v.d; v.y += ((y0 + y1) / 2) * v.d
      }
    })
  }

  // ---------------------------------------------------------------- acciones
  let nPago = 0, nGasto = 0
  const pedir = (tipo: Tipo) => {
    // si alguien aprieta sin parar, la cola se queda en seis
    if (avisos.filter((a) => a.en < 0 && a.t === 0).length >= 6) return
    const a = nuevo(tipo, tipo === 'pago' ? PAGOS[nPago++ % PAGOS.length]! : tipo === 'gasto' ? GASTOS[nGasto++ % GASTOS.length]! : 0, -1)
    if (tipo === 'otra') a.tono = otras++ % TONOS.length
    avisos.push(a)
    const propios = avisos.filter((x) => x.en < 0 && x.t >= DURA[x.tipo])
    if (propios.length > 40) {
      const v = propios[0]!
      if (v.tipo === 'pago') previo.entro += v.centimos; else if (v.tipo === 'gasto') previo.salio += v.centimos; else previo.descartadas++
      avisos.splice(avisos.indexOf(v), 1)
    }
  }

  const rayo = new Raycaster(), ndc = new Vector2(), toque = new Vector2()
  let abajo = false
  /** Qué hay bajo el puntero: el celular anota un gasto, la puerta recibe un pago y el cesto, otro aviso. */
  const zonas: [Object3D, Tipo][] = [[p.cel, 'gasto'], [p.puerta, 'pago'], [p.cesto, 'otra']]
  const bajo = (x: number, y: number): Tipo | null => {
    rayo.setFromCamera(ndc.set(x, y), camera)
    let cerca = Infinity, tipo: Tipo | null = null
    for (const [o, t] of zonas) { const d = rayo.intersectObject(o, true)[0]?.distance ?? Infinity; if (d < cerca) { cerca = d; tipo = t } }
    return tipo
  }

  let avance = 0, vistaX = 0, vistaY = 0
  const ponerSol = () => { p.sol.position.y = CEL.horizonte + RADIO_SOL * MathUtils.lerp(-1.62, 1.75, nivel) }

  return {
    scene, camera,
    resize(w, h) { camera.aspect = w / h; camera.updateProjectionMatrix(); encuadrar() },
    update({ dt, progress, view }) {
      if (avanzar(dt, progress)) vivo = 1.2
      if (vivo > 0) { posar(dt); vivo -= dt } // en reposo no se toca nada
      const meta = metaSol()
      if (primera || quieto) nivel = meta; else nivel = Math.abs(nivel - meta) < 1e-4 ? meta : MathUtils.damp(nivel, meta, 6, dt)
      ponerSol()

      avance = primera || quieto ? progress : MathUtils.damp(avance, progress, 8, dt)
      vistaX = quieto ? 0 : MathUtils.damp(vistaX, view.x, 4, dt); vistaY = quieto ? 0 : MathUtils.damp(vistaY, view.y, 4, dt)
      mirar(avance, vistaX * 0.045, -vistaY * 0.025)
      const f = avance * (VISTAS - 1), i = MathUtils.clamp(Math.floor(f), 0, VISTAS - 2), a = vistas[i]!, b = vistas[i + 1]!, k = f - i
      camera.position.copy(atras).multiplyScalar(MathUtils.lerp(a.d, b.d, k)).addScaledVector(der, MathUtils.lerp(a.x, b.x, k)).addScaledVector(arr, MathUtils.lerp(a.y, b.y, k))
      camera.quaternion.setFromRotationMatrix(M.makeBasis(der, arr, atras))
      camera.updateMatrixWorld()
      // la mañana se vuelve tarde
      fondo.lerpColors(manana, tarde, avance); luz.color.lerpColors(luzManana, luzTarde, avance)
      primera = false
    },
    pointer(e) {
      if (e.type === 'leave') { abajo = false; return false }
      if (e.type === 'down') { abajo = true; toque.set(e.x, e.y); return false } // un arrastre sigue siendo scroll
      if (e.type === 'move') return bajo(e.x, e.y) !== null
      if (abajo && Math.hypot(e.x - toque.x, e.y - toque.y) < 0.05) { const t = bajo(e.x, e.y); if (t) pedir(t) }
      abajo = false
      return false
    },
    action(id) { if (id === 'pago' || id === 'otra' || id === 'gasto') pedir(id) },
    leave() { abajo = false },
    dispose() { p.dispose(); estudio.dispose(); luz.dispose() },
  }
}
