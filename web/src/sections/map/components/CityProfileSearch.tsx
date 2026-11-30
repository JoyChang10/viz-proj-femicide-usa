import { useEffect, useId, useState } from 'react'
import type { City } from '../../../shared/types'
import { Tooltip } from '../../../shared/components/Tooltip'

export function CityProfileSearch({ cities, selectedCity, onSelect }: {
  cities: City[]; selectedCity?: City; onSelect: (city: City) => void
}) {
  const listId = useId()
  const [query, setQuery] = useState('')
  useEffect(() => { setQuery(selectedCity?.label ?? '') }, [selectedCity])
  return <Tooltip text="Go directly to documented cases in a city." className="map-control city-search">
    {descriptionId => <>
      <label className="sr-only" htmlFor="profile-city-search">Find victim profiles by city</label>
      <svg className="toolbar-icon" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 4 4" />
      </svg>
      <input id="profile-city-search" type="search" list={listId} value={query}
        placeholder="Find victim profiles by city" autoComplete="off" aria-describedby={descriptionId}
        onChange={event => {
          const value = event.target.value
          setQuery(value)
          const city = cities.find(c => c.label.toLocaleLowerCase('en-US') === value.toLocaleLowerCase('en-US'))
          if (city) onSelect(city)
        }} />
      <datalist id={listId}>{cities.map(c => <option key={c.id} value={c.label} />)}</datalist>
    </>}
  </Tooltip>
}
