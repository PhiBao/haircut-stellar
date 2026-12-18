# Haircut

**We tell you what a tokenized asset is really worth when you have to sell it — and we stake money on the answer.**

Haircut is a risk oracle for tokenized real-world assets on Stellar. It publishes a **liquidation-adjusted value** and a **max LTV** for assets that have no market, stakes tUSDC (a self-issued test dollar, labelled everywhere) on the number, and lets anyone challenge it. Lending contracts read the same attestation.

**Live app:** https://haircut-stellar.vercel.app

**Demo video (2m18s):** [`docs/demo.mp4`](docs/demo.mp4) — narrated walkthrough of the judge path: memo, live underwrite, borrow, slash, browser recomputation.

**Registry contract:** [`CDAHNMGVPWDK6I3HQ6KNQDQEGNVJEWHAKZ62CQ2NLYJVKW3G2UKVDGYG`](https://stellar.expert/explorer/testnet/contract/CDAHNMGVPWDK6I3HQ6KNQDQEGNVJEWHAKZ62CQ2NLYJVKW3G2UKVDGYG)

**Pool contract:** [`CCPHEQ3SUGKDVEJHZ4MWROHSMIZD7F4QBNB5FAMYDKWJ2YB7TCI3EOHC`](https://stellar.expert/explorer/testnet/contract/CCPHEQ3SUGKDVEJHZ4MWROHSMIZD7F4QBNB5FAMYDKWJ2YB7TCI3EOHC)

## Try it in 60 seconds

1. **Read the memo.** Open the live app. The Treasury Bill Fund memo shows NAV $1.00 → liquidation value $0.92 → max LTV 50%, with the risk factors and the $50 stake behind it.
2. **Borrow against it.** Click *Borrow against it*, deposit 100 TBILL and borrow 40 tUSDC with the seeded borrower. The pool reads the registry and refuses anything stale, disputed or slashed.
3. **Watch a judgment get punished.** Open the registry, select the *AAA CLO Wrapper (slashed demo)*, and read the challenge that was upheld: the underwriter's stake was slashed and the attestation is unusable.

Optional (about 60 seconds more, needs the live LLM key): **underwrite a new asset** from `/underwrite` with a PDF and a SAC address, then publish it and watch the stake move on-chain.

## What it is for

Stellar holds **$3.56B** of tokenized RWAs and only about **0.1%** is used as lending collateral. Roughly **83%** of that value has no on-chain market, and issuer controls (freeze, clawback, approval-gated transfers) make liquidation unsafe. NAV oracles publish book value; nobody publishes recovery value. Lenders therefore refuse the asset or only accept freely transferable wrappers.

Haircut is the missing risk layer: an independent, liquidation-adjusted valuation with economic security, consumable by any Soroban lending contract.

- **Issuer:** submits the asset and its offering documents, gets a memo that makes the asset lendable.
- **Lender:** reads a recovery value and an LTV that account for issuer controls and market depth.
- **Challenger:** disputes a number with a bond; a resolver settles; the wrong side is slashed.

## How it works

1. **Read the terms.** The engine extracts the offering documents and reads the issuer controls on-chain: auth-required, revocable, clawback, authorised holders, 30-day transfer volume.
2. **Write a memo.** An LLM produces a typed report: reference NAV, liquidation value, haircut, max LTV, confidence, risk factors and a rationale. Deterministic clamps bound every number; the model proposes, the code decides.
3. **Stake the number.** The underwriter signs `attest` and stakes tUSDC. The attestation is stored in the registry with an expiry and a payload hash.
4. **Consume it.** The demo pool calls `get_lending_params`; the registry fails closed if the attestation is missing, stale, disputed or slashed.
5. **Challenge it.** Anyone can call `dispute` with a bond before expiry. The resolver calls `resolve`; the losing side is slashed 50/50 to the winner and the treasury; the underwriter's public record updates.

## Proof

| Claim | Evidence |
|---|---|
| Attestation is real and staked | [attest tx](https://stellar.expert/explorer/testnet/tx/53f8c1fe37e52f6ad9dc8963f0f08307254cd188996ad7e02e818b9c234f5c03) · [registry](https://stellar.expert/explorer/testnet/contract/CDAHNMGVPWDK6I3HQ6KNQDQEGNVJEWHAKZ62CQ2NLYJVKW3G2UKVDGYG) |
| A lending contract consumes it | [collateral deposit](https://stellar.expert/explorer/testnet/tx/a7f4f1237a4b2805a1fb4247c0a88b004b1d800a45d1edb72abde5f618a23ced) · [borrow](https://stellar.expert/explorer/testnet/tx/fbf2972a1e3e0a61e2eac7923a5a2a7309c4ac7d2b2e84541f929a0e6da23c5d) |
| Anyone can challenge | [dispute tx](https://stellar.expert/explorer/testnet/tx/fdf0fb2617cb5881e713f47ef124fc562d1175243702182983a2e6f812e7cc53) |
| Challenges can be rejected | [resolve tx](https://stellar.expert/explorer/testnet/tx/3356db36dcf316538c1715e3dbb38f333759f7c1295f430bb42cf0f5d7e81c7e) |
| Wrong judgments are slashed | [slash tx](https://stellar.expert/explorer/testnet/tx/cd7cde00ed628497ab692447e19438e8928a0f7af3f85611c076f25fcb45fea8) · reputation 3 attestations / 2 disputes / 1 loss |
| Documents stay private | only SHA-256 hashes are published; see any memo's Documents section |
| The proof page recomputes from chain | open `/verify/<payload-hash>` from any memo |

## Innovation

- **Liquidation-adjusted, not NAV.** The product answers the lender's question (recovery under issuer restrictions), which is the documented blocker for RWA collateral on Stellar.
- **Economic security, not model trust.** The underwriter stakes money; anyone can challenge with a bond; a resolver slashes the wrong side; a public accuracy record accumulates.
- **A typed on-chain object.** Attestations are consumable by any Soroban contract through a SEP-40-style read, with fail-closed freshness.
- **Privacy by construction.** Source documents are encrypted at rest and never served; only derived numbers, risk factors and document hashes are public.

It is not a thin wrapper: the LLM is one component of a mechanism whose claim is enforced by stake, challenge and slashing.

## Hackathon relevance

Event: **Stellar Hacks: Full Orbit** (DoraHacks, deadline 2026-12-29 20:00 UTC). This event has **no tracks and no partner prizes**; it is a single ranked leaderboard scored out of 100. How the product addresses each criterion:

- **Working product (30):** live deployment, one-command local run, real testnet transactions for attestation, dispute, resolution, slashing and borrowing. The core claim runs for real.
- **Innovation (25):** the first staked, disputable, liquidation-adjusted risk oracle for tokenized assets on Stellar. Liqvid publishes contractual NAV, Alien consumes market price feeds, Apro aggregates market data; none underwrites illiquid assets or prices recovery.
- **Market fit (25):** issuers of tokenized funds and credit who want their assets to be lendable, and lending pools that need a defensible recovery value. The gap is quantified by RedStone's October 2026 report.
- **Code quality (20):** two tested Soroban contracts (30 tests), typed TypeScript client, deterministic clamps, CI, and an honest README. See `contracts/` and `web/src/lib/`.

**No sponsor integration map:** this event has no partner prizes. The only ecosystem dependency is Stellar itself (Soroban, SAC, testnet RPC/Horizon).

## Provenance

- **Built during the submission period** (opened 2026-12-14 16:00 UTC). No prior project code, designs or interface definitions were used. The build ran as one intensive session on 2026-12-15 (23 task-sized commits; the first commit is mostly `pnpm-lock.yaml`, which is why it is large).
- **AI tools** were used for research, planning, code generation, review and documentation. The planning artifacts are in `~/common/discovery/stellar-hacks-full-orbit/` (outside the repo). The product's own AI component is an LLM call through an OpenAI-compatible endpoint (NEAR AI), configured by `LLM_*` env vars.
- **Libraries:** Next.js 15, React 19, Tailwind CSS 4, `@stellar/stellar-sdk`, `postgres`, `unpdf`, `zod`, Vitest; Rust `soroban-sdk` 30.0.0.
- **Seeded fixtures:** the two demo memos are labelled fixtures; the on-chain attestations, disputes, resolutions and borrows are real testnet transactions.

## Architecture

![Architecture](docs/architecture.svg)

![Economics](docs/economics.svg)

- **`contracts/registry`** — attestations, disputes, resolution, slashing, reputation, freshness.
- **`contracts/demo_pool`** — collateral, borrow, repay, withdraw; reads the registry and fails closed.
- **`web`** — Next.js app and route handlers; the only place secrets live.
- **Postgres** — assets, encrypted documents, reports, and an index of on-chain attestations/disputes.
- **NEAR AI** — document underwriting through an OpenAI-compatible API.
- **Stellar testnet** — RPC for contracts, Horizon for asset facts.

A backend is required for five reasons: LLM and signing secrets, privileged attestation/resolution, confidential document handling, persistence, and cost control. It is implemented as route handlers rather than a separate service because no request is long-running.

## Running

Prerequisites: Node 22.12+, pnpm 9+, Docker (for local Postgres). The contracts are already deployed on testnet; you do not need Rust to run the app.

```bash
pnpm install
docker compose up -d db
cp .env.example .env.local          # fill values; see below
pnpm db:migrate
pnpm seed                           # seeds the demo assets from the live testnet attestations
pnpm dev                            # http://localhost:3000
```

Environment variables (names only; never commit values):

| Name | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection string |
| `STELLAR_NETWORK`, `STELLAR_RPC_URL`, `HORIZON_URL` | Stellar endpoints |
| `REGISTRY_CONTRACT_ID`, `POOL_CONTRACT_ID` | deployed contracts |
| `COLLATERAL_ASSET_CODE`, `COLLATERAL_ASSET_ISSUER`, `COLLATERAL_SAC_ID`, `USDC_SAC_ID` | demo assets |
| `UNDERWRITER_PUBLIC`, `UNDERWRITER_SECRET` | attestation signing and stake |
| `RESOLVER_PUBLIC`, `RESOLVER_SECRET` | dispute resolution |
| `DEMO_USER_PUBLIC`, `DEMO_USER_SECRET` | seeded challenger and borrower |
| `ADMIN_PUBLIC`, `ADMIN_TOKEN` | admin routes |
| `DOC_ENCRYPTION_KEY` | 32-byte base64 key for document encryption |
| `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` | underwriting model |
| `DEMO_MODE` | `true` serves stored memos without an LLM key |
| `NEXT_PUBLIC_APP_URL` | public URL |

Tests and build:

```bash
pnpm test                 # Vitest (35 tests) + cargo test (30 tests)
pnpm --dir web build
```

Contracts (optional, requires Rust + Stellar CLI 30.0.1):

```bash
cd contracts && stellar contract build
bash ../scripts/deploy-contracts.sh
```

## Verification: what is real, what is a fixture

| Item | Status |
|---|---|
| Soroban contracts on testnet | **Real, live** |
| Attestations, disputes, resolution, slashing | **Real testnet transactions** |
| Pool LTV gate and borrow | **Real testnet transactions** |
| Underwriting engine | **Real** LLM call when `LLM_API_KEY` is set |
| Demo memos on the seeded assets | **Fixtures**, labelled in the app and in `web/scripts/seed-demo.ts` |
| Demo challenger and borrower | **Seeded testnet accounts**, labelled in the UI; the contracts accept any account |
| Liquidation auction | **Not implemented** (non-goal; see limitations) |
| Mainnet | **Not deployed** |

## Trust model

Who can do what, and what is actually enforced:

| Role | Who | Enforcement |
|---|---|---|
| Underwriter | Server key (`UNDERWRITER_SECRET`) | Stakes tUSDC per attestation; accuracy is public |
| Challenger | Anyone | Contract exposes `dispute`; the app offers wallet signing or a labelled demo account |
| Resolver | 2-of-2 multisig account (two distinct keys, both required) | `resolve` needs both signatures; neither key alone can uphold or slash |
| Borrower | Anyone | Pool reads the registry and fails closed on stale/disputed/slashed |
| Stake token | tUSDC, issued by the demo admin | Self-issued test dollar — the slash is demonstrated mechanically, not by real economic value |

The honest summary: the contracts enforce the mechanism for any independent actor; this deployment runs the underwriter and holds two resolver keys. A founder-held copy of the co-resolver key exists outside the server (operator custody); removing `CO_RESOLVER_SECRET` from the server env makes the operator's signature mandatory for every resolution, with no code change. The operator path is documented in `docs/security-review.md`.

## Security and reliability

See `docs/security-review.md` for the full review. Highlights: constant-time admin token, per-IP rate limits, upload caps and PDF validation, AES-256-GCM at rest, prompt-injection handling with schema validation and deterministic clamps, checked arithmetic and fail-closed reads in both contracts, one dispute per attestation, and no double resolution. `pnpm audit --prod` reports no known vulnerabilities.

## Limitations

- **The resolver is a 2-of-2 multisig; both keys are currently held by this deployment** (one also copied to founder custody outside the server). One key alone cannot resolve. Full independence is achieved by removing the co-resolver key from the server env — the operator then co-signs resolutions with the Stellar CLI; the path beyond that is a bonded resolver panel with delayed resolution.
- **The stake is tUSDC, a self-issued test dollar.** Slashing is demonstrated mechanically on testnet; it is not real economic value. (Circle testnet USDC was evaluated: the public faucet issues 20 per request with a 2-hour limit per asset/network, too slowly to fund the demo roles, so the labelled test token was kept.)
- **The demo pool is not a lending market.** It has no liquidation auction; it exists to prove that a contract consumes the attestation and enforces LTV.
- **The seeded memos are fixtures.** The live underwriting path is real but the two seeded assets use stored reports so judges can see the flow without spending LLM tokens.
- **The challenge and borrow demos sign with seeded accounts.** The contracts accept any account; wallet signing is not wired into the UI.
- **No audit, testnet only.** The contracts are unaudited and hold only test assets.
- **LLM judgment is economically secured, not proven correct.** The product sells accountable judgment, not truth.

## Roadmap

1. Permissioned liquidation auctions for issuer-controlled assets (the other half of the RWA collateral problem).
2. A bonded resolver panel with delayed resolution and appeal.
3. More asset classes: private-credit receivables, fund NAV, tokenized T-bills.
4. Wallet-native disputes and borrows.
5. A public accuracy track record that lenders can underwrite.

## License

MIT.
