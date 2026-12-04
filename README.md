# Sleep Reminder

A tiny, free, offline Android companion app. A chibi boy lives on the phone: his outfit, pose and
background follow the real time of day, he reacts when you poke him, and he sends cute Vietnamese
reminders to the Android notification bar at fixed moments of the day. No server, no account, no
background service, no cost.

The app is a small TypeScript web app (Vite, no UI framework). The same build runs in the browser as a
web preview and inside Android through Capacitor. Notifications are scheduled locally by the OS; all
data stays on the device.

## Review locally

The web preview runs only on your own computer; it is not published anywhere. Both servers bind to
127.0.0.1 on a fixed port and stop with an error if the port is busy.

- Development server with live reload: `npm run dev`, then open http://127.0.0.1:5173/?debug=1
- Production build: `npm run build && npm run preview`, then open http://127.0.0.1:4173/
  (add `?debug=1` for the debug panel)

Debug URL parameters (web preview only, never in the Android build):

- `?debug=1` shows the debug panel
- `&at=YYYY-MM-DDTHH:MM` starts at that local time, e.g. `?debug=1&at=2026-12-04T19:00`
- `&speed=N` runs the clock N times faster, e.g. `&speed=60`
- `&seed=<hex>` uses a fixed seed for this page load, so daily choices are reproducible

## Status

Foundation (gate G1): tooling, contracts, the app shell and working stubs for every area. The real
character, scenes, schedule, notifications and Android app follow; see
[docs/PROGRESS.md](docs/PROGRESS.md).

## Development

Requires Node.js 24 or newer.

```sh
npm ci
npm run dev        # http://127.0.0.1:5173/
```

| Script                   | What it does                                                                             |
| ------------------------ | ---------------------------------------------------------------------------------------- |
| `npm run dev`            | Vite dev server on http://127.0.0.1:5173/                                                |
| `npm run build`          | Production build into `dist/` (`VITE_TARGET=web` or `android`)                           |
| `npm run preview`        | Serves `dist/` on http://127.0.0.1:4173/                                                 |
| `npm run lint`           | ESLint, including the rule that forbids reading the time directly                        |
| `npm run format`         | Prettier (write); `npm run format:check` only checks                                     |
| `npm run typecheck`      | TypeScript, strict                                                                       |
| `npm run test`           | Unit tests (Vitest + jsdom + fake-indexeddb)                                             |
| `npm run e2e`            | End-to-end tests (Playwright, 390 × 844 touch viewport) on port 4173 or `E2E_PORT`       |
| `npm run check:denylist` | No secrets, tokens, local paths, real e-mail addresses or keystores in files and commits |
| `npm run check:lockfile` | No registry URLs or `resolved` fields in `package-lock.json`                             |
| `npm run check:size`     | Code (JS, CSS, HTML, fonts) ≤ 150 KB gzip; each image ≤ 350 KB, all images ≤ 6 MB        |
| `npm run verify`         | Lint, format check, typecheck, unit tests, build and all checks                          |

Every change is validated with `npm ci && npm run verify && npm run e2e`.

`npm run e2e` always builds this checkout and serves it on http://127.0.0.1:4173/. It never reuses a
server that is already running there (it may belong to another worktree): if the port is busy, the run
fails. To use another port, set `E2E_PORT` (1024–65535), e.g. `E2E_PORT=4180 npm run e2e`, or in
PowerShell `$env:E2E_PORT = '4180'; npm run e2e`.

`check:denylist` also scans the message and author/committer identity of every commit reachable from
`HEAD`, and applies private patterns (company, account, machine and host names) from an untracked
`.denylist.local`, one case-insensitive regex per line, in this checkout and in the main worktree, so
every linked worktree inherits the main checkout's list. Findings show the file or commit, line,
column and rule; matched text is never printed.

## Documentation

- [AGENTS.md](AGENTS.md): rules for everyone working on the repository
- [docs/PROJECT.md](docs/PROJECT.md): vision, daily timeline, features and acceptance criteria
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): stack, contracts, algorithms and decisions
- [docs/PROGRESS.md](docs/PROGRESS.md): task board, gates, ownership and risks
- [docs/handoff/README.md](docs/handoff/README.md): how to continue the project
- [ATTRIBUTIONS.md](ATTRIBUTIONS.md): third-party art, fonts and sounds

## Privacy

The app makes no network requests and has no analytics. Settings, the outfit choice and the sleep
diary are stored only on the device.
