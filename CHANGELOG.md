# Changelog

All notable changes to this project are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **one stage, seven named regions (S4)**: every scene now renders `Scene/Stage`, a fixed 1920×1080
  canvas (`transform: scale(min(vw/1920, vh/1080))`, `transform-origin: top left`, overflowing
  hidden) instead of a viewport-filling grid. Inside it, `Scene/Region` places seven absolute boxes —
  `sponsors`, `title`, `camera`, `screen`, `chat`, `alerts`, `social` — each rendered by its own
  presentation component. Paint order is fixed in code (`REGION_ORDER`), hidden regions are absent
  from the DOM, and `background: 'canvas'` paints `--color-canvas` while `'transparent'` lets OBS
  alpha show through. `useStageScale` keeps the scale reactive on resize; the arithmetic lives in the
  pure `scaleFor`.
- **three-layer scene configuration (S3)**: a scene is `<topic>/<layout>` and resolves as the merge of
  a complete `app/scenes/base.ts`, a topic layer and a layout layer. `app/utils/scene/` holds the
  framework-free half — `mergeScene` (objects merge recursively, arrays are replaced, `undefined`
  inherits, primitives replace, no input is mutated), `assertSceneConfig` (the only path from
  `unknown` to `SceneConfig`: identity, canvas, safe inset, region keys, element/enum unions, rect
  bounds, ranges and the closed alert-kind union, with a deep frozen result) and `collect`/
  `resolveScene` (the path is the registration). Layers shipped: `just-chatting/topic` +
  `just-chatting/default`, `games/topic` + `games/wow` + `games/lol` (provisional values, per S3/Q2)
  and the empty `session/topic` plus `session/{starting,countdown,be-right-back,goodbye}`.
- **`/scenes/[topic]/[layout]`**: one scene route instead of five pages. `useSceneConfig` resolves the
  pair and throws a `404` for an unknown topic or layout, so a mistyped OBS URL is a visible 404
  instead of an empty scene. Adding a game is one file in `app/scenes/games/` — the `import.meta.glob`
  in `app/scenes/registry.ts` picks it up with no registry edit, no page and no route rule.
- **`302` aliases for the old routes**: `/`, `/main-show`, `/countdown`, `/be-right-back` and
  `/goodbye` are `routeRules` redirects to their scene route, so the OBS scene collection built on
  `0.1.0` keeps working and rolling back stays cheap (D9).
- **scene tests**: `bun test` grows from three suites to ten (111 tests) without a new dependency:
  merge semantics, guard rejections, path discovery and resolution, table-P parity with the measured
  `0.1.0` boxes (0.5 px tolerance) plus the 21:9 derivation and `scaleFor`, the palette (source and
  built stylesheet) and an HTTP suite that asserts the seven scene routes answer `200` with only
  their visible regions, the five legacy routes answer `302`, and an unknown pair answers `404`.

- **display-only stream feed (S2)**: the overlay stopped owning Twitch and became a pure display
  client of Guilliman's SSE feed. `server/api/stream/feed.get.ts` is a same-origin proxy: it sends
  `Authorization: Bearer <feed token>` upstream, forwards a valid `?lastEventId=` as `Last-Event-ID`,
  pipes the body unbuffered with `content-type: text/event-stream; charset=utf-8`,
  `cache-control: no-store, no-transform` and `x-accel-buffering: no`, aborts the upstream when the
  client leaves (so Guilliman releases its feed slot), and answers a fixed `503` before any `fetch`
  when the feed is not configured. An upstream `401`/`403`/`429` becomes the same `503` with one log
  line naming the status; the upstream body and the token are never echoed. A `: open` SSE comment is
  written first, because Nitro only flushes the response headers with the first body bytes and an
  `EventSource` would otherwise stay in `connecting` until Guilliman's first frame. `server/utils/feed.ts`
  holds the pure helpers (`readLastEventId`, `upstreamHeaders`, `stripTokenQuery`, `hideTokenQuery`),
  the successor of the deleted key-stripping code.
- **feed client and reducers**: `useStreamFeed` keeps **one** `EventSource` per document (chat and
  alerts are two regions of one scene), resumes from `ovl:feed:last-event-id` in `sessionStorage`,
  re-creates the connection after three consecutive errors on the 1/2/4/8/16/30 s schedule with ±20 %
  jitter, clears the stored id on `status { resync: true }`, closes the connection while the document
  is hidden and on `beforeunload`, and never renders an error. All of it is driven by framework-free
  modules under `app/utils/stream/`: `chat-buffer.ts` (cap at `maxLines`, drop a replayed line,
  coalesce consecutive author lines, split emote ranges), `alert-queue.ts` (dedupe on
  `(platform, eventId)` for five minutes with a 200-entry cap, one visible alert, TTL promotion,
  bounded queue, kind filter), `emotes.ts` (Twitch CDN URL from the emote id and scale, `null` so the
  name renders as text) and `feed-client.ts` (`feedUrl`, `nextRetryMs`, `parseFrame`,
  `createFeedClient`).
- **chat and alert widgets**: `Chat/List.vue` renders the buffered lines inside the chat region
  (platform badge, author name in the platform colour when it is a hex literal, emote images with
  `alt` and a text fallback on a CDN error, `small` line height, highlighted lines marked with the
  accent bar) and `Alert/Toast.vue` renders one card per alert with an exhaustive `AlertKind` label
  map (Spanish, `unknown` included), the actor, the amount display string, the tier/count and the
  message. `Region/Chat.vue` and `Region/Alerts.vue` wire the feed into those two components; with no
  feed they paint the same framed boxes as before.
- **`scripts/fake-feed.ts`**: a dependency-free local fake of Guilliman's feed (chat with emotes, a
  sub alert every 12 s, heartbeats, the `status` frame) so the overlay can be developed and reviewed
  before the API ships. Development only, excluded from the image.
- **stream tests**: `bun test` grows to 170 tests in 15 files — chat buffer, alert queue, emotes, the
  feed client driven by a fake `EventSource` and a fake clock, and an HTTP suite that runs the built
  server against a `node:http` fake upstream (frames forwarded byte for byte, `Last-Event-ID`
  forwarding, `?token=` never echoed, the abort on client disconnect, the `503` mapping and the
  retired routes answering `404`).

### Changed

- **brand palette (S5, S8)**: the three `0.1.0` colours (`gold`, `black-coffee`, `bone`) and the
  opaque blue `body` gradient give way to the Blog redesign's thirteen semantic roles with their dark
  values — canvas `#0E1218`, surface `#161C24`, surface-muted `#1E262F`, content `#F1EFEA`,
  content-muted `#B4BCC7`, line `#2A333D`, brand `#16202E`, brand-contrast `#F5F3ED`, accent
  `#E8C86B`, accent-strong `#D4AF37`, accent-contrast `#241C05`, link `#9EC1FF` and focus `#E8C86B`.
  The `@theme` block is `static`, because Tailwind 4 tree-shakes theme variables no utility uses and
  the whole scale has to stay available. There is no `prefers-color-scheme` block and no light value:
  an OBS browser source never follows a system preference. `body` is now transparent and uninset, and
  the stage paints the canvas.
- **decoration keeps its geometry**: `.frame-border` still declares the 4 px border, the
  `inset 0 0 5px` and `0 0 10px` shadows, and `.neonText` still carries the eight text-shadow offsets
  `7 10 21 42 82 92 102 151` px; only the colours move to roles (`content` for the border and the
  core halo, `accent` for the outer glow, replacing `white` and `#5271ff`). Camera and screen frames
  fill with `bg-surface/80`, the chat column with `bg-surface/50`, the social labels with
  `text-content` and the icons with `text-accent-strong`.
- **typography**: the Blog type scale at its clamp maxima (`hero` 3rem, `display` 4.25rem, `title`
  2.5rem, `heading` 1.375rem, `subheading` 1.125rem, `body` 1rem, `small` 0.875rem, `eyebrow`
  0.75rem) replaces the ad-hoc `text-5xl` sizes. Scene copy keeps `leading-none`, because the legacy
  `text-5xl` line height was 1 and the `hero` token's line height is 1.1.
- **`app/app.vue`**: renders `NuxtPage` alone. The stage is the root, so a page layout has nothing
  left to own and the `main` layout is removed with the pages that used it (see Removed).
- **enforced geometry**: every region rect is validated against the canvas and the `safeInset` (32 px,
  today's `p-8`), with float bounds compared at 0.001 px of slack, so a layout cannot bleed into the
  encoder's overscan by accident.
- **sponsor strip alignment on the session scenes**: `0.1.0` centred the header on `/main-show` (a
  flex wrapper stretched it) but left it top-aligned on `/`, `/countdown`, `/be-right-back` and
  `/goodbye` (a block wrapper kept it at its content height), so one region component could not
  reproduce both. The header is now centred in every scene, which leaves `/main-show` — today's
  `/scenes/just-chatting/default` — pixel-identical and moves the header content of the four session
  scenes down by 39.5 px inside an unchanged 149.33 px strip. It is the only geometry change of the
  refactor that is not a colour, and it is reversible with one `items-center` on `Region/Sponsors`.
  Every region rect itself still matches the measured `0.1.0` boxes within 0.5 px.

- **runtime config and environment**: `runtimeConfig` now declares `guillimanFeedUrl` and
  `guillimanFeedToken` (both private, both defaulting to `''` so the CI-built image takes them at
  server start) and no longer declares `twitchClientId`, `twitchClientSecret`, `twitchOauthUrl` or
  `overlayApiKey`. The environment names are `NUXT_GUILLIMAN_FEED_URL` (the **full** feed URL, e.g.
  `http://guilliman:3000/api/v1/streaming/feed`) and `NUXT_GUILLIMAN_FEED_TOKEN` (the `ovft_…` token).
  `docker-compose.yml` forwards those two and nothing else, and `scripts` joins `tests` in
  `.dockerignore`.
- **the API is no longer closed by a shared key**: `server/middleware/api-key-guard.ts` no longer
  checks anything (it is retired and emptied) and `/api/stream/feed` is the only API route left. It
  fails closed on its own configuration instead of a caller secret, and a read-only, revocable
  `ovft_` token replaced `OVERLAY_API_KEY` in Guilliman.
- **dependencies**: `tmi.js` 1.8.5 and `@types/tmi.js` 1.8.6 left `package.json` and `bun.lock`
  (`dayjs` stays, still deliberately unused).

### Removed

- **the five legacy scene pages**: `app/pages/index.vue`, `app/pages/main-show.vue`,
  `app/pages/countdown.vue`, `app/pages/be-right-back.vue` and `app/pages/goodbye.vue`. Their URLs
  are `302` aliases of the scene routes (`routeRules` in `nuxt.config.ts`), so the OBS scene
  collection built on `0.1.0` keeps working; `git checkout` and a rebuild still rolls back.
- **`app/layouts/main.vue`**: the six-row viewport grid every page used. The stage owns the canvas,
  so there is no page layout left, and `app/app.vue` renders `NuxtPage` directly.
- **`app/components/Banner/index.vue`, `app/components/Social/Section.vue`,
  `app/components/Cam/Frame.vue`, `app/components/Chat/Frame.vue` and
  `app/components/Screen/Frame.vue`**: replaced by the `Region/*` bodies, which receive their
  options from the scene configuration instead of hard-coding the two social handles, the sponsor
  logo or the aspect ratio. The directory-level cleanup of the emptied `app/layouts/`,
  `app/components/Banner/`, `app/components/Cam/`, `app/components/Chat/`, `app/components/Screen/`
  and `app/components/Social/` folders came with them.

- **the Twitch surface**: `server/api/auth/twitch/get-token.get.ts`, `server/api/chat-bot/init.get.ts`
  and `server/api/chat-bot/stop.get.ts` now answer `404` (their files are retired and emptied),
  `server/services/twitchServices.ts`, `server/services/index.ts`, `vendors/tmi.ts`, `vendors/index.ts`,
  `interfaces/Twitch.ts`, `interfaces/index.ts` and `server/utils/apiKey.ts` are empty, and
  `tests/api-key.http.test.ts` plus `tests/api-key.guard.http.test.ts` hold no tests. The overlay
  holds no platform credential any more: `server/api/stream/feed.get.ts` is the only route that talks
  to a backend, and the token it sends never reaches the browser.
- **`server/middleware/api-key-guard.ts`** as a guard: the shared key concept is gone, and the URL
  hygiene it existed for (`stripTokenQuery`) lives in the feed proxy.

### Fixed

- **a hung upstream was not released when the client left first**: the feed proxy registered its
  abort on `res.on('close')` only _after_ `await fetch(...)` resolved, so a browser that disconnected
  while Guilliman had not answered yet left the upstream socket open and Guilliman holding a feed
  slot. The listener is now registered before the fetch (and the aborted-fetch branch answers `499`
  without logging it as a feed failure), pinned by a test that hangs the fake upstream and
  disconnects the client.
- **only valid CSS hex colours reach the chat author name**: the chat list accepted any hex-length
  string with a `#`, so `#fffff` or an embedded newline could reach the `--author-color` custom
  property. `authorColor` in `app/utils/stream/colors.ts` accepts exactly `#RGB`, `#RGBA`, `#RRGGBB`
  or `#RRGGBBAA` and answers `null` otherwise, with the author name falling back to the content
  colour.
- **a `?token=` value could surface in a 404 body**: Nitro and Nuxt build their not-found message from
  the request URL, and h3 captures that URL before any middleware runs, so the previous hygiene pass
  could not reach it. `server/middleware/hide-token-query.ts` now runs for every request: the feed
  proxy continues with the token stripped, and any other URL that arrives with a `token` parameter is
  redirected (`302`) to its clean form, so no error body, log line or `Location` can carry the value.
- **flaky HTTP suites**: `reservePort()` bound an ephemeral port, released it and handed it to the
  spawned server, so a parallel run could take it in between. Both HTTP suites now spawn with
  `PORT=0` and read the port Nitro prints (`tests/support/overlay-server.ts`), the shared feed
  harness lives in `tests/support/feed-harness.ts`, and the verifier's reducer probes are kept as
  `tests/stream-reducers.regression.unit.test.ts`.

## [0.1.0] - 2026-12-09

First published version: the overlay joins the Lascar workspace, catches up to the stack the other
Lascar frontends run (Nuxt 4, Tailwind 4, Bun, Portless), closes its API behind a shared key and
gains the CI and release automation that publish a container image.

### Added

- **OBS scenes**: five full-screen routes OBS loads as Browser Sources — `/` (starting scene with
  the banner and a full-height camera frame), `/main-show` (banner, camera, 21:9 screen and chat
  frames with the social footer), `/countdown` (`El Stream empieza en:`, a five-minute timer),
  `/be-right-back` (`Volveré pronto`) and `/goodbye` — rendered with SSR over the dark navy/gold
  neon palette. Camera, chat and screen areas are framed placeholders, because the capture itself
  lives in OBS. The on-screen copy stays in Spanish while the code, the commits and this changelog
  are in English.
- **chat-bot API**: `GET /api/auth/twitch/get-token` exchanges the app credentials for a Twitch
  token, `GET /api/chat-bot/init` starts the tmi.js client and `GET /api/chat-bot/stop` stops it.
- **API key guard on every `/api/*` route**: the overlay is publicly reachable, so
  `server/middleware/api-key-guard.ts` requires a shared secret (`NUXT_OVERLAY_API_KEY`) on
  `/api/chat-bot/init`, `/api/chat-bot/stop` and `/api/auth/twitch/get-token`; without it, anyone on
  the internet could start or stop the Twitch chat bot. The key is read from the `x-overlay-key`
  header, from `Authorization: Bearer <key>`, or from the `key` query parameter, in that order, and
  compared with `crypto.timingSafeEqual` over equal-length buffers, so a key of the wrong length is
  rejected without a byte-by-byte comparison. A missing or wrong key answers `401` and echoes
  nothing back; an empty configured key answers `503`, so an unconfigured deployment fails closed
  instead of open. Only `/api/*` is guarded — every OBS page stays public, so no Browser Source needs
  a key. `server/utils/apiKey.ts` holds the pure helpers (extraction, comparison, path scope) and
  never logs the key.
- **runtime config from `NUXT_*`**: the four `runtimeConfig` keys — the three Twitch ones and
  `overlayApiKey` — default to `''` and are filled by Nuxt's runtime override convention from
  `NUXT_TWITCH_CLIENT_ID`, `NUXT_TWITCH_CLIENT_SECRET`, `NUXT_TWITCH_OAUTH_URL` and
  `NUXT_OVERLAY_API_KEY` when the server starts. The bare `TWITCH_*` spellings are never read, so a
  GHCR image built in CI without secrets still takes its credentials from the container.
- **test runner**: `bun test` with a `test` script and no new dependency. `tests/api-key.unit.test.ts`
  covers the helpers (header, Bearer, query, precedence, blank and non-string values, wrong key,
  wrong length, empty configured key, `/api` versus `/apix` path scope),
  `tests/api-key.http.test.ts` spawns `node .output/server/index.mjs` on a free port to assert the
  real status codes (200 for the OBS pages, 401 without a key and with a wrong one, 200 with the
  header/Bearer/`?key=`, 503 with no configured key), and `tests/api-key.guard.http.test.ts` pins the
  key stripping and the controlled token error. The HTTP suites skip themselves when `.output/` is
  absent and blank every `NUXT_TWITCH_*` variable, so they never reach Twitch. `tests/` is listed in
  `.dockerignore`, so no test file enters the image build context.
- **portless**: local development runs behind Portless on the unprivileged port 1355 over plain HTTP
  (`PORTLESS_PORT=1355 PORTLESS_HTTPS=0 portless run nuxt dev`). `dev` and `dev:http` are identical,
  `portless` is a dev dependency and `portless.json` names the app `overlay-hardrack-obs`, so the
  overlay is reachable at `http://overlay-hardrack-obs.localhost:1355`. Portless requires Node >= 24;
  without it, `nuxt dev` still falls back to port 3001.
- **formatting**: Prettier with `@trivago/prettier-plugin-sort-imports` and the Lascar import ramp
  (`vue`/`pinia`, then Nuxt core, then third-party, then `~/`, `@/` and relative imports, groups
  separated and sorted by length), plus the `format` script and `.prettierignore`.
- **Nuxt 4 project layout**: `app.vue`, `app.config.ts`, `assets/`, `components/`, `composables/`,
  `layouts/`, `pages/` and `utils/` live under `app/`, the Nuxt 4 `srcDir`. `server/`, `public/`,
  `interfaces/` and `vendors/` stay at the root; `~`/`@` resolve to `app/` and `~~`/`@@` keep
  resolving to the root, so the server imports are unchanged. `tsconfig.json` references the
  generated `app`, `server`, `shared` and `node` projects.
- **typecheck**: `typescript`, `vue-tsc` and `@types/node` 26.6.11 are dev dependencies, so
  `bun x nuxi typecheck` runs in a clean clone. TypeScript stays on 5.x because `vue-tsc` 3.4.1 still
  imports `typescript/lib/tsc`, a subpath TypeScript 7 no longer exports. `@types/node` follows the
  Node 26 line the project runs on (Portless needs Node >= 24). `nuxt.config.ts` also sets
  `typescript.nodeTsConfig.compilerOptions.types: ['node']`, so the generated
  `.nuxt/tsconfig.node.json` (`"types": []` by default) resolves `process` in `nuxt.config.ts`
  explicitly instead of relying on the `/// <reference types="node" />` that Vite's node typings
  happen to carry.
- **`compatibilityDate`**: `nuxt.config.ts` pins `2026-12-08`, so Nitro no longer warns and falls back
  to `2024-04-03`. `package.json` also declares `"type": "module"`, which removes the double-parse
  warning for the ESM config.
- **CI**: `.github/workflows/ci.yml` mirrors Leon's pipeline — it runs on every push to `dev` and on
  every pull request into `dev` or `main`, installs with `bun install --frozen-lockfile`, then runs
  `bun x prettier --check .`, `bun x nuxi typecheck`, `bun run build`, `bun test` and the tests of
  the release-notes script. `bun test` runs after the build on purpose: the HTTP suites need
  `.output/`.
- **release automation**: `.github/workflows/release-check.yml` validates a release PR (source branch
  `dev` or `hotfix/*`, a new dated `## [X.Y.Z] - YYYY-MM-DD` heading in `CHANGELOG.md` whose tag does
  not exist, and a non-empty `## Resumen (ES)` section in the PR body), and
  `.github/workflows/release.yml` runs on every push to `main`: the tests again, then
  `ghcr.io/ragehardrack/overlay-hardrack-obs:vX.Y.Z` (plus `:latest` and `:<sha>`) built and pushed
  for `linux/amd64`, and only then the GitHub Release whose `release` event publishes the Discord
  changelog through Guilliman. `.github/scripts/release-notes.sh` (copied from Leon, with its own
  `bun`-free bash test suite) extracts the version and the notes, and
  `.github/pull_request_template.md` carries the `## Resumen (ES)` section the check requires.
- **docs**: `README.md` covers the purpose, the OBS routes, the server API, the environment variable
  names, local development, formatting and the Compose setup, together with this changelog.

### Changed

- **stack**: every dependency moved to its latest release — `nuxt` 4.7.1 (Vue 3.5, Vite 8),
  `@nuxt/icon` 2.6.5 in place of the deprecated `nuxt-icon`, `tailwindcss` 4.3.5,
  `@types/tmi.js` 1.8.6, `dayjs` 1.11.23 and `portless` 0.19.0. `tmi.js` 1.8.5, Prettier 3.10.2 and
  `@trivago/prettier-plugin-sort-imports` 6.1.0 were already current. The only outstanding update is
  TypeScript 7, blocked by `vue-tsc` (see Added).
- **Tailwind 4**: `@nuxtjs/tailwindcss` gave way to `@tailwindcss/vite` plus
  `css: ['~/assets/css/tailwind.css']`. The stylesheet replaces the `@tailwind` directives with
  `@import 'tailwindcss'`, and the palette (`primary`, `electric`, `secondary`, `gold`,
  `black-coffee`, `bone`), both font families and the `expand` keyframes/animations live in an
  `@theme` block. Tailwind 4 detects the sources on its own, so the old `content` list and the unused
  `aspectRatio`/`container` settings are gone. `frame-border`, `neonText` and the `body` gradient stay
  as plain CSS with the same declarations, so colours, spacing, fonts and shadows render unchanged.
- **icons**: the `<Icon>` component keeps its name and its `size`/`class` usage; the alias table and
  the default size (`24px`) live in the `icon` key of `app/app.config.ts`. `@nuxt/icon` renders
  through a CSS mask instead of an inline `<svg>`, which is why the two gold social icons differ only
  in antialiasing.
- **countdown**: `useCountdown` starts its interval inside `onMounted`, so it only runs in the
  browser; a server-side `setInterval` is a render error in Nuxt 4. The countdown still renders
  `00:00` before the first tick.
- **DevTools**: `devtools.enabled` is `false`, so no floating DevTools badge lands in an OBS capture
  of the dev server.
- **dev server**: Nuxt 4 resolves `PORT` on its own, so Portless's assigned port is honoured;
  `devServer.port: Number(process.env.PORT) || 3001` stays only as the fallback for a bare
  `nuxt dev`, which keeps landing on 3001.
- **server types**: `server/services/twitchServices.ts` imports the Twitch response interfaces with
  `import type`, because Nuxt 4's generated tsconfig enables `verbatimModuleSyntax`.
- **build**: the package manager is Bun. `bun.lock` and `packageManager: bun@1.4.0` replace
  `pnpm-lock.yaml`, `.npmrc`, `.nvmrc` and the `engines.node: 18.x` constraint, and the `Dockerfile`
  is built on `oven/bun:1.4.0-alpine` (`bun install --frozen-lockfile`, `bun run build`, then
  `bun .output/server/index.mjs` on port 3000).
- **compose**: `docker-compose.yml` is a single `overlay` service that builds the image, publishes
  `3000:3000` and forwards the four `NUXT_*` runtime names from the untracked `.env`; the obsolete
  `version: '3'` field and the `hardrack-twitch-overlay` image name are gone. In production the
  workspace `nginx-proxy` fronts the container, so no proxy belongs in this repository, and the root
  Compose file maps its own `.env` names to the same four `NUXT_` ones, so the VPS deployment reads
  the runtime config both entry points document.
- **sources**: every `.ts`/`.vue`/`.js`/`.json`/`.css` source is formatted by Prettier (single quotes,
  trailing commas, wrapped long lines); the `format` glob also covers `*.md`, `*.yml` and `*.yaml`.
  No behavior change.
- **`--font-metalick` kept on purpose**: the token stays in the `@theme` block, with a comment saying
  the family has no `@font-face` and no font file. Without it the `font-metalick` utility disappears,
  so the banner title would inherit `--font-sans` instead of falling back to the browser's default
  font: a measured 87 376 to 97 875 differing pixels per route at 1920×1080. With the token in place
  the five OBS routes are pixel-identical. Giving the title a real font needs a new `@font-face` plus
  the font file, which is a design decision, not a cleanup.

### Removed

- `nuxt-icon`, the deprecated module `@nuxt/icon` replaces.
- **`nginx/`**: `nginx/default.conf` proxied to `app:3000` on port `8081` while Compose published
  `80:80`, with `server_name $DOMAIN` never set — unusable as committed. The container is now fronted
  by Lascar's own `nginx-proxy` and `acme-companion` in the root Compose file, so the sidecar, its
  config and the `nginx` line in `.dockerignore` are gone.
- `@nuxtjs/tailwindcss`, replaced by `@tailwindcss/vite` and the CSS-first Tailwind 4 setup.
- `tailwind.config.js`: its palette, fonts and keyframes now live in the `@theme` block of
  `app/assets/css/tailwind.css`.
- **Pinia**: `@pinia/nuxt` 1.0.3 and `pinia` 4.1.0 left `package.json` and `nuxt.config.ts` lists only
  `@nuxt/icon`; `bun.lock` drops both packages. No store, `defineStore` or `useStore` exists, so the
  module only registered an empty `stores/` directory.
- `pnpm-lock.yaml`, `.npmrc` and `.nvmrc`, replaced by `bun.lock` and the `packageManager` field.
- **`server/api/hello.ts`**: the file was empty, so the route it created answered 500. `/api/hello` no
  longer exists (404), and the README no longer lists it as a known issue.
- **`/testing` page**: `app/pages/testing/index.vue` (from the 2023 “Cambios” commit) was the only
  thing that called `/api/auth/twitch/get-token`; it printed the raw response, no OBS scene or link
  pointed at it, and without credentials it rendered Nuxt's dev error overlay. The API route itself
  stays.
- **Unused components**: `app/components/Brand/Title.vue` (never rendered) and
  `app/components/Logo/DonWeb.vue` together with its `public/img/logo-donweb-cloud.png` light logo —
  the banner uses the inverted variant through `Logo/DonWebInvertido`.
- **Unused assets and scaffolding**: `app/assets/fonts/Metalick.ttf` (no `@font-face` declares the
  family, so the browser never loaded it), the empty `app/utils/index.ts` and the tracked
  `public/img/.DS_Store`. The two empty directories (`app/assets/fonts`, `app/utils`) went with them.
- **Unused icon aliases**: `instagram`, `linkedIn`, `linkedIn-solid`, `menu` and `cross` leave
  `app/app.config.ts`; only `github` and `twitter` are rendered by `<Icon>`.
- **`TwitchServices.getRefreshToken`** and its `TwitchGetRefreshTokenResponse` interface: no route
  called them, and the request passed an empty `refresh_token`, so it could never succeed.
- **Unused `@theme` design tokens**: `--color-primary`, `--color-electric`, `--color-secondary` and
  `--animate-expand`, together with its `@keyframes expand`. No utility in `app/` references any of
  them and none of them appears in the built stylesheet; `gold`, `black-coffee`, `bone`, `roboto-mono`
  and `metalick` stay.
- **`^pinia$` import-order group**: `.prettierrc` no longer reserves a group for `pinia`, which is not
  a dependency any more.
- **`app/layouts/default.vue`**: every page sets `layout: 'main'`, so the layout could not render.
  Nuxt does not need it — the built-in error page ignores layouts, `/no-such-route` still answers 404
  and all five OBS routes still answer 200.
- **Empty `<script setup lang="ts">` block** in `app/components/Cam/Frame.vue`, which declared
  nothing.

### Fixed

- **`NUXT_TWITCH_OAUTH_URL` was silently ignored**: Nitro derives a runtime-config environment name
  from the config key with `snakeCase`, which splits `OAuth` into `O_AUTH`. The key
  `runtimeConfig.twitchOAuthUrl` therefore only honoured `NUXT_TWITCH_O_AUTH_URL`, so the documented
  `NUXT_TWITCH_OAUTH_URL` (and the root Compose mapping to it) left the token URL empty and every
  token request went to an empty base. The key is `twitchOauthUrl` in `nuxt.config.ts` and in
  `server/services/twitchServices.ts`, so the documented name works and the token request reaches the
  configured endpoint instead of `?client_id&…`.
- **the `?key=` value leaked into error output**: Nitro logs the request URL of an unhandled error
  and also echoes it in the error body, so any `/api` failure on a `?key=<KEY>` call printed the
  secret. The guard now reads the key and immediately strips every `key` query parameter from
  `req.originalUrl`, `req.url` and `event.path` (`stripApiKeyQuery`, before the 401 and 503 responses
  too), so no error report, log line, body or handler ever sees it again. Failures inside the Twitch
  token service are also converted from an unhandled throw into a controlled `500` with a generic
  message that names the three `NUXT_TWITCH_*` variables: the caught fetch error carried the token
  request query, which includes `client_secret`.
- **runtime config was read at build time**: `nuxt.config.ts` filled `runtimeConfig.twitchClientId`,
  `twitchClientSecret` and `twitchOAuthUrl` from `process.env.TWITCH_*`, which Nuxt inlines while
  building. The GHCR image is built in CI without secrets, so every deployment shipped empty Twitch
  values no matter what the container was given. All four keys now default to `''` and are filled at
  server start (see Added), and the repo-local `docker-compose.yml` forwards the `NUXT_` names
  directly.
