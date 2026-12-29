// Menú de Ghostshell: sale de la isla, se abre con / o Ctrl+K y filtra escritorios y acciones.
import { t } from '../data/lang'

export interface Entry { label: string; hint: string; key?: string; run(): void }

export function setupLauncher(entries: Entry[]): { open(): void } {
  const dialog = document.querySelector<HTMLDialogElement>('#menu')!
  const input = dialog.querySelector('input')!
  const list = dialog.querySelector('ul')!
  const clean = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  let shown: Entry[] = []
  let at = 0

  const mark = () => {
    [...list.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === at)))
    const current = list.children[at]
    if (current) { input.setAttribute('aria-activedescendant', current.id); current.scrollIntoView({ block: 'nearest' }) } else input.removeAttribute('aria-activedescendant')
  }
  const draw = () => {
    const q = clean(input.value.trim())
    shown = entries.filter((e) => clean(`${e.label} ${e.hint}`).includes(q))
    at = 0
    list.replaceChildren(...shown.map((e, i) => {
      const li = document.createElement('li')
      li.id = `menu-${i}`
      li.setAttribute('role', 'option')
      const key = Object.assign(document.createElement('kbd'), { textContent: e.key ?? '' })
      const name = Object.assign(document.createElement('strong'), { textContent: e.label })
      const hint = Object.assign(document.createElement('span'), { textContent: e.hint })
      li.append(key, name, hint)
      li.addEventListener('click', () => choose(i))
      li.addEventListener('pointermove', () => { if (at !== i) { at = i; mark() } })
      return li
    }))
    if (!shown.length) list.append(Object.assign(document.createElement('li'), { className: 'empty', textContent: t(`Nada coincide con «${input.value}». Prueba con el nombre de un proyecto.`, `Nothing matches “${input.value}”. Try the name of a project.`) }))
    else mark()
  }
  const choose = (i: number) => { const e = shown[i]; if (!e) return; dialog.close(); e.run() }
  const open = () => { if (dialog.open) return; input.value = ''; draw(); dialog.showModal(); input.focus() }

  input.addEventListener('input', draw)
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (shown.length) { at = (at + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length; mark() } }
    else if (e.key === 'Enter') { e.preventDefault(); choose(at) }
  })
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close() })
  for (const id of ['#menu-open', '#island']) document.querySelector(id)!.addEventListener('click', open)
  return { open }
}
