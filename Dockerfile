# Multi-stage build for the Next.js customer-facing website.
# Produces a minimal runtime image using the "standalone" output
# (see next.config.mjs) — no node_modules install or source tree at runtime.

FROM node:20-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:20-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# next.config.mjs's rewrites() resolves BACKEND_URL once, when this build step runs -
# not at container startup - so it must be supplied here as a build arg, not only as a
# runtime `environment:` entry in docker-compose.yml (which has no effect on this value
# once the image is built). Default matches the Compose service name for this project's
# own topology; override via --build-arg BACKEND_URL=... for a different one.
ARG BACKEND_URL=http://backend:8080
ENV BACKEND_URL=$BACKEND_URL
RUN npm run build

FROM node:20-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

RUN groupadd --system jafar && useradd --system --gid jafar --no-create-home jafar

COPY --from=build /app/public ./public
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static

RUN chown -R jafar:jafar /app
USER jafar

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD node -e "require('http').get('http://localhost:3000/', r => process.exit(r.statusCode < 500 ? 0 : 1)).on('error', () => process.exit(1))"

CMD ["node", "server.js"]
