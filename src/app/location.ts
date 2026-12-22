import { LOCATION_INTERVAL_MS, LOCATION_TIMEOUT_MS } from "./config";

export interface GeolocationLike {
  getCurrentPosition(
    success: (pos: { coords: { latitude: number; longitude: number } }) => void,
    error: (err: { code: number; message?: string }) => void,
    options: PositionOptions,
  ): void;
}

export type LocationFailure = "denied" | "unavailable" | "timeout" | "unsupported";

export interface LocationSchedulerOptions {
  geolocation: GeolocationLike | null;
  now: () => number;
  isVisible: () => boolean;
  /** False while nothing on screen uses location (trip and station both chosen by hand). */
  isNeeded: () => boolean;
  onStart?: () => void;
  onPosition: (lat: number, lon: number) => void;
  onFailure: (reason: LocationFailure) => void;
  intervalMs?: number;
}

const PERMISSION_DENIED = 1;
const TIMEOUT = 3;

/**
 * Low-power location checks: once on open, then at most once per interval while visible.
 * Never uses watchPosition. Paused while hidden; on return, checks only if the last check is stale.
 */
export class LocationScheduler {
  private lastCheck = -Infinity;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inFlight = false;
  private denied = false;
  private readonly interval: number;

  constructor(private readonly o: LocationSchedulerOptions) {
    this.interval = o.intervalMs ?? LOCATION_INTERVAL_MS;
  }

  /** Call once when the app opens. */
  start(): void {
    this.poke();
  }

  /** Visibility changed, or what's on screen changed: check if a check is due, else wait for one. */
  poke(): void {
    this.clearTimer();
    if (!this.o.isVisible()) return;
    const age = this.o.now() - this.lastCheck;
    if (age > this.interval || this.lastCheck === -Infinity) this.check(false);
    else this.schedule(this.interval - age);
  }

  /** "Use my location": check right away with high accuracy, even after a denial. */
  requestNow(): void {
    this.denied = false;
    this.check(true);
  }

  get isDenied(): boolean {
    return this.denied;
  }

  private check(manual: boolean): void {
    this.clearTimer();
    if (!this.o.geolocation) {
      this.o.onFailure("unsupported");
      return;
    }
    if (!manual && (this.denied || !this.o.isNeeded())) {
      // Keep the cadence going so a check happens once location matters again.
      if (!this.denied) this.schedule(this.interval);
      return;
    }
    if (this.inFlight) return;
    this.inFlight = true;
    this.lastCheck = this.o.now();
    this.o.onStart?.();
    this.o.geolocation.getCurrentPosition(
      (pos) => {
        this.inFlight = false;
        this.o.onPosition(pos.coords.latitude, pos.coords.longitude);
      },
      (err) => {
        this.inFlight = false;
        if (err.code === PERMISSION_DENIED) {
          this.denied = true;
          this.clearTimer();
          this.o.onFailure("denied");
        } else {
          this.o.onFailure(err.code === TIMEOUT ? "timeout" : "unavailable");
        }
      },
      manual
        ? { enableHighAccuracy: true, maximumAge: 0, timeout: LOCATION_TIMEOUT_MS }
        : { enableHighAccuracy: false, maximumAge: this.interval, timeout: LOCATION_TIMEOUT_MS },
    );
    if (!this.denied) this.schedule(this.interval);
  }

  private schedule(ms: number): void {
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.o.isVisible()) this.check(false);
    }, ms);
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }
}
