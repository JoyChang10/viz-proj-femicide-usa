import { useId, useRef, useState } from 'react'
import { FloatingTooltip } from '../../shared/components/FloatingTooltip'

type ChartInfoProps = { title: string; text: string }

export default function ChartInfo({ title, text }: ChartInfoProps) {
  const id = useId()
  const trigger = useRef<HTMLElement>(null)
  const [open, setOpen] = useState(false)
  return <details className="dc-chart-info" onToggle={event => setOpen(event.currentTarget.open)}
    onKeyDown={event => { if (event.key === 'Escape') event.currentTarget.open = false }}>
    <summary ref={trigger} className="info-icon" aria-label={`About ${title}`} aria-describedby={open ? id : undefined}>i</summary>
    {open && trigger.current && <FloatingTooltip anchor={trigger.current} role="note" id={id}>{text}</FloatingTooltip>}
  </details>
}
