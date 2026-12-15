export const MARKETPLACE_CATEGORIES = ['hairdresser', 'barber', 'beauty'] as const
export type MarketplaceCategory = (typeof MARKETPLACE_CATEGORIES)[number]
