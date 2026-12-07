import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'

export function StatisticInfo({ label, text }: { label: string; text: string }) {
  const id = useId()
  const root = useRef<HTMLSpanElement>(null)
  const popover = useRef<HTMLSpanElement>(null)
  const [preview, setPreview] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [above, setAbove] = useState(false)
  const open = preview || pinned
  const dismiss = () => { setPreview(false); setPinned(false) }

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

  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) dismiss()
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  return <span ref={root} className="statistic-info"
    onPointerEnter={event => { if (event.pointerType !== 'touch') setPreview(true) }}
    onPointerLeave={() => setPreview(false)}
    onFocus={() => setPreview(true)}
    onBlur={dismiss}
    onKeyDown={event => { if (event.key === 'Escape') dismiss() }}>
    <button className="count-info info-icon" type="button" aria-label={`About ${label.toLowerCase()}`}
      aria-describedby={id} aria-expanded={open} onClick={() => {
        setPreview(false)
        setPinned(!pinned)
      }}>i</button>
    <span ref={popover} className="statistic-popover popover-surface" id={id} role="tooltip" data-above={above} hidden={!open}>{text}</span>
  </span>
}
