import { MARKETPLACE_CATEGORIES, type MarketplaceCategory } from './marketplaceTypes.ts'

export type MarketplacePreferenceInput = {
  opt_in: boolean
  category: MarketplaceCategory | null
  description: string | null
}

export function getMarketplaceTenantEligibility(tenant: {
  name?: string | null; slug?: string | null; city?: string | null
  municipality_code?: string | null; is_active?: boolean | null; tenant_mode?: string | null
} | null) {
  if (!tenant || tenant.is_active !== true || tenant.tenant_mode !== 'service') {
    return { canOptIn: false, reason: 'L’attività deve essere attiva per aderire al Marketplace.' }
  }
  if (!tenant.name?.trim() || !tenant.slug?.trim() || !tenant.city?.trim() || !tenant.municipality_code) {
    return { canOptIn: false, reason: 'Completa nome attività e Comune nella sezione Profilo prima di aderire.' }
  }
  return { canOptIn: true, reason: null }
}

export function validateMarketplacePreference(body: Record<string, unknown>):
  | { ok: true; value: MarketplacePreferenceInput }
  | { ok: false; error: string } {
  if (typeof body.opt_in !== 'boolean') return { ok: false, error: 'Impostazioni non valide.' }
  const category = body.category
  if (category !== null && category !== undefined &&
      (typeof category !== 'string' || !MARKETPLACE_CATEGORIES.includes(category as MarketplaceCategory))) {
    return { ok: false, error: 'Categoria non valida.' }
  }
  const description = body.description == null
    ? null
    : typeof body.description === 'string' ? body.description.trim() : undefined
  if (description === undefined || (description !== null && description.length > 500)) {
    return { ok: false, error: 'La descrizione deve essere entro 500 caratteri.' }
  }
  const normalizedCategory = (category ?? null) as MarketplaceCategory | null
  if (body.opt_in && !normalizedCategory) return { ok: false, error: 'Scegli la categoria della tua attività.' }
  return { ok: true, value: { opt_in: body.opt_in, category: normalizedCategory, description: description || null } }
}
