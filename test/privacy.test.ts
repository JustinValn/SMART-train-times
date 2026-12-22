import { describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { fetchSchedule } from "../src/app/api";

describe("privacy", () => {
  it("the schedule request is a bare GET /api/schedule with no body", async () => {
    const fetchFn = vi.fn(async () => new Response("{}", { status: 200 }));
    await fetchSchedule(fetchFn as unknown as typeof fetch);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/schedule");
    expect(init.method).toBe("GET");
    expect(init.body).toBeUndefined();
  });

  it("No network request contains the user's location: only api.ts calls fetch, and nothing uses watchPosition", () => {
    const dir = new URL("../src/app/", import.meta.url);
    for (const f of readdirSync(dir)) {
      // Ignore comments, which may mention what the code deliberately avoids.
      const src = readFileSync(new URL(f, dir), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      expect(src, f).not.toMatch(/watchPosition|sendBeacon|XMLHttpRequest|WebSocket/);
      if (f !== "api.ts") expect(src, f).not.toMatch(/\bfetch\(/);
    }
  });
});
