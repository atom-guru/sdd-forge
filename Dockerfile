FROM node:22-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Next collects page data at build time, which imports the db module, which
# refuses to load without a connection string. Nothing connects during a build.
# Until .dockerignore existed this was satisfied by the developer's own .env
# being swept into the context — so the image was built against whatever was on
# somebody's laptop. A placeholder here makes the build say what it needs.
ENV DATABASE_URL=postgres://build:build@127.0.0.1:5432/build
RUN npm run build

FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3100
RUN addgroup -S app && adduser -S app -G app
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
# public/ is empty in this repository and git does not track empty
# directories, so it is held open by public/.gitkeep. Without that file a
# fresh clone builds every stage and then fails here, on the last COPY.
COPY --from=build /app/public ./public
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/node_modules/drizzle-orm ./node_modules/drizzle-orm
COPY --from=build /app/scripts ./scripts
RUN mkdir -p /app/storage && chown -R app:app /app
USER app
EXPOSE 3100
# Migrate, then serve. The database is deliberately not reachable from outside
# AWS, so this container is the only place a migration can run — and a deploy
# that needs a schema change must not start serving code that assumes it.
#
# Failing here is the safe outcome: the container exits, the health check fails,
# and Lightsail keeps the previous deployment serving rather than rolling out
# code whose tables are not ready.
#
# `exec` so the server, not the shell, is PID 1 and receives the stop signal.
# This assumes one node, which is the current scale; several starting at once
# would want a lock around the migration.
CMD ["sh", "-c", "node scripts/migrate.mjs && exec node server.js"]
