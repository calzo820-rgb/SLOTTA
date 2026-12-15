import { getSupabasePublicServer } from '@/lib/supabasePublicServer'
import { getCurrentMarketplaceCoordinates } from '@/lib/marketplaceLocation'
import { isMarketplaceDemoMode } from '@/lib/marketplaceAccess'
import { MARKETPLACE_CATEGORIES, type MarketplaceCategory } from '@/lib/marketplaceTypes'

export { MARKETPLACE_CATEGORIES, type MarketplaceCategory } from '@/lib/marketplaceTypes'

const CATEGORY_LABELS: Record<MarketplaceCategory, string> = {
  hairdresser: 'Parrucchiere',
  barber: 'Barber shop',
  beauty: 'Centro estetico',
}

export type MarketplaceSearchInput = {
  q?: string
  city?: string
  category?: string
}

export type MarketplaceResult = {
  id: string
  name: string
  slug: string
  logoUrl: string | null
  category: MarketplaceCategory
  categoryLabel: string
  city: string
  provinceCode: string | null
  address: string | null
  postalCode: string | null
  description: string | null
  latitude: number | null
  longitude: number | null
  bookingUrl: string
  demoOnly?: boolean
}

export type MarketplaceSearchResult = {
  items: MarketplaceResult[]
  hasMore: boolean
  error: boolean
  needsLocationOrName: boolean
}

const MAX_RESULTS = 24
const MAX_INPUT_LENGTH = 80

function cleanInput(value: string | undefined): string {
  return (value || '')
    .replace(/[\\%_]/g, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, MAX_INPUT_LENGTH)
}

function toCategory(value: string | undefined): MarketplaceCategory | null | 'invalid' {
  if (!value) return null
  return MARKETPLACE_CATEGORIES.includes(value as MarketplaceCategory)
    ? (value as MarketplaceCategory)
    : 'invalid'
}

function getTenant(row: Record<string, unknown>): Record<string, unknown> | null {
  const related = row.tenant
  if (Array.isArray(related)) {
    return (related[0] as Record<string, unknown> | undefined) ?? null
  }
  if (related && typeof related === 'object') return related as Record<string, unknown>
  // The public RPC returns an intentionally narrow, flat row rather than a
  // PostgREST join, so it can expose only the fields needed by the directory.
  return typeof row.tenant_id === 'string' ? row : null
}

export async function searchMarketplace(
  input: MarketplaceSearchInput,
): Promise<MarketplaceSearchResult> {
  const q = cleanInput(input.q)
  const city = cleanInput(input.city)
  const category = toCategory(input.category)
  const demoMode = isMarketplaceDemoMode()

  if (category === 'invalid') {
    return { items: [], hasMore: false, error: false, needsLocationOrName: false }
  }

  if (demoMode) return searchDemoMarketplace({ q, city, category })

  // Avoid exposing a directory-wide dump. Each query must target a salon name
  // or a municipality; category refines that search.
  if (!q && !city) {
    return { items: [], hasMore: false, error: false, needsLocationOrName: true }
  }

  try {
    const { data, error } = await getSupabasePublicServer().rpc('search_slotta_marketplace', {
      p_name: q || null,
      p_city: city || null,
      p_category: category || null,
    })
    if (error) {
      console.error('marketplace search failed', { code: error.code })
      return { items: [], hasMore: false, error: true, needsLocationOrName: false }
    }

    const rows = (data || []) as unknown as Array<Record<string, unknown>>
    const hasMore = rows.length > MAX_RESULTS
    const items = rows
      .slice(0, MAX_RESULTS)
      .flatMap(row => {
        const tenant = getTenant(row)
        const rowCategory = row.category
        if (!tenant || typeof rowCategory !== 'string') return []

        const tenantId = tenant.tenant_id ?? tenant.id
        const name = tenant.name
        const slug = tenant.slug
        const tenantCity = tenant.city
        if (
          typeof tenantId !== 'string' ||
          typeof name !== 'string' ||
          typeof slug !== 'string' ||
          typeof tenantCity !== 'string' ||
          !MARKETPLACE_CATEGORIES.includes(rowCategory as MarketplaceCategory)
        ) {
          return []
        }

        return [{
          id: tenantId,
          name,
          slug,
          logoUrl: typeof tenant.logo_url === 'string' ? tenant.logo_url : null,
          category: rowCategory as MarketplaceCategory,
          categoryLabel: CATEGORY_LABELS[rowCategory as MarketplaceCategory],
          city: tenantCity,
          provinceCode:
            typeof tenant.province_code === 'string' ? tenant.province_code : null,
          address: typeof tenant.address === 'string' ? tenant.address : null,
          postalCode:
            typeof tenant.postal_code === 'string' ? tenant.postal_code : null,
          description:
            typeof row.description === 'string' ? row.description : null,
          ...getCurrentMarketplaceCoordinates(row, tenant),
          bookingUrl: `/t/${encodeURIComponent(slug)}`,
        }]
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'it'))

    return { items, hasMore, error: false, needsLocationOrName: false }
  } catch {
    return { items: [], hasMore: false, error: true, needsLocationOrName: false }
  }
}

const DEMO_ITEMS: MarketplaceResult[] = [
  {
    id: 'demo-atelier-aurora',
    name: 'Atelier Aurora · Demo',
    slug: 'slotta-marketplace-demo-atelier-aurora',
    logoUrl: null,
    category: 'hairdresser',
    categoryLabel: CATEGORY_LABELS.hairdresser,
    city: 'Limbiate',
    provinceCode: 'MB',
    address: 'Via Roma 10',
    postalCode: '20812',
    description: 'Scheda fittizia per provare ricerca, lista e mappa.',
    latitude: 45.6001,
    longitude: 9.1225,
    bookingUrl: '#demo-booking-disabled',
    demoOnly: true,
  },
  {
    id: 'demo-barba-e-baffi',
    name: 'Barba & Baffi · Demo',
    slug: 'slotta-marketplace-demo-barba-e-baffi',
    logoUrl: null,
    category: 'barber',
    categoryLabel: CATEGORY_LABELS.barber,
    city: 'Cesano Maderno',
    provinceCode: 'MB',
    address: 'Via Dante 4',
    postalCode: '20811',
    description: 'Attività inventata; la prenotazione non è attiva.',
    latitude: 45.6292,
    longitude: 9.1438,
    bookingUrl: '#demo-booking-disabled',
    demoOnly: true,
  },
  {
    id: 'demo-studio-benessere',
    name: 'Studio Benessere · Demo',
    slug: 'slotta-marketplace-demo-studio-benessere',
    logoUrl: null,
    category: 'beauty',
    categoryLabel: CATEGORY_LABELS.beauty,
    city: 'Desio',
    provinceCode: 'MB',
    address: 'Via Garibaldi 18',
    postalCode: '20832',
    description: 'Scheda fittizia con posizione dimostrativa sulla mappa.',
    latitude: 45.6183,
    longitude: 9.2087,
    bookingUrl: '#demo-booking-disabled',
    demoOnly: true,
  },
]

function searchDemoMarketplace({
  q,
  city,
  category,
}: {
  q: string
  city: string
  category: MarketplaceCategory | null
}): MarketplaceSearchResult {
  const normalizedQuery = q.toLocaleLowerCase('it-IT')
  const normalizedCity = city.toLocaleLowerCase('it-IT')
  const items = DEMO_ITEMS
    .filter(item => !category || item.category === category)
    .filter(item => !normalizedQuery || item.name.toLocaleLowerCase('it-IT').includes(normalizedQuery))
    .filter(item => !normalizedCity || item.city.toLocaleLowerCase('it-IT').startsWith(normalizedCity))
    .sort((a, b) => a.name.localeCompare(b.name, 'it'))
  return { items, hasMore: false, error: false, needsLocationOrName: false }
}


