FROM node:24-alpine AS build
WORKDIR /app
RUN corepack enable

# Build from the monorepo root, not apps/web.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/package.json
RUN pnpm --filter ./apps/web... install --frozen-lockfile
COPY apps/web/ apps/web/
RUN pnpm --filter ./apps/web build

FROM nginx:alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist/ /usr/share/nginx/html/
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
