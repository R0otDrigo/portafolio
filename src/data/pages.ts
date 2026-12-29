// Junta content.ts con su traducción. Si a la versión en inglés le falta algo, la web no se construye.
import { home, profile, projects, type Project } from './content'
import { homeEn, profileEn, projectsEn, type ProjectText } from './content.en'
import type { Lang } from './lang'

function same<T>(list: T[] | undefined, size: number, where: string): T[] {
  if ((list?.length ?? 0) !== size) throw new Error(`content.en.ts: ${where} debe tener ${size} elementos`)
  return list ?? []
}

function translate(p: Project): Project {
  const e: ProjectText | undefined = projectsEn[p.id]
  if (!e) throw new Error(`content.en.ts: falta el proyecto «${p.id}»`)
  const facts = same(e.facts, p.facts.length, `${p.id}.facts`), links = same(e.links, p.links.length, `${p.id}.links`)
  const controls = same(e.controls, p.controls.length, `${p.id}.controls`), readouts = same(e.readouts, p.readouts.length, `${p.id}.readouts`)
  return {
    ...p,
    lead: e.lead, body: e.body, status: e.status, privateNote: e.privateNote, stack: e.stack ?? p.stack,
    sceneTitle: e.sceneTitle, sceneHint: e.sceneHint, sceneAlt: e.sceneAlt,
    facts: p.facts.map((f, i) => ({ value: facts[i]!.value ?? f.value, label: facts[i]!.label })),
    links: p.links.map((l, i) => ({ ...l, label: links[i]! })),
    controls: p.controls.map((c, i) => ({ ...c, label: controls[i]! })),
    readouts: p.readouts.map((r, i) => ({ ...r, ...readouts[i]! })),
  }
}

export function pages(lang: Lang) {
  if (lang === 'es') return { home, projects, profile: { ...profile, stack: profile.stack.map((g) => ({ ...g, items: g.items.map((name) => ({ name, icon: name })) })) } }
  const also = same(profileEn.also, profile.also.length, 'profile.also')
  const groups = same(profileEn.groups, profile.stack.length, 'profile.groups'), security = same(profileEn.security, profile.security.length, 'profile.security')
  return {
    home: homeEn,
    projects: projects.map(translate),
    profile: {
      lead: profileEn.lead, body: profileEn.body,
      stack: profile.stack.map((g, i) => ({ group: groups[i]!, items: g.items.map((icon) => ({ name: profileEn.items[icon] ?? icon, icon })) })),
      also: profile.also.map((c, i) => ({ ...c, text: also[i]! })),
      security: profile.security.map((c, i) => ({ ...c, ...security[i]! })),
    },
  }
}
