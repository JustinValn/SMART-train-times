-- Schema from spec.md (Draft 4). Run before seed.sql.
CREATE TABLE schedule_versions (
  id INTEGER PRIMARY KEY,
  effective_from TEXT NOT NULL,           -- YYYY-MM-DD
  source_url TEXT NOT NULL
);
CREATE TABLE stations (
  id TEXT PRIMARY KEY,                    -- 'petaluma-downtown'
  name TEXT NOT NULL,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  sort_order INTEGER NOT NULL             -- 1 = Windsor (north) to 14 = Larkspur (south)
);
CREATE TABLE trips (
  id TEXT PRIMARY KEY,                    -- 'weekday-13'
  version_id INTEGER NOT NULL REFERENCES schedule_versions(id),
  day_type TEXT NOT NULL CHECK (day_type IN ('weekday', 'weekend')),
  direction TEXT NOT NULL CHECK (direction IN ('N', 'S')),
  number INTEGER NOT NULL,                -- train number printed in the timetable
  UNIQUE (version_id, day_type, number)
);
CREATE TABLE stop_times (
  trip_id TEXT NOT NULL REFERENCES trips(id),
  station_id TEXT NOT NULL REFERENCES stations(id),
  minutes INTEGER NOT NULL,               -- minutes after midnight, Pacific
  PRIMARY KEY (trip_id, station_id)
) WITHOUT ROWID;
CREATE TABLE service_exceptions (
  date TEXT PRIMARY KEY,                  -- YYYY-MM-DD
  service TEXT NOT NULL CHECK (service IN ('weekend', 'none')),
  label TEXT NOT NULL
);
