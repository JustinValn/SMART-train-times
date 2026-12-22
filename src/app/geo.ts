import type { Station } from "../shared/types";

export interface LatLon {
  lat: number;
  lon: number;
}

const EARTH_RADIUS_MILES = 3958.8;

/** Straight-line (great-circle) distance in miles. */
export function distanceMiles(a: LatLon, b: LatLon): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.sqrt(h));
}

export function nearestStation(stations: Station[], here: LatLon): { station: Station; miles: number } {
  let best = stations[0];
  let bestMiles = Infinity;
  for (const s of stations) {
    const miles = distanceMiles(here, s);
    if (miles < bestMiles) {
      best = s;
      bestMiles = miles;
    }
  }
  return { station: best, miles: bestMiles };
}

/** Whichever of two stations is closer, by straight-line distance. */
export function closerOf(a: Station, b: Station, here: LatLon): Station {
  return distanceMiles(here, a) <= distanceMiles(here, b) ? a : b;
}

export function formatMiles(miles: number): string {
  if (miles < 10) return `${miles.toFixed(1)} mi away`;
  return `${Math.round(miles)} mi away`;
}
