import type { Position } from 'geojson'
import type { AreaFeature } from '../../../shared/geography'

/** Test display coordinates in a ring, including antimeridian-adjusted Alaska. */
function insideRing([lng, lat]: Position, ring: Position[]) {
  let inside = false
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index++) {
    const [aLng, aLat] = ring[index]
    const [bLng, bLat] = ring[previous]
    if ((aLat > lat) !== (bLat > lat) && lng < (bLng - aLng) * (lat - aLat) / (bLat - aLat) + aLng) inside = !inside
  }
  return inside
}

export function countyAtFocus(areas: AreaFeature[], samples: Position[]) {
  if (!samples.length) return undefined
  const matches = areas.filter(({ geometry }) => {
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
    return samples.every(point => polygons.some(([outer, ...holes]) =>
      insideRing(point, outer) && !holes.some(hole => insideRing(point, hole))))
  })
  return matches.length === 1 ? matches[0] : undefined
}
