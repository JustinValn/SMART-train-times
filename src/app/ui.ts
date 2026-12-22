import type { Schedule } from "../shared/types";
import { splitBoard, type Board, type ServiceDay } from "./schedule";
import { clockParts, countdownParts, formatDateFull, formatDayLong, formatMinutes, type CountdownPart } from "./time";

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** "hero": the trip card's big countdown. "tile": a station direction tile. */
export type Variant = "hero" | "tile";

/** Trip card only: station names for "at {from}" and "Arrives {to}". */
export type TripNames = { from: string; to: string };

const partsHtml = (parts: CountdownPart[]) =>
  parts
    .map((p) => `<span class="num">${p.text}</span>${p.unit ? `<span class="unit">${p.unit}</span>` : ""}`)
    .join(" ");

/** Holiday / next-day notice, then the next train: label, big countdown, time and train, arrival. */
export function renderNext(board: Board, variant: Variant, names?: TripNames): string {
  const { next } = splitBoard(board);
  const isToday = board.status === "today";
  let html = "";

  if (!isToday) {
    const notice =
      board.status === "no-service-today"
        ? `No SMART service today${board.today.label ? ` · ${escapeHtml(board.today.label)}` : ""}`
        : "No more trains today";
    const day = `${escapeHtml(formatDayLong(board.date))}${board.day.label ? ` · ${escapeHtml(board.day.label)}` : ""}`;
    html += `<div class="notice"><p class="notice-main">${notice}</p><p class="notice-day">${day}</p></div>`;
  }

  // "Train arrives:" counts down to the train reaching the From (or chosen) station.
  // On another day the date is shown above, so the clock time takes the countdown's place.
  const parts = isToday ? countdownParts(next.depart - board.nowMinute) : clockParts(next.depart);
  const place = (isToday ? formatMinutes(next.depart) : "") + (names ? `${isToday ? " " : ""}at ${escapeHtml(names.from)}` : "");
  // Tiles are narrow, so the train number gets its own line there (the separator is hidden by CSS).
  const when = place
    ? `<span class="when-place">${place}</span><span class="when-sep"> · </span><span class="when-train">Train ${next.trainNumber}</span>`
    : `<span class="when-train">Train ${next.trainNumber}</span>`;
  const arrival =
    names && next.arrive !== undefined
      ? `<p class="arrival">Arrives ${escapeHtml(names.to)}: <span class="t">${formatMinutes(next.arrive)}</span></p>`
      : "";

  html += `<div class="next next-${variant}${isToday && next.depart === board.nowMinute ? " now" : ""}">
    <p class="lead">Train arrives:</p>
    <p class="countdown">${partsHtml(parts)}</p>
    <p class="when">${when}</p>
    ${arrival}
  </div>`;
  return html;
}

/** The two trains after the next one, as pills, then the "Later trains" list. */
export function renderMore(board: Board, variant: Variant, laterOpen: boolean): string {
  const { then, later } = splitBoard(board);
  let html = "";
  if (then.length) {
    html += `<div class="then"><span class="then-label">Then</span>${then
      .map((d) => `<span class="time-pill">${formatMinutes(d.depart)}</span>`)
      .join("")}</div>`;
  }
  if (later.length) {
    const rows = later
      .map(
        (d) =>
          `<li class="row"><span class="r-time">${formatMinutes(d.depart)}</span><span class="r-train">Train ${d.trainNumber}</span>${
            variant === "hero" && d.arrive !== undefined
              ? `<span class="r-arrive">arrives ${formatMinutes(d.arrive)}</span>`
              : ""
          }</li>`,
      )
      .join("");
    const heading = board.status === "today" ? "" : `<p class="later-day">${escapeHtml(formatDayLong(board.date))}</p>`;
    html += `<details class="later"${laterOpen ? " open" : ""}><summary><span class="later-title">Later trains</span><span class="later-toggle" aria-hidden="true"></span></summary>${heading}<ul class="rows">${rows}</ul></details>`;
  }
  return html;
}

/** One whole board (used by tiles, and by tests). */
export function renderBoard(board: Board, variant: Variant, laterOpen: boolean, names?: TripNames): string {
  return renderNext(board, variant, names) + renderMore(board, variant, laterOpen);
}

export function renderFooter(schedule: Schedule, today: ServiceDay): string {
  const effective = `effective ${formatDateFull(schedule.version.effective_from)}`;
  // Plain text: the caller sets it with textContent.
  const label = today.label ? ` (${today.label})` : "";
  return today.service === "none"
    ? `No SMART service today${label}`
    : `${today.service === "weekday" ? "Weekday" : "Weekend"} schedule${label}, ${effective}`;
}

export const LOCATION_REASONS = {
  denied: "Location access is off.",
  timeout: "Location is taking too long.",
  unavailable: "Location isn't available right now.",
  unsupported: "This browser can't share location.",
} as const;
