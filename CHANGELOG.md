# Changelog

All notable changes to this project are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **portless**: local development now runs behind Portless on the unprivileged port 1355 over plain
  HTTP (`PORTLESS_PORT=1355 PORTLESS_HTTPS=0 portless run nuxt dev`). `dev` and `dev:http` are
  identical, `portless` is a dev dependency and `portless.json` names the app
  `overlay-hardrack-obs`, so the overlay is reachable at
  `http://overlay-hardrack-obs.localhost:1355`. Portless requires Node >= 24; without it,
  `nuxt dev` still falls back to port 3001.
- **formatting**: Prettier with `@trivago/prettier-plugin-sort-imports` and the Lascar import ramp
  (`vue`/`pinia`, then Nuxt core, then third-party, then `~/`, `@/` and relative imports, groups
  separated and sorted by length). Adds the `format` script and `.prettierignore`.
- **docs**: rewritten `README.md` covering purpose, the OBS routes, the server API, the environment
  variable names, local development, formatting and the Compose setup, plus this changelog with its
  `[Unreleased]` section.

### Changed

- **build**: the package manager moves from pnpm to Bun. Adds `bun.lock`, removes `pnpm-lock.yaml`,
  `.npmrc` and `.nvmrc`, replaces the `engines.node: 18.x` constraint with
  `packageManager: bun@1.4.0`, and rewrites the `Dockerfile` on `oven/bun:1.4.0-alpine`
  (`bun install --frozen-lockfile`, `bun run build`, then `bun .output/server/index.mjs` on port
  3000). `docker-compose.yml` and `nginx/default.conf` keep their behavior.
- **dependencies**: `pinia` is now a direct dependency pinned to `2.1.3`. `@pinia/nuxt` 0.4.11
  requires `pinia/dist/pinia.mjs`, which Pinia 4 no longer ships; letting Bun resolve the floating
  `pinia: ">=2.1.0"` range broke the build.
- **dev server port**: `nuxt.config.ts` sets `devServer.port: Number(process.env.PORT) || 3001`, so
  the dev server listens on the port Portless assigns it. `nuxi` 3.5.2 ignores `PORT`, so the value
  is read explicitly; 3001 stays as the fallback without Portless.
- **sources**: every `.ts`/`.vue`/`.js`/`.json`/`.css` source was reformatted by Prettier (single
  quotes, trailing commas, wrapped long lines). No behavior change.

### Removed

- `pnpm-lock.yaml`, `.npmrc` and `.nvmrc`, replaced by `bun.lock` and the `packageManager` field.
