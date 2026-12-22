/** All schedule maths happens in Pacific time, whatever the phone is set to. */
export const TIME_ZONE = "America/Los_Angeles";

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export interface PacificNow {
  date: string; // YYYY-MM-DD
  minute: number; // minutes after midnight
  second: number;
}

export function pacificNow(instant: Date): PacificNow {
  const p: Record<string, string> = {};
  for (const part of partsFormatter.formatToParts(instant)) p[part.type] = part.value;
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    minute: Number(p.hour) * 60 + Number(p.minute),
    second: Number(p.second),
  };
}

export function pacificDate(instant: Date): string {
  return pacificNow(instant).date;
}

function utcNoon(date: string): Date {
  return new Date(`${date}T12:00:00Z`);
}

export function addDays(date: string, days: number): string {
  const d = utcNoon(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 0 = Sunday ... 6 = Saturday, for a calendar date. */
export function weekdayOf(date: string): number {
  return utcNoon(date).getUTCDay();
}

/** 491 -> "8:11 AM" */
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const suffix = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** "2026-12-26" -> "Saturday, December 26" */
export function formatDayLong(date: string): string {
  return utcNoon(date).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

/** "2026-04-12" -> "April 12, 2026" */
export function formatDateFull(date: string): string {
  return utcNoon(date).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

/** Minutes until a departure, as shown on the card. */
export function formatCountdown(minutesAway: number): string {
  if (minutesAway <= 0) return "Now";
  if (minutesAway < 60) return `${minutesAway} min`;
  const h = Math.floor(minutesAway / 60);
  const m = minutesAway % 60;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

export interface CountdownPart {
  text: string;
  unit?: string;
}

/**
 * The countdown split into big numbers and small units, for the hero layout:
 * 9 -> 9 min, 65 -> 1 hr 5 min, 0 -> Now.
 */
export function countdownParts(minutesAway: number): CountdownPart[] {
  if (minutesAway <= 0) return [{ text: "Now" }];
  if (minutesAway < 60) return [{ text: String(minutesAway), unit: "min" }];
  const h = Math.floor(minutesAway / 60);
  const m = minutesAway % 60;
  return m === 0 ? [{ text: String(h), unit: "hr" }] : [{ text: String(h), unit: "hr" }, { text: String(m), unit: "min" }];
}

/** A clock time split the same way: 454 -> 7:34 AM. */
export function clockParts(minutes: number): CountdownPart[] {
  const [time, suffix] = formatMinutes(minutes).split(" ");
  return [{ text: time, unit: suffix }];
}
