import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadSchedule } from "../src/worker/schedule-query";
import type { Schedule } from "../src/shared/types";

const root = fileURLToPath(new URL("..", import.meta.url));

/** schema.sql + the delivered seed.sql, in an in-memory SQLite database. */
export function seededDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(`${root}db/schema.sql`, "utf8"));
  db.exec(readFileSync(`${root}seed.sql`, "utf8"));
  return db;
}

/** The same JSON /api/schedule returns, built with the Worker's own query code. */
export async function loadSeedSchedule(today = "2026-12-22"): Promise<Schedule> {
  const db = seededDb();
  const schedule = await loadSchedule(
    async (sql, ...params) => db.prepare(sql).all(...(params as never[])) as Record<string, unknown>[],
    today,
  );
  if (!schedule) throw new Error("no schedule in effect");
  return schedule;
}

/** A Pacific wall-clock time as an instant. December/winter dates are PST (UTC-8), summer PDT (UTC-7). */
export function pacific(local: string): Date {
  // Try both offsets and keep the one that maps back to the requested wall-clock time.
  for (const offset of ["-08:00", "-07:00"]) {
    const d = new Date(`${local}:00${offset}`);
    const back = d.toLocaleString("sv-SE", { timeZone: "America/Los_Angeles" }).slice(0, 16).replace(" ", "T");
    if (back === local) return d;
  }
  throw new Error(`bad Pacific time ${local}`);
}
