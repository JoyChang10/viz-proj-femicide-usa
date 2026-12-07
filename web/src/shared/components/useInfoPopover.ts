import { useEffect, useId, useRef, useState } from 'react'

export function useInfoPopover() {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return

    const dismissOutside = ({ target }: MouseEvent) => {
      if (target instanceof Node && !trigger.current?.contains(target)
        && !document.getElementById(id)?.contains(target)) setOpen(false)
    }
    const dismissOnEscape = ({ key }: KeyboardEvent) => {
      if (key === 'Escape') setOpen(false)
    }

    document.addEventListener('click', dismissOutside, true)
    document.addEventListener('keydown', dismissOnEscape)
    return () => {
      document.removeEventListener('click', dismissOutside, true)
      document.removeEventListener('keydown', dismissOnEscape)
    }
  }, [id, open])

  return { id, open, trigger, toggle: () => setOpen(value => !value) }
}
