FROM node:22-alpine AS server-builder
WORKDIR /app
ENV NODE_OPTIONS="--max-old-space-size=1536"

RUN corepack enable && corepack prepare pnpm@10.15.0 --activate

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages/engine/package.json packages/engine/
COPY packages/games/package.json packages/games/
COPY apps/server/package.json apps/server/

RUN pnpm install --frozen-lockfile --filter @meepletable/server...

COPY packages ./packages
COPY apps/server ./apps/server

RUN pnpm --filter @meepletable/engine build \
 && pnpm --filter @meepletable/games build \
 && pnpm --filter @meepletable/server build

# Slim API/WebSocket-only target used on AWS EC2 (frontend is served from S3 + CloudFront)
FROM node:22-alpine AS server-runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3001
ENV DB_PATH=/app/data/meepletable.sqlite

RUN corepack enable && corepack prepare pnpm@10.15.0 --activate

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/engine/package.json packages/engine/
COPY packages/games/package.json packages/games/
COPY apps/server/package.json apps/server/

RUN pnpm install --prod --frozen-lockfile --filter @meepletable/server...

COPY --from=server-builder /app/packages/engine/dist ./packages/engine/dist
COPY --from=server-builder /app/packages/games/dist ./packages/games/dist
COPY --from=server-builder /app/apps/server/dist ./apps/server/dist

RUN mkdir -p /app/data
EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD wget -qO- http://127.0.0.1:${PORT:-3001}/api/health || exit 1

CMD ["node", "apps/server/dist/index.js"]

# Full-stack web builder (for self-hosted docker-compose, Render, Fly.io, Railway)
FROM node:22-alpine AS web-builder
WORKDIR /app
ENV NODE_OPTIONS="--max-old-space-size=1536"
ARG VITE_CDN_URL=""
ENV VITE_CDN_URL=$VITE_CDN_URL

RUN corepack enable && corepack prepare pnpm@10.15.0 --activate

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages/engine/package.json packages/engine/
COPY packages/games/package.json packages/games/
COPY apps/web/package.json apps/web/

RUN pnpm install --frozen-lockfile --filter @meepletable/web...

COPY packages ./packages
COPY apps/web ./apps/web

RUN pnpm --filter @meepletable/engine build \
 && pnpm --filter @meepletable/web build

FROM server-runner AS runner
COPY --from=web-builder /app/apps/web/dist ./apps/web/dist
