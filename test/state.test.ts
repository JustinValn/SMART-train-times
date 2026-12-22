import { beforeAll, describe, expect, it } from "vitest";
import type { Schedule } from "../src/shared/types";
import { initialState, needsLocation, reduce, type Action, type AppState } from "../src/app/state";
import { stationBoard } from "../src/app/schedule";
import { formatMinutes } from "../src/app/time";
import { loadSeedSchedule, pacific } from "./fixture";

let schedule: Schedule;
beforeAll(async () => {
  schedule = await loadSeedSchedule();
});

const at = (id: string) => {
  const s = schedule.stations.find((x) => x.id === id)!;
  return { lat: s.lat, lon: s.lon };
};
const run = (state: AppState, ...actions: Action[]) => actions.reduce((s, a) => reduce(s, a, schedule), state);

describe("app state", () => {
  it("first visit starts at San Rafael to Cotati with no station", () => {
    const s = initialState(null, null);
    expect(s.trip).toEqual({ from: "san-rafael", to: "cotati", mode: "usual" });
    expect(s.station.id).toBeNull();
  });

  it("restores the usual trip's last direction and the last station", () => {
    const s = initialState("cotati", "petaluma-north");
    expect(s.trip).toMatchObject({ from: "cotati", to: "san-rafael", mode: "usual" });
    expect(s.station).toMatchObject({ id: "petaluma-north", mode: "gps" });
  });

  it("GPS sets the usual trip's direction and the closest station", () => {
    const s = run(initialState(null, null), { type: "location", at: at("rohnert-park") });
    expect(s.trip).toMatchObject({ from: "cotati", to: "san-rafael", mode: "usual" });
    expect(s.station).toMatchObject({ id: "rohnert-park", mode: "gps" });
    expect(s.station.miles).toBeCloseTo(0, 5);
  });

  it("Swap reverses the trip, and My usual trip restores it", () => {
    let s = run(initialState(null, null), { type: "location", at: at("san-rafael") });
    s = run(s, { type: "swap" });
    expect(s.trip).toEqual({ from: "cotati", to: "san-rafael", mode: "manual" });
    s = run(s, { type: "usualTrip" });
    expect(s.trip).toEqual({ from: "san-rafael", to: "cotati", mode: "usual" });
  });

  it("A location update does not change a trip chosen by hand", () => {
    let s = run(initialState(null, null), { type: "setFrom", id: "petaluma-downtown" }, { type: "setTo", id: "larkspur" });
    expect(s.trip).toEqual({ from: "petaluma-downtown", to: "larkspur", mode: "manual" });
    s = run(s, { type: "location", at: at("cotati") });
    expect(s.trip).toEqual({ from: "petaluma-downtown", to: "larkspur", mode: "manual" });
    // ...nor a trip reversed with Swap.
    s = run(s, { type: "swap" }, { type: "location", at: at("larkspur") });
    expect(s.trip).toEqual({ from: "larkspur", to: "petaluma-downtown", mode: "manual" });
  });

  it("The same station cannot be chosen for both From and To", () => {
    const s0 = initialState(null, null); // san-rafael -> cotati
    expect(run(s0, { type: "setFrom", id: "cotati" })).toBe(s0);
    expect(run(s0, { type: "setTo", id: "san-rafael" })).toBe(s0);
  });

  it("a chosen station overrides GPS until Use my location", () => {
    let s = run(initialState(null, null), { type: "chooseStation", id: "windsor" });
    s = run(s, { type: "location", at: at("larkspur") });
    expect(s.station).toMatchObject({ id: "windsor", mode: "manual" });
    s = run(s, { type: "useMyLocation" });
    expect(s.station).toMatchObject({ id: "larkspur", mode: "gps" });
  });

  it("no location is needed while both the trip and the station were chosen by hand", () => {
    let s = initialState(null, null);
    expect(needsLocation(s)).toBe(true);
    s = run(s, { type: "swap" });
    expect(needsLocation(s)).toBe(true); // station still follows GPS
    s = run(s, { type: "chooseStation", id: "cotati" });
    expect(needsLocation(s)).toBe(false);
    s = run(s, { type: "usualTrip" });
    expect(needsLocation(s)).toBe(true);
  });

  it("With location denied, the station menu still gives correct times", () => {
    // Denied: no location action ever arrives. The user picks Petaluma Downtown from the menu.
    const s = run(initialState(null, null), { type: "chooseStation", id: "petaluma-downtown" });
    const now = pacific("2026-12-22T08:10");
    const south = stationBoard(schedule, s.station.id!, "S", now)!;
    expect(south.departures.slice(0, 3).map((d) => formatMinutes(d.depart))).toEqual(["8:11 AM", "8:43 AM", "9:47 AM"]);
  });
});
