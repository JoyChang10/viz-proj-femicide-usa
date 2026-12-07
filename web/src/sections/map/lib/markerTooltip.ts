import type L from 'leaflet'

const TOOLTIP_GAP = 7
const TOOLTIP_INSET = 4

function placeMarkerTooltip(map: L.Map, tip: L.Tooltip, location: L.LatLng, extent: number) {
  const element = tip.getElement()
  if (!element) return
  const { x, y } = map.latLngToContainerPoint(location)
  const size = map.getSize()
  const halfWidth = element.offsetWidth / 2
  const halfHeight = element.offsetHeight / 2
  const left = halfWidth + TOOLTIP_INSET
  const top = halfHeight + TOOLTIP_INSET
  const above = y - extent - TOOLTIP_GAP - halfHeight
  const below = y + extent + TOOLTIP_GAP + halfHeight
  const centerX = Math.min(Math.max(x, left), size.x - left)
  if (above >= top || below <= size.y - top) {
    tip.setLatLng(map.containerPointToLatLng([centerX, above >= top ? above : below]))
    return
  }
  const west = x - extent - TOOLTIP_GAP - halfWidth
  const east = x + extent + TOOLTIP_GAP + halfWidth
  const side = west >= left ? west : east <= size.x - left ? east : undefined
  if (side !== undefined) {
    tip.setLatLng(map.containerPointToLatLng([side, Math.min(Math.max(y, top), size.y - top)]))
    return
  }
  tip.setLatLng(map.containerPointToLatLng([centerX, y >= size.y / 2 ? above : below]))
}

export function keepMarkerTooltipClear(map: L.Map, marker: L.Marker, extent: number) {
  marker.on('tooltipopen', ({ tooltip }: L.TooltipEvent) => {
    const place = () => placeMarkerTooltip(map, tooltip, marker.getLatLng(), extent)
    place()
    map.on('move zoom resize', place)
    marker.once('tooltipclose', () => map.off('move zoom resize', place))
  })
}
