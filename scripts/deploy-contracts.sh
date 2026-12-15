#!/usr/bin/env bash
# Deploys the registry and demo pool to Stellar testnet and wires them.
# Secrets are read from web/.env.local and never printed.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -f web/.env.local ]; then
  echo "missing web/.env.local — run: cd web && pnpm exec tsx scripts/provision.ts" >&2
  exit 1
fi
set -a
# shellcheck disable=SC1091
. web/.env.local
set +a

: "${ADMIN_SECRET:?}" "${ADMIN_PUBLIC:?}" "${RESOLVER_PUBLIC:?}" "${TREASURY_PUBLIC:?}"
: "${USDC_SAC_ID:?}" "${COLLATERAL_SAC_ID:?}"

echo "building contracts"
(cd contracts && stellar contract build >/dev/null)

deploy() {
  local wasm="$1"
  stellar contract deploy \
    --wasm "$wasm" \
    --source-account "$ADMIN_SECRET" \
    --network testnet \
    --fee 2000000 2>/dev/null | grep -oE 'C[A-Z0-9]{55}' | tail -1
}

if [ -n "${REGISTRY_CONTRACT_ID:-}" ]; then
  REGISTRY_ID="$REGISTRY_CONTRACT_ID"
  echo "registry (existing) $REGISTRY_ID"
else
  echo "deploying registry"
  REGISTRY_ID=$(deploy contracts/target/wasm32v1-none/release/registry.wasm)
  [ -n "$REGISTRY_ID" ] || { echo "registry deploy failed" >&2; exit 1; }
  echo "registry $REGISTRY_ID"
fi

echo "initialising registry (idempotent: skipped if already initialised)"
stellar contract invoke \
  --id "$REGISTRY_ID" \
  --source-account "$ADMIN_SECRET" \
  --network testnet \
  --fee 2000000 \
  -- init \
  --admin "$ADMIN_PUBLIC" \
  --resolver "$RESOLVER_PUBLIC" \
  --treasury "$TREASURY_PUBLIC" \
  --stake_token "$USDC_SAC_ID" \
  --min_stake 500000000 \
  --challenge_window 86400 \
  --max_freshness 2592000 >/dev/null 2>&1 || echo "registry already initialised"

if [ -n "${POOL_CONTRACT_ID:-}" ]; then
  POOL_ID="$POOL_CONTRACT_ID"
  echo "pool (existing) $POOL_ID"
else
  echo "deploying demo pool"
  POOL_ID=$(deploy contracts/target/wasm32v1-none/release/demo_pool.wasm || true)
fi
if [ -n "${POOL_ID:-}" ]; then
  echo "pool $POOL_ID"
  stellar contract invoke \
    --id "$POOL_ID" \
    --source-account "$ADMIN_SECRET" \
    --network testnet \
    --fee 2000000 \
    -- init \
    --admin "$ADMIN_PUBLIC" \
    --usdc "$USDC_SAC_ID" \
    --registry "$REGISTRY_ID" >/dev/null 2>&1 || echo "pool already initialised"
fi

python3 - "$REGISTRY_ID" "${POOL_ID:-}" <<'PY'
import sys, re, pathlib
registry, pool = sys.argv[1], sys.argv[2]
env_path = pathlib.Path("web/.env.local")
lines = [l for l in env_path.read_text().splitlines() if l and not l.startswith(("REGISTRY_CONTRACT_ID=", "POOL_CONTRACT_ID="))]
lines += [f"REGISTRY_CONTRACT_ID={registry}"]
if pool:
    lines.append(f"POOL_CONTRACT_ID={pool}")
env_path.write_text("\n".join(sorted(lines)) + "\n")

doc = pathlib.Path("docs/deployments.md")
text = doc.read_text() if doc.exists() else "# Testnet deployments\n"
text = re.sub(r"\| Registry \| .*? \|", f"| Registry | {registry} |", text)
text = re.sub(r"\| Pool \| .*? \|", f"| Pool | {pool or '(none)'} |", text)
text += f"\nRegistry explorer: https://stellar.expert/explorer/testnet/contract/{registry}\n"
if pool:
    text += f"Pool explorer: https://stellar.expert/explorer/testnet/contract/{pool}\n"
doc.write_text(text)
PY

echo "REGISTRY_CONTRACT_ID=$REGISTRY_ID"
[ -n "${POOL_ID:-}" ] && echo "POOL_CONTRACT_ID=$POOL_ID"
