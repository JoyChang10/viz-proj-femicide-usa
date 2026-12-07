import './offender-sex-coverage.css'

// Female murder/nonnegligent-manslaughter victim records, 1976–2024,
// 50 states + D.C. Validated from shr_demographics_master_v1.
// These are NATIONAL figures and do not respond to the map's state filter.
const TOTAL_FEMALE_VICTIMS = 189_181
const COVERAGE = [
  { key: 'male', label: 'At least one recorded male offender', count: 134_509, note: 'Included in main demographics charts' },
  { key: 'unknown', label: 'Offender sex unknown or unrecorded; no male recorded', count: 41_892, note: 'Not included in main charts' },
  { key: 'female', label: 'Only female offenders recorded', count: 12_780, note: 'Not included in main charts' },
] as const

const number = new Intl.NumberFormat('en-US')

export default function OffenderSexCoverage() {
  return (
    <aside className="dc-offender-coverage" aria-labelledby="dc-coverage-heading">
      <h2 id="dc-coverage-heading">What the homicide data includes and leaves out</h2>
      <p className="dc-coverage-subtitle">
        <strong>{number.format(TOTAL_FEMALE_VICTIMS)}</strong> female murder and nonnegligent
        manslaughter victim records, 1976–2024, across the 50 states and D.C.
        These are national totals and do not change with the state or chart filters.
      </p>
      <div
        className="dc-coverage-bar"
        role="img"
        aria-label="Female victim records: 134,509 with at least one recorded male offender; 41,892 with unknown or unrecorded offender sex and no recorded male; 12,780 with only female offenders recorded."
      >
        {COVERAGE.map(group => (
          <span
            key={group.key}
            className={`dc-coverage-segment dc-coverage-${group.key}`}
            style={{ width: `${group.count / TOTAL_FEMALE_VICTIMS * 100}%` }}
            data-tooltip={`${group.label}: ${number.format(group.count)} records`}
          />
        ))}
      </div>
      <div className="dc-coverage-legend">
        {COVERAGE.map(group => (
          <div key={group.key} className="dc-coverage-item">
            <p className="dc-coverage-count">
              <span className={`dc-coverage-swatch dc-coverage-${group.key}`} aria-hidden="true" />
              <strong>{number.format(group.count)}</strong>
              <span className="dc-coverage-percent"> ({(100 * group.count / TOTAL_FEMALE_VICTIMS).toFixed(1)}%)</span>
            </p>
            <p className="dc-coverage-label">{group.label}</p>
            <p className="dc-coverage-status">{group.note}</p>
          </div>
        ))}
      </div>
      <p className="dc-coverage-interpretation">
        These categories describe recorded offender information, not whether a killing was motivated by gender.
      </p>
      <details className="dc-coverage-details">
        <summary>How to interpret the coverage categories</summary>
        <p>
          The main demographic charts include only female victims with at least one recorded male
          offender. Unknown or unrecorded offender sex does not mean the offender was female;
          some excluded cases may involve male offenders.
        </p>
      </details>
    </aside>
  )
}
