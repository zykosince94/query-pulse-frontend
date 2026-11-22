# Builds the UI and serves it with Caddy, which also proxies the API on the same origin (so the
# session cookie stays first-party) and gets a TLS certificate automatically for a real domain.
#
#   docker build -t query-pulse-frontend .
#   docker compose up -d --build        # see compose.yaml

FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Where the guide's "API reference" link points; /docs works when Caddy proxies it (the default).
ARG QP_API_DOCS_URL=/docs
ENV QP_API_DOCS_URL=$QP_API_DOCS_URL
RUN npm run build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
EXPOSE 80 443
