import { useEffect, useRef } from 'react'
import palette from '../../shared/palette.css?inline'
import popovers from '../../shared/popovers.css?inline'
import './janedoe.css'

export const JANE_DOE_PERIOD = '1950–2023'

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
      <h4>Femicide counts can't include women no one can name</h4>
      <p className="jd-subtitle">Women Count USA counted 91 Jane Does killed by men, while NamUs lists 2,670 unidentified women.</p>
      <iframe
        className="jd-frame"
        src="/charts/wc_vs_namus.html?embedded"
        title="Dot chart comparing unidentified women in NamUs with Jane Does counted by Women Count USA, 1950 to 2023"
        loading="lazy"
        onLoad={event => connectTooltip(event.currentTarget)}
      />
      <p className="jd-note">Sources: NamUs; Women Count USA.</p>
      <p className="jd-text">Anyone can <a href="https://namus.nij.ojp.gov/" target="_blank" rel="noreferrer">search NamUs</a> to help bring her name home.</p>
      <details className="dc-info-disclosure jd-coverage-details">
        <summary>Source coverage and limitations</summary>
        <p>We don't know how many women in NamUs were killed by men: NamUs includes all causes of death, and without a name, a woman's death often can't be traced to a killer. The two lists are not matched case by case.</p>
      </details>
    </section>
  )
}
