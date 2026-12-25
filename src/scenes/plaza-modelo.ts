/**
 * Curva de olvido de manual para la escena de Mi Plaza Docente: lo recordado cae de forma exponencial
 * y cada acierto duplica lo que dura. No es el modelo de la app, que tiene más variables.
 */
export interface Pregunta { id: string }
export interface Respuesta extends Pregunta { bien: boolean; dia: number }
export interface Memoria { dura: number; ultima: number }
export type Modelo = Map<string, Memoria>

/** Acertar por azar entre tres alternativas. */
const AZAR = 1 / 3
export const CORTE = 0.75
const PRIMERA = 13, MINIMO = 3, MAXIMO = 120

export const crearModelo = (): Modelo => new Map()

export function responder(m: Modelo, { id, bien, dia }: Respuesta) {
  const antes = m.get(id)
  const dura = bien ? (antes ? antes.dura * 2 : PRIMERA) : (antes?.dura ?? PRIMERA) / 2
  m.set(id, { dura: Math.min(MAXIMO, Math.max(MINIMO, dura)), ultima: dia })
}

/** Probabilidad de acertar ese día: el azar más lo que se recuerda. */
export function probabilidad(m: Modelo, p: Pregunta, dia: number): number {
  const x = m.get(p.id)
  return x ? AZAR + (1 - AZAR) * Math.exp(-(dia - x.ultima) / x.dura) : AZAR
}

/** Lo ya visto que probablemente fallarías ese día, de más a menos riesgo. */
export function porRepasar(m: Modelo, ps: Pregunta[], dia: number) {
  return ps.map((p, indice) => ({ p, indice, prob: probabilidad(m, p, dia) }))
    .filter((x) => m.has(x.p.id) && x.prob < CORTE)
    .sort((a, b) => a.prob - b.prob)
}

/** Días que faltan para que la pregunta baje del corte. 0 si ya toca. */
export function diasParaRepasar(m: Modelo, p: Pregunta, dia: number): number {
  const x = m.get(p.id)
  return x ? Math.max(0, -x.dura * Math.log((CORTE - AZAR) / (1 - AZAR)) - (dia - x.ultima)) : 0
}

// ---------- Docente simulado ----------

export const PREGUNTAS: Pregunta[] = Array.from({ length: 75 }, (_, i) => ({ id: `p${i + 1}` }))

/** Azar con semilla (mulberry32): el historial sale igual en cada visita. */
function azar(semilla: number) {
  return () => {
    semilla = (semilla + 0x6d2b79f5) | 0
    let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Seis semanas de práctica antes del día 0: en cada sesión, lo que toca repasar y algunas nuevas. */
export function historial(semilla = 3): Respuesta[] {
  const rnd = azar(semilla), m = crearModelo(), rs: Respuesta[] = []
  const nuevas = PREGUNTAS.map((p) => ({ p, orden: rnd() })).sort((a, b) => a.orden - b.orden).map((x) => x.p)
  for (let dia = -42; dia < 0; dia += 2) {
    const tanda = [...porRepasar(m, PREGUNTAS, dia).slice(0, 14).map((x) => x.p), ...nuevas.splice(0, 5)]
    for (const p of tanda) {
      const r = { ...p, bien: rnd() < (m.has(p.id) ? 0.88 : 0.72), dia }
      responder(m, r)
      rs.push(r)
    }
  }
  return rs
}
