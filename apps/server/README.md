# Syncode Backend Server

Express 5 + Prisma + PostgreSQL backend for Syncode Phase 2 (Authentication, User Profiles, Rooms, RBAC, and Invitations).

## Local Setup

1. Start PostgreSQL from the repository root:
   ```bash
   docker compose up -d
   ```
2. Copy the environment example and configure `DATABASE_URL`:
   ```bash
   cp .env.example .env
   ```
   > Note: When running the backend inside Docker, use the Docker Compose service hostname (`postgres`) instead of `localhost` in `DATABASE_URL`.
3. Install dependencies, generate Prisma Client, and apply migrations:
   ```bash
   npm install
   npx prisma generate
   npx prisma migrate deploy
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```
5. Verify health:
   ```bash
   curl http://localhost:4000/health
   ```
   Expected response when PostgreSQL is connected:
   ```json
   {
     "status": "ok",
     "api": "online",
     "database": "connected"
   }
   ```

## Scripts

- `npm run dev` — Start Express server with `tsx watch`
- `npm run build` — Compile TypeScript to `dist/`
- `npm run prisma:validate` — Validate `prisma/schema.prisma`
- `npm run prisma:generate` — Generate Prisma Client
- `npm run prisma:migrate` — Create/apply development migrations
- `npm run prisma:migrate:deploy` — Apply pending migrations
- `npm test` — Run Vitest + Supertest integration tests against PostgreSQL
