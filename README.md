# Overlay Hardrack OBS — Twitch Stream Overlay

**Overlay Hardrack OBS** is the personal stream overlay for the Hardrack channel, built as a Nuxt 4
app that OBS renders as browser sources. Every route is one scene element — the main show layout,
the camera frame, the chat and screen frames, the "be right back" card, the pre-stream countdown and
the goodbye screen — and each scene is added to OBS as a Browser Source pointing at that route.

> **The on-stream copy stays in Spanish.** Headings such as `El Stream empieza en:` or
> `Volveré pronto` are what viewers read, so they keep their Spanish wording. This documentation,
> the commits and the changelog are in English, per the Lascar workspace rules.

The app renders with SSR and is styled with Tailwind 4 using a dark navy/gold neon palette; the
animated glow comes from the `neonText` and `frame-border` utilities in
[`app/assets/css/tailwind.css`](app/assets/css/tailwind.css). Camera, chat and screen areas are
framed placeholders — the actual capture lives in OBS, behind or below those frames.

---

## Quick path

```bash
cd overlay-hardrack-obs
bun install
bun run dev     # http://overlay-hardrack-obs.localhost:1355
```

Then, in OBS: **Sources → + → Browser**, paste the route URL, and size the source to your scene.

Prerequisites:

| Requirement | Why                                                    |
| :---------- | :----------------------------------------------------- |
| Bun 1.4     | The only package manager this project uses             |
| Node ≥ 24   | Portless (the dev proxy) declares `engines.node >= 24` |
| Docker      | Only for building or running the container image       |

---

## Scenes in OBS (routes)

Add each route as its own Browser Source. The `main` layout fills the viewport (a six-row, full
height grid with `overflow: hidden`), so give the source the resolution of your scene rather than a
small box — nothing scrolls.

| Route            | Use in OBS                      | What it shows                                                                              |
| :--------------- | :------------------------------ | :----------------------------------------------------------------------------------------- |
| `/`              | Full-screen starting scene      | Channel banner plus a full-width, full-height camera frame                                 |
| `/main-show`     | Main live scene                 | Banner, header camera frame, 21:9 screen frame, chat frame, footer with the social handles |
| `/countdown`     | Pre-stream countdown            | Banner and a five-minute countdown (`El Stream empieza en:`) driven by `useCountdown`      |
| `/be-right-back` | Short break                     | Banner and the `Volveré pronto` card                                                       |
| `/goodbye`       | End of stream                   | Banner and `El Stream ha finalizado: / ¡Muchas gracias a todos!`                           |
| `/testing`       | Development only — never in OBS | Calls `/api/auth/twitch/get-token` and dumps the response                                  |

## Components

| Component              | Role                                                                      |
| :--------------------- | :------------------------------------------------------------------------ |
| `Banner`               | Header strip: Hardrack mark plus the Don Web Cloud logo                   |
| `Cam/Frame`            | Empty framed box where OBS places the camera                              |
| `Screen/Frame`         | Empty 21:9 framed box for the game or desktop capture                     |
| `Chat/Frame`           | Empty framed box that sits behind the OBS chat source                     |
| `Social/Section`       | GitHub (`RageHardrack`) and Twitter (`@dragon_azul93`) handles with icons |
| `Brand/Title`          | Small brand text, currently unused by the pages                           |
| `Logo/Hardrack`        | Round gold mark around `public/img/logo.png`                              |
| `Logo/DonWeb`          | Don Web Cloud logo, light variant                                         |
| `Logo/DonWebInvertido` | Don Web Cloud logo, inverted variant (the one the banner uses)            |

Components come from Nuxt auto-imports; icons are the `@nuxt/icon` `<Icon>` component, with the
aliases (`github`, `twitter`, `menu`, …) declared in
[`app/app.config.ts`](app/app.config.ts).

## Project structure

The project uses the Nuxt 4 layout: everything Nuxt renders lives under `app/` (the `srcDir`), while
server code and static assets stay at the root.

| Path                | Holds                                                                                                    |
| :------------------ | :------------------------------------------------------------------------------------------------------- |
| `app/app.vue`       | Root component: `NuxtLayout` + `NuxtPage`                                                                |
| `app/app.config.ts` | Icon aliases and default icon size                                                                       |
| `app/assets/css`    | `tailwind.css`: the Tailwind import, the `@theme` palette and the neon utilities                         |
| `app/components`    | `Banner`, `Cam/Frame`, `Screen/Frame`, `Chat/Frame`, `Social/Section`, `Brand/Title` and the three logos |
| `app/composables`   | `useCountdown` (a client-side interval started on mount)                                                 |
| `app/layouts`       | `default` and the full-viewport `main` grid                                                              |
| `app/pages`         | One file per OBS scene (`index`, `main-show`, `countdown`, `be-right-back`, `goodbye`, `testing`)        |
| `server/`           | Nitro routes (`api/`) and the Twitch token service                                                       |
| `interfaces/`       | TypeScript types shared with the server code                                                             |
| `vendors/`          | `tmi.js` wrapper used by the chat-bot routes                                                             |
| `public/`           | Favicon and the logo images the pages reference                                                          |
| `nuxt.config.ts`    | Modules (`@nuxt/icon`, `@pinia/nuxt`), the Tailwind Vite plugin, `compatibilityDate`, runtime config     |

`~` and `@` point at `app/`, so `~/assets/css/tailwind.css` resolves to `app/assets/css/tailwind.css`.
`~~` and `@@` point at the project root, which is how `server/` reaches `interfaces/` and `vendors/`.

`nuxt.config.ts` also sets `compatibilityDate`, declares `"type": "module"` in `package.json`, and
turns Nuxt DevTools off: OBS loads these routes from the dev server too, and the floating DevTools
badge would land in the captured scene.

## Server API

Server routes under `server/`:

| Method + route                   | What it does                                                                                                       |
| :------------------------------- | :----------------------------------------------------------------------------------------------------------------- |
| `GET /api/auth/twitch/get-token` | Requests a Twitch app access token (`grant_type=client_credentials`) with the client id and secret.                |
| `GET /api/chat-bot/init`         | Connects `tmi.js` to the `hardrack` channel and registers a message handler; answers `Bot activado correctamente`. |
| `GET /api/chat-bot/stop`         | Disconnects the chat client; answers `Bot desactivado correctamente`.                                              |

`server/services/twitchServices.ts` holds the token client and `vendors/tmi.ts` wraps `tmi.js` as a
class with a single exported `TmiClient` instance (channel `hardrack`). The chat handler only knows
`!dice`, and its reply is still a placeholder string.

## Environment variables

Set these as names only — values belong in an untracked `.env` (already gitignored) or in the
runtime environment, never in git:

| Name                   | Used by                          | Purpose                                                   |
| :--------------------- | :------------------------------- | :-------------------------------------------------------- |
| `TWITCH_CLIENT_ID`     | `server/services/twitchServices` | Twitch application client id                              |
| `TWITCH_CLIENT_SECRET` | `server/services/twitchServices` | Twitch application client secret                          |
| `TWITCH_OAUTH_URL`     | `server/services/twitchServices` | Full URL of the Twitch token endpoint the server posts to |

The OBS scenes render without them; only the Twitch token and chat-bot routes need the three values.

## Commands

```bash
bun run dev        # Dev server behind Portless (plain HTTP, port 1355)
bun run dev:http   # Identical to `dev` — both serve plain HTTP
bun run build      # Production build into .output/
bun run generate   # Static prerender of every route into .output/public
bun run preview    # Serve the built output on port 3000
bun x nuxi typecheck       # Vue + TypeScript check over the whole project
bun run format     # Prettier over **/*.{ts,vue,js,json,css,md,yml,yaml}
bun x prettier --check .   # Verify formatting and import order without writing
```

Ports, in short:

| Situation                  | URL                                          |
| :------------------------- | :------------------------------------------- |
| `bun run dev` / `dev:http` | `http://overlay-hardrack-obs.localhost:1355` |
| Same, without Portless     | `http://localhost:3001` (fallback port)      |
| Built output / container   | `http://localhost:3000`                      |

Nuxt 4 already honours the `PORT` that Portless assigns, so the dev server lands on Portless's own
port without help. `nuxt.config.ts` still sets `devServer.port: Number(process.env.PORT) || 3001`,
which now only pins the fallback: a bare `bun x nuxt dev` (no Portless, no `PORT`) serves on 3001
instead of Nuxt's default 3000.

## Formatting

Prettier with the Lascar import ramp: framework/core imports first (`vue`, `pinia`, Nuxt), then
third-party modules, then internal `~/`, `@/` and relative imports, each group separated by a blank
line and sorted by length. Configuration lives in [`.prettierrc`](.prettierrc), exclusions in
[`.prettierignore`](.prettierignore). `bun run format` covers TypeScript, Vue, JavaScript, JSON, CSS
and also Markdown and YAML, so the docs and `docker-compose.yml` stay formatted too. There is no
ESLint step.

## Tech stack

| Layer           | Technology                                                                                                                                                                          |
| :-------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework       | [Nuxt 4.7.1](https://nuxt.com/) (Vue 3.5, Vite 8, Nitro 2, SSR, auto-imports, `app/` as `srcDir`)                                                                                   |
| State           | [Pinia](https://pinia.vuejs.org/) 4.1.0 through `@pinia/nuxt` 1.0.3 (no pin, no store defined yet)                                                                                  |
| Styles          | [Tailwind CSS](https://tailwindcss.com/) 4.3.5 via `@tailwindcss/vite` 4.3.5; the palette and the neon utilities live in `app/assets/css/tailwind.css` as an `@theme` block         |
| Icons           | `@nuxt/icon` 2.6.5 (Iconify, `mdi:` and `fa:` aliases in `app/app.config.ts`)                                                                                                       |
| Twitch chat     | `tmi.js` 1.8.5 (+ `@types/tmi.js` 1.8.6)                                                                                                                                            |
| Dates           | `dayjs` 1.11.23 (declared; not imported by any source yet)                                                                                                                          |
| Types           | `typescript` 5.9.3 with `vue-tsc` 3.4.1 and `@types/node` 26.6.11 — **TypeScript pinned below 7**: `vue-tsc` still loads `typescript/lib/tsc`, which TypeScript 7 no longer exports |
| Package manager | [Bun](https://bun.sh/) 1.4 (`packageManager: bun@1.4.0`, `bun.lock`)                                                                                                                |
| Local ports     | [Portless](https://portless.org/) `^0.19.0` — `PORTLESS_PORT=1355 PORTLESS_HTTPS=0 portless run …`                                                                                  |
| Formatting      | Prettier `^3.10.2` + `@trivago/prettier-plugin-sort-imports` `^6.1.0`                                                                                                               |
| Container       | `oven/bun:1.4.0-alpine` (deps, build and runtime stages)                                                                                                                            |

## Branching and releases

The project follows GitFlow with two long-lived branches:

| Branch | Role                                                             |
| :----- | :--------------------------------------------------------------- |
| `dev`  | Integration. Feature and fix branches start here and merge back. |
| `main` | Production. It only moves through a merged release PR.           |

- `feat/*` and `fix/*` branch off `dev`; `hotfix/*` branches off `main`, is PR'd into `main` and
  then merged back into `dev`.
- Nothing reaches `main` except through a release PR — never push to it directly.
- Changes are collected in the `[Unreleased]` section of [`CHANGELOG.md`](CHANGELOG.md). A release
  moves those entries under `## [X.Y.Z] - YYYY-MM-DD`; no version has been released yet.

## Deployment (Docker Compose)

Two files drive the container setup:

- [`Dockerfile`](Dockerfile): three `oven/bun:1.4.0-alpine` stages — install with
  `bun install --frozen-lockfile`, build with `bun run build`, then run the Nitro server with
  `bun .output/server/index.mjs` on port 3000 as the unprivileged `bun` user.
- [`docker-compose.yml`](docker-compose.yml): an `app` service that builds that Dockerfile, publishes
  `3000:3000` and passes `TWITCH_OAUTH_URL`, `TWITCH_CLIENT_ID` and `TWITCH_CLIENT_SECRET` from the
  environment; plus an `nginx:stable` service that publishes port 80 and mounts
  [`nginx/default.conf`](nginx/default.conf), which proxies to `app:3000`.

Build the image on its own:

```bash
docker build -t hardrack-twitch-overlay .
```

> The nginx sidecar is not usable as committed: its config listens on `8081` while Compose publishes
> port 80, and `$DOMAIN` is never provided. See Known issues.

## Known issues

Found while importing the project into the Lascar workspace; deliberately left unfixed here.

| Issue                    | Detail                                                                                                                                                |
| :----------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/hello` returns 500 | `server/api/hello.ts` is an empty file, so the route has no handler.                                                                                  |
| nginx port mismatch      | `nginx/default.conf` listens on `8081`, Compose publishes `80:80`, and `server_name $DOMAIN` is unset.                                                |
| Compose file version     | `docker-compose.yml` still declares the obsolete `version: '3'` field.                                                                                |
| Placeholder chat command | The `!dice` reply is the literal string `You rolled a $hello`.                                                                                        |
| Dev-only error overlay   | Without Twitch credentials `/api/auth/twitch/get-token` fails, so `/testing` shows Nuxt's dev error overlay — that page never reaches OBS.            |
| Unused scaffolding       | `dayjs` is a dependency no file imports, `app/utils/index.ts` is empty, and `@pinia/nuxt` registers its default `stores/` directory, which is absent. |
