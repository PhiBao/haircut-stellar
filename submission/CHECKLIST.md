# Submission checklist — Haircut

Status: **ready for founder review. Nothing has been submitted.**

## Event rules (from `01-rules-and-event.md`)

| Rule | Status | Evidence |
|---|---|---|
| Only work done during the submission period is scored | **Pass** | Repo created 2026-12-15, 21 commits, no prior code or designs |
| Public open-source repo with README | **Pass** | https://github.com/PhiBao/haircut-stellar (200 logged out) |
| Runs on Stellar testnet with contract IDs / tx hashes | **Pass** | Registry `CDAHNMGVPWDK6I3HQ6KNQDQEGNVJEWHAKZ62CQ2NLYJVKW3G2UKVDGYG`, pool `CCPHEQ3SUGKDVEJHZ4MWROHSMIZD7F4QBNB5FAMYDKWJ2YB7TCI3EOHC`, 6 proof txs in the README |
| Clear run instructions, env vars, one command | **Pass** | README *Running*; `.env.example`; `pnpm dev` |
| Original work, no malware, no secrets/keys | **Pass** | `.env` ignored; `git ls-files` shows only `.env.example`; `pnpm audit --prod` clean; `docs/security-review.md` |
| One prize per project | **N/A** | Single project |
| No fake or borrowed on-chain evidence; no hidden content; one account | **Pass** | Every tx is ours on testnet; fixtures labelled in the app and seed script |
| Unverifiable claims count as not done | **Pass** | README *Verification* table; limitations disclosed |
| Eligibility (18+, sanctions, no SDF/judge relationship, employer conflict) | **Needs founder** | Founder attestation |
| Deadline 2026-12-29 20:00 UTC | **Tracked** | Prepared 2026-12-15; submit before the deadline |
| Conduct | **Pass** | No contact with other participants/judges |
| Payout verification (Didit, tax forms) | **Needs founder** | Only after a win |

## Required artifacts (AGENTS.md §23)

| Artifact | Status | Evidence |
|---|---|---|
| Live deployment | **Pass** | https://haircut-stellar.vercel.app (200) |
| Public repo with meaningful history | **Pass** | 21 commits, task-scoped messages |
| README per §12 | **Pass** | Above the fold, product, UX, innovation, hackathon relevance, provenance, architecture, running, verification, security, limitations, roadmap |
| `.env.example` with names only | **Pass** | Repo root |
| Proof links | **Pass** | 6 explorer links + registry and pool contracts |
| Sponsor write-ups | **N/A** | No partner prizes in this event |
| Video | **Needs founder** | Optional per the event; no video produced |
| Access check logged out | **Pass** | `docs/rehearsal.md` — 13/13 links 200 |
| Judge Q&A | **Pass** | `submission/QA.md` |
| Submission is the founder's decision | **Pass** | Nothing submitted |

## AGENTS.md quality gates

| Gate | Status | Evidence |
|---|---|---|
| §4–8 frontend standard and anti-slop | **Pass** | `docs/design-review.md`; real screenshots of the live app |
| §9 backend decision | **Pass** | Five requirements in the README/architecture |
| §11 identity and favicon | **Pass** | `web/src/app/icon.svg`, `docs/logo-512.png`, OG image |
| §13 diagrams | **Pass** | `docs/architecture.svg`, `docs/economics.svg` |
| §14 engineering quality | **Pass** | Typed client, small modules, no ORM magic, checked contract math |
| §15 MVP quality | **Pass** | Full core loop; fixtures labelled; failures handled |
| §16 security | **Pass** | `docs/security-review.md`; clean audit; rate limits; admin auth |
| §17 tests | **Pass** | 35 TS + 30 Rust tests; CI workflow (green on latest commit) |
| §18 observability | **Partial** | `/api/health`, `/api/health/llm`, Vercel logs; no metrics/tracing |
| §19 build process | **Pass** | Deployed early; incremental commits |
| §21 completion standard | **Pass** | Core workflow, failures, proof, security, README, demo, rules |
| §23 fresh-build compliance | **Pass** | No prior project-specific work |

## Submission form

| Item | Status | Note |
|---|---|---|
| Exact DoraHacks field list | **Needs founder** | The form is login-gated; `submission/SUBMISSION.md` is written for the standard BUIDL fields |
| Project name, tagline, description | **Pass** | `submission/SUBMISSION.md` |
| Repo link, live link, logo | **Pass** | `submission/SUBMISSION.md`, `docs/logo-512.png` |
| Track and partner prizes | **Pass** | None exist; stated in the submission |
| Demo video | **Needs founder** | Optional; not produced |

## Known issues

1. **Resolver key custody** — 2-of-2 multisig, both keys held by this deployment; disclosed in the README trust model.
2. **Demo pool is not a market** — no liquidation auction; disclosed.
3. **Seeded memos are fixtures** — labelled in the app (`MODEL fixture (seed)`) and in the seed script.
4. **Challenge and borrow demos sign with seeded accounts** — the contracts accept any account; wallet signing is not wired into the UI.
5. **No video** — optional; founder decision.
6. **No mainnet deployment and no audit** — testnet only.

## Final check

- [x] `pnpm --dir web build` passes
- [x] `pnpm --dir web test` passes (35)
- [x] `cargo test --manifest-path contracts/Cargo.toml` passes (30)
- [x] `pnpm audit --prod` reports no known vulnerabilities
- [x] Live judge path verified in a browser
- [x] All links open logged out
- [x] Nothing submitted
