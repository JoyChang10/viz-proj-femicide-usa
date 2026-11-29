import { AnalysisPlaceholder } from '../../shared/components/AnalysisPlaceholder'

export const DEMOGRAPHICS_TITLE = 'Victim Demographics'

export function DemographicsSection({ state = null }: { state?: string | null }) {
  return <AnalysisPlaceholder title={DEMOGRAPHICS_TITLE} state={state} />
}
