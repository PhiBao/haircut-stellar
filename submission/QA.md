# Judge Q&A — Haircut

Prepared from AGENTS.md §23, updated to what was actually built.

### What is it, in one sentence, and who is it for, specifically?

Haircut is a risk oracle that tells a lender what a tokenized asset would realise if it had to be sold, stakes money on the number, and lets anyone challenge it. It is for issuers of tokenized funds and private credit who want their assets to be lendable, and for the lending pools that need a recovery value instead of a book value.

### What did you build during the hackathon, and what did you reuse?

Built: both Soroban contracts (registry and demo pool), the underwriting engine, the typed chain clients, the app, the deploy and seed scripts, the mechanism design, the tests and the documentation. Reused: Stellar SDK, Soroban SDK, Next.js, React, Tailwind, Postgres, `unpdf`, `zod`, Vitest. No prior project code, designs or interface definitions were used.

### How does it use each sponsor, and why is that integration necessary?

This event has no sponsor tracks or partner prizes. The only ecosystem dependency is Stellar: Soroban contracts, SAC transfers, testnet RPC and Horizon. The integration is necessary because the product is an on-chain risk primitive that lending contracts consume.

### What breaks first at scale, or what is the biggest known weakness?

The resolver. Resolution now requires two distinct keys (a 2-of-2 multisig), so no single key can uphold or slash. Both keys are currently held by this deployment (with a founder-custody copy of the co-resolver key outside the server), which is key separation rather than full institutional independence; that is disclosed in the README trust model. The path is a bonded resolver panel with delayed resolution and appeal. The second weakness is the underwriter's capital: stake limits how much risk can be written until third-party underwriters join.

### Why you?

We built the full loop — document intelligence, mechanism design, Soroban contracts, a designed memo a lender can read — and every claim is checkable on-chain. The gap is documented by the ecosystem's own oracle provider; the product is the missing layer rather than another pool.

### What happens after the hackathon?

Onboard one issuer and one lending pool, publish a public accuracy record, then decentralise the resolver and open underwriting to bonded third parties. The next product step is permissioned liquidation auctions, the other half of the RWA collateral problem.

### Can't an AI just make up a number?

It can, which is why the number is bounded and accountable. Deterministic clamps bound the haircut and the LTV, on-chain facts constrain the inputs, the underwriter stakes tUSDC (a self-issued test dollar), anyone can challenge with a bond, and a wrong judgment is slashed. The product sells accountable judgment, not truth.

### Who accepts it?

The first buyer is an on-chain lender that already trusts chain data, not a landlord. The attestation is recomputable from public payments and documents hashes, and the registry is composable across pools. The demo pool proves a contract can consume it.

### What is mocked?

The two seeded memos are labelled fixtures so judges can see the flow without spending LLM tokens. The on-chain attestations, deposits, borrows, challenges, resolution and slash are real testnet transactions. The live underwriting path is real. The challenge and borrow demos sign with seeded accounts; the contracts accept any account.

### Is this gambling or a prediction market?

No. There is no bet against another person and no house edge on the stake. The underwriter is paid for accurate risk work and loses its own money when wrong; a challenger posts a bond to dispute a number, and the bond is returned if the challenge succeeds.
