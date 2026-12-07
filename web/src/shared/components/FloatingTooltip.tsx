import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export function FloatingTooltip({ anchor, children, id, role = 'tooltip' }: {
  anchor: Element; children: ReactNode; id?: string; role?: 'tooltip' | 'note'
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const tip = ref.current!
    const place = () => {
      const rect = anchor.getBoundingClientRect()
      const { width, height } = tip.getBoundingClientRect()
      const { clientWidth, clientHeight } = document.documentElement
      const visible = anchor.isConnected && rect.bottom > 0 && rect.top < clientHeight
        && rect.right >= 0 && rect.left <= clientWidth
      const above = rect.top - height - 6
      const below = rect.bottom + 6
      const x = Math.max(8, Math.min(rect.left + (rect.width - width) / 2, clientWidth - width - 8))
      const y = above >= 8 ? above : below
      tip.style.visibility = visible && y + height <= clientHeight - 8 ? 'visible' : 'hidden'
      tip.style.transform = `translate(${x}px, ${y}px)`
    }
    place()
    const resize = new ResizeObserver(place)
    resize.observe(tip)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      resize.disconnect()
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [anchor, children])
  return createPortal(<div ref={ref} id={id} className="popover-surface floating-tooltip" role={role}>{children}</div>, document.body)
}

/** Opt-in for chart marks that already provide their own accessible descriptions. */
export function DataTooltips() {
  const id = useId()
  const [hovered, setHovered] = useState<Element>()
  const [focused, setFocused] = useState<Element>()
  useLayoutEffect(() => {
    const find = (target: EventTarget | null) => target instanceof Element ? target.closest('[data-tooltip]') ?? undefined : undefined
    const hover = (event: PointerEvent) => { if (event.pointerType !== 'touch') setHovered(find(event.target)) }
    const leave = (event: PointerEvent) => setHovered(find(event.relatedTarget))
    const focus = (event: FocusEvent) => setFocused(find(event.target))
    const blur = (event: FocusEvent) => setFocused(find(event.relatedTarget))
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setHovered(undefined); setFocused(undefined) }
    }
    document.addEventListener('pointerover', hover)
    document.addEventListener('pointerout', leave)
    document.addEventListener('focusin', focus)
    document.addEventListener('focusout', blur)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerover', hover)
      document.removeEventListener('pointerout', leave)
      document.removeEventListener('focusin', focus)
      document.removeEventListener('focusout', blur)
      document.removeEventListener('keydown', escape)
    }
  }, [])
  const anchor = hovered?.isConnected ? hovered : focused
  return anchor && <FloatingTooltip anchor={anchor} id={id}>{anchor.getAttribute('data-tooltip')}</FloatingTooltip>
}
