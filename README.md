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

| Route            | Use in OBS                 | What it shows                                                                              |
| :--------------- | :------------------------- | :----------------------------------------------------------------------------------------- |
| `/`              | Full-screen starting scene | Channel banner plus a full-width, full-height camera frame                                 |
| `/main-show`     | Main live scene            | Banner, header camera frame, 21:9 screen frame, chat frame, footer with the social handles |
| `/countdown`     | Pre-stream countdown       | Banner and a five-minute countdown (`El Stream empieza en:`) driven by `useCountdown`      |
| `/be-right-back` | Short break                | Banner and the `Volveré pronto` card                                                       |
| `/goodbye`       | End of stream              | Banner and `El Stream ha finalizado: / ¡Muchas gracias a todos!`                           |

## Components

| Component              | Role                                                                      |
| :--------------------- | :------------------------------------------------------------------------ |
| `Banner`               | Header strip: Hardrack mark plus the Don Web Cloud logo                   |
| `Cam/Frame`            | Empty framed box where OBS places the camera                              |
| `Screen/Frame`         | Empty 21:9 framed box for the game or desktop capture                     |
| `Chat/Frame`           | Empty framed box that sits behind the OBS chat source                     |
| `Social/Section`       | GitHub (`RageHardrack`) and Twitter (`@dragon_azul93`) handles with icons |
| `Logo/Hardrack`        | Round gold mark around `public/img/logo.png`                              |
| `Logo/DonWebInvertido` | Don Web Cloud logo the banner shows                                       |

Components come from Nuxt auto-imports; icons are the `@nuxt/icon` `<Icon>` component, with the
two aliases the pages use (`github`, `twitter`) declared in
[`app/app.config.ts`](app/app.config.ts).

## Project structure

The project uses the Nuxt 4 layout: everything Nuxt renders lives under `app/` (the `srcDir`), while
server code and static assets stay at the root.

| Path                | Holds                                                                                                                      |
| :------------------ | :------------------------------------------------------------------------------------------------------------------------- |
| `app/app.vue`       | Root component: `NuxtLayout` + `NuxtPage`                                                                                  |
| `app/app.config.ts` | The two icon aliases and the default icon size                                                                             |
| `app/assets/css`    | `tailwind.css`: the Tailwind import, the `@theme` palette and the neon utilities                                           |
| `app/components`    | `Banner`, `Cam/Frame`, `Screen/Frame`, `Chat/Frame`, `Social/Section` and the `Logo/Hardrack`/`Logo/DonWebInvertido` marks |
| `app/composables`   | `useCountdown` (a client-side interval started on mount)                                                                   |
| `app/layouts`       | The full-viewport `main` grid every page uses                                                                              |
| `app/pages`         | One file per OBS scene (`index`, `main-show`, `countdown`, `be-right-back`, `goodbye`)                                     |
| `server/`           | Nitro routes (`api/`), the API key guard (`middleware/`) and its pure helpers (`utils/apiKey.ts`)                          |
| `interfaces/`       | TypeScript types shared with the server code                                                                               |
| `vendors/`          | `tmi.js` wrapper used by the chat-bot routes                                                                               |
| `tests/`            | `bun test` suite: unit tests for the API key helpers plus HTTP checks against a built `.output/`                           |
| `public/`           | Favicon and the logo images the pages reference                                                                            |
| `nuxt.config.ts`    | Modules (`@nuxt/icon`), the Tailwind Vite plugin, `compatibilityDate`, runtime config                                      |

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

Without the three `NUXT_TWITCH_*` variables below, `get-token` answers 500 with a generic message
naming them (no credentials, no token URL); nothing in the OBS scenes depends on it.

### The API is closed by default

The overlay is publicly reachable, so **every route under `/api/` requires a shared secret**
(`NUXT_OVERLAY_API_KEY`). The OBS pages stay public — only `/api/*` is checked, so no Browser Source
needs a key.

`server/middleware/api-key-guard.ts` runs before every request, lets non `/api/` paths through, and
compares the key the caller sent with the configured one through `crypto.timingSafeEqual` on
equal-length byte buffers (`server/utils/apiKey.ts`). The key is accepted in three carriers, in this
order of precedence:

| Where                          | How                                      |
| :----------------------------- | :--------------------------------------- |
| `x-overlay-key` header         | `curl -H "x-overlay-key: $KEY" …`        |
| `Authorization: Bearer` header | `curl -H "Authorization: Bearer $KEY" …` |
| `key` query parameter          | `curl "…/api/chat-bot/stop?key=$KEY"`    |

```bash
# Start the chat bot, then stop it again (key in a variable, never in git)
curl -H "x-overlay-key: $NUXT_OVERLAY_API_KEY" https://overlay.dragon-azul.dev/api/chat-bot/init
curl -H "x-overlay-key: $NUXT_OVERLAY_API_KEY" https://overlay.dragon-azul.dev/api/chat-bot/stop
```

| Situation                                  | Status | Answer                                                      |
| :----------------------------------------- | :----- | :---------------------------------------------------------- |
| Key missing, wrong, or of the wrong length | `401`  | `Unauthorized` and a message naming the three key carriers  |
| `NUXT_OVERLAY_API_KEY` not set at runtime  | `503`  | `Service Unavailable`: the API fails closed instead of open |
| Key correct                                | route  | The route's usual JSON                                      |

The guard never logs the key and never echoes it back. As soon as it reads the key it removes every
`key` query parameter from the request the rest of the server sees, so a `?key=` value cannot
reappear in an error body, an error log line or a handler (`stripApiKeyQuery` in
`server/utils/apiKey.ts`). Any failure inside the Twitch token service becomes a controlled 500 with
a generic message for the same reason: the caught fetch error carries the token request query, which
includes `client_secret`.

Prefer the header over `?key=`: a key in a URL also lands in browser history, proxy logs and
referrers. Reach the API over HTTPS only.

## Environment variables

Set these as names only — values belong in an untracked `.env` (already gitignored) or in the
runtime environment, never in git:

| Name                        | Used by                           | Purpose                                                   |
| :-------------------------- | :-------------------------------- | :-------------------------------------------------------- |
| `NUXT_OVERLAY_API_KEY`      | `server/middleware/api-key-guard` | Shared secret every `/api/*` route requires               |
| `NUXT_TWITCH_CLIENT_ID`     | `server/services/twitchServices`  | Twitch application client id                              |
| `NUXT_TWITCH_CLIENT_SECRET` | `server/services/twitchServices`  | Twitch application client secret                          |
| `NUXT_TWITCH_OAUTH_URL`     | `server/services/twitchServices`  | Full URL of the Twitch token endpoint the server posts to |

The `NUXT_` prefix is Nuxt's runtime-config override convention: `NUXT_TWITCH_CLIENT_ID` fills
`runtimeConfig.twitchClientId`, `NUXT_OVERLAY_API_KEY` fills `runtimeConfig.overlayApiKey`, and so
on. Only keys declared in `nuxt.config.ts` can be overridden.

The token endpoint key is spelled `twitchOauthUrl`, not `twitchOAuthUrl`. Nitro derives the
environment name with `snakeCase`, which splits `OAuth` into `O_AUTH`: with camel-cased `OAuth` the
key would only honour `NUXT_TWITCH_O_AUTH_URL` and silently ignore the documented name.

`nuxt.config.ts` declares all four with an **empty default** on purpose. The values are read when
the server starts, not when the bundle is built, which is what the CI-built GHCR image needs: it is
built without secrets and receives them from the deployment environment. Reading
`process.env.TWITCH_*` in `nuxt.config.ts` inlined whatever the build machine happened to have, so
the shipped image carried empty (or wrong) credentials. The bare `TWITCH_CLIENT_ID`,
`TWITCH_CLIENT_SECRET`, `TWITCH_OAUTH_URL` and `OVERLAY_API_KEY` spellings are **not** read any
more — use the `NUXT_` names, or nothing is configured. The root Lascar Compose file does exactly
that mapping from its own `.env` names (see [Deployment](#production-the-lascar-vps)).

The OBS scenes render without any of these. The Twitch routes need the three Twitch values; every
`/api/*` route needs `NUXT_OVERLAY_API_KEY` and answers 503 without it.

## Commands

```bash
bun run dev        # Dev server behind Portless (plain HTTP, port 1355)
bun run dev:http   # Identical to `dev` — both serve plain HTTP
bun run build      # Production build into .output/
bun test           # Unit tests for the API key helpers + HTTP checks against .output/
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

## Tests

`bun test` runs three suites (42 tests) with Bun's built-in runner, no extra dependency:

| File                               | What it checks                                                                                                                                                                                                                                                                                                                                                  |
| :--------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/api-key.unit.test.ts`       | `server/utils/apiKey.ts` directly: key extraction (header, Bearer, query, precedence, blank values), constant-time comparison (wrong key, wrong length, empty configured key) and the `/api` path scope.                                                                                                                                                        |
| `tests/api-key.http.test.ts`       | A real server: spawns `node .output/server/index.mjs` on a free port and asserts 200 on the OBS pages, 401 without/with a wrong key, 200 with header/Bearer/`?key=`, 503 when `NUXT_OVERLAY_API_KEY` is empty, and that no error body echoes the key (`?key=` is stripped from the reported URL). Skips when `.output/` is missing — run `bun run build` first. |
| `tests/api-key.guard.http.test.ts` | Adversarial probes: encoded, double-slash, dot-segment and wrong-case path tricks never reach an `/api` handler without the key, non-GET methods are guarded, only the first `?key=` counts, `NUXT_TWITCH_OAUTH_URL` really configures the token request, and no key value ever reaches the server error log.                                                   |

The two HTTP suites never send a valid key to `/api/chat-bot/init` and blank every `NUXT_TWITCH_*`
variable before spawning, so a test run cannot touch Twitch or a real deployment.

## Formatting

Prettier with the Lascar import ramp: framework/core imports first (`vue`, then Nuxt), then
third-party modules, then internal `~/`, `@/` and relative imports, each group separated by a blank
line and sorted by length. Configuration lives in [`.prettierrc`](.prettierrc), exclusions in
[`.prettierignore`](.prettierignore). `bun run format` covers TypeScript, Vue, JavaScript, JSON, CSS
and also Markdown and YAML, so the docs and `docker-compose.yml` stay formatted too. There is no
ESLint step.

## Tech stack

| Layer           | Technology                                                                                                                                                                                                                                                 |
| :-------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework       | [Nuxt 4.7.1](https://nuxt.com/) (Vue 3.5, Vite 8, Nitro 2, SSR, auto-imports, `app/` as `srcDir`)                                                                                                                                                          |
| Styles          | [Tailwind CSS](https://tailwindcss.com/) 4.3.5 via `@tailwindcss/vite` 4.3.5; the `@theme` block in `app/assets/css/tailwind.css` holds the three colours the utilities use (`gold`, `black-coffee`, `bone`), the two font families and the neon utilities |
| Icons           | `@nuxt/icon` 2.6.5 (Iconify, the `github` and `twitter` aliases in `app/app.config.ts`)                                                                                                                                                                    |
| Twitch chat     | `tmi.js` 1.8.5 (+ `@types/tmi.js` 1.8.6)                                                                                                                                                                                                                   |
| Dates           | `dayjs` 1.11.23 — kept deliberately for future date handling, no source imports it yet                                                                                                                                                                     |
| Types           | `typescript` 5.9.3 with `vue-tsc` 3.4.1 and `@types/node` 26.6.11 — **TypeScript pinned below 7**: `vue-tsc` still loads `typescript/lib/tsc`, which TypeScript 7 no longer exports                                                                        |
| Package manager | [Bun](https://bun.sh/) 1.4 (`packageManager: bun@1.4.0`, `bun.lock`)                                                                                                                                                                                       |
| Local ports     | [Portless](https://portless.org/) `^0.19.0` — `PORTLESS_PORT=1355 PORTLESS_HTTPS=0 portless run …`                                                                                                                                                         |
| Formatting      | Prettier `^3.10.2` + `@trivago/prettier-plugin-sort-imports` `^6.1.0`                                                                                                                                                                                      |
| Container       | `oven/bun:1.4.0-alpine` (deps, build and runtime stages)                                                                                                                                                                                                   |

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

### Continuous integration and releases

- [`ci.yml`](.github/workflows/ci.yml) runs on every push to `dev` and on every pull request into
  `dev` or `main`: `bun install --frozen-lockfile`, `bun x prettier --check .`,
  `bun x nuxi typecheck`, `bun run build`, `bun test` and the tests of the release-notes script.
- A release PR (`dev → main`, or `hotfix/* → main`) is validated by
  [`release-check.yml`](.github/workflows/release-check.yml): the source branch, a new dated
  `## [X.Y.Z] - YYYY-MM-DD` heading in `CHANGELOG.md` whose tag does not exist yet, and a non-empty
  `## Resumen (ES)` section in the PR body. The template in
  [`.github/pull_request_template.md`](.github/pull_request_template.md) carries that section.
- On merge to `main`, [`release.yml`](.github/workflows/release.yml) runs the tests again, pushes
  `ghcr.io/ragehardrack/overlay-hardrack-obs:vX.Y.Z`, `:latest` and `:<sha>` for `linux/amd64`, and
  only then creates the GitHub Release. That release event is what publishes the Discord changelog
  through Guilliman, the workspace service; the release repository only needs its webhook (see
  Deployment).

## Deployment (Docker Compose)

Three pieces drive the container setup:

- [`Dockerfile`](Dockerfile): three `oven/bun:1.4.0-alpine` stages — install with
  `bun install --frozen-lockfile`, build with `bun run build`, then run the Nitro server with
  `bun .output/server/index.mjs` on port 3000 as the unprivileged `bun` user. It is built without
  any secret: the four `NUXT_*` variables are read when the server starts, not when it builds.
- [`docker-compose.yml`](docker-compose.yml): one `overlay` service that builds that Dockerfile,
  publishes `3000:3000` and forwards `NUXT_TWITCH_CLIENT_ID`, `NUXT_TWITCH_CLIENT_SECRET`,
  `NUXT_TWITCH_OAUTH_URL` and `NUXT_OVERLAY_API_KEY` from the untracked `.env` next to it (or from
  the shell). It has no `version:` field and no nginx sidecar.
- [`.github/workflows/`](.github/workflows): `ci.yml`, `release-check.yml` and `release.yml`.

Run it locally with the four names in an untracked `.env` beside `docker-compose.yml`:

```bash
docker compose up --build   # http://localhost:3000
docker compose down
```

Build and run the image on its own:

```bash
docker build -t overlay-hardrack-obs .
docker run --rm -p 3000:3000 --env-file .env overlay-hardrack-obs
```

### Production: the Lascar VPS

The overlay ships as `ghcr.io/ragehardrack/overlay-hardrack-obs:vX.Y.Z` (plus `:latest`,
`linux/amd64`), published by [`release.yml`](.github/workflows/release.yml) when a release PR merges
into `main`. Nothing compiles on the VPS: it only pulls the image.

This repository ships **no nginx**: the workspace root [`docker-compose.yml`](../docker-compose.yml)
runs the image as the `overlay` service on the `lascar-network` and declares `VIRTUAL_HOST` and
`LETSENCRYPT_HOST`, so the shared `nginx-proxy` and `acme-companion` front it at
`https://overlay.dragon-azul.dev` with a Let's Encrypt certificate.

> The root Compose file owns the runtime environment: it maps its own `.env` names
> `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`, `TWITCH_OAUTH_URL` and `OVERLAY_API_KEY` to the
> container's `NUXT_TWITCH_CLIENT_ID`, `NUXT_TWITCH_CLIENT_SECRET`, `NUXT_TWITCH_OAUTH_URL` and
> `NUXT_OVERLAY_API_KEY`, which is what Nitro resolves at boot. Inside the container only the
> `NUXT_` names matter.

The Discord changelog runs through Guilliman, the workspace service: add a GitHub webhook on this
repository for the `workflow_run` and `release` events, pointing at
`https://api.dragon-azul.dev/api/v1/webhooks/github` with the shared `GITHUB_WEBHOOK_SECRET` and the
`X-Hub-Signature-256` HMAC it signs. Guilliman reads the release notes this workflow publishes, so
it needs no code change: it does not filter webhooks by repository, and it sends them to its
`DISCORD_CHANGELOG_CHANNEL_ID`.

## Known issues

Found while importing the project into the Lascar workspace; deliberately left unfixed here.

| Issue                    | Detail                                                                                                                                                                                                                                                  |
| :----------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Placeholder chat command | The `!dice` reply is the literal string `You rolled a $hello`.                                                                                                                                                                                          |
| Missing font face        | `font-metalick` resolves to the `Metalick` family, which no `@font-face` declares, so the banner title renders with the browser default font. The token stays on purpose: removing it drops the `font-metalick` utility and changes the rendered title. |
| `dayjs` not imported     | The dependency is declared on purpose, kept for future date handling; nothing imports it yet.                                                                                                                                                           |
