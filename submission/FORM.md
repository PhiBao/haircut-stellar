# Form fields - Haircut

Paste-ready copy for the DoraHacks BUIDL form. Logo: `docs/logo.png`.

---

## Upload Logo

`docs/logo.png` (square, slashed-coin mark on paper background)

## Name of your Build

Haircut

## Brief description of this Build

Haircut publishes what a tokenized asset would really sell for in a forced sale, stakes money on that number, and lets anyone challenge it. Lending pools can then accept assets they currently refuse.

## Tags

DeFi · RWA · Oracle · Stablecoins · Soroban · Lending · AI

## Description

### The problem

Stellar holds more than $5 billion in tokenized funds and treasuries. Only about 0.1% of that value backs any loan, according to RedStone research from October 2026. Most of these assets have no secondary market at all. Issuers can also freeze balances, claw tokens back, and require approval before a transfer. Those controls protect investors, and they make forced sales hard for lenders.

A fund's book value does not answer the lender's question. The lender needs to know what the asset would recover in a sale, under the issuer's rules, within a realistic window. Nobody publishes that number today, so lending pools either refuse the asset or accept only freely transferable wrappers.

### How it works

1. An issuer submits a tokenized asset and its offering documents. The documents are encrypted at rest and never published. Only their hashes appear on record.
2. The engine reads the terms and checks the issuer controls on chain: freeze, clawback, transfer approval, holder concentration, and recent transfer volume. It writes a memo with a liquidation value, a haircut, a maximum LTV, a confidence level, and the risk factors behind the numbers. Deterministic code clamps every figure the model proposes.
3. The underwriter stakes tUSDC on the memo and publishes the attestation to a Soroban registry. Any lending contract can read it. Our demo pool does, and it refuses loans when the memo is stale, disputed, or slashed.
4. Anyone can challenge an attestation with a bond and evidence. A resolver settles the dispute. The losing side is slashed and the money splits between the winner and the treasury. The underwriter's accuracy record stays public.

### Key features

- A live memo page for each asset, with an ACTIVE, DISPUTED, SLASHED, or STALE stamp, the stake behind the number, and explorer links.
- Borrowing against an attested asset, sized by liquidation value rather than book value.
- A challenge flow with evidence and a bond, plus a visible record of how the stake was split after a slash.
- A public proof page where anyone can recompute the payload hash in their browser and compare it with the on-chain value.
- A registry page with reputation per underwriter: attestations, disputes, losses, and stake locked.

### Why it matters

Billions of dollars in tokenized funds sit idle on Stellar because lenders cannot price the exit. DTCC tokenized securities arrive on Stellar in 2027 under strict transfer rules, which widens the same gap. Haircut supplies the missing recovery number as a shared, checkable layer, so pools built by other teams can accept these assets without trusting the issuer's own valuation. The first buyer is an on-chain lender that already trusts chain data. Every shared proof page exposes the product to a new verifier.

### Tech stack

Two Soroban contracts in Rust (attestation registry and demo lending pool), a Next.js and TypeScript app, Postgres, and an LLM reached through an OpenAI-compatible API (NEAR AI). The app reads Stellar testnet through RPC and Horizon. The codebase carries 35 TypeScript tests and 30 contract tests, with CI green on the latest commit.

### Hackathon requirements and proof

- Live app: https://haircut-stellar.vercel.app
- Repository: https://github.com/PhiBao/haircut-stellar
- Registry contract: `CDAHNMGVPWDK6I3HQ6KNQDQEGNVJEWHAKZ62CQ2NLYJVKW3G2UKVDGYG`
- Demo pool: `CCPHEQ3SUGKDVEJHZ4MWROHSMIZD7F4QBNB5FAMYDKWJ2YB7TCI3EOHC`
- Attestation: https://stellar.expert/explorer/testnet/tx/53f8c1fe37e52f6ad9dc8963f0f08307254cd188996ad7e02e818b9c234f5c03
- Borrow: https://stellar.expert/explorer/testnet/tx/fbf2972a1e3e0a61e2eac7923a5a2a7309c4ac7d2b2e84541f929a0e6da23c5d
- Challenge and slash: https://stellar.expert/explorer/testnet/tx/cd7cde00ed628497ab692447e19438e8928a0f7af3f85611c076f25fcb45fea8
- Demo video: `docs/demo.mp4` in the repository (2 minutes 18 seconds, narrated walkthrough of the judge path)

Everything was built during the event window. The two seeded memos are labelled fixtures. The attestations, deposits, borrows, challenges, and slash are real testnet transactions. The resolver is a 2-of-2 multisig, with both keys currently held by this deployment and one also copied to founder custody. The stake token is tUSDC, a self-issued test dollar, labelled as such throughout the app. Contracts are unaudited and run on testnet only.
