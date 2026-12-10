create table if not exists public.email_suppressions (
  email text primary key,
  suppressed_at timestamptz not null default now(),
  source text not null default 'inbound_reply'
);

alter table public.email_suppressions enable row level security;

revoke all on table public.email_suppressions from anon, authenticated;
grant select, insert, update on table public.email_suppressions to service_role;

alter table public.opportunities add column if not exists contact_phone text;
