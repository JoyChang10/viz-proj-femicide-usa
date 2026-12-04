import { FBI_COUNT_SOURCE } from '../../../shared/geography'
import { number } from '../../../shared/format'
import { StatisticInfo } from './StatisticInfo'

const reportedLabel = 'Reported victims'
const availableLabel = 'Available victim profiles'
const profileDefinition = 'Explore individual stories from a separate collection of documented cases. Women Count USA provides these profiles (1950s–2026). The profiles have not been individually matched to FBI-reported victim records.'

export function GeographicStatistics({ name, reported, years, profiles }: {
  name: string
  reported: number | null
  years: string
  profiles?: { count: number; cities: number }
}) {
  const reportedDefinition = `${FBI_COUNT_SOURCE} (${years}). Geographic coverage is the 50 U.S. states and Washington, D.C. Counts include female homicide victim records with at least one recorded male offender. Reporting coverage varies by place and year. Counts do not account for population size or establish gender motivation.`
  const missing = reported === null
  const reportedValue = <span className="area-count" data-missing={missing} data-testid="shr-count">
    {missing ? 'No reported data' : number(reported)}
  </span>

  return <div className={`area-statistics${profiles ? ' county-statistics' : ''}`}>
    <h2 id="area-title">{name}</h2>
    {profiles ? <div className="county-metrics">
      <div className="county-metric">
        <div className="metric-value">
          <span className={`geo-symbol county-symbol${missing ? ' missing-symbol' : ''}`} aria-hidden="true">{missing && '—'}</span>
          {reportedValue}
        </div>
        <div className="metric-label"><span>{reportedLabel}</span><StatisticInfo label={reportedLabel} text={reportedDefinition} /></div>
        <p className="count-years">{years}</p>
      </div>
      <div className="county-metric profile-metric">
        <div className="metric-value">
          <span className="geo-symbol profile-symbol" aria-hidden="true" />
          <span className="area-count" data-testid="profile-count">{number(profiles.count)}</span>
        </div>
        <div className="metric-label"><span>{availableLabel}</span><StatisticInfo label={availableLabel} text={profileDefinition} /></div>
        <p className="count-years">Across {number(profiles.cities)} {profiles.cities === 1 ? 'city' : 'cities'}</p>
      </div>
    </div> : <div className="area-statistic">
      <div className="count-line">{reportedValue}<span className="count-years">{years}</span></div>
      <div className="metric-label"><span>{reportedLabel}</span><StatisticInfo label={reportedLabel} text={reportedDefinition} /></div>
    </div>}
  </div>
}
