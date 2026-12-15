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
