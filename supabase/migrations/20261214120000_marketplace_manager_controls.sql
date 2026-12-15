-- Marketplace manager preferences and narrowly scoped public search APIs.

grant select (tenant_id, opt_in, category, description),
      insert (tenant_id, opt_in, category, description),
      update (opt_in, category, description)
on public.tenant_marketplace to authenticated;

drop policy if exists tenant_marketplace_owner_read on public.tenant_marketplace;
create policy tenant_marketplace_owner_read on public.tenant_marketplace
for select to authenticated using (exists (
  select 1 from public.tenant_users tu
  where tu.tenant_id = tenant_marketplace.tenant_id
    and tu.user_id = (select auth.uid()) and tu.role = 'owner' and tu.is_active = true
));

drop policy if exists tenant_marketplace_owner_insert on public.tenant_marketplace;
create policy tenant_marketplace_owner_insert on public.tenant_marketplace
for insert to authenticated with check (not opt_in or exists (
  select 1 from public.tenant_users tu join public.tenants t on t.id = tu.tenant_id
  where tu.tenant_id = tenant_marketplace.tenant_id
    and tu.user_id = (select auth.uid()) and tu.role = 'owner' and tu.is_active = true
    and t.is_active = true and t.tenant_mode = 'service'
));

drop policy if exists tenant_marketplace_owner_update on public.tenant_marketplace;
create policy tenant_marketplace_owner_update on public.tenant_marketplace
for update to authenticated using (exists (
  select 1 from public.tenant_users tu
  where tu.tenant_id = tenant_marketplace.tenant_id
    and tu.user_id = (select auth.uid()) and tu.role = 'owner' and tu.is_active = true
)) with check (not opt_in or exists (
  select 1 from public.tenant_users tu join public.tenants t on t.id = tu.tenant_id
  where tu.tenant_id = tenant_marketplace.tenant_id
    and tu.user_id = (select auth.uid()) and tu.role = 'owner' and tu.is_active = true
    and t.is_active = true and t.tenant_mode = 'service'
));

create or replace function public.search_slotta_marketplace(
  p_name text default null, p_city text default null, p_category text default null
)
returns table (
  tenant_id uuid, name text, slug text, logo_url text, city text, province text,
  province_code text, address text, postal_code text, country_code text,
  category text, description text,
  latitude numeric, longitude numeric, geocode_status text, geocoded_address_hash text
)
language sql stable security definer set search_path = ''
as $$
  select t.id, t.name, t.slug, t.logo_url, t.city, t.province, t.province_code,
         t.address, t.postal_code, t.country_code, tm.category, tm.description, tm.latitude,
         tm.longitude, tm.geocode_status, tm.geocoded_address_hash
  from public.tenant_marketplace tm join public.tenants t on t.id = tm.tenant_id
  where tm.opt_in = true and t.is_active = true and t.tenant_mode = 'service'
    and t.slug is not null and t.city is not null
    and (nullif(btrim(p_name), '') is null or t.name ilike '%' || btrim(p_name) || '%')
    and (nullif(btrim(p_city), '') is null or t.city ilike btrim(p_city) || '%')
    and (p_category is null or tm.category = p_category)
    and (nullif(btrim(p_name), '') is not null or nullif(btrim(p_city), '') is not null)
  order by t.name limit 25;
$$;
revoke all on function public.search_slotta_marketplace(text, text, text) from public;
grant execute on function public.search_slotta_marketplace(text, text, text) to anon, authenticated;

create or replace function public.search_slotta_municipalities(p_query text)
returns table (code_istat text, name text, province_code text, province_name text, region_name text)
language sql stable security definer set search_path = ''
as $$
  select m.code_istat, m.name, m.province_code, m.province_name, m.region_name
  from public.italian_municipalities m
  where length(btrim(coalesce(p_query, ''))) >= 2
    and lower(m.name) like lower(btrim(p_query)) || '%'
  order by m.name limit 12;
$$;
revoke all on function public.search_slotta_municipalities(text) from public;
grant execute on function public.search_slotta_municipalities(text) to anon, authenticated;
