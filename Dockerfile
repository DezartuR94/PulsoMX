FROM node:26.13.0-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
# Both pinned native dependencies bundle Linux prebuilds; T2 must load them.
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY index.html login.html ./
COPY css/styles.css ./css/
COPY js/app.js js/core.mjs js/report-age.mjs js/login.js js/api.mjs js/theme.mjs ./js/
COPY server/*.mjs server/schema.sql ./server/
COPY scripts/create-user.mjs scripts/docker-healthcheck.mjs scripts/docker-native-probe.mjs ./scripts/
# Empty owned directory metadata is copied into a NEW named volume by Docker.
RUN install -d -m 0700 -o node -g node /data
USER node
EXPOSE 3000
CMD ["node", "server/start.mjs"]
