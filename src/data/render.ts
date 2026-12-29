// Convierte content.ts en HTML. Corre al construir (vite.config.ts), así el texto llega
// en la página aunque no haya JavaScript y los buscadores pueden leerlo.
import { icon as techIcon } from './icons'
import { person, type Project } from './content'
import type { Lang } from './lang'
import { pages } from './pages'

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const ext = (href: string, label: string, cls = 'button') =>
  `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener">${esc(label)}</a>`

const ICONS = {
  root: '<path d="M2 4l4 4-4 4M8 12h6"/>',
  lock: '<rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5 7V5a3 3 0 0 1 6 0v2"/>',
  gauge: '<path d="M2 12a6 6 0 1 1 12 0M8 12l3-4"/>',
  speaker: '<path d="M2 6h2.5L8 3v10L4.5 10H2z"/><path class="wave" d="M10.5 5.5a3.5 3.5 0 0 1 0 5M12.5 3.5a6.3 6.3 0 0 1 0 9"/><path class="mute" d="M10.5 6l4 4M14.5 6l-4 4"/>',
  search: '<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/>',
}
const icon = (name: keyof typeof ICONS) => `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true">${ICONS[name]}</svg>`

const win = (kind: string, title: string, body: string, extra = '') =>
  `<div class="win win-${kind}" data-win="${kind}" ${extra}>
    <div class="win-bar"><span class="win-title">${esc(title)}</span></div>
    <div class="win-body">${body}</div>
  </div>`

type T = (es: string, en: string) => string

const project = (p: Project, t: T) => `
<article class="ws" id="${p.id}" data-ws="${p.id}" aria-labelledby="${p.id}-t">
  ${win('scene', `${p.windowTitle}: ${p.sceneTitle}`, `<div class="viewport" role="img" aria-label="${esc(p.sceneAlt)}"></div><p class="hint">${esc(p.sceneHint)}</p>`)}
  ${win('about', p.windowTitle, `
    <h2 id="${p.id}-t">${esc(p.name)}</h2>
    <p class="lead">${esc(p.lead)}</p>
    ${p.body.map((t) => `<p>${esc(t)}</p>`).join('')}
    <ul class="stack" aria-label="${t('Tecnologías', 'Technologies')}">${p.stack.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
    <p class="status"><strong>${esc(p.status)}.</strong> ${esc(p.privateNote ?? '')}</p>
    ${p.links.length ? `<p class="links">${p.links.map((l) => ext(l.href, l.label)).join('')}</p>` : ''}`)}
  ${win('panel', t('controles', 'controls'), `
    <div class="live">
      <div class="controls">${p.controls.map((c) => `<button type="button" class="button" data-action="${c.id}">${esc(c.label)}</button>`).join('')}</div>
      <dl class="readouts" aria-live="polite">${p.readouts.map((r) => `<div data-readout-row="${r.id}"><dt>${esc(r.label)}</dt><dd data-readout="${r.id}">${esc(r.initial)}</dd></div>`).join('')}</dl>
    </div>
    <dl class="facts">${p.facts.map((f) => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('')}</dl>`)}
</article>`

export function renderPage(lang: Lang): string {
  const { home, profile, projects } = pages(lang)
  const t: T = (es, en) => (lang === 'en' ? en : es)
  const names: [string, string][] = [['inicio', t('Inicio', 'Home')], ['perfil', t('Perfil', 'Profile')], ...projects.map((p): [string, string] => [p.id, p.name]), ['contacto', t('Contacto', 'Contact')]]
  const other = (cls: string, label: string) => `<a class="${cls}" data-lang href="${t('/en/', '/')}" hreflang="${t('en', 'es')}" lang="${t('en', 'es')}">${label}</a>`

  return `
<a class="skip" href="#perfil">${t('Saltar al contenido', 'Skip to content')}</a>
<header class="bars">
  <div class="bar bar-left">
    <a class="module prompt" href="#inicio" aria-label="${person.handle}, ${t('ir al inicio', 'go to home')}">${icon('root')}<span>${person.handle}</span></a>
    <nav class="spaces" aria-label="${t('Escritorios', 'Workspaces')}">
      <ol>${names.map(([id, name]) => `<li><a href="#${id}" data-go="${id}"><span>${esc(name)}</span></a></li>`).join('')}</ol>
      <span class="pill" aria-hidden="true"></span>
    </nav>
  </div>
  <button type="button" class="island" id="island" aria-haspopup="dialog" aria-label="${t('Abrir el menú', 'Open the menu')}">
    <span class="island-rest"><span class="meter" aria-hidden="true"><i></i><i></i><i></i><i></i></span><time id="clock"></time></span>
    <span class="island-news" aria-hidden="true"><strong></strong><span></span></span>
  </button>
  <div class="bar bar-right">
    <button type="button" class="module" id="link" popovertarget="probe">${icon('lock')}<span id="link-label">${t('conexión', 'connection')}</span></button>
    <span class="module" id="fps" aria-hidden="true">${icon('gauge')}<span>-- fps</span></span>
    <button type="button" class="module" id="sound" aria-pressed="false" aria-label="${t('Música', 'Music')}">${icon('speaker')}<span>${t('Música', 'Music')}</span></button>
    ${other('module lang', t('EN', 'ES'))}
    <button type="button" class="module" id="menu-open" aria-haspopup="dialog" aria-label="${t('Menú', 'Menu')}">${icon('search')}<kbd>/</kbd></button>
  </div>
</header>
<div id="probe" popover aria-labelledby="probe-t">
  <h2 id="probe-t">${t('Lo que esta página ve de ti', 'What this page can see about you')}</h2>
  <dl id="probe-list"></dl>
  <p>${t('Cualquier web puede leer estos datos sin pedirte permiso. Aquí se quedan en tu navegador: no se guardan ni se envían.', 'Any website can read this without asking you. Here it stays in your browser: nothing is stored or sent.')}</p>
</div>
<dialog id="menu" aria-label="${t('Menú', 'Menu')}">
  <input id="menu-q" type="text" role="combobox" aria-expanded="true" aria-controls="menu-list" aria-label="${t('Buscar un escritorio o una acción', 'Search for a workspace or an action')}" placeholder="${t('Buscar', 'Search')}" autocomplete="off" autocapitalize="off" spellcheck="false">
  <ul id="menu-list" role="listbox" aria-label="${t('Resultados', 'Results')}"></ul>
</dialog>
<main id="stage">
  <section class="ws" id="inicio" data-ws="inicio">
    <div class="win bare" data-win="name"><h1>${person.handle}</h1></div>
    ${win('about', t('hola', 'hello'), `
      <p class="lead">${esc(home.lead)}</p>
      <p>${esc(home.body)}</p>
      <p class="links"><a class="button primary" href="#${projects[0]!.id}">${t('Ver proyectos', 'See projects')}</a><a class="button" href="#perfil">${t('Perfil', 'Profile')}</a><a class="button" href="#contacto">${t('Contacto', 'Contact')}</a>${other('button lang-small', t('English', 'Español'))}</p>`)}
    ${win('term', 'terminal', `
      <div class="term-log" role="log" aria-label="Terminal"><p><b>❯</b> ls ${t('proyectos', 'projects')}</p><p class="term-list">${projects.map((p) => `<a href="#${p.id}">${esc(p.windowTitle)}</a>`).join('')}</p><p class="term-tip">${t('Hay una bandera escondida en esta web. Escribe <kbd>pista</kbd> para buscarla o <kbd>ayuda</kbd> para ver los comandos.', 'There is a flag hidden on this site. Type <kbd>hint</kbd> to look for it or <kbd>help</kbd> to see the commands.')}</p></div>
      <form class="term-form"><p class="ps1" aria-hidden="true">╭─ <b>${t('visita', 'guest')}</b> ${t('en', 'in')} <b>~</b></p><label for="cmd">╰─❯</label><input id="cmd" aria-label="${t('Comando', 'Command')}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"></form>`)}
  </section>
  <section class="ws" id="perfil" data-ws="perfil" aria-labelledby="perfil-t">
    ${win('about', t('perfil', 'profile'), `
      <h2 id="perfil-t">${t('Perfil', 'Profile')}</h2>
      <p class="lead">${esc(profile.lead)}</p>
      ${profile.body.map((t) => `<p>${esc(t)}</p>`).join('')}`)}
    ${win('stack', t('tecnologias', 'stack'), `
      <dl class="tech">${profile.stack.map((g) => `<div><dt>${esc(g.group)}</dt><dd><ul>${g.items.map((i) => `<li>${techIcon(i.icon)}${esc(i.name)}</li>`).join('')}</ul></dd></div>`).join('')}</dl>`)}
    ${win('security', t('seguridad', 'security'), `
      <h3>${t('Seguridad en lo que construyo', 'Security in what I build')}</h3>
      <ul class="cases">${profile.security.map((c) => `<li><a href="#${c.id}">${esc(c.name)}</a><p>${esc(c.text)}</p></li>`).join('')}</ul>
      <h3>${t('También hice', 'Also mine')}</h3>
      <ul class="cases">${profile.also.map((c) => `<li>${ext(c.href, c.name, '')}<p>${esc(c.text)}</p></li>`).join('')}</ul>`)}
  </section>
  ${projects.map((p) => project(p, t)).join('')}
  <section class="ws" id="contacto" data-ws="contacto">
    <div class="win bare" data-win="name"><h2>${t('Escríbeme', 'Write me')}</h2></div>
    ${win('about', t('contacto', 'contact'), `
      <p class="lead">${t('¿Tienes un proyecto en mente o te falta alguien en tu equipo de CTF?', 'Got a project in mind, or is your CTF team one person short?')}</p>
      <p class="links"><a class="button primary" href="mailto:${esc(person.email)}">${esc(person.email)}</a>${ext(person.linkedin, 'LinkedIn')}${ext(person.github, 'GitHub')}</p>`)}
    ${win('term', t('esta-web', 'this-site'), `
      <p>${t('Está hecha con TypeScript, Three.js y Web Audio, sin plantilla. El paisaje es el Misti con una ciudad de sillar. La música es house a 120 BPM, compuesta para cada escritorio con piano, cuerdas, marimba y otros instrumentos grabados.', 'Built with TypeScript, Three.js and Web Audio, no template. The landscape is Misti, the volcano above Arequipa, with a city of white volcanic stone. The music is house at 120 BPM, written for each workspace with recorded piano, strings, marimba and other instruments.')}</p>
      <p class="links"><a class="button" href="#inicio">${t('Volver al inicio', 'Back to home')}</a></p>`)}
  </section>
</main>`
}
