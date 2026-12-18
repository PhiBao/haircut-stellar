# Security review — Haircut

Date: 2026-12-15. Scope: `contracts/registry`, `contracts/demo_pool`, the Next.js route handlers, document handling, and the signing paths.

## Summary

| Area | Result |
|---|---|
| Dependency audit (`pnpm audit --prod`) | **No known vulnerabilities** after fixes |
| Contract authorization | Pass — every privileged path requires auth |
| Contract accounting | Pass — checked math, CEI ordering, double-resolve and replay blocked by tests |
| Fail-closed reads | Pass — pool refuses missing, stale, disputed, slashed and withdrawn attestations |
| API auth | Pass — admin routes require a constant-time token compare |
| Upload handling | Pass — 10MB cap, PDF magic check, text extraction, encrypted at rest |
| Prompt injection | Pass — documents treated as data, output schema-validated and clamped |
| Secrets | Pass — server-only env, no secrets in client bundles or the repo |
| Residual risks | Resolver key custody (2-of-2, both keys in this deployment), demo-signed fallback flows, LLM judgment, testnet only |

## Findings

### F1 — Transitive advisories from an unused wallet library (fixed)
`@creit.tech/stellar-wallets-kit` pulled in `elliptic` and `near-api-js` with high advisories. The library was not used (the demo signs server-side for the seeded accounts). **Removed the dependency.** Audit dropped from 10 advisories to 5.

### F2 — Zod memory-exhaustion advisory (fixed)
`zod@3.25.76` is affected by an oversized-collection advisory with no v3 patch. **Upgraded to `zod@4.6.7`.** All tests and the production build pass. Audit is now clean.

### F3 — PostCSS advisories via Next's bundled copy (accepted)
Next 15.5.29 bundles `postcss@8.4.31`, which has source-map and stringify advisories. The vulnerable paths require attacker-controlled CSS or source maps; Haircut's CSS is authored at build time and no user input reaches PostCSS. `pnpm audit --prod` reports no known vulnerabilities; the advisory is a build-tool concern, not a runtime one. Accepted, with a note to upgrade Next when it bundles a patched PostCSS.

### F4 — Treasury could not receive slashed stake (fixed)
The first live resolution failed because the treasury account had no tUSDC trustline. Added trustline provisioning (`web/scripts/ensure-trustlines.ts`) and documented it in the deploy runbook.

### F5 — Publish capability (fixed)
The attestation endpoint spends the underwriter's stake. A run now carries a random capability token; publishing requires it. The admin API can bypass it with the admin token. Without this, any visitor could publish any draft and spend the stake.

### F6 — Rate limits (fixed)
Asset creation 10/hour/IP, underwriting 5/hour/IP, pool actions 30/hour/IP, disputes 5/hour/IP. Serverless instances do not share the in-memory buckets, so this is a demo-grade control, not a distributed limiter. Documented.

## Contract review

- **Authorization:** `init` requires admin auth; `attest` requires underwriter auth; `dispute` requires disputer auth; `resolve` requires resolver auth; `withdraw` requires underwriter auth; admin setters require admin auth. The pool requires user auth on every position change and admin auth on `fund`/`init`.
- **Accounting:** stakes and bonds are pulled into the contract before state changes; slashes split 50/50; a successful challenge returns the bond plus half the stake; a rejected challenge splits the bond. All arithmetic is checked; release builds enable overflow checks.
- **Replay / double actions:** `resolve` only accepts a `Disputed` attestation; a resolved dispute cannot be resolved again; `withdraw` only works once, after expiry, and sets `Withdrawn`; `dispute` is one per attestation.
- **Fail closed:** `get_lending_params` errors on missing, stale (expiry or max freshness), disputed, slashed and withdrawn attestations. The pool maps any registry error to `NoAttestation`.
- **TTL:** instance and persistent entries are extended on every write.
- **Known limitation:** the resolver is a 2-of-2 multisig account (master weight 1 + co-resolver weight 1, threshold 2), so neither key alone can uphold or slash. Both keys are currently held by this deployment (the co-resolver key is also copied to founder custody outside the server, mode 0600). Removing `CO_RESOLVER_SECRET` from the server env makes the operator's signature mandatory for every resolution — the operator co-signs with the Stellar CLI. That is the independence path; beyond it lies a bonded panel with delayed resolution. Disclosed in the README trust model.

## API review

- **Admin auth:** `x-admin-token` compared with `timingSafeEqual`; missing token fails closed.
- **Uploads:** multipart only; 5 files; 10MB each; `%PDF-` magic check; text extraction with a 40k cap; encrypted with AES-256-GCM (random IV, auth tag) before storage; documents are never served by any route.
- **Prompt injection:** the system prompt instructs the model to treat document text as data; output is schema-validated; deterministic clamps bound haircut, liquidation value and LTV regardless of model output.
- **SQL:** parameterised queries only; no string interpolation.
- **XSS:** React escapes all rendered content; no `dangerouslySetInnerHTML`.
- **SSRF:** no user-supplied URL is fetched. Asset facts come from the configured Horizon endpoint using the submitted asset code/issuer as query parameters.
- **IDOR:** assets and reports are public by design; publishing requires the run capability; resolution requires admin.
- **Secrets:** the LLM key, underwriter/resolver/demo secrets and the admin token are read from server env only. `NEXT_PUBLIC_*` is limited to the app URL.

## Residual risks

1. **Resolver key custody** — disclosed; MVP only.
2. **Demo-signed flows (fallback)** — the challenge and borrow demos can sign with seeded accounts so a judge can complete them without a wallet. A Freighter wallet path (build unsigned, sign in wallet, validated submit) is implemented and primary when a wallet is connected. The README states this.
3. **LLM judgment** — economically secured, not proven correct. The product sells accountable judgment, not truth.
4. **Testnet only** — no audit, no legal wrapper, no real funds.
5. **Document confidentiality** — encrypted at rest with a server-held key; a server compromise exposes documents. No client-side encryption in MVP.
