import './intro.css'

const VICTIMS = 134509
const YEARS = 2024 - 1976 + 1
const PER_DAY = VICTIMS / (YEARS * 365.25)
const HOURS = 24 / PER_DAY
const SIZE = 96
const C = SIZE / 2
const R = 36

const point = (deg: number, radius: number) => {
  const a = (deg * Math.PI) / 180
  return { x: C + radius * Math.sin(a), y: C - radius * Math.cos(a) }
}

export default function IntroSection() {
  const dots = Math.round(PER_DAY)
  return (
    <div className="site-intro-block">
      <div className="intro-text">
        <p className="site-intro">Femicide is the killing of women and girls by men and boys. The United States has no official count of it: national homicide records list who was killed and by whom, but not whether a killing was driven by gender, and many women's deaths are never connected to a killer at all. This site brings together FBI homicide records and cases documented by Women Count USA to show where women are being killed, who they were, and who may be missing from the counts.</p>
        <p className="site-credits">Created by Paulami Bose, Joy Chang, Laura Chase, Belinda Stapelberg, and Leah Winters for DATA 511: Data Visualization, University of Washington, 2026.</p>
      </div>
      <div className="intro-stat">
        <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label="A 24-hour clock with a mark every 3 hours">
          <circle cx={C} cy={C} r={R} fill="none" stroke="#52abb4" strokeWidth={3} />
          {Array.from({ length: 24 }, (_, h) => {
            const a = point(h * 15, R - 4)
            const b = point(h * 15, R)
            return <line key={h} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#bdbdbd" strokeWidth={1.5} />
          })}
          {Array.from({ length: dots }, (_, k) => {
            const p = point((k * 360) / dots, R)
            return <circle key={k} cx={p.x} cy={p.y} r={6} fill="#e7b70d" stroke="#161616" strokeWidth={1} />
          })}
          <text x={C} y={C + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="#52abb4">24 hrs</text>
        </svg>
        <div>
          <div className="intro-stat-big">Every {Math.round(HOURS)} hours</div>
          <div className="intro-stat-line">a woman or girl in the U.S. is killed by a man.</div>
          <div className="intro-stat-note">About {Math.round(PER_DAY)} a day, on average. FBI homicide records, 1976–2024, which do not include every case.</div>
        </div>
      </div>
    </div>
  )
}