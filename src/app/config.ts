/** Your usual trip. GPS picks which of the two the trip starts from. */
export const USUAL_TRIP = { a: "san-rafael", b: "cotati" } as const;

/** Automatic location checks happen at most this often while the app is on screen. */
export const LOCATION_INTERVAL_MS = 2 * 60 * 1000;
/** A location check slower than this counts as failed. */
export const LOCATION_TIMEOUT_MS = 10 * 1000;
/** Beyond this distance from every station, say so. */
export const FAR_FROM_LINE_MILES = 25;

export const OFFICIAL_SCHEDULE_URL = "https://www.sonomamarintrain.org/schedules-fares";
export const SCHEDULE_URL = "/api/schedule";
