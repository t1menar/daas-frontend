# syntax=docker/dockerfile:1

FROM --platform=$BUILDPLATFORM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM nginx:1.27-alpine AS runtime

# Порт 80 в официальном nginx требует root. Слушаем 8080 от uid 10001.
RUN addgroup -g 10001 -S daas \
    && adduser -S -D -H -u 10001 -G daas daas \
    && mkdir -p /tmp/client_body /tmp/proxy /tmp/fastcgi /tmp/uwsgi /tmp/scgi /var/cache/nginx \
    && chown -R daas:daas /tmp/client_body /tmp/proxy /tmp/fastcgi /tmp/uwsgi /tmp/scgi /var/cache/nginx \
    && apk add --no-cache wget

COPY nginx.conf /etc/nginx/nginx.conf
COPY --from=build --chown=daas:daas /app/dist /usr/share/nginx/html

USER daas

EXPOSE 8080

STOPSIGNAL SIGQUIT

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz

ENTRYPOINT ["nginx"]
CMD ["-g", "daemon off;"]
