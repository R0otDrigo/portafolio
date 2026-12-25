// Iconos de las tecnologías. Los logos vienen de simple-icons (CC0) y se cortan en piezas para animarlas por separado.
// C#, SQL y los de seguridad son dibujos propios. Los movimientos están en main.css, en «Iconos».
import {
  siAngular, siCapacitor, siCplusplus, siDart, siDjango, siDocker, siDotnet, siFastapi, siFirebase, siFlutter, siGit, siGithubactions, siGnubash,
  siJavascript, siJetpackcompose, siJsonwebtokens, siKotlin, siLaravel, siLinux, siPostgresql, siPython, siQt, siReact, siSqlite, siSupabase, siThreedotjs, siTypescript,
} from 'simple-icons'

/** Trazos que forman la pieza («todo» es el logo entero) y su color. */
type Piece = [parts: number[] | 'todo', fill: string]
const DARK = '#1a1b26', WHITE = '#fff'

/** Separa un trazado en sus subtrazos, con el punto de inicio en coordenadas absolutas. */
function split(d: string): string[] {
  const num = '-?(?:\\d*\\.\\d+|\\d+)', head = new RegExp(`^\\s*(${num})[\\s,]*(${num})`)
  let x = 0, y = 0
  return d.match(/[Mm][^Mm]*/g)!.map((s, i) => {
    const body = s.slice(1), m = head.exec(body)!, relative = s[0] === 'm' && i > 0
    x = Number(m[1]) + (relative ? x : 0)
    y = Number(m[2]) + (relative ? y : 0)
    const rest = body.slice(m[0].length)
    const line = /^[\s,]*[-.\d]/.test(rest) ? (s[0] === 'm' ? 'l' : 'L') : ''
    return `M${+x.toFixed(3)} ${+y.toFixed(3)}${line}${rest}`
  })
}

const logo = (icon: { path: string }, ...pieces: Piece[]) => {
  const all = split(icon.path)
  return pieces.map(([parts, fill]) => `<path fill="${fill}" d="${parts === 'todo' ? icon.path : parts.map((i) => all[i]).join('')}"/>`).join('')
}
const line = (d: string, extra = '') => `<path class="line" pathLength="1" d="${d}"${extra}/>`
const hex = (fill: string) => logo(siCplusplus, [[0], fill], [[1], WHITE])

const ICONS: Record<string, [id: string, svg: string]> = {
  Python: ['python', logo(siPython, [[0, 1], '#5a9fd4'], [[2, 3], '#ffd43b'])],
  TypeScript: ['ts', logo(siTypescript, [[0], '#3178c6'], [[2], WHITE], [[1], WHITE])],
  JavaScript: ['js', logo(siJavascript, [[0], '#f7df1e'], [[2], DARK], [[1], DARK])],
  Kotlin: ['kotlin', logo(siKotlin, ['todo', '#a97bff'])],
  Dart: ['dart', logo(siDart, ['todo', '#40c4ff'])],
  'C++': ['cpp', hex('#4f8fd0') + logo(siCplusplus, [[2], WHITE], [[3], WHITE])],
  'C#': ['csharp', hex('#8a5cd6') + '<path class="line" stroke="#fff" d="M18.4 10v4M20.4 10v4M17.4 11.2h4M17.4 12.8h4"/>'],
  SQL: ['sql', line('M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z') + line('M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6') + line('M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6')],
  Bash: ['bash', logo(siGnubash, [[0, 3], '#7bc275'], [[1], DARK], [[2], DARK])],
  React: ['react', logo(siReact, ['todo', '#61dafb'])],
  'Three.js': ['three', logo(siThreedotjs, [[0], '#e8ecff'], [[1, 5, 9, 13], DARK], [[2, 6, 10, 14], DARK], [[3, 7, 11, 15], DARK], [[4, 8, 12, 16], DARK])],
  Angular: ['angular', logo(siAngular, [[1], '#f0567e'], [[2], '#c65cf0'], [[0], '#ff6b5e'], [[3], '#f0567e'])],
  FastAPI: ['fastapi', logo(siFastapi, [[0], '#0fa896'], [[1], WHITE])],
  Django: ['django', logo(siDjango, [[0, 1], '#44b78b'], [[2], '#44b78b'], [[3], '#44b78b'])],
  Laravel: ['laravel', logo(siLaravel, ['todo', '#ff4a3d'])],
  '.NET': ['dotnet', '<rect width="24" height="24" rx="4" fill="#6a45e0"/><g transform="translate(2.4 2.4) scale(.8)">' + logo(siDotnet, [[3], WHITE], [[2], WHITE], [[1], WHITE], [[0], WHITE]) + '</g>'],
  Flutter: ['flutter', logo(siFlutter, [[0], '#5cc8f8'], [[1], '#2a9df0'])],
  'Jetpack Compose': ['compose', logo(siJetpackcompose, [[0, 2, 3], '#5b9bff'], [[1, 4, 5], '#3ddc84'])],
  Capacitor: ['capacitor', logo(siCapacitor, [[0], '#53b9ff'], [[1], '#53b9ff'])],
  PostgreSQL: ['postgres', logo(siPostgresql, ['todo', '#7b9ff7'])],
  Supabase: ['supabase', logo(siSupabase, ['todo', '#3fcf8e'])],
  Firebase: ['firebase', logo(siFirebase, ['todo', '#ff9a2e'])],
  SQLite: ['sqlite', logo(siSqlite, [[1], '#3f8fcf'], [[0], '#b9defa'])],
  Linux: ['linux', logo(siLinux, ['todo', '#fcc624'])],
  Docker: ['docker', logo(siDocker, ['todo', '#7b8aff'])],
  Git: ['git', logo(siGit, ['todo', '#f4593f'])],
  'GitHub Actions': ['actions', logo(siGithubactions, [[4, 5, 6, 7, 8, 9, 10, 11, 12], '#4a9bff'], [[2, 3], '#4a9bff'], [[0], '#7ee787'], [[1], '#7ee787'])],
  Qt: ['qt', logo(siQt, [[0], '#41cd52'], [[1, 3], WHITE], [[2], WHITE])],
  'Permisos por fila (RLS)': ['rls', line('M5 5.5h14') + '<rect x="2.5" y="9" width="19" height="6" rx="2" fill="currentColor"/>' + line('M5 18.5h14')],
  'Reglas de Firestore': ['reglas', line('M8 3H7a2 2 0 0 0-2 2v4.5L2.5 12 5 14.5V19a2 2 0 0 0 2 2h1') + line('M16 3h1a2 2 0 0 1 2 2v4.5l2.500 2.500L19 14.500V19a2 2 0 0 1-2 2h-1') + line('M8.800 12.300l2.200 2.200 4.200-4.600')],
  'OAuth con PKCE': ['oauth', '<g>' + line('M12.500 12a4.500 4.500 0 1 0-9 0 4.500 4.500 0 0 0 9 0z') + line('M12.500 12H21.500v3.500M17.500 12v2.800') + '</g>'],
  'HMAC y JWT': ['jwt', logo(siJsonwebtokens, [[0], WHITE], [[1], '#ff5c7a'], [[2], '#ff5c7a'], [[3], '#d63aff'], [[4], '#d63aff'], [[5], WHITE], [[6], '#4db8ff'], [[7], '#4db8ff'], [[8], '#00f2e6'], [[9], '#00f2e6'])],
  CSP: ['csp', line('M12 2.500 4 5.500v6c0 5 3.400 8.300 8 10 4.600-1.700 8-5 8-10v-6z') + line('M8.300 12l2.600 2.600 4.800-5.200')],
}

export function icon(name: string): string {
  const found = ICONS[name]
  if (!found) throw new Error(`Falta el icono de «${name}» en src/data/icons.ts`)
  return `<svg class="tec tec-${found[0]}" viewBox="0 0 24 24" aria-hidden="true">${found[1]}</svg>`
}
