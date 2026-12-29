import { person, type WorkspaceId } from '../data/content'
import { lang, t } from '../data/lang'
import { pages } from '../data/pages'

const { home, profile, projects } = pages(lang)

interface Actions { go(id: WorkspaceId): void; toggleSound(): Promise<boolean>; key(): void; win(): void; probe(): [string, string][] }

/** SHA-256 de la bandera: así no se lee en el código. */
const FLAG = '38c5bf23ef340230627d378b3456c118350eb573c962842a644e04d8f98dbd4a'

/** Escritorios que se abren por su nombre, en los dos idiomas. */
const PLACES: Record<string, WorkspaceId> = { inicio: 'inicio', home: 'inicio', perfil: 'perfil', profile: 'perfil', contacto: 'contacto', contact: 'contacto' }
const missing = (arg: string) => t(`No encuentro «${arg}». Prueba con ls.`, `I can’t find “${arg}”. Try ls.`)

/** Terminal del escritorio de inicio, con unos pocos comandos que sí hacen algo. */
export function setupTerminal(actions: Actions): void {
  const log = document.querySelector<HTMLElement>('.term-log')!
  const form = document.querySelector<HTMLFormElement>('.term-form')!
  const input = form.querySelector('input')!
  const history: string[] = []
  let cursor = 0

  const print = (text: string, command = false) => {
    const p = document.createElement('p')
    if (command) p.append(Object.assign(document.createElement('b'), { textContent: '❯' }), ' ')
    p.append(text)
    log.append(p)
    log.scrollTop = log.scrollHeight
  }
  const table = (rows: [string, string][]) => {
    const dl = Object.assign(document.createElement('dl'), { className: 'fetch' })
    for (const [k, v] of rows) {
      const row = document.createElement('div')
      row.append(Object.assign(document.createElement('dt'), { textContent: k }), Object.assign(document.createElement('dd'), { textContent: v }))
      dl.append(row)
    }
    log.append(dl)
    log.scrollTop = log.scrollHeight
  }
  const clean = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '')
  /** Nombre anterior de Ghostshell. */
  const find = (q: string) => (clean(q) === 'rodfiles' ? projects.find((p) => p.id === 'ghostshell') : clean(q) ? projects.find((p) => clean(p.windowTitle).includes(clean(q)) || clean(p.name).includes(clean(q))) : undefined)

  const check = async (flag: string) => {
    if (!flag) return print(t('Escríbela así: bandera R0ot{...}', 'Type it like this: flag R0ot{...}'))
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(flag))
    if ([...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('') !== FLAG) return print(t('Esa no es. Sigue buscando.', 'That’s not it. Keep looking.'))
    actions.win()
    print(t('Correcto, la encontraste. robots.txt les pide a los buscadores que no miren una ruta, pero cualquiera puede abrirla. Lo que sea secreto va detrás de un permiso.', 'Correct, you found it. robots.txt asks search engines not to look at a path, but anyone can open it. Anything secret belongs behind a permission check.'))
  }

  const run = async (line: string) => {
    const [cmd = '', ...rest] = line.trim().split(/\s+/)
    const arg = rest.join(' ')
    const project = find(arg)
    switch (cmd.toLowerCase()) {
      case '': return
      case 'ayuda': case 'help':
        return table(t(
          [['ls', 'lista los proyectos'], ['abrir', 'va a un proyecto: abrir solcito'], ['cat', 'lo resume aquí: cat solcito'], ['whoami', 'quién soy'], ['stack', 'con qué trabajo'], ['huella', 'lo que esta página ve de ti'], ['pista', 'ayuda para la bandera'], ['bandera', 'comprueba la que encontraste'], ['contacto', 'cómo escribirme'], ['sonido', 'enciende o apaga la música'], ['limpiar', 'borra la pantalla']],
          [['ls', 'list the projects'], ['open', 'go to a project: open solcito'], ['cat', 'sum it up here: cat solcito'], ['whoami', 'who I am'], ['stack', 'what I work with'], ['fingerprint', 'what this page can see about you'], ['hint', 'help with the flag'], ['flag', 'check the one you found'], ['contact', 'how to reach me'], ['sound', 'turn the music on or off'], ['clear', 'clear the screen']],
        ))
      case 'ls': return print(projects.map((p) => p.windowTitle).join('  '))
      case 'abrir': case 'open': case 'cd':
        if (PLACES[clean(arg)]) return actions.go(PLACES[clean(arg)]!)
        if (!project) return print(missing(arg))
        return actions.go(project.id)
      case 'cat': return print(project ? project.lead : missing(arg))
      case 'whoami': print(t(`${person.handle}, o ${person.name}. ${person.place}.`, `${person.handle}, or ${person.name}. Arequipa, Peru.`)); return print(home.lead)
      case 'stack': return table(profile.stack.map((g) => [g.group, g.items.map((i) => i.name).join(', ')]))
      case 'huella': case 'fingerprint': case 'neofetch': case 'fastfetch': table(actions.probe()); return print(t('Nada de esto se guarda ni se envía.', 'None of this is stored or sent.'))
      case 'pista': case 'hint': return print(t('Los buscadores leen un archivo antes de entrar a cualquier web. Empieza por ahí. Lo que encuentres viene codificado, no cifrado.', 'Search engines read one file before they enter any site. Start there. What you find is encoded, not encrypted.'))
      case 'bandera': case 'flag': return check(arg)
      case 'contacto': case 'contact': table([[t('Correo', 'Email'), person.email], ['LinkedIn', person.linkedin.replace('https://www.', '')], ['GitHub', person.github.replace('https://', '')]]); return
      case 'sonido': case 'sound': return print((await actions.toggleSound()) ? t('Sonido encendido.', 'Sound on.') : t('Sonido apagado.', 'Sound off.'))
      case 'limpiar': case 'clear': return log.replaceChildren()
      case 'sudo': return print(t('visita no está en el archivo sudoers. Este incidente será reportado.', 'guest is not in the sudoers file. This incident will be reported.'))
      default: {
        const direct = find(line)
        if (direct) return actions.go(direct.id)
        print(t(`No conozco «${cmd}». Escribe ayuda.`, `I don’t know “${cmd}”. Type help.`))
      }
    }
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    const line = input.value
    input.value = ''
    if (line.trim()) { history.push(line); cursor = history.length; print(line, true) }
    void run(line)
  })
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      cursor = Math.min(history.length, Math.max(0, cursor + (e.key === 'ArrowUp' ? -1 : 1)))
      input.value = history[cursor] ?? ''
      e.preventDefault()
    } else if (e.key === 'Escape') input.blur()
    else actions.key()
  })
  document.querySelector('.win-term')!.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('a') && !getSelection()?.toString()) input.focus({ preventScroll: true }) })
}
