create table if not exists assets (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  issuer_name text,
  asset_code text,
  asset_issuer text,
  sac_address text not null,
  created_at timestamptz not null default now()
);

create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references assets(id) on delete cascade,
  filename text not null,
  mime text not null,
  sha256 text not null,
  ciphertext bytea not null,
  iv bytea not null,
  tag bytea not null,
  created_at timestamptz not null default now()
);

create table if not exists underwriting_runs (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references assets(id) on delete cascade,
  status text not null check (status in ('draft', 'attested', 'failed')),
  payload jsonb not null,
  payload_hash text not null,
  model text,
  created_at timestamptz not null default now()
);

create table if not exists attestations (
  id bigint primary key,
  asset_id uuid not null references assets(id),
  run_id uuid references underwriting_runs(id),
  underwriter text not null,
  stake_amount numeric not null,
  tx_hash text not null,
  ledger integer,
  expires_at timestamptz not null,
  status text not null default 'active',
  created_at timestamptz not null default now()
);

create table if not exists disputes (
  id bigint primary key,
  attestation_id bigint not null references attestations(id),
  disputer text not null,
  bond numeric not null,
  evidence_hash text not null,
  evidence_text text not null,
  tx_hash text not null,
  status text not null default 'open',
  resolved_tx text,
  created_at timestamptz not null default now()
);

create index if not exists attestations_asset_idx on attestations (asset_id);
create index if not exists disputes_attestation_idx on disputes (attestation_id);
create index if not exists documents_asset_idx on documents (asset_id);
