import { useMemo } from 'react'
import type { City } from '../../../shared/types'
import type { AreaFeature } from '../../../shared/geography'
import { Tooltip } from '../../../shared/components/Tooltip'
import { GeographySearch } from './GeographySearch'

export function CityProfileSearch({ cities, associations, selectedCity, state, county, onSelect }: {
  cities: City[]
  associations: Record<string, string>
  selectedCity?: City
  state?: AreaFeature
  county?: AreaFeature
  onSelect: (city: City) => void
}) {
  const groups = useMemo(() => {
    const local = [], inState = [], elsewhere = []
    for (const city of cities) {
      const fips = associations[city.id]
      const option = { value: city.id, label: city.label, city }
      if (county && fips === county.properties.fips) local.push(option)
      else if (state && (fips ? fips.slice(0, 2) === state.properties.fips : city.label.endsWith(`, ${state.properties.state_abb}`))) inState.push(option)
      else elsewhere.push(option)
    }
    return [
      ...(county ? [{ label: `In ${county.properties.name}`, options: local }] : []),
      ...(state ? [{ label: `${county ? 'Elsewhere in' : 'In'} ${state.properties.name}`, options: inState }] : []),
      { label: state ? 'Nationwide · other states and territories' : 'Nationwide', options: elsewhere },
    ]
  }, [cities, associations, state, county])
  return <Tooltip text="Go directly to documented cases in a city." className="map-control city-search">
    {descriptionId => <>
      <svg className="toolbar-icon" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 4 4" />
      </svg>
      <GeographySearch label="Find victim profiles by city" suggestionsLabel="City suggestions" groups={groups} selectedLabel={selectedCity?.label}
        descriptionId={descriptionId} selectExact onSelect={option => onSelect(option.city)} />
    </>}
  </Tooltip>
}
