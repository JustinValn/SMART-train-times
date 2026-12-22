import "./style.css";
import type { Schedule } from "../shared/types";
import { fetchSchedule } from "./api";
import { FAR_FROM_LINE_MILES, OFFICIAL_SCHEDULE_URL } from "./config";
import { formatMiles } from "./geo";
import { LocationScheduler, type LocationFailure } from "./location";
import { serviceFor, stationBoard, tripBoard } from "./schedule";
import { initialState, needsLocation, reduce, type Action, type AppState } from "./state";
import { storage } from "./storage";
import { formatMinutes, pacificNow } from "./time";
import { LOCATION_REASONS, escapeHtml, renderBoard, renderFooter, renderMore, renderNext } from "./ui";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const el = {
  app: $("app"),
  offline: $("offline"),
  tripHeading: $("trip-heading"),
  usualBtn: $<HTMLButtonElement>("usual-btn"),
  from: $<HTMLSelectElement>("from"),
  to: $<HTMLSelectElement>("to"),
  swap: $<HTMLButtonElement>("swap"),
  tripStatus: $("trip-status"),
  tripBoard: $("trip-board"),
  tripMore: $("trip-more"),
  clock: $("clock"),
  stationHeading: $("station-heading"),
  stationName: $("station-name"),
  stationDistance: $("station-distance"),
  far: $("far"),
  stationSelect: $<HTMLSelectElement>("station-select"),
  useLocation: $<HTMLButtonElement>("use-location"),
  stationStatus: $("station-status"),
  directions: $("directions"),
  south: $("south"),
  north: $("north"),
  southBoard: $("south-board"),
  northBoard: $("north-board"),
  footer: $("footer-line"),
  official: $<HTMLAnchorElement>("official"),
};

let schedule: Schedule | null = storage.schedule();
let state: AppState = initialState(storage.usualFrom(), storage.lastStation());
let locStatus: "idle" | "finding" | "ok" | LocationFailure = "idle";

/** "Later trains" open state, reset whenever the trip or station changes. */
const laterOpen = { trip: false, south: false, north: false };
let tripKey = "";
let stationKey = "";

function dispatch(action: Action): void {
  if (!schedule) {
    if (action.type === "location") state = { ...state, location: action.at };
    return;
  }
  state = reduce(state, action, schedule);
  persist();
  render();
  scheduler.poke();
}

function persist(): void {
  if (state.trip.mode === "usual") storage.setUsualFrom(state.trip.from);
  if (state.station.id) storage.setLastStation(state.station.id);
}

const scheduler = new LocationScheduler({
  geolocation: "geolocation" in navigator ? navigator.geolocation : null,
  now: () => Date.now(),
  isVisible: () => document.visibilityState === "visible",
  isNeeded: () => needsLocation(state),
  onStart: () => {
    locStatus = "finding";
    render();
  },
  onPosition: (lat, lon) => {
    locStatus = "ok";
    dispatch({ type: "location", at: { lat, lon } });
  },
  onFailure: (reason) => {
    locStatus = reason;
    render();
  },
});

function fillStationMenus(s: Schedule): void {
  const options = s.stations.map((st) => `<option value="${st.id}">${escapeHtml(st.name)}</option>`).join("");
  el.from.innerHTML = options;
  el.to.innerHTML = options;
  el.stationSelect.innerHTML = `<option value="" disabled selected>Change station</option>${options}`;
}

function setHtml(node: HTMLElement, html: string): void {
  // Only touch the DOM when something changed, so open menus and focus are left alone.
  if (node.dataset.html !== html) {
    node.innerHTML = html;
    node.dataset.html = html;
  }
}

function renderClock(): void {
  el.clock.textContent = formatMinutes(pacificNow(new Date()).minute);
}

function render(): void {
  renderClock();
  if (!schedule) {
    el.app.hidden = true;
    return;
  }
  el.app.hidden = false;
  el.offline.hidden = true;
  const now = new Date();
  const s = schedule;
  const name = (id: string) => s.stations.find((x) => x.id === id)?.name ?? id;

  // ---- Trip card
  const { trip, station } = state;
  const isUsual = trip.mode === "usual";
  el.tripHeading.textContent = isUsual ? "My usual trip" : "Trip";
  el.usualBtn.hidden = isUsual;
  el.from.value = trip.from;
  el.to.value = trip.to;
  for (const o of el.from.options) o.disabled = o.value === trip.to;
  for (const o of el.to.options) o.disabled = o.value === trip.from;

  let tripNote = "";
  if (isUsual && !state.location) {
    if (locStatus === "finding" || locStatus === "idle") tripNote = "Finding your location";
    else if (locStatus !== "ok") tripNote = `${LOCATION_REASONS[locStatus]} Showing your last direction.`;
  }
  el.tripStatus.textContent = tripNote;
  el.tripStatus.hidden = !tripNote;

  const newTripKey = `${trip.from}>${trip.to}`;
  if (newTripKey !== tripKey) {
    tripKey = newTripKey;
    laterOpen.trip = false;
  }
  const tb = tripBoard(s, trip.from, trip.to, now);
  if (tb) {
    setHtml(el.tripBoard, renderNext(tb, "hero", { from: name(trip.from), to: name(trip.to) }));
    setHtml(el.tripMore, renderMore(tb, "hero", laterOpen.trip));
  } else {
    setHtml(el.tripBoard, `<div class="notice"><p class="notice-main">No trains found for this trip</p></div>`);
    setHtml(el.tripMore, "");
  }

  // ---- Station card
  const gps = station.mode === "gps";
  el.stationHeading.textContent = gps ? "Closest station" : "Station";
  el.stationName.textContent = station.id ? name(station.id) : "Choose a station";
  el.stationDistance.textContent = station.id && station.miles !== null ? formatMiles(station.miles) : "";
  el.far.hidden = !(gps && station.miles !== null && station.miles > FAR_FROM_LINE_MILES);

  let stationNote = "";
  if (gps && !state.location) {
    if (locStatus === "finding" || locStatus === "idle") stationNote = "Finding your location";
    else if (locStatus !== "ok") stationNote = `${LOCATION_REASONS[locStatus]} Pick a station from the menu.`;
  }
  el.stationStatus.textContent = stationNote;
  el.stationStatus.hidden = !stationNote;

  if (station.id !== stationKey) {
    stationKey = station.id ?? "";
    laterOpen.south = laterOpen.north = false;
  }
  el.directions.hidden = !station.id;
  if (station.id) {
    const south = stationBoard(s, station.id, "S", now);
    const north = stationBoard(s, station.id, "N", now);
    el.south.hidden = !south;
    el.north.hidden = !north;
    if (south) setHtml(el.southBoard, renderBoard(south, "tile", laterOpen.south));
    if (north) setHtml(el.northBoard, renderBoard(north, "tile", laterOpen.north));
  }

  // ---- Footer
  el.footer.textContent = renderFooter(s, serviceFor(s, pacificNow(now).date));
}

function showOffline(): void {
  el.app.hidden = true;
  el.offline.textContent = "Connect once to download the schedule";
  el.offline.hidden = false;
}

function onSchedule(fresh: Schedule): void {
  const first = !schedule;
  const changed = JSON.stringify(fresh) !== JSON.stringify(schedule);
  schedule = fresh;
  storage.setSchedule(fresh);
  if (first || changed) fillStationMenus(fresh);
  if (state.location) state = reduce(state, { type: "location", at: state.location }, fresh);
  render();
}

// ---- Events
el.from.addEventListener("change", () => dispatch({ type: "setFrom", id: el.from.value }));
el.to.addEventListener("change", () => dispatch({ type: "setTo", id: el.to.value }));
el.swap.addEventListener("click", () => dispatch({ type: "swap" }));
el.usualBtn.addEventListener("click", () => dispatch({ type: "usualTrip" }));
el.stationSelect.addEventListener("change", () => {
  const id = el.stationSelect.value;
  el.stationSelect.value = "";
  if (id) dispatch({ type: "chooseStation", id });
});
el.useLocation.addEventListener("click", () => {
  dispatch({ type: "useMyLocation" });
  scheduler.requestNow();
});
document.addEventListener(
  "toggle",
  (e) => {
    const t = e.target as HTMLElement;
    if (!(t instanceof HTMLDetailsElement)) return;
    const open = t.open;
    if (el.tripMore.contains(t)) laterOpen.trip = open;
    else if (el.southBoard.contains(t)) laterOpen.south = open;
    else if (el.northBoard.contains(t)) laterOpen.north = open;
  },
  true,
);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") render();
  scheduler.poke();
});

// ---- Start
el.official.href = OFFICIAL_SCHEDULE_URL;
if (schedule) {
  fillStationMenus(schedule);
  render();
}
fetchSchedule()
  .then(onSchedule)
  .catch(() => {
    if (!schedule) showOffline();
  });
setInterval(render, 1000);
scheduler.start();

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
