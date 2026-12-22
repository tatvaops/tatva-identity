-- TatvaOps WhatsApp identity and encrypted token store.
--
-- Local accounts stay keyed by the Supabase user id. After a fresh OTP verify,
-- the TatvaOps PM user id and the API host that issued it are recorded so Dev
-- and Prod ids never mix, and a phone already bound to a different PM id is
-- refused. Tokens are stored encrypted; anon and authenticated cannot read
-- either table.

create table if not exists public.tatva_pm_identities (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  pm_issuer text not null,
  pm_user_id text not null,
  phone_e164 text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tatva_pm_identities_issuer_user unique (pm_issuer, pm_user_id),
  constraint tatva_pm_identities_phone unique (phone_e164)
);

create table if not exists public.tatva_ops_token_store (
  pm_issuer text not null,
  pm_user_id text not null,
  ciphertext text not null,
  updated_at timestamptz not null default now(),
  primary key (pm_issuer, pm_user_id)
);

alter table public.tatva_pm_identities enable row level security;
alter table public.tatva_ops_token_store enable row level security;

revoke all on public.tatva_pm_identities from public, anon, authenticated;
revoke all on public.tatva_ops_token_store from public, anon, authenticated;
grant all on public.tatva_pm_identities to service_role;
grant all on public.tatva_ops_token_store to service_role;
