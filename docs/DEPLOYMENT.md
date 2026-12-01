# Deployment

## Docker (recommended)
```bash
docker compose up --build        # builds, runs tests, starts on http://localhost:8080
docker compose logs -f           # follow logs
docker compose down              # stop; data stays in the careplus-data volume
docker compose down -v           # stop and delete the data volume (fresh demo data next start)
```
Multi-stage `Dockerfile`: dependencies → build + tests → slim runtime (non-root, health check on `/api/health`, SQLite on the `/data` volume).

## Without Docker
```bash
npm install && npm run build && npm start     # http://localhost:47323
```
Environment: `PORT` (default 47323), `HOST`, `DB_PATH` (default `./data/careplus.db`), optional `OPENAI_API_KEY`, `OPENAI_MODEL`.

## Rollout plan (FDE)
1. **Shadow** — assistant enabled for staff only (`assistantRolloutPercent = 0`, staff test from the admin console).
2. **Canary** — 10–25% of visitor sessions; watch Admin → Overview (guardrail blocks, critic score, escalations) and Evaluations.
3. **General availability** — 100% once the eval pass rate stays ≥ 90% and no P0 is missed.
4. **Rollback** — switch off `aiAssistant` or `onlineBooking` instantly; no redeploy needed.

## New clinic (productize)
Edit `server/config/clinicConfig.ts` (name, contacts, slot length, booking window, emergency numbers, red flags, default flags) and the roster in `src/data/clinic.ts`, then `npm run seed`.
