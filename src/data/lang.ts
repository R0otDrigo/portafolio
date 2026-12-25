/** La web sale en dos idiomas: español en / e inglés en /en/. El idioma lo dice <html lang>. */
export type Lang = 'es' | 'en'
export const lang: Lang = typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'es'
/** Texto según el idioma de la página abierta. Para usar en el navegador. */
export const t = <T>(es: T, en: T): T => (lang === 'en' ? en : es)
