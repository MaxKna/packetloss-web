# Deploy-Stand: tools/deploy-homeserver.sh legt dist/, nginx.conf, Dockerfile und docker-compose.yml
# zusammen in ein Verzeichnis. Gebaut wird auf dem Server per `docker compose up -d --build`.
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY dist/ /usr/share/nginx/html/
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
