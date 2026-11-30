import { AnalysisPlaceholder } from '../../shared/components/AnalysisPlaceholder'

export const DEMOGRAPHICS_TITLE = 'Victim Demographics'

export function DemographicsSection({ state = null, embedded = false }: { state?: string | null; embedded?: boolean }) {
  if (embedded) return <section className="demographics-section" aria-labelledby="demographics-title">
    <h2 id="demographics-title">{DEMOGRAPHICS_TITLE}</h2>
  </section>
  return <AnalysisPlaceholder title={DEMOGRAPHICS_TITLE} state={state} />
}
