// Lo que cualquier página puede leer del navegador sin pedir permiso. Todo se calcula y se queda aquí.
import { t } from '../data/lang'

export function connection(): { label: string; detail: string } {
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
  const protocol = nav?.nextHopProtocol || ''
  const secure = location.protocol === 'https:'
  const name = protocol === 'h3' ? 'HTTP/3' : protocol === 'h2' ? 'HTTP/2' : protocol ? protocol.toUpperCase() : 'HTTP'
  return { label: secure ? (protocol || 'https') : 'local', detail: secure ? `${name}, ${t('cifrada con TLS', 'encrypted with TLS')}` : `${name}, ${t('sin cifrar (modo local)', 'not encrypted (local mode)')}` }
}

function browser(): string {
  const ua = navigator.userAgent
  const found = [['Edg/', 'Edge'], ['OPR/', 'Opera'], ['Firefox/', 'Firefox'], ['Chrome/', 'Chrome'], ['Safari/', 'Safari']].find(([k]) => ua.includes(k!))
  const system = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : t('un sistema que no reconozco', 'a system I don’t recognize')
  return `${found?.[1] ?? t('Un navegador que no reconozco', 'A browser I don’t recognize')} ${t('en', 'on')} ${system}`
}

export function probe(gpu: string): [string, string][] {
  const memory = (navigator as { deviceMemory?: number }).deviceMemory
  return [
    [t('Conexión', 'Connection'), connection().detail],
    [t('Navegador', 'Browser'), browser()],
    [t('Pantalla', 'Screen'), `${screen.width} × ${screen.height}, ${t('densidad', 'density')} ${Number(devicePixelRatio.toFixed(2))}`],
    [t('Zona horaria', 'Time zone'), Intl.DateTimeFormat().resolvedOptions().timeZone],
    [t('Idiomas', 'Languages'), navigator.languages.join(', ')],
    [t('Procesador', 'Processor'), `${navigator.hardwareConcurrency ?? '?'} ${t('hilos', 'threads')}${memory ? `, ${memory} GB ${t('de memoria o más', 'of memory or more')}` : ''}`],
    [t('Gráfica', 'Graphics'), gpu.replace(/^ANGLE \([^,]*, (.*?)(?: \(0x[^)]*\))?(?: Direct3D.*| \(.*|,.*)?\)?$/, '$1') || t('oculta por tu navegador', 'hidden by your browser')],
  ]
}
