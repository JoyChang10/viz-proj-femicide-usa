export interface StateRates {
  year: number
  rates: Record<string, number | null>
}

export const RATE_UNIT = 'female homicide victims per 100,000 women'
export const MISSING_RATE_COLOR = '#dedfdb'
export const ZERO_RATE_COLOR = '#ffffff'
export const formatRate = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format

export async function loadStateRates(signal: AbortSignal): Promise<StateRates> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/state-rates.json`, { signal })
  if (!response.ok) throw new Error(`Could not load state rates (${response.status}).`)
  return response.json()
}

export function createRateScale(rates: (number | null)[]) {
  const positive = rates.filter((rate): rate is number => rate !== null && rate > 0)
  const min = positive.length ? Math.min(...positive) : 0
  const max = positive.length ? Math.max(...positive) : 0
  const color = (rate: number | null) => {
    if (rate === null) return MISSING_RATE_COLOR
    if (rate === 0) return ZERO_RATE_COLOR
    const t = max === min ? 0.5 : (rate - min) / (max - min)
    return `hsl(187, 72%, ${94 - 69 * t}%)`
  }
  return { min, max, color }
}
