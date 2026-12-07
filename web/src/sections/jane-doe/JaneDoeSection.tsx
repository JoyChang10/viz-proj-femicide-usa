import { useEffect, useRef } from 'react'
import palette from '../../shared/palette.css?inline'
import popovers from '../../shared/popovers.css?inline'
import './janedoe.css'

export default function JaneDoeSection() {
  const cleanup = useRef<() => void>(undefined)
  useEffect(() => () => cleanup.current?.(), [])

  const connectTooltip = (frame: HTMLIFrameElement) => {
    cleanup.current?.()
    const doc = frame.contentDocument
    const layer = doc?.querySelector('.hoverlayer')
    if (!doc || !layer) return

    // Plotly supplies the formatted hover content. Render it on the same HTML
    // surface used by the main document, inside the iframe's viewport.
    const style = doc.createElement('style')
    style.textContent = `${palette}\n${popovers}\n.hoverlayer .hovertext { opacity: 0; }`
    doc.head.append(style)
    const tip = doc.createElement('div')
    tip.className = 'popover-surface floating-tooltip'
    tip.setAttribute('role', 'tooltip')
    tip.hidden = true
    doc.body.append(tip)
    let pointer = { x: 0, y: 0 }
    const track = (event: PointerEvent) => { pointer = { x: event.clientX, y: event.clientY } }
    doc.addEventListener('pointermove', track, true)
    const observer = new MutationObserver(() => {
      const labels = layer.querySelectorAll('.hovertext text')
      tip.replaceChildren()
      for (const label of labels) {
        const lines = label.querySelectorAll('tspan.line')
        for (const line of lines.length ? Array.from(lines) : [label]) {
          const row = doc.createElement('div')
          row.textContent = line.textContent
          if (line.querySelector('[style*="font-weight"]')) row.style.fontWeight = '700'
          tip.append(row)
        }
      }
      tip.hidden = !tip.childElementCount
      if (tip.hidden) return
      const { width, height } = tip.getBoundingClientRect()
      const x = Math.max(8, Math.min(pointer.x + 12, doc.documentElement.clientWidth - width - 8))
      const y = pointer.y - height - 24
      tip.style.transform = `translate(${x}px, ${y >= 8 ? y : pointer.y + 24}px)`
    })
    observer.observe(layer, { childList: true, subtree: true, characterData: true })
    cleanup.current = () => {
      observer.disconnect()
      doc.removeEventListener('pointermove', track, true)
      style.remove()
      tip.remove()
    }
  }

  return (
    <section className="jane-doe-section" aria-label="Unidentified women in NamUs compared with Jane Does in Women Count USA">
      <iframe
        className="jd-frame"
        src="/charts/wc_vs_namus.html"
        title="Dot chart comparing unidentified women in NamUs with Jane Does counted by Women Count USA, 1950 to 2023"
        loading="lazy"
        onLoad={event => connectTooltip(event.currentTarget)}
      />
      <p className="jd-text">Anyone can <a href="https://namus.nij.ojp.gov/" target="_blank" rel="noreferrer">search NamUs</a> to help bring her name home.</p>
    </section>
  )
}
