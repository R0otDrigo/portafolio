// English version of content.ts. Colors, ids and links stay there; only the words live here.
import type { WorkspaceId } from './content'

export interface ProjectText {
  lead: string
  body: string[]
  /** One entry per item in content.ts, in the same order. */
  facts: { value?: string; label: string }[]
  stack?: string[]
  status: string
  links?: string[]
  privateNote?: string
  sceneTitle: string
  sceneHint: string
  sceneAlt: string
  controls: string[]
  readouts: { label: string; initial?: string }[]
}

export const homeEn = {
  lead: 'I’m Rodrigo Estefanero. I build apps and tools end to end, from the database to the screen.',
  body: 'I study Systems Engineering at UNSA in Arequipa, Peru, and I’m getting into cybersecurity. These are my projects, with what I used in each one and how I protect the data.',
}

export const profileEn = {
  lead: 'I develop software in Arequipa, Peru, and study Systems Engineering at UNSA.',
  body: [
    'I write software end to end, from the database to the screen. I care about how the things I build can fail, security most of all.',
    'I practice cybersecurity in labs and CTFs. I work on Arch Linux with Hyprland and a shell I wrote myself.',
  ],
  groups: ['Languages', 'Web', 'Mobile', 'Data', 'Systems', 'Security'],
  /** Names that change in English. The rest are the same in both languages. */
  items: {
    'Permisos por fila (RLS)': 'Row-level security (RLS)', 'Reglas de Firestore': 'Firestore rules', 'OAuth con PKCE': 'OAuth with PKCE', 'HMAC y JWT': 'HMAC and JWT',
  } as Record<string, string>,
  security: [
    { name: 'K-chimbos', text: 'During an exam, the correct answer never reaches the phone. The server does the grading.' },
    { name: 'Solcito', text: 'Drops notifications from other apps without reading them, blocks screenshots, and unlocks with a fingerprint or PIN.' },
    { name: 'Mi Plaza Docente', text: 'The server verifies the signature on the Google token, limits attempts per network, and stores the IP only as an HMAC.' },
    { name: 'This site', text: 'No cookies and no trackers. Type “fingerprint” in the terminal to see what any page can learn about you.' },
  ],
  also: [
    'Simulates Arequipa’s buses in real time on real streets. Five of us built it for a course, in C++ and Qt.',
    'Paste a job posting to your AI agent and it writes the résumé, the cover letter and the message. If a number didn’t come from something you said, it doesn’t get through.',
  ],
}

export const projectsEn: Partial<Record<WorkspaceId, ProjectText>> = {
  solcito: {
    lead: 'Reads the alert for every payment you get through Yape, Peru’s mobile wallet, and tells you how much came in and went out this month.',
    body: [
      'It’s for people who get paid by phone and don’t want to keep a notebook. It logs each amount and can say it out loud while you serve customers.',
      'Android hands it every notification, but Solcito drops the ones that aren’t from Yape before reading them. It never asks for internet access, so your payments stay on the phone.',
    ],
    facts: [{ label: 'data sent off the phone' }, { label: 'automated tests' }],
    status: 'In development',
    privateNote: 'The code is private for now. This is an independent app, not affiliated with Yape or BCP.',
    sceneTitle: 'alerts',
    sceneHint: 'Send a payment or some other notification.',
    sceneAlt: 'A phone in front of a green horizon. Payment alerts pass the filter and lift a yellow sun; every other notification is thrown away unopened.',
    controls: ['Get a payment', 'Get another alert', 'Log an expense'],
    readouts: [{ label: 'In' }, { label: 'Out' }, { label: 'Dropped unread' }],
  },
  aula: {
    lead: 'Draw a classroom and it paints in red whatever the teacher can’t see.',
    body: [
      'Students, furniture and columns block the view. AulaVision traces the line of sight to every point in the room, flags the students who are barely seen, and suggests where to stand and for how long.',
      'It also imports 3D scans and builds the floor plan from a video. Everything runs locally.',
    ],
    facts: [{ value: '77.8 → 49.7%', label: 'blind area after running the optimizer on the sample classroom' }, { label: 'students at risk, out of 30' }],
    status: 'Works locally',
    links: ['AulaVision code'],
    sceneTitle: 'standard-classroom',
    sceneHint: 'Drag the teacher and watch the floor change.',
    sceneAlt: 'A miniature classroom with 30 students. The floor turns green where the teacher can see and red where they can’t.',
    controls: ['Optimize', 'See through their eyes'],
    readouts: [{ label: 'Blind area' }, { label: 'Students at risk' }],
  },
  kchimbos: {
    lead: 'An app that turns studying for Peru’s university entrance exams into a game.',
    body: [
      'Timed mock exams, a daily streak, and a ranking by league, from Bronze to Elite Cachimbo (a cachimbo is a first-year student).',
      'A ranking only motivates people if nobody cheats, so the server does the grading: during the exam the phone never receives the correct answer. Leave the app three times and the attempt is void.',
    ],
    facts: [{ label: 'leagues to climb' }, { label: 'topics across 20 subjects' }, { label: 'exits from the app void the attempt' }],
    status: 'In development',
    privateNote: 'Not released yet, and the code is private.',
    sceneTitle: 'league',
    sceneHint: 'Answer to move up a league.',
    sceneAlt: 'A staircase with ten steps, one per league. Each right answer lights a step and makes the streak flame grow.',
    controls: ['A', 'B', 'C'],
    readouts: [{ label: 'Question' }, { label: 'League', initial: 'Bronze' }, { label: 'Streak' }],
  },
  dj: {
    lead: 'A program that mixes your music like a DJ, on your own PC and offline.',
    body: [
      'It splits each song into drums, bass, melody and vocals. Then it builds a bridge where the second song’s instruments replace the first one’s while the tempo shifts little by little.',
      'Before anything plays, it measures the result: if beats are off or vocals overlap, it throws the mix away and tries another. It learns from the votes I give it.',
      'Its public sibling is mcp-dj, an MCP server that lets any AI control Mixxx and VirtualDJ.',
    ],
    facts: [{ label: 'plans drawn for each blend' }, { label: 'mixes I rated one by one' }, { label: 'mixing techniques' }],
    status: 'In development',
    links: ['mcp-dj code'],
    privateNote: 'The DJ AUTO code is private for now.',
    sceneTitle: 'bridge',
    sceneHint: 'Drop or drag the needle. Tap a lane to solo it.',
    sceneAlt: 'Two songs drawn as four ribbons of bars each. As it moves forward, the second song’s instruments replace the first one’s.',
    controls: ['Another mix'],
    readouts: [{ label: 'Tempo' }, { label: 'Chosen plan', initial: '1 of 600' }],
  },
  plaza: {
    lead: 'Mock exams for Peruvian teachers applying for a permanent post or a higher pay grade.',
    body: [
      'It comes with 702 original questions and also reads the official exams, splitting the PDF into questions on the phone, with no internet.',
      'It doesn’t use AI to decide what you should review. It works out how fresh each question is in your memory: a right answer makes it last more days and a wrong one cuts it short.',
    ],
    facts: [{ label: 'original questions with explanations' }, { label: 'official exams linked with their answer keys' }],
    status: 'In development',
    privateNote: 'The code is private for now. This is not an official app of Peru’s Ministry of Education.',
    sceneTitle: 'review',
    sceneHint: 'Let a week go by and see what you forget.',
    sceneAlt: 'An answer sheet in relief. Each circle is a question: it sinks and fades as you forget it, and rises again when you review it.',
    controls: ['Skip a week', 'Review what’s urgent'],
    readouts: [{ label: 'Day' }, { label: 'You remember' }, { label: 'To review' }],
  },
  reverde: {
    lead: 'A proposal for a cheap probe that tells you where to plant in soil damaged by mining.',
    body: [
      'The idea for Madre de Dios, in the Peruvian Amazon: push the probe in, measure the soil, and see the land in red, yellow and green on your phone.',
      'It’s a team project for a competition, and I’m the technical lead. What you see is the interactive 3D presentation; there is no field data yet.',
    ],
    facts: [{ label: 'estimated cost of the kit in soles, still to be confirmed with quotes' }, { label: '3D scenes in the presentation' }],
    stack: ['Three.js', 'GSAP', 'JavaScript', 'ESP32 (design)'],
    status: 'Concept and interactive presentation',
    links: ['Presentation code'],
    sceneTitle: 'plot (simulation)',
    sceneHint: 'Tap the ground to push the probe in.',
    sceneAlt: 'A miniature plot of land, half forest and half mined sand. When the probe goes in, the area is colored by the state of the soil.',
    controls: ['Push the probe in', 'Take the probe apart'],
    readouts: [{ label: 'Points measured' }, { label: 'Soil', initial: 'Not measured' }],
  },
  ghostshell: {
    lead: 'My Arch Linux desktop. I wrote the bar, the island, the launcher and the lock screen myself.',
    body: [
      'Hyprland lays out the windows and Ghostshell draws the rest. Other desktops split that work between Waybar, Rofi, swaync, hyprlock and hyprpaper.',
      'When I change the wallpaper, the colors of the whole system come from the picture. They do here too: press “Change wallpaper” and watch the volcano. The bar at the top and its island are copies of mine.',
    ],
    facts: [{ value: '4,800', label: 'lines of QML, more or less' }, { label: 'programs it replaces' }],
    status: 'I use it every day',
    links: ['See my dotfiles'],
    sceneTitle: 'desktop',
    sceneHint: 'Change the wallpaper, open windows or pull the layers apart.',
    sceneAlt: 'My desktop in miniature: the Misti volcano as wallpaper, a black bar with an island in the middle, and windows sharing the space. Changing the wallpaper changes the colors of the whole site.',
    controls: ['Change wallpaper', 'super + Enter', 'super + Q', 'See the layers'],
    readouts: [{ label: 'Wallpaper' }, { label: 'Windows' }, { label: 'Focused' }],
  },
}
