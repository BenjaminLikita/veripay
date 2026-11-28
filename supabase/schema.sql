-- VeriPay Escrow Schema for Supabase (PostgreSQL)
-- Run this in the Supabase SQL Editor before starting the app.

create extension if not exists pgcrypto;

create table if not exists contracts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  acceptance_criteria jsonb not null,
  amount_usdc numeric not null check (amount_usdc > 0),
  currency text not null default 'SOL' check (currency in ('USDC', 'SOL')),
  deliverable_type text not null default 'GITHUB_REPO' check (deliverable_type in ('GITHUB_REPO', 'LIVE_WEBSITE')),
  client_wallet text not null,
  freelancer_wallet text not null,
  escrow_public_key text not null,
  status text not null default 'DRAFT' check (status in ('DRAFT', 'FUNDED', 'VERIFYING', 'APPROVED', 'REJECTED')),
  funding_tx_hash text,
  release_tx_hash text,
  submission_url text,
  ai_audit_report jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Prevent the same on-chain funding transaction from funding multiple contracts
create unique index if not exists contracts_funding_tx_hash_unique
  on contracts (funding_tx_hash)
  where funding_tx_hash is not null;

create index if not exists contracts_created_at_idx
  on contracts (created_at desc);

create index if not exists contracts_status_idx
  on contracts (status);

create index if not exists contracts_client_wallet_idx
  on contracts (client_wallet);

create index if not exists contracts_freelancer_wallet_idx
  on contracts (freelancer_wallet);

create or replace function set_contracts_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists contracts_updated_at_trigger on contracts;
create trigger contracts_updated_at_trigger
  before update on contracts
  for each row
  execute function set_contracts_updated_at();

-- Hackathon default: RLS is left disabled so anon or service-role clients work out of the box.
-- For production deployments using SUPABASE_SERVICE_ROLE_KEY exclusively on the server:
-- alter table contracts enable row level security;
-- create policy "Public read access" on contracts for select using (true);
