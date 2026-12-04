# Build stage
FROM node:20-alpine AS builder
WORKDIR /app

# Keep the package manager aligned with the pnpm v10 lockfile and workspace settings.
RUN npm install -g pnpm@10.28.0

# Copy pnpm workspace build approvals before installing dependencies.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# Copy source
COPY . .

# SvelteKit analyzes server modules during the build. Give that build a local-only
# placeholder URL; Render's real DATABASE_URL is supplied at runtime.
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build \
    JWT_SECRET=build-only-placeholder-secret-not-used-at-runtime-32chars pnpm run build

# ----------------------------------------------------------
# Production stage
# ----------------------------------------------------------
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
# Payment receipts may be up to 5 MB; leave room for multipart form overhead.
ENV BODY_SIZE_LIMIT=6M

# Copy build output and dependencies
COPY --from=builder /app/build ./build
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/drizzle.config.ts ./drizzle.config.ts
COPY --from=builder /app/src/lib/server/db/schema.ts ./src/lib/server/db/schema.ts
COPY --from=builder /app/scripts/prepare-db.mjs ./scripts/prepare-db.mjs

# Create uploads directory for dev (R2 used in production)
RUN mkdir -p ./build/static/uploads/prescriptions

EXPOSE 3000

CMD ["sh", "-c", "node scripts/prepare-db.mjs && node build"]
