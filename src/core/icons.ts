// Mueve los iconos de tecnologías: una pasada al llegar al perfil, uno suelto de vez en cuando y el que toques.
const ONCE = 1700, STEP = 45, EVERY = 3200

export function setupIcons(): { show(on: boolean): void } {
  const items = [...document.querySelectorAll<HTMLElement>('.tech li')]
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return { show() {} }
  const ends = new WeakMap<HTMLElement, number>()
  const play = (li: HTMLElement) => {
    if (li.classList.contains('go')) return
    li.classList.add('go')
    clearTimeout(ends.get(li))
    ends.set(li, window.setTimeout(() => li.classList.remove('go'), ONCE))
  }
  for (const li of items) {
    li.addEventListener('pointerenter', () => play(li))
    li.addEventListener('click', () => play(li))
  }
  const inView = (li: HTMLElement) => { const r = li.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight }
  let here = false, seen = false, greeted = false, idle = 0
  const greet = () => {
    if (greeted || !here || !seen) return
    greeted = true
    items.forEach((li, i) => setTimeout(() => play(li), 350 + i * STEP))
  }
  // En el celular la lista queda más abajo: el saludo espera a que se vea.
  new IntersectionObserver(([e]) => { seen = e!.isIntersecting; greet() }, { rootMargin: '0px 0px -25% 0px' }).observe(document.querySelector('.tech')!)
  return {
    show(on) {
      here = on
      clearInterval(idle)
      if (!on) return
      greet()
      idle = window.setInterval(() => {
        const visible = greeted && !document.hidden ? items.filter(inView) : []
        const pick = visible[Math.floor(Math.random() * visible.length)]
        if (pick) play(pick)
      }, EVERY)
    },
  }
}
