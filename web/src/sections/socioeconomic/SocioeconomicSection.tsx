import { AnalysisPlaceholder } from '../../shared/components/AnalysisPlaceholder'

export const SOCIOECONOMIC_TITLE = 'Socioeconomic Trends'

export function SocioeconomicSection({ state = null }: { state?: string | null }) {
  return <AnalysisPlaceholder title={SOCIOECONOMIC_TITLE} state={state} />
}
