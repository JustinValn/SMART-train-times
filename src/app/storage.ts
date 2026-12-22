import type { Schedule } from "../shared/types";

// Only the last station and the usual trip's last direction are kept, plus a copy of the
// (public) schedule. Location itself is never stored.
const KEYS = {
  station: "smart.lastStation",
  usualFrom: "smart.usualFrom",
  schedule: "smart.schedule",
} as const;

function get(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function set(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage full or blocked: the app still works, it just won't remember.
  }
}

export const storage = {
  lastStation: () => get(KEYS.station),
  setLastStation: (id: string) => set(KEYS.station, id),
  usualFrom: () => get(KEYS.usualFrom),
  setUsualFrom: (id: string) => set(KEYS.usualFrom, id),
  schedule(): Schedule | null {
    const raw = get(KEYS.schedule);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as Schedule;
    } catch {
      return null;
    }
  },
  setSchedule: (s: Schedule) => set(KEYS.schedule, JSON.stringify(s)),
};
