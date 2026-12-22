import { beforeAll, describe, expect, it } from "vitest";
import type { Schedule } from "../src/shared/types";
import { stationBoard, tripBoard } from "../src/app/schedule";
import { renderBoard } from "../src/app/ui";
import { loadSeedSchedule, pacific } from "./fixture";

let schedule: Schedule;
beforeAll(async () => {
  schedule = await loadSeedSchedule();
});

/** Visible text of the rendered HTML, with whitespace collapsed. */
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const nextBlock = (html: string) => {
  const start = html.indexOf('<div class="next');
  return text(html.slice(start, html.indexOf("</div>", start)));
};

describe("next-train labels", () => {
  it("trip card: countdown to the From station, then the arrival at To", () => {
    const b = tripBoard(schedule, "san-rafael", "cotati", pacific("2026-12-22T17:10"))!;
    const html = renderBoard(b, "hero", false, { from: "San Rafael", to: "Cotati" });
    expect(nextBlock(html)).toBe("Train arrives: 9 min 5:19 PM at San Rafael · Train 34 Arrives Cotati: 6:06 PM");
    expect(text(html)).toContain("Then 5:51 PM 6:23 PM");
  });

  it("station panel: countdown and time, no arrival line", () => {
    const b = stationBoard(schedule, "san-rafael", "S", pacific("2026-12-22T17:10"))!;
    const html = renderBoard(b, "tile", false);
    expect(nextBlock(html)).toBe("Train arrives: 9 min 5:19 PM · Train 35");
    expect(html).not.toContain("Arrives");
  });

  it("a train at this minute shows Now", () => {
    const b = stationBoard(schedule, "san-rafael", "S", pacific("2026-12-22T17:19"))!;
    expect(nextBlock(renderBoard(b, "tile", false))).toMatch(/^Train arrives: Now 5:19 PM/);
  });

  it("next service day: the clock time takes the countdown's place", () => {
    const now = pacific("2026-12-24T23:00");
    const trip = tripBoard(schedule, "cotati", "san-rafael", now)!;
    const tripHtml = renderBoard(trip, "hero", false, { from: "Cotati", to: "San Rafael" });
    expect(text(tripHtml)).toContain("No more trains today Saturday, December 26");
    expect(nextBlock(tripHtml)).toBe("Train arrives: 7:34 AM at Cotati · Train 1 Arrives San Rafael: 8:25 AM");

    const station = stationBoard(schedule, "cotati", "S", now)!;
    expect(nextBlock(renderBoard(station, "tile", false))).toBe("Train arrives: 7:34 AM Train 1");
  });

  it("Later trains rows show time, train and arrival on the trip card, time and train on tiles", () => {
    const now = pacific("2026-12-22T17:10");
    const trip = renderBoard(tripBoard(schedule, "san-rafael", "cotati", now)!, "hero", false, { from: "San Rafael", to: "Cotati" });
    const rows = [...trip.matchAll(/<li class="row">(.*?)<\/li>/g)].map((m) => text(m[1]));
    expect(rows).toEqual([
      "6:55 PM Train 40 arrives 7:42 PM",
      "7:27 PM Train 42 arrives 8:14 PM",
      "7:59 PM Train 44 arrives 8:46 PM",
      "9:03 PM Train 46 arrives 9:50 PM",
      "10:07 PM Train 48 arrives 10:54 PM",
    ]);
    const tile = renderBoard(stationBoard(schedule, "san-rafael", "S", now)!, "tile", false);
    expect(text(tile.match(/<li class="row">(.*?)<\/li>/)![1])).toMatch(/^\d{1,2}:\d\d [AP]M Train \d+$/);
  });

  it("station names are escaped", () => {
    const b = tripBoard(schedule, "san-rafael", "cotati", pacific("2026-12-22T17:10"))!;
    expect(renderBoard(b, "hero", false, { from: "<b>", to: "Cotati" })).toContain("at &#60;b&#62;");
  });
});
