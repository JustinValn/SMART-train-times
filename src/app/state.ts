import type { Schedule } from "../shared/types";
import { USUAL_TRIP } from "./config";
import { closerOf, nearestStation, type LatLon } from "./geo";

export interface TripState {
  from: string;
  to: string;
  /** "usual": the usual trip, with GPS choosing the direction. "manual": chosen by hand or reversed with Swap. */
  mode: "usual" | "manual";
}

export interface StationState {
  id: string | null;
  /** "gps": follows the closest station. "manual": chosen from the menu. */
  mode: "gps" | "manual";
  /** Distance from the last known location, when there is one. */
  miles: number | null;
}

export interface AppState {
  trip: TripState;
  station: StationState;
  location: LatLon | null;
}

export type Action =
  | { type: "setFrom"; id: string }
  | { type: "setTo"; id: string }
  | { type: "swap" }
  | { type: "usualTrip" }
  | { type: "chooseStation"; id: string }
  | { type: "useMyLocation" }
  | { type: "location"; at: LatLon };

/** Starting state when the app opens: the usual trip in its last direction, the last station used. */
export function initialState(lastUsualFrom: string | null, lastStationId: string | null): AppState {
  const from = lastUsualFrom === USUAL_TRIP.b ? USUAL_TRIP.b : USUAL_TRIP.a;
  const to = from === USUAL_TRIP.a ? USUAL_TRIP.b : USUAL_TRIP.a;
  return {
    trip: { from, to, mode: "usual" },
    station: { id: lastStationId, mode: "gps", miles: null },
    location: null,
  };
}

function applyLocation(state: AppState, schedule: Schedule): AppState {
  const at = state.location;
  if (!at) return state;
  let { trip, station } = state;
  if (trip.mode === "usual") {
    const a = schedule.stations.find((s) => s.id === USUAL_TRIP.a);
    const b = schedule.stations.find((s) => s.id === USUAL_TRIP.b);
    if (a && b) {
      const start = closerOf(a, b, at);
      trip = { from: start.id, to: start.id === a.id ? b.id : a.id, mode: "usual" };
    }
  }
  if (station.mode === "gps") {
    const nearest = nearestStation(schedule.stations, at);
    station = { id: nearest.station.id, mode: "gps", miles: nearest.miles };
  } else if (station.id) {
    const chosen = schedule.stations.find((s) => s.id === station.id);
    if (chosen) station = { ...station, miles: nearestStation([chosen], at).miles };
  }
  return { ...state, trip, station };
}

export function reduce(state: AppState, action: Action, schedule: Schedule): AppState {
  switch (action.type) {
    case "setFrom":
      if (action.id === state.trip.to || action.id === state.trip.from) return state;
      return { ...state, trip: { ...state.trip, from: action.id, mode: "manual" } };
    case "setTo":
      if (action.id === state.trip.from || action.id === state.trip.to) return state;
      return { ...state, trip: { ...state.trip, to: action.id, mode: "manual" } };
    case "swap":
      return { ...state, trip: { from: state.trip.to, to: state.trip.from, mode: "manual" } };
    case "usualTrip": {
      // Restores the usual trip; GPS (the last known location) chooses the direction again.
      const base = initialState(state.trip.from === USUAL_TRIP.b ? USUAL_TRIP.b : USUAL_TRIP.a, null);
      return applyLocation({ ...state, trip: base.trip }, schedule);
    }
    case "chooseStation":
      return applyLocation({ ...state, station: { id: action.id, mode: "manual", miles: null } }, schedule);
    case "useMyLocation":
      return applyLocation({ ...state, station: { ...state.station, mode: "gps" } }, schedule);
    case "location":
      return applyLocation({ ...state, location: action.at }, schedule);
  }
}

/** Automatic location checks are only worth doing when something on screen follows location. */
export function needsLocation(state: AppState): boolean {
  return state.trip.mode === "usual" || state.station.mode === "gps";
}
