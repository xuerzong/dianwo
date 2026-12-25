FROM node:22-bookworm-slim AS deps

WORKDIR /app

COPY package.json package-lock.json ./
COPY app/package.json app/package.json
COPY docs/package.json docs/package.json
COPY web/package.json web/package.json
COPY packages/constants/package.json packages/constants/package.json
COPY packages/email/package.json packages/email/package.json
COPY packages/eslint/package.json packages/eslint/package.json
COPY packages/ui/package.json packages/ui/package.json
COPY packages/upload/package.json packages/upload/package.json

RUN npm ci

FROM deps AS builder

ARG NEXT_PUBLIC_CDN_BASE_URL=/
ENV NEXT_PUBLIC_CDN_BASE_URL=$NEXT_PUBLIC_CDN_BASE_URL

COPY packages ./packages
COPY scripts ./scripts
COPY web ./web

ENV NEXT_TELEMETRY_DISABLED=1

RUN npm run web:build

FROM node:22-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=9898

COPY --from=builder /app/web/public ./web/public
COPY --from=builder /app/web/.next/standalone ./
COPY --from=builder /app/web/.next/static ./web/.next/static

EXPOSE 9898

CMD ["node", "web/server.js"]
