# ── HireMate Backend Dockerfile ──
FROM node:20-alpine

WORKDIR /app

# Install dependencies (include Prisma CLI for runtime schema sync)
COPY package*.json ./
RUN npm ci

# Copy prisma schema and generate client
COPY prisma ./prisma
RUN npx prisma generate

# Copy application code
COPY src ./src

# Expose port
EXPOSE 5000

# Health check
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://localhost:5000/api/health || exit 1

# Start: ensure DB schema exists before booting API
CMD ["sh", "-c", "npx prisma db push && node src/index.js"]
