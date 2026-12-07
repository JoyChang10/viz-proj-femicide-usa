import { useLayoutEffect, useRef, useState } from 'react'
import { useInfoPopover } from '../../../shared/components/useInfoPopover'

export function StatisticInfo({ label, text }: { label: string; text: string }) {
  const { id, open, trigger, toggle } = useInfoPopover()
  const root = useRef<HTMLSpanElement>(null)
  const popover = useRef<HTMLSpanElement>(null)
  const [above, setAbove] = useState(false)

  useLayoutEffect(() => {
    if (!open) return
    const position = () => {
      const summary = root.current?.closest('.area-statistics')?.getBoundingClientRect()
      const height = popover.current?.offsetHeight
      if (!summary || !height) return
      const spaceBelow = document.documentElement.clientHeight - summary.bottom
      setAbove(spaceBelow < height && summary.top > spaceBelow)
    }
    position()
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position)
    return () => {
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position)
    }
  }, [open, text])

  return <span ref={root} className="statistic-info">
    <button ref={trigger} className="count-info info-icon" type="button" aria-label={`About ${label.toLowerCase()}`}
      aria-describedby={open ? id : undefined} aria-expanded={open} onClick={toggle}>i</button>
    <span ref={popover} className="statistic-popover popover-surface" id={id} role="tooltip" data-above={above} hidden={!open}>{text}</span>
  </span>
}
