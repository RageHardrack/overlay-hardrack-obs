FROM oven/bun:1.4.0-alpine AS deps
WORKDIR /app
COPY package.json bun.lock nuxt.config.ts /app/
RUN bun install --frozen-lockfile

FROM oven/bun:1.4.0-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN bun run build

FROM oven/bun:1.4.0-alpine AS prod
EXPOSE 3000
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/.output ./.output
USER bun
CMD ["bun", ".output/server/index.mjs"]
