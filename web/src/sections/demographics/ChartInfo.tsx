type ChartInfoProps = { title: string; text: string }

export default function ChartInfo({ title, text }: ChartInfoProps) {
  return <details className="dc-chart-info">
    <summary aria-label={`About ${title}`} title={`About ${title}`}>i</summary>
    <div className="dc-chart-info-popover" role="note">{text}</div>
  </details>
}
