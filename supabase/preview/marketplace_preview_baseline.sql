-- Minimal synthetic schema for the isolated Marketplace Preview project only.
-- This file is NOT a production migration and must never be run on PrenotaOra.
create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique,
  logo_url text,
  staff_login_code text,
  contact_email text,
  phone text,
  whatsapp_phone text,
  address text,
  instagram_url text,
  website_url text,
  is_active boolean not null default true,
  tenant_mode text not null default 'service',
  setup_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tenant_users (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null,
  role text not null check (role in ('owner', 'staff')),
  allowed_pages text[],
  username text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tenant_id, user_id)
);

alter table public.tenants enable row level security;
alter table public.tenant_users enable row level security;
revoke all on public.tenants, public.tenant_users from anon, authenticated;
grant select on public.tenants to authenticated;
grant update (name, slug, logo_url, contact_email, phone, whatsapp_phone,
              address, instagram_url, website_url)
on public.tenants to authenticated;
grant select on public.tenant_users to authenticated;

drop policy if exists preview_owner_reads_own_membership on public.tenant_users;
create policy preview_owner_reads_own_membership on public.tenant_users
for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists preview_owner_reads_own_tenant on public.tenants;
create policy preview_owner_reads_own_tenant on public.tenants
for select to authenticated using (exists (
  select 1 from public.tenant_users tu
  where tu.tenant_id = tenants.id and tu.user_id = (select auth.uid())
    and tu.role = 'owner' and tu.is_active = true
));

drop policy if exists preview_owner_updates_own_tenant on public.tenants;
create policy preview_owner_updates_own_tenant on public.tenants
for update to authenticated using (exists (
  select 1 from public.tenant_users tu
  where tu.tenant_id = tenants.id and tu.user_id = (select auth.uid())
    and tu.role = 'owner' and tu.is_active = true
)) with check (exists (
  select 1 from public.tenant_users tu
  where tu.tenant_id = tenants.id and tu.user_id = (select auth.uid())
    and tu.role = 'owner' and tu.is_active = true
));
