# Submission — Haircut

> **Note on form fields.** The DoraHacks submission form is behind a login and could not be read logged out. The blocks below are written for the standard BUIDL fields (name, tagline, description, repo, demo link, video, team, logo). Confirm the exact field list in the live form before pasting; nothing here has been submitted.

## Project name

Haircut

## Tagline (short)

The risk oracle for tokenized assets: liquidation-adjusted value, staked and challengeable.

## Description (paste as markdown)

Haircut is a risk oracle for tokenized real-world assets on Stellar. It answers the question a lender actually asks — **what would this asset realise if it had to be sold** — and stakes money on the answer.

**The gap.** Stellar holds $3.56B of tokenized RWAs, but only about 0.1% is used as lending collateral. Roughly 83% has no on-chain market, and issuer controls (freeze, clawback, approval-gated transfers) make liquidation unsafe. NAV oracles publish book value; nobody publishes recovery value. Lenders therefore refuse the asset or only accept freely transferable wrappers.

**How it works.** The issuer submits the asset and its offering documents. The engine reads the terms with an LLM and checks the issuer controls on-chain: auth-required, revocable, clawback, authorised holders, 30-day transfer volume. It publishes a **liquidation-adjusted value**, a **max LTV**, confidence, risk factors and a rationale, then **stakes tUSDC** (a self-issued test dollar) on the attestation in a Soroban registry. Any lending contract can read it. A demo pool does, and refuses anything stale, disputed or slashed. **Anyone can challenge** with a bond; a resolver settles; the losing side is slashed and the underwriter's public accuracy record updates.

**What is real.** Both contracts are deployed on Stellar testnet. The attestation, the collateral deposit, the borrow, two challenges (one rejected, one upheld) and the slash are real transactions with public explorer links. The two seeded memos are labelled fixtures; the live underwriting path is real.

**Why it is new for Stellar.** Liqvid publishes contractual NAV, Alien consumes market price feeds, Apro aggregates market data. None underwrites illiquid assets or prices recovery, and none makes an AI judgment slashable.

**What is honest.** The resolver is a 2-of-2 multisig, but both keys are held by this deployment. The demo pool is not a lending market. The challenge and borrow demos sign with seeded accounts. No audit, testnet only. All disclosed in the README.

Built during the Stellar Hacks: Full Orbit submission period. This event has no tracks and no partner prizes.

## Links

- **GitHub:** https://github.com/PhiBao/haircut-stellar
- **Live app:** https://haircut-stellar.vercel.app
- **Demo video:** none (optional for this event; founder decision)
- **Logo:** `docs/logo-512.png` in the repo (512×512 PNG)

## Track

None. The event is a single ranked leaderboard with no tracks and no partner prizes.

## Partner prizes

None exist for this event. The only ecosystem dependency is Stellar itself (Soroban, SAC, testnet RPC/Horizon). No sponsor write-ups are required.

## Contract IDs and proof

| Item | Value |
|---|---|
| Registry | `CDAHNMGVPWDK6I3HQ6KNQDQEGNVJEWHAKZ62CQ2NLYJVKW3G2UKVDGYG` |
| Demo pool | `CCPHEQ3SUGKDVEJHZ4MWROHSMIZD7F4QBNB5FAMYDKWJ2YB7TCI3EOHC` |
| Collateral SAC (TBILL) | `CDFBAZ7WQCDSO4LPF7HLZPT2VN6WA2L5QRSX3UR763GY6KRCFDHQSTME` |
| Attestation tx | `53f8c1fe37e52f6ad9dc8963f0f08307254cd188996ad7e02e818b9c234f5c03` |
| Collateral deposit tx | `a7f4f1237a4b2805a1fb4247c0a88b004b1d800a45d1edb72abde5f618a23ced` |
| Borrow tx | `fbf2972a1e3e0a61e2eac7923a5a2a7309c4ac7d2b2e84541f929a0e6da23c5d` |
| Challenge tx (rejected) | `fdf0fb2617cb5881e713f47ef124fc562d1175243702182983a2e6f812e7cc53` |
| Resolution tx (rejected) | `3356db36dcf316538c1715e3dbb38f333759f7c1295f430bb42cf0f5d7e81c7e` |
| Challenge tx (upheld) | `782b9786580a4872daf8e9988ea3425351d79bedd2829a5071dbd0190905486a` |
| Slash tx | `cd7cde00ed628497ab692447e19438e8928a0f7af3f85611c076f25fcb45fea8` |

Explorer base: `https://stellar.expert/explorer/testnet/`

## How to run

See the README's **Running** section. Short version:

```bash
pnpm install
docker compose up -d db
cp .env.example .env.local
pnpm db:migrate
pnpm seed
pnpm dev
```

The live app is the fastest path: https://haircut-stellar.vercel.app

## Team

PhiBao (solo builder).

## What was built during the hackathon vs reused

- **Built:** both Soroban contracts, the underwriting engine, the registry and pool clients, the app, the seed and deploy scripts, the mechanism design, the documentation.
- **Reused:** Stellar SDK, Soroban SDK, Next.js, React, Tailwind, Postgres driver, `unpdf`, `zod`, Vitest. No prior project code, designs or interface definitions.
- **AI:** used for research, planning, code generation, review and documentation. The product's own AI component is an LLM call through an OpenAI-compatible endpoint.

## Known limitations (also in the README)

1. Resolver is a 2-of-2 multisig; both keys held by this deployment (key separation, not yet institutional independence).
2. The demo pool is not a lending market and has no liquidation auction.
3. Seeded memos are labelled fixtures.
4. Challenge and borrow demos sign with seeded accounts.
5. No audit; testnet only.
6. LLM judgment is economically secured, not proven correct.
