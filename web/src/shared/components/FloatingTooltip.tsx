import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

const INSET = 8
const clamp = (value: number, start: number, end: number) => Math.min(Math.max(value, start), end)

function placeBoundedTooltip(tip: HTMLDivElement, anchor: Element, boundary: Element, pointX?: number) {
  const frame = boundary.getBoundingClientRect()
  const rect = anchor.getBoundingClientRect()
  let left = Math.max(0, frame.left + boundary.clientLeft)
  let right = Math.min(document.documentElement.clientWidth, frame.left + boundary.clientLeft + boundary.clientWidth)
  let top = 0
  let bottom = document.documentElement.clientHeight
  // The panel can scroll independently of the page. Use its client area, excluding scrollbars.
  for (let parent: Element | null = boundary; parent && parent !== document.body; parent = parent.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(parent)
    const bounds = parent.getBoundingClientRect()
    if (overflowX !== 'visible') {
      left = Math.max(left, bounds.left + parent.clientLeft)
      right = Math.min(right, bounds.left + parent.clientLeft + parent.clientWidth)
    }
    if (overflowY !== 'visible') {
      top = Math.max(top, bounds.top + parent.clientTop)
      bottom = Math.min(bottom, bounds.top + parent.clientTop + parent.clientHeight)
    }
  }

  // Measure against the full visible width before choosing which side to use.
  const availableWidth = right - left - 2 * INSET
  tip.style.setProperty('--tooltip-available-width', `${Math.max(0, availableWidth)}px`)
  const { width, height } = tip.getBoundingClientRect()
  const point = pointX === undefined ? undefined : rect.left + pointX
  const visible = anchor.isConnected && (rect.width > 0 || rect.height > 0)
    && rect.right > left && rect.left < right && rect.bottom > top && rect.top < bottom
    && (point === undefined || (point >= left && point <= right))
    && width <= availableWidth && height <= bottom - top - 2 * INSET
  tip.style.visibility = visible ? 'visible' : 'hidden'
  if (!visible) return

  left += INSET
  right -= INSET
  top += INSET
  bottom -= INSET
  const after = point === undefined ? (rect.left + rect.right - width) / 2 : point + INSET
  const before = point === undefined ? after : point - INSET - width
  const preferredX = after + width <= right || before < left ? after : before
  const above = rect.top - height - 6
  const preferredY = point === undefined ? (above >= top ? above : rect.bottom + 6) : rect.top + 4
  tip.style.transform = `translate(${clamp(preferredX, left, right - width)}px, ${clamp(preferredY, top, bottom - height)}px)`
}

export function FloatingTooltip({ anchor, children, id, role = 'tooltip', boundary, pointX, className, ariaHidden }: {
  anchor: Element; children: ReactNode; id?: string; role?: 'tooltip' | 'note'
  boundary?: Element; pointX?: number; className?: string; ariaHidden?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const tip = ref.current!
    const place = () => {
      if (boundary) {
        placeBoundedTooltip(tip, anchor, boundary, pointX)
        return
      }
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
    if (boundary) {
      resize.observe(boundary)
      if (anchor !== boundary) resize.observe(anchor)
    }
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      resize.disconnect()
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [anchor, boundary, children, pointX])
  const classes = ['popover-surface floating-tooltip', boundary && 'floating-tooltip--bounded', className].filter(Boolean).join(' ')
  return createPortal(<div ref={ref} id={id} className={classes} role={role} aria-hidden={ariaHidden}>{children}</div>, document.body)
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
  return anchor && <FloatingTooltip anchor={anchor} id={id} boundary={anchor.closest('[data-tooltip-boundary]') ?? undefined}>
    {anchor.getAttribute('data-tooltip')}
  </FloatingTooltip>
}
