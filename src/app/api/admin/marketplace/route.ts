import { NextResponse } from 'next/server'
import { getMyMembership, supabaseServer } from '@/lib/authz'
import { readJsonBody } from '@/lib/apiGuard'
import { isMarketplaceManagerSettingsEnabled } from '@/lib/marketplaceAccess'
import { getMarketplaceTenantEligibility, validateMarketplacePreference } from '@/lib/marketplaceManagerSettings'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

async function ownerContext() {
  const membership = await getMyMembership()
  if (!membership) return { response: NextResponse.json({ error: 'Accesso richiesto.' }, { status: 401 }) }
  if (membership.role !== 'owner') return { response: NextResponse.json({ error: 'Impostazione riservata al titolare.' }, { status: 403 }) }
  return { tenantId: membership.tenant_id, supabase: await supabaseServer() }
}

async function loadTenant(context: { tenantId: string; supabase: Awaited<ReturnType<typeof supabaseServer>> }) {
  const { data, error } = await context.supabase.from('tenants')
    .select('id, name, slug, city, municipality_code, is_active, tenant_mode')
    .eq('id', context.tenantId).maybeSingle()
  if (error) throw error
  return data
}

export async function GET() {
  if (!isMarketplaceManagerSettingsEnabled()) return NextResponse.json({ error: 'Non trovato.' }, { status: 404 })
  const context = await ownerContext()
  if ('response' in context) return context.response
  try {
    const [tenant, result] = await Promise.all([
      loadTenant(context),
      context.supabase.from('tenant_marketplace').select('opt_in, category, description')
        .eq('tenant_id', context.tenantId).maybeSingle(),
    ])
    if (result.error) throw result.error
    return NextResponse.json({
      preference: result.data ?? { opt_in: false, category: null, description: null },
      ...getMarketplaceTenantEligibility(tenant),
    }, { headers: { 'Cache-Control': 'private, no-store, max-age=0' } })
  } catch (error) {
    console.error('marketplace settings load failed', { code: (error as { code?: string })?.code })
    return NextResponse.json({ error: 'Impossibile caricare le impostazioni Marketplace.' }, { status: 503 })
  }
}

export async function PUT(request: Request) {
  if (!isMarketplaceManagerSettingsEnabled()) return NextResponse.json({ error: 'Non trovato.' }, { status: 404 })
  if (request.headers.get('origin') !== new URL(request.url).origin) return NextResponse.json({ error: 'Richiesta non valida.' }, { status: 403 })
  const context = await ownerContext()
  if ('response' in context) return context.response
  const body = await readJsonBody(request, 4_096)
  if (!body) return NextResponse.json({ error: 'Impostazioni non valide.' }, { status: 400 })
  const validated = validateMarketplacePreference(body)
  if (!validated.ok) return NextResponse.json({ error: validated.error }, { status: 400 })
  try {
    if (validated.value.opt_in) {
      const allowed = getMarketplaceTenantEligibility(await loadTenant(context))
      if (!allowed.canOptIn) return NextResponse.json({ error: allowed.reason }, { status: 422 })
    }
    const { data, error } = await context.supabase.from('tenant_marketplace')
      .upsert({ tenant_id: context.tenantId, ...validated.value }, { onConflict: 'tenant_id' })
      .select('opt_in, category, description').single()
    if (error) throw error
    return NextResponse.json({ preference: data }, { headers: { 'Cache-Control': 'private, no-store, max-age=0' } })
  } catch (error) {
    console.error('marketplace settings save failed', { code: (error as { code?: string })?.code })
    return NextResponse.json({ error: 'Impossibile salvare le impostazioni Marketplace.' }, { status: 503 })
  }
}
