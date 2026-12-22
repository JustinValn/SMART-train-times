import type { Schedule } from "../shared/types";
import { SCHEDULE_URL } from "./config";

/** The app's only network request: a plain GET with no query string, body or location. */
export async function fetchSchedule(fetchFn: typeof fetch = fetch): Promise<Schedule> {
  const res = await fetchFn(SCHEDULE_URL, { method: "GET", headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Schedule request failed: ${res.status}`);
  return (await res.json()) as Schedule;
}
