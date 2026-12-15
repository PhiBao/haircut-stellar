# Rehearsal and access check

Date: 2026-12-15. Everything below was run against the deployed app and the public repo, logged out.

## Judge path (live)

| Step | What the judge sees | Time |
|---|---|---|
| 1. Open https://haircut-stellar.vercel.app | The live memo: Treasury Bill Fund, $0.92 liquidation value, 50% max LTV, ACTIVE stamp, $50 stake | ~1s |
| 2. Click *Read the memo* | The full report: facts rail, rationale, risk factors, red flag, document hashes, attestation tx | ~1s |
| 3. Click the attestation tx | stellar.expert shows the stake transfer and the `attested` event | ~2s |
| 4. Click *Borrow against it* → *Borrow* | A real testnet transaction; position updates to debt 40 tUSDC | ~6s |
| 5. Open *Registry* → *AAA CLO Wrapper (slashed demo)* | The challenge record: evidence, bond, *Challenge upheld*, slash transaction | ~2s |
| 6. Open the payload hash on any memo | The public proof page, recomputable from chain data | ~1s |

Total: under 30 seconds for the core path; the optional live underwrite takes 10–20 seconds.

## Live underwriting (optional)

`POST /api/assets` with a PDF and a SAC address, then `POST /api/assets/:id/underwrite`. Verified on production on 2026-12-15: the engine returned a typed report (haircut 12%, max LTV 50%, confidence medium) through the NEON AI endpoint. The test asset was deleted afterwards.

## Fresh clone (local)

```bash
pnpm install                  # ~20s
docker compose up -d db       # ~5s
cp .env.example .env.local    # fill values
pnpm db:migrate               # ~1s
pnpm seed                     # ~5s
pnpm dev                      # ready in ~2s
```

The seed reads the live testnet attestations and writes labelled fixture memos, so the full path works without an LLM key. `DEMO_MODE=true` (default) serves the stored memos.

## Access check (logged out)

| Link | Status |
|---|---|
| https://haircut-stellar.vercel.app/ | 200 |
| /underwrite | 200 |
| /borrow | 200 |
| /registry | 200 |
| /assets/treasury-bill-fund-41gny | 200 |
| /assets/aaa-clo-wrapper-slashed-demo-huv91 | 200 |
| /verify/7cb25631f338b8da737da605b12af5bf17e57ce61aa4781c070448ce580bdd6c | 200 |
| /disputes/2 | 200 |
| /disputes/3 | 200 |
| https://github.com/PhiBao/haircut-stellar | 200 |
| https://raw.githubusercontent.com/PhiBao/haircut-stellar/main/README.md | 200 |
| Registry contract on stellar.expert | 200 |
| Attestation transaction on stellar.expert | 200 |

## Issues found during rehearsal and fixed

1. **Treasury had no tUSDC trustline**, so the first live resolution failed. Added `web/scripts/ensure-trustlines.ts`; resolution now succeeds.
2. **The landing featured the slashed demo** because it picked the most recent attestation. It now picks the first active one.
3. **The first production underwrite failed with a transient `fetch failed`**; the retry path and the LLM health probe were added, and the next run succeeded. `GET /api/health/llm` now reports endpoint reachability.
4. **The permissioned classic asset could not be held by a contract with `AUTH_REQUIRED`**; we kept `AUTH_REVOCABLE | AUTH_CLAWBACK_ENABLED`, which preserves the issuer-control risk the product prices. Documented in `docs/deployments.md`.

## Known gaps at Gate 3

- The DoraHacks submission form is behind a login; the exact field list could not be read logged out. `submission/SUBMISSION.md` provides the content for the standard BUIDL fields and flags this as a founder confirmation step.
- No demo video (optional per the event; founder decision).
- The challenge and borrow flows sign with seeded accounts, not the visitor's wallet.
