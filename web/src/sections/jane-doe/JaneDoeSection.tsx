import { useState } from 'react'
import './janedoe.css'

const DECADES = [
  { decade: '1950s', namus: 47, wc: 2 },
  { decade: '1960s', namus: 75, wc: 3 },
  { decade: '1970s', namus: 244, wc: 18 },
  { decade: '1980s', namus: 504, wc: 21 },
  { decade: '1990s', namus: 560, wc: 21 },
  { decade: '2000s', namus: 510, wc: 14 },
  { decade: '2010s', namus: 456, wc: 7 },
  { decade: '2020s', namus: 274, wc: 5 },
]

const WIDTH = 760
const ROW = 44
const LEFT = 110
const RIGHT = 60
const TOP = 16
const MAX = 600
const HEIGHT = TOP + DECADES.length * ROW + 30
const x = (value: number) => LEFT + (value / MAX) * (WIDTH - LEFT - RIGHT)

type Hover = { decade: string; namus: number; wc: number; left: number; top: number }

export default function JaneDoeSection() {
  const [hover, setHover] = useState<Hover | null>(null)

  const show = (d: typeof DECADES[number], cx: number, cy: number) =>
    setHover({ ...d, left: (cx / WIDTH) * 100, top: (cy / HEIGHT) * 100 })

  return <section className="jane-doe-section" aria-labelledby="jane-doe-title">
    <h2 id="jane-doe-title">The Women We Can't Count</h2>
    <p className="jd-text">
      NamUs, the national database for unidentified people, lists far more unidentified women than
      appear in femicide counts like Women Count USA. Not every unidentified woman was killed, but some
      were. Femicide counts rely on knowing who a woman was, and when no one knows her name, she may
      never be counted. Anyone can <a href="https://namus.nij.ojp.gov/" target="_blank" rel="noreferrer">search NamUs</a> to
      help bring her name home.
    </p>

    <div className="jd-legend" aria-hidden="true">
      <span><i className="jd-dot jd-namus" /> NamUs: all unidentified women</span>
      <span><i className="jd-dot jd-wc" /> Women Count USA: Jane Does killed by men</span>
    </div>

    <div className="jd-chart">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img"
        aria-label="Unidentified women found each decade from 1950 to 2023. NamUs lists 2,670; Women Count USA lists 91 Jane Does killed by men.">
        {[0, 100, 200, 300, 400, 500, 600].map(t => <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={TOP - 6} y2={HEIGHT - 26} className="jd-grid" />
          <text x={x(t)} y={HEIGHT - 8} className="jd-tick">{t}</text>
        </g>)}
        {DECADES.map((d, i) => {
          const y = TOP + i * ROW + ROW / 2
          return <g key={d.decade}>
            <text x={LEFT - 48} y={y} className="jd-decade">{d.decade}</text>
            <line x1={x(d.wc)} x2={x(d.namus)} y1={y} y2={y} className="jd-bar" />
            <circle cx={x(d.namus)} cy={y} r={8} className="jd-namus" tabIndex={0}
              onMouseEnter={() => show(d, x(d.namus), y)} onFocus={() => show(d, x(d.namus), y)}
              onMouseLeave={() => setHover(null)} onBlur={() => setHover(null)} />
            <text x={x(d.namus) + 14} y={y} className="jd-value">{d.namus}</text>
            <circle cx={x(d.wc)} cy={y} r={8} className="jd-wc" tabIndex={0}
              onMouseEnter={() => show(d, x(d.wc), y)} onFocus={() => show(d, x(d.wc), y)}
              onMouseLeave={() => setHover(null)} onBlur={() => setHover(null)} />
            <text x={x(d.wc) - 14} y={y} className="jd-value jd-value-wc">{d.wc}</text>
          </g>
        })}
      </svg>

      {hover && <div className="jd-tooltip" style={{ left: `${hover.left}%`, top: `${hover.top}%` }}>
        <strong>{hover.decade}</strong>
        <span>NamUs: {hover.namus} unidentified women</span>
        <span>Women Count USA: {hover.wc} Jane Does</span>
        <span>Difference: {hover.namus - hover.wc}</span>
      </div>}
    </div>

    <p className="jd-note">
      Unidentified women by the decade her body was found, 1950–2023. NamUs includes all causes of death,
      not only homicides, and the two lists are not matched case by case. Sources: NamUs; Women Count USA.
    </p>
  </section>
}