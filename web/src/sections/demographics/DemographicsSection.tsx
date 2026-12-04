import { AnalysisPlaceholder } from '../../shared/components/AnalysisPlaceholder'
import DemographicsPage from './DemographicsPage'

export const DEMOGRAPHICS_TITLE = 'Victim Demographics'

// The map stores a two-digit state/territory FIPS code.
// The demographic CSVs use USPS abbreviations (and US for pooled rates).
const FIPS_TO_ABBR: Record<string, string> = {
  '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA',
  '08': 'CO', '09': 'CT', '10': 'DE', '11': 'DC', '12': 'FL',
  '13': 'GA', '15': 'HI', '16': 'ID', '17': 'IL', '18': 'IN',
  '19': 'IA', '20': 'KS', '21': 'KY', '22': 'LA', '23': 'ME',
  '24': 'MD', '25': 'MA', '26': 'MI', '27': 'MN', '28': 'MS',
  '29': 'MO', '30': 'MT', '31': 'NE', '32': 'NV', '33': 'NH',
  '34': 'NJ', '35': 'NM', '36': 'NY', '37': 'NC', '38': 'ND',
  '39': 'OH', '40': 'OK', '41': 'OR', '42': 'PA', '44': 'RI',
  '45': 'SC', '46': 'SD', '47': 'TN', '48': 'TX', '49': 'UT',
  '50': 'VT', '51': 'VA', '53': 'WA', '54': 'WV', '55': 'WI',
  '56': 'WY', '60': 'AS', '66': 'GU', '69': 'MP', '72': 'PR',
  '78': 'VI'
}

export function DemographicsSection({
  state = null,
  embedded = false,
  onStateChange
}: {
  state?: string | null
  embedded?: boolean
  onStateChange?: (stateFips?: string) => void
}) {
  if (!embedded) return <AnalysisPlaceholder title={DEMOGRAPHICS_TITLE} state={state} />

  const area = state ? (FIPS_TO_ABBR[state] ?? state) : 'US'
  const abbrToFips = Object.fromEntries(Object.entries(FIPS_TO_ABBR).map(([fips, abbr]) => [abbr, fips]))
  return <section className="demographics-section" aria-labelledby="demographics-title">
    <h2 id="demographics-title">{DEMOGRAPHICS_TITLE}</h2>
    <DemographicsPage selectedState={area} onSelectedStateChange={abbr => onStateChange?.(abbr === 'US' ? undefined : abbrToFips[abbr])} />
  </section>
}
