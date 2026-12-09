FROM node:22-bookworm-slim AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-bookworm-slim

WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8080
ENV AUTOTDS_DATA_DIR=/tmp/autotds-private-data
ENV AUTOTDS_EXTERNAL_VAULT_DIR=/tmp/autotds-vault

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server.js ./server.js
COPY server ./server
COPY --from=build /app/dist ./dist

USER node
EXPOSE 8080
CMD ["node", "server.js"]
