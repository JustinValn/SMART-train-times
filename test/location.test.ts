import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocationScheduler, type GeolocationLike } from "../src/app/location";

const MIN = 60_000;

function setup(opts: { needed?: () => boolean; fail?: number } = {}) {
  let visible = true;
  const calls: PositionOptions[] = [];
  const geolocation: GeolocationLike = {
    getCurrentPosition(ok, err, options) {
      calls.push(options);
      if (opts.fail) err({ code: opts.fail });
      else ok({ coords: { latitude: 38.2325, longitude: -122.6367 } });
    },
  };
  const failures: string[] = [];
  const scheduler = new LocationScheduler({
    geolocation,
    now: () => Date.now(),
    isVisible: () => visible,
    isNeeded: opts.needed ?? (() => true),
    onPosition: () => {},
    onFailure: (r) => failures.push(r),
  });
  return {
    scheduler,
    calls,
    failures,
    setVisible(v: boolean) {
      visible = v;
      scheduler.poke();
    },
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("location checks", () => {
  it("Left open for 10 minutes, makes no more than 6 checks, including the first", () => {
    const t = setup();
    t.scheduler.start();
    vi.advanceTimersByTime(10 * MIN);
    expect(t.calls.length).toBeGreaterThanOrEqual(5);
    expect(t.calls.length).toBeLessThanOrEqual(6);
  });

  it("automatic checks are low power", () => {
    const t = setup();
    t.scheduler.start();
    expect(t.calls[0]).toEqual({ enableHighAccuracy: false, maximumAge: 2 * MIN, timeout: 10_000 });
  });

  it("In the background for 10 minutes, makes none, then one on return", () => {
    const t = setup();
    t.scheduler.start();
    expect(t.calls).toHaveLength(1);
    t.setVisible(false);
    vi.advanceTimersByTime(10 * MIN);
    expect(t.calls).toHaveLength(1);
    t.setVisible(true);
    expect(t.calls).toHaveLength(2);
  });

  it("on a quick return, waits until the last check is 2 minutes old", () => {
    const t = setup();
    t.scheduler.start();
    vi.advanceTimersByTime(30_000);
    t.setVisible(false);
    vi.advanceTimersByTime(30_000);
    t.setVisible(true);
    expect(t.calls).toHaveLength(1);
    vi.advanceTimersByTime(MIN);
    expect(t.calls).toHaveLength(2);
  });

  it("makes no automatic checks while the trip and station were both chosen by hand", () => {
    let needed = true;
    const t = setup({ needed: () => needed });
    t.scheduler.start();
    needed = false;
    vi.advanceTimersByTime(10 * MIN);
    expect(t.calls).toHaveLength(1);
    needed = true;
    t.scheduler.poke();
    expect(t.calls).toHaveLength(2);
  });

  it("stops after a denial until Use my location is tapped, which asks for high accuracy", () => {
    const t = setup({ fail: 1 });
    t.scheduler.start();
    expect(t.failures).toEqual(["denied"]);
    vi.advanceTimersByTime(10 * MIN);
    t.setVisible(false);
    t.setVisible(true);
    expect(t.calls).toHaveLength(1);
    t.scheduler.requestNow();
    expect(t.calls).toHaveLength(2);
    expect(t.calls[1].enableHighAccuracy).toBe(true);
  });

  it("keeps checking on schedule after a timeout", () => {
    const t = setup({ fail: 3 });
    t.scheduler.start();
    vi.advanceTimersByTime(4 * MIN);
    expect(t.failures).toEqual(["timeout", "timeout", "timeout"]);
  });
});
