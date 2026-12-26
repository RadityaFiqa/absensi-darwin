# Plain Debian + official Node image, as an alternative to the Nixpacks build.
# In Nixpacks, Node comes from Nix with its own glibc and libcurl-impersonate
# is loaded into that process; here everything uses the system glibc.
#
# Dokploy: Build Type "Dockerfile", path "Dockerfile". Set the app's
# environment variables (DB_*, ...) as runtime env, not build args.

FROM node:22-bookworm-slim

# CA certificates for curl-impersonate (BoringSSL reads the system bundle)
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*

RUN corepack enable && corepack prepare pnpm@9.15.9 --activate

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    IMPER_CACHE_DIR=/app/.impers

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
# Download libcurl-impersonate into the image (fails the build if impossible),
# then build Next.js
RUN node scripts/prefetch-libcurl.mjs && pnpm run build

RUN chown -R node:node /app
USER node

ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0
EXPOSE 3000

# Start Next directly (pnpm/corepack was set up for root, not the node user)
CMD ["node", "node_modules/next/dist/bin/next", "start"]
