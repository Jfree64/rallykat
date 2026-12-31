import type { ExpressionSpecification, GeoJSONSource, Map as MapboxMap } from 'mapbox-gl'
import { calculateDistanceFeet, type TrackPoint } from '../../utils/gpxParser'

// Shared by every map that shows a course: the live map, the drawing map and the video.

export const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN
export const COURSE_STYLE = 'mapbox://styles/jfree64/cm9j35wvk009401s5a8oqb3dt'
export const DEFAULT_PITCH = 45
/** One turn a minute. */
export const DEGREES_PER_MS = 6 / 1000

export interface CourseColors {
  start: string
  end: string
}

export const DEFAULT_COLORS: CourseColors = { start: '#FF0000', end: '#FF7A00' }

const SOURCE = 'course'
const LAYER = 'course'
const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }

export const toLine = (points: TrackPoint[]): GeoJSON.GeoJSON =>
  points.length < 2
    ? EMPTY
    : {
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: points.map((p) => [p.lon, p.lat]) },
      }

/** Adds the course line to a loaded map, or updates it. */
export function drawCourse(map: MapboxMap, points: TrackPoint[], colors: CourseColors, width = 4) {
  const gradient: ExpressionSpecification = [
    'interpolate',
    ['linear'],
    ['line-progress'],
    0, colors.start,
    0.5, colors.end,
    1, colors.start,
  ]

  const source = map.getSource(SOURCE) as GeoJSONSource | undefined
  if (source) {
    source.setData(toLine(points))
    map.setPaintProperty(LAYER, 'line-gradient', gradient)
    map.setPaintProperty(LAYER, 'line-width', width)
    return
  }

  map.addSource(SOURCE, { type: 'geojson', data: toLine(points), lineMetrics: true })
  map.addLayer({
    id: LAYER,
    type: 'line',
    source: SOURCE,
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: {
      'line-width': width,
      'line-emissive-strength': 1,
      'line-gradient': gradient,
      'line-opacity-transition': { duration: 0 },
    },
  })
}

/** Shows or hides the line that drawCourse added. */
export function showCourse(map: MapboxMap, shown: boolean) {
  if (map.getLayer(LAYER)) map.setPaintProperty(LAYER, 'line-opacity', shown ? 1 : 0)
}

/** Mapbox only follows the window's size, not its container's. Returns a function that stops. */
export function followSize(map: MapboxMap): () => void {
  const observer = new ResizeObserver(() => map.resize())
  observer.observe(map.getContainer())
  return () => observer.disconnect()
}

const METERS_PER_FOOT = 0.3048
const EARTH_CIRCUMFERENCE = 40075016.7
// Keeps tiny courses from filling the frame.
const MIN_RADIUS_METERS = 20

/**
 * Centers the course and picks a zoom where a circle around it takes up `fill` of the map's
 * shorter side, so nothing leaves the frame as the map turns.
 */
export function courseCamera(points: TrackPoint[], width: number, height: number, fill: number) {
  const lats = points.map((p) => p.lat)
  const lons = points.map((p) => p.lon)
  const middle = (values: number[]) =>
    (values.reduce((a, b) => Math.min(a, b)) + values.reduce((a, b) => Math.max(a, b))) / 2
  const center: TrackPoint = { lat: middle(lats), lon: middle(lons) }

  const radius = points.reduce(
    (max, p) => Math.max(max, calculateDistanceFeet([center, p]) * METERS_PER_FOOT),
    MIN_RADIUS_METERS,
  )
  const metersPerPixel = (2 * radius) / (fill * Math.min(width, height))
  const metersAcross = EARTH_CIRCUMFERENCE * Math.cos((center.lat * Math.PI) / 180)
  const zoom = Math.max(0, Math.log2(metersAcross / (512 * metersPerPixel)))

  return { center: [center.lon, center.lat] as [number, number], zoom }
}

/** Any CSS color as hex, or null while someone is still typing one. */
export function parseColor(color: string): string | null {
  if (!CSS.supports('color', color)) return null
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = color
  return ctx.fillStyle
}
