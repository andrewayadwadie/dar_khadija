# Both apps of the live server (016). Built from the root of the repository, one target each:
#   docker build --file frontend/Dockerfile --target storefront --build-arg RELEASE=… --build-arg SITE_URL=… .
# "next build" writes these settings into the pages and scripts. None of them is a secret: every visitor can read them.
# The shop itself is not needed. Its first pages come out empty, and scripts/warm.ts fills them before anybody sees them.
FROM node:26.15.1-slim AS source
WORKDIR /src/frontend
ENV CI=true NEXT_TELEMETRY_DISABLED=1
# The packages first. They change less often than the code, so their layer is usually still there.
COPY frontend/package.json frontend/pnpm-lock.yaml frontend/pnpm-workspace.yaml ./
RUN npm install --global "$(node --print 'JSON.parse(fs.readFileSync("package.json")).packageManager')" && pnpm fetch
COPY frontend ./
RUN pnpm install --frozen-lockfile --offline

FROM source AS storefront-build
ARG RELEASE SITE_URL IMAGES_ADDRESS TURNSTILE_SITE_KEY
ENV STANDALONE=true RELEASE=$RELEASE SITE_URL=$SITE_URL IMAGES_ADDRESS=$IMAGES_ADDRESS TURNSTILE_SITE_KEY=$TURNSTILE_SITE_KEY
RUN pnpm --filter @dar-khadija/storefront build

FROM source AS dashboard-build
ARG RELEASE SITE_URL
ENV STANDALONE=true RELEASE=$RELEASE NEXT_PUBLIC_STOREFRONT_URL=$SITE_URL
RUN pnpm --filter @dar-khadija/dashboard build

FROM node:26.15.1-slim AS app
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0
COPY infra/health/http.sh /usr/local/bin/healthy

FROM app AS storefront
ENV PORT=3000
# The server writes the pages it draws anew into its own folder, so the files belong to its user.
COPY --chown=node:node --from=storefront-build /src/frontend/apps/storefront/.next/standalone ./
COPY --chown=node:node --from=storefront-build /src/frontend/apps/storefront/.next/static apps/storefront/.next/static
COPY --chown=node:node --from=storefront-build /src/frontend/apps/storefront/public apps/storefront/public
COPY --chown=node:node frontend/scripts/warm.ts scripts/warm.ts
COPY --chown=node:node frontend/apps/storefront/lib/tags.ts apps/storefront/lib/tags.ts
# A volume lies here. It takes over the owner of the folder it covers.
RUN mkdir --parents apps/storefront/.next/cache/images && chown --recursive node:node apps/storefront/.next/cache
USER node
EXPOSE 3000
HEALTHCHECK --interval=5s --timeout=8s --start-period=60s --retries=3 CMD ["bash", "/usr/local/bin/healthy", "3000", "/health"]
CMD ["node", "apps/storefront/server.js"]

FROM app AS dashboard
ENV PORT=3001
COPY --chown=node:node --from=dashboard-build /src/frontend/apps/dashboard/.next/standalone ./
COPY --chown=node:node --from=dashboard-build /src/frontend/apps/dashboard/.next/static apps/dashboard/.next/static
USER node
EXPOSE 3001
HEALTHCHECK --interval=5s --timeout=8s --start-period=60s --retries=3 CMD ["bash", "/usr/local/bin/healthy", "3001", "/ar/login"]
CMD ["node", "apps/dashboard/server.js"]
