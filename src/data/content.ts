import type { AmbienceId } from '../audio/types'

/** Diez, como los que crea bspwmrc en mis dotfiles. */
export type WorkspaceId = 'inicio' | 'perfil' | 'solcito' | 'aula' | 'kchimbos' | 'dj' | 'plaza' | 'reverde' | 'rodfiles' | 'contacto'

/** Colores del escritorio. Cambian por proyecto, como hace pywal con el fondo de pantalla. */
export interface Scheme {
  skyTop: string
  skyBottom: string
  /** Volcán del fondo: cara con luz y cara con sombra. */
  rockLight: string
  rockShade: string
  /** Ventanas. */
  window: string
  text: string
  muted: string
  accent: string
  /** Luz de las ventanas de la ciudad. Sin valor, usa el acento. */
  lamp?: string
  /** Cuántas ventanas de la ciudad están encendidas, de 0 (día) a 1 (noche). */
  night?: number
}

export interface Project {
  id: WorkspaceId
  ambience: AmbienceId
  name: string
  /** Título de la ventana, como lo mostraría el gestor de ventanas. */
  windowTitle: string
  lead: string
  body: string[]
  facts: { value: string; label: string }[]
  stack: string[]
  status: string
  links: { label: string; href: string }[]
  /** Aviso cuando el código no es público. */
  privateNote?: string
  sceneTitle: string
  sceneHint: string
  /** Texto para lectores de pantalla que describe la escena. */
  sceneAlt: string
  controls: { id: string; label: string }[]
  readouts: { id: string; label: string; initial: string }[]
  scheme: Scheme
}

export const person = {
  handle: 'R0otDrigo',
  name: 'Rodrigo Estefanero',
  place: 'Arequipa, Perú',
  github: 'https://github.com/R0otDrigo',
  linkedin: 'https://www.linkedin.com/in/rodrigo-estefanero-970b4b378/',
  email: 'rodestpal@gmail.com',
}

export const home = {
  lead: 'Hago apps y herramientas, y me estoy enfocando en ciberseguridad.',
  body: 'Practico en laboratorios y CTF. Aquí están los proyectos que hice por gusto, con lo que usé en cada uno y cómo cuido los datos.',
}

export const profile = {
  lead: 'Soy Rodrigo Estefanero, desarrollador en Arequipa.',
  body: [
    'Programo de punta a punta, desde la base de datos hasta la pantalla. Me importa cómo puede fallar lo que construyo, sobre todo en seguridad.',
    'Ahora me estoy enfocando en ciberseguridad y practico en laboratorios y CTF. Uso Kali Linux con un escritorio que configuré yo mismo.',
  ],
  /** Solo lo que se puede ver en mis repos o en mi perfil de GitHub. */
  stack: [
    { group: 'Lenguajes', items: ['Python', 'TypeScript', 'JavaScript', 'Kotlin', 'Dart', 'C++', 'C#', 'SQL', 'Bash'] },
    { group: 'Web', items: ['React', 'Three.js', 'Angular', 'FastAPI', 'Django', 'Laravel', '.NET'] },
    { group: 'Móvil', items: ['Flutter', 'Jetpack Compose', 'Capacitor'] },
    { group: 'Datos', items: ['PostgreSQL', 'Supabase', 'Firebase', 'SQLite'] },
    { group: 'Sistemas', items: ['Linux', 'Docker', 'Git', 'GitHub Actions', 'Qt'] },
    { group: 'Seguridad', items: ['Permisos por fila (RLS)', 'Reglas de Firestore', 'OAuth con PKCE', 'HMAC y JWT', 'CSP'] },
  ],
  security: [
    { id: 'kchimbos' as WorkspaceId, name: 'K-chimbos', text: 'Durante el examen, la respuesta correcta nunca llega al teléfono. Corrige el servidor.' },
    { id: 'solcito' as WorkspaceId, name: 'Solcito', text: 'Descarta las notificaciones de otras apps sin leerlas, bloquea las capturas y se abre con huella o PIN.' },
    { id: 'plaza' as WorkspaceId, name: 'Mi Plaza Docente', text: 'El servidor verifica la firma del token de Google, limita los intentos por red y guarda la IP solo como HMAC.' },
    { id: 'inicio' as WorkspaceId, name: 'Esta web', text: 'No usa cookies ni rastreadores. Escribe «huella» en la terminal y verás lo que cualquier página puede saber de ti.' },
  ],
}

/** Tokyo Night, los colores de mis dotfiles. */
export const homeScheme: Scheme = {
  skyTop: '#16161e', skyBottom: '#4a5f9e', rockLight: '#b4bfe6', rockShade: '#2b3150',
  window: '#1a1b26', text: '#d5dcfa', muted: '#929bc7', accent: '#7aa2f7', lamp: '#ffc777', night: 1,
}

export const profileScheme: Scheme = {
  skyTop: '#1a1b2e', skyBottom: '#5d5f9c', rockLight: '#bfc3ea', rockShade: '#302f55',
  window: '#1a1b26', text: '#d5dcfa', muted: '#9a9cc9', accent: '#9ece6a', lamp: '#ffc777', night: 0.9,
}

export const contactScheme: Scheme = {
  skyTop: '#23263f', skyBottom: '#e59a72', rockLight: '#f0cdb4', rockShade: '#4a3a5c',
  window: '#1c1c2b', text: '#e6e6fa', muted: '#a9a7cc', accent: '#ffb27a', lamp: '#ffd59a', night: 0.75,
}

export const projects: Project[] = [
  {
    id: 'solcito',
    ambience: 'solcito',
    name: 'Solcito',
    windowTitle: 'solcito',
    lead: 'Lee el aviso de cada pago que te llega por Yape y te dice cuánta plata entró y salió este mes.',
    body: [
      'Sirve a quien cobra con el celular y no quiere llevar un cuaderno. Anota el monto sola y, si quieres, lo dice en voz alta mientras atiendes.',
      'Android le entrega todas las notificaciones, pero Solcito descarta las que no son de Yape antes de leerlas. No pide permiso de internet, así que tus pagos se quedan en el teléfono.',
    ],
    facts: [
      { value: '0', label: 'datos enviados fuera del teléfono' },
      { value: '62', label: 'pruebas automáticas' },
    ],
    stack: ['Kotlin', 'Jetpack Compose', 'Room', 'DataStore'],
    status: 'En desarrollo',
    links: [],
    privateNote: 'El código es privado por ahora. Es una app independiente, sin relación con Yape ni el BCP.',
    sceneTitle: 'avisos',
    sceneHint: 'Envía un pago u otra notificación.',
    sceneAlt: 'Un celular frente a un horizonte verde. Los avisos de pago pasan el filtro y hacen subir un sol amarillo; las demás notificaciones se descartan sin abrir.',
    controls: [
      { id: 'pago', label: 'Llega un pago' },
      { id: 'otra', label: 'Llega otro aviso' },
      { id: 'gasto', label: 'Anotar un gasto' },
    ],
    readouts: [
      { id: 'entro', label: 'Entró', initial: 'S/ 0.00' },
      { id: 'salio', label: 'Salió', initial: 'S/ 0.00' },
      { id: 'descartadas', label: 'Descartadas sin leer', initial: '0' },
    ],
    scheme: {
      skyTop: '#16402b', skyBottom: '#d9e4a8', rockLight: '#f4f6dc', rockShade: '#2c5a41',
      window: '#14231a', text: '#eef6ee', muted: '#a8c4b0', accent: '#ffc629',
    },
  },
  {
    id: 'aula',
    ambience: 'aula',
    name: 'AulaVision',
    windowTitle: 'aulavision',
    lead: 'Dibujas un salón y te pinta en rojo lo que el profesor no alcanza a ver.',
    body: [
      'Los alumnos, los muebles y las columnas tapan la vista. AulaVision traza la línea de visión hacia cada punto del salón, señala a quién casi no se ve y propone dónde pararse y cuánto tiempo.',
      'También importa escaneos 3D y arma el plano a partir de un video. Todo corre en local.',
    ],
    facts: [
      { value: '77,8 → 49,7 %', label: 'de zona ciega al aplicar el optimizador en el aula de ejemplo' },
      { value: '26 → 18', label: 'alumnos en riesgo, de 30' },
    ],
    stack: ['React', 'TypeScript', 'Three.js', 'FastAPI', 'NumPy', 'Open3D'],
    status: 'Funciona en local',
    links: [{ label: 'Código de AulaVision', href: 'https://github.com/R0otDrigo/aulavision' }],
    sceneTitle: 'aula-estandar',
    sceneHint: 'Arrastra al profesor y mira cómo cambia el piso.',
    sceneAlt: 'Un salón en miniatura con 30 alumnos. El piso se pinta de verde donde el profesor ve y de rojo donde no.',
    controls: [
      { id: 'optimizar', label: 'Optimizar' },
      { id: 'ojos', label: 'Ver con sus ojos' },
    ],
    readouts: [
      { id: 'ciega', label: 'Zona ciega', initial: '–' },
      { id: 'riesgo', label: 'Alumnos en riesgo', initial: '–' },
    ],
    scheme: {
      skyTop: '#0f8f7e', skyBottom: '#d9f0c4', rockLight: '#fbfff0', rockShade: '#2f7f7a',
      window: '#0d3438', text: '#f0fbf4', muted: '#9fcfc4', accent: '#ffb938',
    },
  },
  {
    id: 'kchimbos',
    ambience: 'kchimbos',
    name: 'K-chimbos',
    windowTitle: 'k-chimbos',
    lead: 'Una app para preparar el examen de admisión como si fuera un juego.',
    body: [
      'Simulacros con reloj, racha diaria y un ranking por ligas, de Bronce a Elite Cachimbo.',
      'Un ranking solo motiva si nadie hace trampa, así que corrige el servidor: durante el examen el teléfono nunca recibe la respuesta correcta. Si sales de la app tres veces, el intento se anula.',
    ],
    facts: [
      { value: '10', label: 'ligas para subir' },
      { value: '207', label: 'temas repartidos en 20 cursos' },
      { value: '3', label: 'salidas de la app anulan el intento' },
    ],
    stack: ['Flutter', 'Dart', 'Riverpod', 'Supabase', 'PostgreSQL'],
    status: 'En desarrollo',
    links: [],
    privateNote: 'Todavía no se publica y su código es privado.',
    sceneTitle: 'liga',
    sceneHint: 'Responde y sube de liga.',
    sceneAlt: 'Una escalera de diez escalones, uno por liga. Cada acierto enciende un escalón y hace crecer la llama de la racha.',
    controls: [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
      { id: 'c', label: 'C' },
    ],
    readouts: [
      { id: 'pregunta', label: 'Pregunta', initial: '–' },
      { id: 'liga', label: 'Liga', initial: 'Bronce' },
      { id: 'racha', label: 'Racha', initial: '0' },
    ],
    scheme: {
      skyTop: '#3d6bff', skyBottom: '#ff9d5c', rockLight: '#ffe0b8', rockShade: '#5a3fc0',
      window: '#1a1640', text: '#f4f2ff', muted: '#b3aed6', accent: '#ffc933',
    },
  },
  {
    id: 'dj',
    ambience: 'dj',
    name: 'DJ AUTO',
    windowTitle: 'dj-auto',
    lead: 'Un programa que mezcla tu música como un DJ, en tu propia PC y sin internet.',
    body: [
      'Separa cada canción en batería, bajo, melodía y voz. Después arma un puente donde los instrumentos de la segunda van reemplazando a los de la primera mientras el tempo cambia poco a poco.',
      'Antes de que suene, mide el resultado: si hay golpes desalineados o voces encimadas, lo descarta y prueba otra mezcla. Aprende de los votos que le doy.',
      'Su hermano público es mcp-dj, un servidor MCP con el que cualquier IA puede manejar Mixxx y VirtualDJ.',
    ],
    facts: [
      { value: '600', label: 'planes sorteados por cada fusión' },
      { value: '140', label: 'mezclas que califiqué una por una' },
      { value: '9', label: 'técnicas de mezcla' },
    ],
    stack: ['Python', 'PyTorch', 'Demucs', 'PySide6', 'MCP', 'C++'],
    status: 'En desarrollo',
    links: [{ label: 'Código de mcp-dj', href: 'https://github.com/R0otDrigo/mcp-dj' }],
    privateNote: 'El código de DJ AUTO es privado por ahora.',
    sceneTitle: 'puente',
    sceneHint: 'Baja o arrastra la aguja. Toca un carril para dejarlo solo.',
    sceneAlt: 'Dos canciones dibujadas como cuatro cintas de barras cada una. Al avanzar, los instrumentos de la segunda reemplazan a los de la primera.',
    controls: [{ id: 'remix', label: 'Otra mezcla' }],
    readouts: [
      { id: 'bpm', label: 'Tempo', initial: '96 BPM' },
      { id: 'plan', label: 'Plan elegido', initial: '1 de 600' },
    ],
    scheme: {
      skyTop: '#33204a', skyBottom: '#d9718f', rockLight: '#f3cfd2', rockShade: '#5b2f5e',
      window: '#22152c', text: '#fbeff4', muted: '#cfadc8', accent: '#ffd84a', night: 0.6,
    },
  },
  {
    id: 'plaza',
    ambience: 'plaza',
    name: 'Mi Plaza Docente',
    windowTitle: 'mi-plaza-docente',
    lead: 'Simulacros para docentes que postulan a su nombramiento o quieren subir de escala.',
    body: [
      'Trae 702 preguntas propias y también lee los exámenes oficiales: separa el PDF en preguntas dentro del celular, sin internet.',
      'Para decidir qué te toca repasar no usa IA. Calcula qué tan fresca tienes cada pregunta: un acierto la hace durar más días y un error la acorta.',
    ],
    facts: [
      { value: '702', label: 'preguntas propias con explicación' },
      { value: '361', label: 'exámenes oficiales enlazados con su clave' },
    ],
    stack: ['React', 'TypeScript', 'Capacitor', 'Dexie', 'Firebase', 'Cloudflare Workers'],
    status: 'En desarrollo',
    links: [],
    privateNote: 'El código es privado por ahora. No es una app oficial del Ministerio de Educación.',
    sceneTitle: 'repaso',
    sceneHint: 'Pasa una semana y mira qué se te olvida.',
    sceneAlt: 'Una ficha óptica en relieve. Cada círculo es una pregunta: se hunde y pierde color al olvidarse, y vuelve a subir cuando se repasa.',
    controls: [
      { id: 'semana', label: 'Pasa una semana' },
      { id: 'repasar', label: 'Repasar lo urgente' },
    ],
    readouts: [
      { id: 'dia', label: 'Día', initial: '0' },
      { id: 'recuerdas', label: 'Recuerdas', initial: '–' },
      { id: 'urgentes', label: 'Por repasar', initial: '–' },
    ],
    scheme: {
      skyTop: '#1f3f9e', skyBottom: '#f4c79a', rockLight: '#fbe8d2', rockShade: '#3f4f93',
      window: '#161a3a', text: '#f1f3ff', muted: '#a9afd0', accent: '#ffc93c',
    },
  },
  {
    id: 'reverde',
    ambience: 'reverde',
    name: 'ReVerde',
    windowTitle: 'reverde',
    lead: 'La propuesta de una sonda barata que dice dónde sembrar en suelos dañados por la minería.',
    body: [
      'La idea para Madre de Dios: clavar la sonda, medir el suelo y ver el terreno en rojo, amarillo y verde en el celular.',
      'Es un proyecto de concurso hecho en equipo, donde soy el líder técnico. Lo que ves es la presentación 3D interactiva; todavía no hay datos de campo.',
    ],
    facts: [
      { value: 'S/ 385', label: 'costo estimado del kit, por confirmar con cotizaciones' },
      { value: '17', label: 'escenas 3D en la presentación' },
    ],
    stack: ['Three.js', 'GSAP', 'JavaScript', 'ESP32 (diseño)'],
    status: 'Concepto y presentación interactiva',
    links: [{ label: 'Código de la presentación', href: 'https://github.com/R0otDrigo/ReVerde-ESP32' }],
    sceneTitle: 'parcela (simulación)',
    sceneHint: 'Toca el terreno para clavar la sonda.',
    sceneAlt: 'Una parcela en miniatura, mitad bosque y mitad arena minada. Al clavar la sonda, la zona se pinta según el estado del suelo.',
    controls: [
      { id: 'medir', label: 'Clavar la sonda' },
      { id: 'desarmar', label: 'Desarmar la sonda' },
    ],
    readouts: [
      { id: 'puntos', label: 'Puntos medidos', initial: '0' },
      { id: 'suelo', label: 'Suelo', initial: 'Sin medir' },
    ],
    scheme: {
      skyTop: '#1d6b47', skyBottom: '#e8d58a', rockLight: '#f3efc9', rockShade: '#2c6a55',
      window: '#0f2a22', text: '#f1f7ea', muted: '#a5c9b0', accent: '#e8c547',
    },
  },
  {
    id: 'rodfiles',
    ambience: 'rodfiles',
    name: 'rodfiles',
    windowTitle: 'rodfiles',
    lead: 'Mi escritorio en Kali Linux: bspwm, polybar y un script que lo instala completo.',
    body: [
      'bspwm reparte las ventanas solo: cada una nueva parte en dos el espacio de la anterior, y casi todo se maneja con el teclado. Esta web copia esa idea, junto con mis colores y las tres barras de arriba.',
      'La barra muestra mi IP y si la VPN está conectada, dos datos que conviene tener a la vista en un laboratorio.',
    ],
    facts: [
      { value: '17', label: 'paquetes que instala el script' },
      { value: '10', label: 'escritorios, los mismos que esta web' },
    ],
    stack: ['bspwm', 'sxhkd', 'Polybar', 'Kitty', 'Rofi', 'Zsh', 'Starship'],
    status: 'Lo uso a diario',
    links: [{ label: 'Ver mis dotfiles', href: 'https://github.com/R0otDrigo/rodfiles' }],
    sceneTitle: 'kali',
    sceneHint: 'Abre y cierra ventanas, o separa el escritorio por capas.',
    sceneAlt: 'Mi escritorio de Kali en miniatura: fondo de montaña oscura, tres barras y ventanas que se reparten el espacio. Se puede separar por capas.',
    controls: [
      { id: 'abrir', label: 'super + Enter' },
      { id: 'cerrar', label: 'super + W' },
      { id: 'capas', label: 'Ver por capas' },
    ],
    readouts: [
      { id: 'ventanas', label: 'Ventanas', initial: '–' },
      { id: 'foco', label: 'En foco', initial: '–' },
    ],
    scheme: {
      skyTop: '#101722', skyBottom: '#56646f', rockLight: '#a9bcc4', rockShade: '#1b2a38',
      window: '#1a1b26', text: '#c0caf5', muted: '#8f98c4', accent: '#7aa2f7', lamp: '#7dcfff', night: 0.8,
    },
  },
]
