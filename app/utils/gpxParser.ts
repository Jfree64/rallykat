export interface TrackPoint {
  lat: number;
  lon: number;
}

const TRKPT_REGEX = /<trkpt\b([^>]*)>/gi;
const LAT_ATTR = /\blat\s*=\s*["']([^"']+)["']/i;
const LON_ATTR = /\blon\s*=\s*["']([^"']+)["']/i;

export function parseGPX(gpxContent: string): TrackPoint[] {
  const trackPoints: TrackPoint[] = [];
  let match: RegExpExecArray | null;
  TRKPT_REGEX.lastIndex = 0;
  while ((match = TRKPT_REGEX.exec(gpxContent)) !== null) {
    const attrs = match[1];
    const lat = attrs.match(LAT_ATTR);
    const lon = attrs.match(LON_ATTR);
    if (lat && lon) {
      trackPoints.push({ lat: parseFloat(lat[1]), lon: parseFloat(lon[1]) });
    }
  }
  return trackPoints;
}

const EARTH_RADIUS_METERS = 6371000;
const METERS_PER_FOOT = 0.3048;

function haversineMeters(a: TrackPoint, b: TrackPoint): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h));
}

export function calculateDistanceFeet(points: TrackPoint[]): number {
  if (points.length < 2) return 0;
  let meters = 0;
  for (let i = 1; i < points.length; i++) {
    meters += haversineMeters(points[i - 1], points[i]);
  }
  return meters / METERS_PER_FOOT;
}

const XML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

const escapeXml = (text: string) => text.replace(/[&<>"']/g, (char) => XML_ESCAPES[char]);

/** A GPX file with one track. Seven decimals is about 1 cm. */
export function buildGPX(name: string, points: TrackPoint[]): string {
  const trackPoints = points.map((p) => `\t\t\t<trkpt lat="${p.lat.toFixed(7)}" lon="${p.lon.toFixed(7)}"></trkpt>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="RallyKat" xmlns="http://www.topografix.com/GPX/1/1">',
    '\t<trk>',
    `\t\t<name>${escapeXml(name)}</name>`,
    '\t\t<trkseg>',
    ...trackPoints,
    '\t\t</trkseg>',
    '\t</trk>',
    '</gpx>',
    '',
  ].join('\n');
}

/** "Bikes Don't Fly" → "bikes-don-t-fly" */
export const courseFileName = (name: string) =>
  name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'course';
