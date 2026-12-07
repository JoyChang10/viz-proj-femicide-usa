import type { ReactNode } from 'react'
import { FloatingTooltip } from '../../shared/components/FloatingTooltip'
import { useInfoPopover } from '../../shared/components/useInfoPopover'

type ChartInfoProps = { title: string; text: ReactNode }

export default function ChartInfo({ title, text }: ChartInfoProps) {
  const { id, open, trigger, toggle } = useInfoPopover()
  return <span className="dc-chart-info">
    <button ref={trigger} className="info-icon" type="button" aria-label={`About ${title}`}
      aria-expanded={open} aria-describedby={open ? id : undefined} onClick={toggle}>i</button>
    {open && trigger.current && <FloatingTooltip anchor={trigger.current} role="note" id={id}>{text}</FloatingTooltip>}
  </span>
}
