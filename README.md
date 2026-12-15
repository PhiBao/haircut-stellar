# Haircut

**We tell you what a tokenized asset is really worth when you have to sell it — and we stake money on the answer.**

The risk oracle for tokenized assets on Stellar. It publishes a liquidation-adjusted value and a max LTV for illiquid, permissioned real-world assets, stakes USDC on the number, and lets anyone challenge it.

> Build in progress. This README is completed at T28 per `build/TASKS.md`.

## Local development

```bash
pnpm install
docker compose up -d db
cp .env.example .env.local   # fill values
pnpm db:migrate
pnpm dev
```

Health: `GET /api/health`.

## Deployment

- App: Vercel project `haircut-stellar` (root directory `web`), production alias
  **https://haircut-stellar.vercel.app**.
- Health: https://haircut-stellar.vercel.app/api/health
- Deploy: `cd web && vercel --prod`
- Env: set the names from `.env.example` in the Vercel project (values never committed).
- `scripts/check-env.mjs` lists which env names are missing from the current shell.
