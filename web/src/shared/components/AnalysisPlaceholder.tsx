export function AnalysisPlaceholder({ title, state }: { title: string; state: string | null }) {
  return <>
    <h1>{title}</h1>
    <a href={state ? `?${new URLSearchParams({ state })}` : './'}>Return to the map</a>
  </>
}
