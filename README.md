# R0otDrigo's portfolio

My personal site: a 3D Linux desktop where each project gets its own workspace, with an interactive scene, its own colors and its own music. It looks like Ghostshell, the shell I wrote for my Arch Linux and Hyprland setup: a black bar with an island in the middle that opens when something changes.

[Open it in English](https://rodrigo-estefanero.vercel.app/en/) or [in Spanish](https://rodrigo-estefanero.vercel.app).

![Home workspace: the name R0otDrigo in front of the Misti volcano at night, with a terminal below](public/og-en.jpg)

## What's inside

There are ten workspaces: home, profile, contact and seven projects.

| Project | What it is | What you can do in the scene |
|---|---|---|
| Solcito | Android app that adds up payment alerts from Yape, a Peruvian mobile wallet | Send it alerts and see which ones it throws away unread |
| [AulaVision](https://github.com/R0otDrigo/aulavision) | Shows what a teacher can't see in a classroom | Drag the teacher and watch the floor change color |
| K-chimbos | Study app for Peruvian university entrance exams | Answer questions to climb the leagues |
| DJ AUTO and [mcp-dj](https://github.com/R0otDrigo/mcp-dj) | Automatic mixing, plus an MCP server for DJ software | Scrub through a mix and solo each part |
| Mi Plaza Docente | Mock exams for Peruvian teachers | Skip a week and see what you'd forget |
| [ReVerde](https://github.com/R0otDrigo/ReVerde-ESP32) | Concept for a soil probe, made with a team | Measure a plot of land or take the probe apart |
| [Ghostshell](https://github.com/R0otDrigo/rodfiles-hyprland) | My Arch Linux desktop: Hyprland and a shell written in QML | Change the wallpaper, which recolors the whole site, or pull the desktop apart into layers |

The AulaVision and ReVerde scenes reuse code from their public repos. The code of Solcito, K-chimbos, DJ AUTO and Mi Plaza Docente is private for now, so their scenes are models I made for this site with sample data.

![AulaVision workspace: a miniature classroom with the areas the teacher can't see in red](.github/media/aulavision.jpg)

![Ghostshell workspace: the desktop pulled apart into wallpaper, windows and bar](.github/media/ghostshell.jpg)

There is also a flag hidden on the site. The terminal on the home workspace checks it, and typing `hint` gets you started.

## Getting around

| Key | Action |
|---|---|
| `1` to `9`, `0` | Jump to a workspace |
| Left and right arrows, or scroll | Next or previous workspace |
| `/` or `Ctrl+K` | Open the menu |
| `M` | Turn the music on or off |

## Running it

You need Node 22.12 or newer.

```bash
npm install
npm run dev       # http://localhost:5173, English at /en/
npm run build     # type-checks, then writes dist/
npm run preview   # serves dist/ with the production security headers
```

To work on one scene without the rest of the desktop, open `http://localhost:5173/lab.html?scene=aula`.

## How it works

It uses TypeScript, Three.js, GSAP, Lenis and Vite, with no UI framework.

- The windows are HTML placed over the WebGL canvas with CSS 3D transforms, so you can select text and tab through links.
- Vite writes all the content into the HTML at build time. Without JavaScript or WebGL, the site still works as a regular page.
- Each project scene is a separate file that loads when you get close to its workspace, then renders into a texture inside its window.
- Each workspace has its own track, a two-minute house loop at 120 BPM. The tracks are produced offline by the scripts in `musica/`: SuperCollider plays the drums, bass and pads, and Python adds recorded instruments, mixes and masters.
- The site downloads a track when you reach its workspace. All of them follow the same clock, so the change lands on the beat.
- If your system asks for reduced motion, the camera jumps straight to each workspace and the icons stay still.

## Security

- There are no cookies, analytics or third-party requests.
- The Content Security Policy starts from `default-src 'none'` and allows only the site's own files, with no inline scripts or styles. The headers are in [`vercel.json`](vercel.json).
- The `fingerprint` command lists what any page can read about your browser. Nothing is stored or sent.

If you find a vulnerability, write to the address in [`security.txt`](public/.well-known/security.txt).

## Where things are

| Path | What it has |
|---|---|
| `src/data/content.ts`, `content.en.ts` | All the text, in Spanish and English |
| `src/data/render.ts` | Turns that text into HTML |
| `src/data/icons.ts` | Technology icons, split into parts so they can move |
| `src/core/` | Desktop, window layout, wallpaper, menu and terminal |
| `src/scenes/` | One scene per project |
| `src/audio/` | Audio player, finished tracks and sound effects |
| `musica/` | Scripts that compose, mix and check the music |

To add a project, write its text in both content files, create its scene in `src/scenes/`, and register it in `src/scenes/registry.ts`. The build fails if the English version is missing something. Code comments are in Spanish.

## Credits

The typefaces are Handjet, Onest and Martian Mono, installed from Fontsource. Most of the technology logos come from Simple Icons and belong to their owners.

The recorded instruments come from [VCSL](https://github.com/sgossner/VCSL) and [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE), both CC0, and from [jRhodes3d](https://github.com/sfzinstruments/jlearman.jRhodes3d) by jlearman, used under a Creative Commons Attribution license. The Rhodes samples were retuned and processed for these tracks.
