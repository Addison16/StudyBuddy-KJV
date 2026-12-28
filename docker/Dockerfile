# Study Buddy: one small image with the server, the web app and the Bible library.
# Build from the repository root:  docker build -f docker/Dockerfile -t study-buddy .
ARG NODE_IMAGE=node:22-bookworm-slim

# Build the same standalone desktop helper on both server architectures.
# No Go runtime, Windows tools or listener are installed on the server.
FROM --platform=$BUILDPLATFORM golang:1.26-alpine AS connect
WORKDIR /connect
COPY tools/connect/ ./
RUN go test ./... && CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -buildvcs=false -trimpath -ldflags="-s -w" -o /study-buddy-connect.exe .

# ---------------------------------------------------------------- build
FROM ${NODE_IMAGE} AS build
WORKDIR /src
ENV CI=true
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile
COPY . .
# The KJV, the extra Bibles and translations, Strong's, related verses, reference notes, Bible dictionaries, Bible places and the timeline are downloaded and checked here, unless they are already in the build context.
RUN if [ ! -f apps/server/library/kjv.json.gz ]; then pnpm data:fetch && pnpm data:bible; fi \
 && if [ ! -f apps/server/library/av1611.json.gz ] || [ ! -f apps/server/library/study-writings.json.gz ]; then pnpm data:fetch && pnpm data:editions; fi \
 && if [ ! -f apps/server/library/bsb.json.gz ]; then pnpm data:fetch && pnpm data:translations; fi \
 && if [ ! -f apps/server/library/ot-texts.json.gz ]; then pnpm data:fetch && pnpm data:ot; fi \
 && if [ ! -f apps/server/library/interlinear-ot.json.gz ] || [ ! -f apps/server/library/interlinear-nt.json.gz ]; then pnpm data:fetch && pnpm data:interlinear; fi \
 && if [ ! -f apps/server/library/notes.json ]; then pnpm data:fetch && pnpm data:notes; fi \
 && if [ ! -f apps/server/library/places.json ]; then pnpm data:fetch && pnpm data:places; fi \
 && if [ ! -f apps/server/library/timeline.json ]; then pnpm data:fetch && pnpm data:timeline; fi \
 && if [ ! -f apps/server/library/dict.json ]; then pnpm data:fetch && pnpm data:dicts; fi \
 && pnpm data:audio \
 && pnpm data:adams \
 && pnpm data:content \
 && VITE_WINDOWS_HELPER=true pnpm build \
 && pnpm --filter @sb/server deploy --prod --legacy /out

# ---------------------------------------------------------------- run
FROM ${NODE_IMAGE}
ARG APP_VERSION=0.5.20
ENV NODE_ENV=production \
    DATA_DIR=/data \
    PORT=8080 \
    APP_VERSION=${APP_VERSION} \
    NODE_OPTIONS=--disable-warning=ExperimentalWarning
WORKDIR /app
COPY --from=build /out/node_modules apps/server/node_modules
COPY --from=build /src/apps/server/dist apps/server/dist
COPY --from=build /src/apps/server/library apps/server/library
COPY --from=build /src/apps/web/dist apps/web/dist
COPY --from=connect /study-buddy-connect.exe apps/web/dist/study-buddy-connect.exe
COPY --from=build /src/LICENSE /src/NOTICE ./
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/server/dist/server.mjs"]
