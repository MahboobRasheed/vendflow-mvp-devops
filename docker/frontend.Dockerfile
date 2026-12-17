
FROM node:22-alpine AS build
WORKDIR /app
COPY src/frontend/package.json src/frontend/.npmrc ./
RUN npm install --no-audit --no-fund
COPY src/frontend/ ./
ARG APP_VERSION=dev
ENV VITE_APP_VERSION=$APP_VERSION
RUN npm run build

# ---- runtime stage: unprivileged nginx (non-root, port 8080) serving the static files ----
FROM nginxinc/nginx-unprivileged:1.30-alpine3.24
USER root
RUN apk del --no-cache nginx-module-geoip nginx-module-image-filter nginx-module-njs nginx-module-xslt \
    && apk add --no-cache --upgrade nginx \
    && apk upgrade --no-cache
USER 101
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
ENV ORIGIN_VERIFY="" \
    FORWARDED_PROTO="http" \
    DNS_RESOLVER="127.0.0.11" \
    BACKEND_UPSTREAM="http://backend:8000" \
    GRAFANA_UPSTREAM="http://grafana:3000"
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --retries=5 CMD wget -qO- http://127.0.0.1:8080/nginx-health || exit 1