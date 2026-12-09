import { NextResponse } from 'next/server'
import { enforceDistributedRateLimit, readJsonBody } from '@/lib/apiGuard'
import { isUuid } from '@/lib/bookingRequest'
import { loadManagerSetupSnapshot, findFirstBookableDateInNext14Days } from '@/lib/managerOnboardingServer'
import { getSupabaseAdmin } from '@/lib/supabaseAdmin'
import { logApiEvent, observeApiRoute } from '@/lib/apiObservability'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'private, no-store, max-age=0' }

async function handlePost(req: Request) {
  try {
    const limited = await enforceDistributedRateLimit(req, 'first-available-date', 30, 60_000)
    if (limited) return limited

    const body = await readJsonBody(req, 4_096)
    if (!body) return NextResponse.json({ error: 'Richiesta non valida.' }, { status: 400, headers: noStore })

    const tenantId = String(body.tenant_id || '')
    const serviceId = String(body.service_id || '')
    if (!isUuid(tenantId) || !isUuid(serviceId)) {
      return NextResponse.json({ error: 'Parametri non validi.' }, { status: 400, headers: noStore })
    }

    const db = getSupabaseAdmin()
    const [tenantResult, serviceResult] = await Promise.all([
      db.from('tenants').select('id').eq('id', tenantId).eq('is_active', true).maybeSingle(),
      db.from('services').select('id').eq('id', serviceId).eq('tenant_id', tenantId).eq('is_active', true).maybeSingle(),
    ])
    if (tenantResult.error) throw tenantResult.error
    if (serviceResult.error) throw serviceResult.error
    if (!tenantResult.data || !serviceResult.data) {
      return NextResponse.json({ error: 'Attività o servizio non disponibile.' }, { status: 404, headers: noStore })
    }

    const snapshot = await loadManagerSetupSnapshot(tenantId)
    const date = await findFirstBookableDateInNext14Days(tenantId, snapshot, serviceId)
    return NextResponse.json({ date }, { headers: noStore })
  } catch {
    logApiEvent('first_available_date_failed', 'error')
    return NextResponse.json(
      { error: 'Non è stato possibile verificare la disponibilità.' },
      { status: 500, headers: noStore },
    )
  }
}

export const POST = observeApiRoute('/api/public/first-available-date', handlePost)
