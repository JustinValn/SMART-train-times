import type { DayType, Direction, Schedule, Station, Trip } from "../shared/types";
import { addDays, pacificNow, weekdayOf } from "./time";

export interface ServiceDay {
  date: string;
  service: DayType | "none";
  /** Holiday name when a service_exceptions row applies. */
  label?: string;
}

/** Day type, in this order: a service_exceptions row, then Saturday/Sunday as weekend, else weekday. */
export function serviceFor(schedule: Schedule, date: string): ServiceDay {
  const exception = schedule.exceptions.find((e) => e.date === date);
  if (exception) return { date, service: exception.service, label: exception.label };
  const dow = weekdayOf(date);
  return { date, service: dow === 0 || dow === 6 ? "weekend" : "weekday" };
}

export interface Departure {
  trainNumber: number;
  tripId: string;
  depart: number; // minutes after midnight
  arrive?: number; // trip boards only
}

export interface Board {
  /** The date the departures belong to (today, or the next service day). */
  date: string;
  /** Today's service, used to explain why the board moved to another day. */
  today: ServiceDay;
  /** Service on `date`. */
  day: ServiceDay;
  /** Current Pacific minute, for countdowns when `date` is today. */
  nowMinute: number;
  /** "today": trains still to come today; "no-more-today" / "no-service-today": moved to `date`. */
  status: "today" | "no-more-today" | "no-service-today";
  /** Every remaining departure on `date`, earliest first. */
  departures: Departure[];
}

type Picker = (trip: Trip) => Departure | null;

const MAX_DAYS_AHEAD = 14;

function departuresOn(schedule: Schedule, dayType: DayType, pick: Picker, fromMinute: number): Departure[] {
  const out: Departure[] = [];
  for (const trip of schedule.trips) {
    if (trip.day_type !== dayType) continue;
    const dep = pick(trip);
    if (dep && dep.depart >= fromMinute) out.push(dep);
  }
  return out.sort((a, b) => a.depart - b.depart || a.trainNumber - b.trainNumber);
}

/**
 * Remaining departures today; if there are none, steps forward one date at a time
 * until a date with service (and departures) is found. Returns null if the picker
 * never matches anything (for example the direction that ends at a terminal).
 */
function board(schedule: Schedule, now: Date, pick: Picker): Board | null {
  const { date: todayDate, minute } = pacificNow(now);
  const today = serviceFor(schedule, todayDate);

  if (today.service !== "none") {
    const departures = departuresOn(schedule, today.service, pick, minute);
    if (departures.length > 0) {
      return { date: todayDate, today, day: today, nowMinute: minute, status: "today", departures };
    }
  }
  for (let i = 1; i <= MAX_DAYS_AHEAD; i++) {
    const date = addDays(todayDate, i);
    const day = serviceFor(schedule, date);
    if (day.service === "none") continue;
    const departures = departuresOn(schedule, day.service, pick, 0);
    if (departures.length === 0) continue;
    return {
      date,
      today,
      day,
      nowMinute: minute,
      status: today.service === "none" ? "no-service-today" : "no-more-today",
      departures,
    };
  }
  return null;
}

/** A trip departs a station only if it has a later stop (trains ending there are not departures). */
function departsFrom(trip: Trip, stationId: string): number | null {
  const t = trip.times[stationId];
  if (t === undefined) return null;
  for (const other of Object.values(trip.times)) if (other > t) return t;
  return null;
}

/** Next trains from one station in one direction (S = toward Larkspur, N = toward Windsor). */
export function stationBoard(schedule: Schedule, stationId: string, direction: Direction, now: Date): Board | null {
  return board(schedule, now, (trip) => {
    if (trip.direction !== direction) return null;
    const depart = departsFrom(trip, stationId);
    return depart === null ? null : { trainNumber: trip.number, tripId: trip.id, depart };
  });
}

export function stationById(schedule: Schedule, id: string): Station | undefined {
  return schedule.stations.find((s) => s.id === id);
}

/** Southbound if To is further south (higher sort_order), otherwise northbound. */
export function tripDirection(schedule: Schedule, fromId: string, toId: string): Direction {
  const from = stationById(schedule, fromId);
  const to = stationById(schedule, toId);
  if (!from || !to) throw new Error(`Unknown station ${fromId} or ${toId}`);
  return to.sort_order > from.sort_order ? "S" : "N";
}

/** Next trains from one station to another: departure at From, arrival on the same train at To. */
export function tripBoard(schedule: Schedule, fromId: string, toId: string, now: Date): Board | null {
  if (fromId === toId) return null;
  const direction = tripDirection(schedule, fromId, toId);
  return board(schedule, now, (trip) => {
    if (trip.direction !== direction) return null;
    const depart = trip.times[fromId];
    const arrive = trip.times[toId];
    if (depart === undefined || arrive === undefined || arrive <= depart) return null;
    return { trainNumber: trip.number, tripId: trip.id, depart, arrive };
  });
}

/** Splits a board into the next train, the two after it, and the "Later trains" list. */
export function splitBoard(b: Board): { next: Departure; then: Departure[]; later: Departure[] } {
  return { next: b.departures[0], then: b.departures.slice(1, 3), later: b.departures.slice(3) };
}
