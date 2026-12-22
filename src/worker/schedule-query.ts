import type { Schedule, ServiceException, Station, Trip } from "../shared/types";

/** Runs one SQL statement and returns its rows. Adapts D1 in the Worker and node:sqlite in tests. */
export type QueryAll = (sql: string, ...params: unknown[]) => Promise<Record<string, unknown>[]>;

/**
 * Loads the newest schedule version already in effect on `today` (YYYY-MM-DD, Pacific).
 * Returns null when no version is in effect yet.
 */
export async function loadSchedule(all: QueryAll, today: string): Promise<Schedule | null> {
  const versions = await all(
    "SELECT id, effective_from, source_url FROM schedule_versions WHERE effective_from <= ? ORDER BY effective_from DESC, id DESC LIMIT 1",
    today,
  );
  const version = versions[0];
  if (!version) return null;
  const versionId = Number(version.id);

  const [stations, trips, stops, exceptions] = await Promise.all([
    all("SELECT id, name, lat, lon, sort_order FROM stations ORDER BY sort_order"),
    all("SELECT id, day_type, direction, number FROM trips WHERE version_id = ? ORDER BY day_type, number", versionId),
    all(
      "SELECT s.trip_id, s.station_id, s.minutes FROM stop_times s JOIN trips t ON t.id = s.trip_id WHERE t.version_id = ?",
      versionId,
    ),
    all("SELECT date, service, label FROM service_exceptions ORDER BY date"),
  ]);

  const byId = new Map<string, Trip>();
  const tripList: Trip[] = trips.map((r) => {
    const trip: Trip = {
      id: String(r.id),
      day_type: r.day_type as Trip["day_type"],
      direction: r.direction as Trip["direction"],
      number: Number(r.number),
      times: {},
    };
    byId.set(trip.id, trip);
    return trip;
  });
  for (const s of stops) {
    const trip = byId.get(String(s.trip_id));
    if (trip) trip.times[String(s.station_id)] = Number(s.minutes);
  }

  return {
    version: {
      id: versionId,
      effective_from: String(version.effective_from),
      source_url: String(version.source_url),
    },
    stations: stations.map(
      (r): Station => ({
        id: String(r.id),
        name: String(r.name),
        lat: Number(r.lat),
        lon: Number(r.lon),
        sort_order: Number(r.sort_order),
      }),
    ),
    trips: tripList,
    exceptions: exceptions.map(
      (r): ServiceException => ({
        date: String(r.date),
        service: r.service as ServiceException["service"],
        label: String(r.label),
      }),
    ),
  };
}
