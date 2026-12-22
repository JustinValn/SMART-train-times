import { beforeAll, describe, expect, it } from "vitest";
import type { Schedule } from "../src/shared/types";
import { serviceFor, splitBoard, stationBoard, tripBoard } from "../src/app/schedule";
import { formatDayLong, formatMinutes, pacificNow } from "../src/app/time";
import { closerOf, nearestStation } from "../src/app/geo";
import { USUAL_TRIP } from "../src/app/config";
import { loadSeedSchedule, pacific, seededDb } from "./fixture";

let schedule: Schedule;
beforeAll(async () => {
  schedule = await loadSeedSchedule();
});

// Reference dates. Tuesday Dec 22 2026 is a plain weekday; Sunday Dec 27 2026 a plain weekend day.
const WEEKDAY = "2026-12-22";
const WEEKEND = "2026-12-27";

const times = (deps: { depart: number }[]) => deps.map((d) => formatMinutes(d.depart));
const first3 = (b: ReturnType<typeof stationBoard>) => times(b!.departures.slice(0, 3));
const st = (id: string) => schedule.stations.find((s) => s.id === id)!;

describe("seed data and API shape", () => {
  it("has the row counts the spec promises", () => {
    expect(schedule.stations).toHaveLength(14);
    expect(schedule.trips).toHaveLength(72);
    expect(schedule.trips.reduce((n, t) => n + Object.keys(t.times).length, 0)).toBe(1008);
    expect(schedule.exceptions).toHaveLength(13);
    expect(schedule.version.effective_from).toBe("2026-04-12");
  });

  it("lists stations north to south", () => {
    expect(schedule.stations[0].id).toBe("windsor");
    expect(schedule.stations[13].id).toBe("larkspur");
  });

  it("every train stops at every station", () => {
    for (const t of schedule.trips) expect(Object.keys(t.times)).toHaveLength(14);
  });

  it("no train crosses midnight", () => {
    for (const t of schedule.trips) for (const m of Object.values(t.times)) expect(m).toBeLessThan(24 * 60);
  });

  it("returns no schedule before the first version took effect", async () => {
    const { loadSchedule } = await import("../src/worker/schedule-query");
    const db = seededDb();
    const none = await loadSchedule(async (sql, ...p) => db.prepare(sql).all(...(p as never[])) as never, "2026-01-01");
    expect(none).toBeNull();
  });

  it("picks the newest version already in effect", async () => {
    const { loadSchedule } = await import("../src/worker/schedule-query");
    const db = seededDb();
    db.exec(
      "INSERT INTO schedule_versions VALUES (2, '2027-03-01', 'x'); INSERT INTO trips VALUES ('v2-weekday-1', 2, 'weekday', 'S', 1);",
    );
    const q = async (sql: string, ...p: unknown[]) => db.prepare(sql).all(...(p as never[])) as never;
    expect((await loadSchedule(q, "2027-02-28"))!.version.id).toBe(1);
    const v2 = (await loadSchedule(q, "2027-03-01"))!;
    expect(v2.version.id).toBe(2);
    expect(v2.trips.map((t) => t.id)).toEqual(["v2-weekday-1"]);
  });
});

describe("day type", () => {
  it("Thursday, December 24, 2026 uses the weekend schedule", () => {
    expect(serviceFor(schedule, "2026-12-24")).toMatchObject({ service: "weekend", label: "Christmas Eve" });
  });
  it("Christmas has no service", () => {
    expect(serviceFor(schedule, "2026-12-25")).toMatchObject({ service: "none", label: "Christmas Day" });
  });
  it("plain weekdays and weekends", () => {
    expect(serviceFor(schedule, WEEKDAY).service).toBe("weekday");
    expect(serviceFor(schedule, "2026-12-26").service).toBe("weekend");
    expect(serviceFor(schedule, WEEKEND).service).toBe("weekend");
  });
});

describe("station boards (Done when)", () => {
  it("Weekday, 8:10 AM, Petaluma Downtown", () => {
    const now = pacific(`${WEEKDAY}T08:10`);
    expect(first3(stationBoard(schedule, "petaluma-downtown", "S", now))).toEqual(["8:11 AM", "8:43 AM", "9:47 AM"]);
    expect(first3(stationBoard(schedule, "petaluma-downtown", "N", now))).toEqual(["8:16 AM", "8:48 AM", "9:20 AM"]);
  });

  it("Weekend, 12:30 PM, San Rafael", () => {
    const now = pacific(`${WEEKEND}T12:30`);
    expect(first3(stationBoard(schedule, "san-rafael", "S", now))).toEqual(["12:48 PM", "1:52 PM", "2:56 PM"]);
    expect(first3(stationBoard(schedule, "san-rafael", "N", now))).toEqual(["1:20 PM", "2:24 PM", "3:28 PM"]);
  });

  it("December 24, 2026 at 11:00 PM, Cotati skips Christmas to Saturday, December 26", () => {
    const now = pacific("2026-12-24T23:00");
    const s = stationBoard(schedule, "cotati", "S", now)!;
    const n = stationBoard(schedule, "cotati", "N", now)!;
    for (const b of [s, n]) {
      expect(b.status).toBe("no-more-today");
      expect(b.date).toBe("2026-12-26");
      expect(formatDayLong(b.date)).toBe("Saturday, December 26");
    }
    expect(formatMinutes(s.departures[0].depart)).toBe("7:34 AM");
    expect(formatMinutes(n.departures[0].depart)).toBe("9:51 AM");
  });

  it("on Christmas Day it says there is no service and shows December 26", () => {
    const b = stationBoard(schedule, "cotati", "S", pacific("2026-12-25T10:00"))!;
    expect(b.status).toBe("no-service-today");
    expect(b.today.label).toBe("Christmas Day");
    expect(b.date).toBe("2026-12-26");
  });

  it("Windsor shows only southbound trains and Larkspur only northbound", () => {
    const now = pacific(`${WEEKDAY}T08:00`);
    expect(stationBoard(schedule, "windsor", "N", now)).toBeNull();
    expect(stationBoard(schedule, "windsor", "S", now)).not.toBeNull();
    expect(stationBoard(schedule, "larkspur", "S", now)).toBeNull();
    expect(stationBoard(schedule, "larkspur", "N", now)).not.toBeNull();
  });

  it("a train leaving this minute is still listed, and drops off when the minute ends", () => {
    const at = stationBoard(schedule, "petaluma-downtown", "S", pacific(`${WEEKDAY}T08:11`))!;
    expect(formatMinutes(at.departures[0].depart)).toBe("8:11 AM");
    expect(at.departures[0].depart - at.nowMinute).toBe(0);
    const after = stationBoard(schedule, "petaluma-downtown", "S", pacific(`${WEEKDAY}T08:12`))!;
    expect(formatMinutes(after.departures[0].depart)).toBe("8:43 AM");
  });
});

describe("trips (Done when)", () => {
  const trip = (from: string, to: string, at: string) => {
    const b = tripBoard(schedule, from, to, pacific(at))!;
    const { next, then, later } = splitBoard(b);
    return {
      next: `${formatMinutes(next.depart)} arriving ${formatMinutes(next.arrive!)}`,
      then: times(then),
      later: times(later),
      board: b,
    };
  };

  it("Usual trip, weekday, 7:30 AM, nearer Cotati", () => {
    const r = trip("cotati", "san-rafael", `${WEEKDAY}T07:30`);
    expect(r.next).toBe("7:56 AM arriving 8:47 AM");
    expect(r.then).toEqual(["8:28 AM", "9:32 AM"]);
  });

  it("Usual trip, weekday, 5:10 PM, nearer San Rafael", () => {
    const r = trip("san-rafael", "cotati", `${WEEKDAY}T17:10`);
    expect(r.next).toBe("5:19 PM arriving 6:06 PM");
    expect(r.then).toEqual(["5:51 PM", "6:23 PM"]);
  });

  it("Usual trip, weekend, 12:30 PM, nearer San Rafael", () => {
    const r = trip("san-rafael", "cotati", `${WEEKEND}T12:30`);
    expect(r.next).toBe("1:20 PM arriving 2:07 PM");
    expect(r.then).toEqual(["2:24 PM", "3:28 PM"]);
  });

  it("Petaluma Downtown to Larkspur, weekday, 9:00 AM", () => {
    const r = trip("petaluma-downtown", "larkspur", `${WEEKDAY}T09:00`);
    expect(r.next).toBe("9:47 AM arriving 10:30 AM");
    expect(r.then).toEqual(["10:51 AM", "11:55 AM"]);
  });

  it("Larkspur to Windsor, weekend, 6:00 PM, with no Later trains", () => {
    const r = trip("larkspur", "windsor", `${WEEKEND}T18:00`);
    expect(r.next).toBe("6:33 PM arriving 7:54 PM");
    expect(r.then).toEqual(["8:09 PM", "9:53 PM"]);
    expect(r.later).toEqual([]);
  });

  it("San Rafael to Cotati, weekday, 5:10 PM: Later trains", () => {
    const r = trip("san-rafael", "cotati", `${WEEKDAY}T17:10`);
    expect(r.later).toEqual(["6:55 PM", "7:27 PM", "7:59 PM", "9:03 PM", "10:07 PM"]);
    const b = r.board.departures.slice(3);
    expect(b.map((d) => `${formatMinutes(d.depart)}, arrives ${formatMinutes(d.arrive!)} Train ${d.trainNumber}`)).toEqual([
      "6:55 PM, arrives 7:42 PM Train 40",
      "7:27 PM, arrives 8:14 PM Train 42",
      "7:59 PM, arrives 8:46 PM Train 44",
      "9:03 PM, arrives 9:50 PM Train 46",
      "10:07 PM, arrives 10:54 PM Train 48",
    ]);
  });

  it("the same station cannot be a trip", () => {
    expect(tripBoard(schedule, "cotati", "cotati", pacific(`${WEEKDAY}T09:00`))).toBeNull();
  });
});

describe("location (Done when)", () => {
  it("A location of 38.2325, -122.6367 picks Petaluma Downtown", () => {
    expect(nearestStation(schedule.stations, { lat: 38.2325, lon: -122.6367 }).station.id).toBe("petaluma-downtown");
  });

  it("At Rohnert Park station, the trip starts from Cotati and the closest station is Rohnert Park", () => {
    const here = { lat: st("rohnert-park").lat, lon: st("rohnert-park").lon };
    expect(closerOf(st(USUAL_TRIP.a), st(USUAL_TRIP.b), here).id).toBe("cotati");
    expect(nearestStation(schedule.stations, here).station.id).toBe("rohnert-park");
  });
});

describe("time zone", () => {
  it(`uses Pacific time whatever the process zone is (TZ=${process.env.TZ ?? "system"})`, () => {
    const now = pacific(`${WEEKDAY}T08:10`);
    expect(pacificNow(now)).toEqual({ date: WEEKDAY, minute: 490, second: 0 });
    // 11:30 PM Pacific is already the next day in New York; the board must still be Pacific "today".
    const late = pacific(`${WEEKDAY}T23:30`);
    expect(pacificNow(late).date).toBe(WEEKDAY);
  });

  it("really runs in the configured process zone", () => {
    const offset = new Date("2026-12-22T12:00:00Z").getTimezoneOffset();
    if (process.env.TZ === "America/New_York") expect(offset).toBe(300);
    if (process.env.TZ === "America/Los_Angeles") expect(offset).toBe(480);
  });

  it("A phone set to New York time shows the same trains", () => {
    const b = stationBoard(schedule, "petaluma-downtown", "S", pacific(`${WEEKDAY}T23:30`))!;
    // After the last train, the board moves to the next Pacific service day, not New York's.
    expect(b.status).toBe("no-more-today");
    expect(b.date).toBe("2026-12-23");
  });
});
