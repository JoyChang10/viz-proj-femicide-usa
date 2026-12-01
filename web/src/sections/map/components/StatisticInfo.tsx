import { useEffect, useId, useRef, useState } from 'react'

export function StatisticInfo({ label, text }: { label: string; text: string }) {
  const id = useId()
  const root = useRef<HTMLSpanElement>(null)
  const [preview, setPreview] = useState(false)
  const [pinned, setPinned] = useState(false)
  const open = preview || pinned
  const dismiss = () => { setPreview(false); setPinned(false) }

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
    <button className="count-info" type="button" aria-label={`About ${label.toLowerCase()}`}
      aria-describedby={id} aria-expanded={open} onClick={() => {
        setPreview(false)
        setPinned(!pinned)
      }}>i</button>
    <span className="statistic-popover" id={id} role="tooltip" hidden={!open}>{text}</span>
  </span>
}
