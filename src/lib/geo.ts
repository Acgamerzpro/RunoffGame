import type { GeoPoint, MapRegion, Zone } from '../types';

const EARTH_RADIUS_M = 6_371_000;
const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

export const FALLBACK_REGION: MapRegion = {
  latitude: 37.7749,
  longitude: -122.4194,
  latitudeDelta: 0.02,
  longitudeDelta: 0.02,
};

export function haversineMeters(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function toGeoPoint(p: { latitude: number; longitude: number }): GeoPoint {
  return { lat: p.latitude, lng: p.longitude };
}

export function toLatLng(p: GeoPoint): { latitude: number; longitude: number } {
  return { latitude: p.lat, longitude: p.lng };
}

function pointInPolygon(point: GeoPoint, polygon: GeoPoint[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].lng;
    const yi = polygon[i].lat;
    const xj = polygon[j].lng;
    const yj = polygon[j].lat;
    const crosses = yi > point.lat !== yj > point.lat;
    if (crosses && point.lng < ((xj - xi) * (point.lat - yi)) / (yj - yi || Number.EPSILON) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** Metres from a point to a segment, using a local flat-earth projection. */
function distanceToSegmentMeters(p: GeoPoint, a: GeoPoint, b: GeoPoint): number {
  const latRef = toRad(p.lat);
  const mx = (lng: number) => toRad(lng) * Math.cos(latRef) * EARTH_RADIUS_M;
  const my = (lat: number) => toRad(lat) * EARTH_RADIUS_M;
  const px = mx(p.lng);
  const py = my(p.lat);
  const ax = mx(a.lng);
  const ay = my(a.lat);
  const bx = mx(b.lng);
  const by = my(b.lat);
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
  const closestX = ax + t * dx;
  const closestY = ay + t * dy;
  return Math.hypot(px - closestX, py - closestY);
}

export function isInsideZone(zone: Zone | null | undefined, point: GeoPoint | null | undefined): boolean {
  if (!zone || !point) return false;
  if (zone.type === 'circle') return haversineMeters(zone.center, point) <= zone.radiusM;
  return pointInPolygon(point, zone.points);
}

/** How far outside (positive) or inside (negative) the boundary is, in metres. */
export function distanceToBoundaryMeters(zone: Zone, point: GeoPoint): number {
  if (zone.type === 'circle') {
    return haversineMeters(zone.center, point) - zone.radiusM;
  }
  if (zone.points.length < 3) return 0;
  let closest = Number.POSITIVE_INFINITY;
  for (let i = 0, j = zone.points.length - 1; i < zone.points.length; j = i++) {
    closest = Math.min(closest, distanceToSegmentMeters(point, zone.points[j], zone.points[i]));
  }
  return pointInPolygon(point, zone.points) ? -closest : closest;
}

export function zoneIsValid(zone: Zone | null | undefined): boolean {
  if (!zone) return false;
  if (zone.type === 'circle') return Number.isFinite(zone.center.lat) && zone.radiusM > 20;
  return zone.points.length >= 3;
}

export function zoneFramePoints(zone: Zone): GeoPoint[] {
  if (zone.type === 'polygon') return zone.points;
  const { center, radiusM } = zone;
  const dLat = radiusM / 111_320;
  const lngScale = Math.cos(toRad(center.lat));
  const dLng = radiusM / (111_320 * (Math.abs(lngScale) < 0.01 ? 0.01 : Math.abs(lngScale)));
  return [
    { lat: center.lat - dLat, lng: center.lng - dLng },
    { lat: center.lat + dLat, lng: center.lng + dLng },
  ];
}

export function regionFor(points: GeoPoint[], minDelta = 0.008): MapRegion {
  if (points.length === 0) return FALLBACK_REGION;
  let minLat = points[0].lat;
  let maxLat = points[0].lat;
  let minLng = points[0].lng;
  let maxLng = points[0].lng;
  for (const point of points) {
    minLat = Math.min(minLat, point.lat);
    maxLat = Math.max(maxLat, point.lat);
    minLng = Math.min(minLng, point.lng);
    maxLng = Math.max(maxLng, point.lng);
  }
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max(minDelta, (maxLat - minLat) * 1.8),
    longitudeDelta: Math.max(minDelta, (maxLng - minLng) * 1.8),
  };
}

export function bearingDegrees(from: GeoPoint, to: GeoPoint): number {
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}
