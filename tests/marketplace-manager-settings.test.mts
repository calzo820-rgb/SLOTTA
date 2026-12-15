import assert from 'node:assert/strict'
import test from 'node:test'
import { getMarketplaceTenantEligibility, validateMarketplacePreference } from '../src/lib/marketplaceManagerSettings.ts'

test('only an active service tenant with public identity and an ISTAT municipality can opt in', () => {
  const base = { name: 'Studio', slug: 'studio', city: 'Monza', municipality_code: '108033', is_active: true, tenant_mode: 'service' }
  assert.equal(getMarketplaceTenantEligibility(base).canOptIn, true)
  assert.equal(getMarketplaceTenantEligibility({ ...base, is_active: false }).canOptIn, false)
  assert.equal(getMarketplaceTenantEligibility({ ...base, tenant_mode: 'restaurant' }).canOptIn, false)
  assert.equal(getMarketplaceTenantEligibility({ ...base, municipality_code: null }).canOptIn, false)
  assert.equal(getMarketplaceTenantEligibility({ ...base, slug: null }).canOptIn, false)
})

test('validates marketplace preferences and normalizes optional description', () => {
  assert.deepEqual(validateMarketplacePreference({ opt_in: false }), {
    ok: true, value: { opt_in: false, category: null, description: null },
  })
  assert.deepEqual(validateMarketplacePreference({
    opt_in: true, category: 'barber', description: '  Tagli e barba  ',
  }), { ok: true, value: { opt_in: true, category: 'barber', description: 'Tagli e barba' } })
  assert.equal(validateMarketplacePreference({ opt_in: true, category: null }).ok, false)
  assert.equal(validateMarketplacePreference({ opt_in: true, category: 'unknown' }).ok, false)
  assert.equal(validateMarketplacePreference({ opt_in: false, description: 'x'.repeat(501) }).ok, false)
  assert.equal(validateMarketplacePreference({ opt_in: 'true', category: 'beauty' }).ok, false)
})
