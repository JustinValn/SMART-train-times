# SMART Next Train: spec

Draft 4, December 22, 2026

## Goal

Open the app on a phone and see, without tapping anything, when the next train leaves for your usual San Rafael and Cotati trip, plus the closest SMART station and its next trains. It is a personal project, so it has no accounts and no admin screen, and it must fit Cloudflare's free plan.

## What it does (version 1)

1. **Puts your usual trip first.** A card at the top shows the next train between San Rafael and Cotati, with its departure and arrival times. GPS sets the direction: the trip starts from whichever of the two stations is closer.
2. **Plans a trip between any two stations.** From and To menus on the same card cover all 14 stations. "My usual trip" goes back to San Rafael and Cotati.
3. **Lists later trains.** A "Later trains" dropdown on the trip card, and on each direction of the station list, opens every remaining train that day.
4. **Finds the closest station.** The app asks for GPS location, picks the nearest of the 14 stations by straight-line distance, and shows that distance.
5. **Shows that station's next trains both ways.** Below the trip card, it shows southbound (toward Larkspur) and northbound (toward Windsor) side by side. Each has the next departure as a countdown and a clock time, then the two after it.
6. **Lets you pick another station.** A station menu overrides GPS for this list. A "Use my location" button goes back.
7. **Knows what day it is.** It uses weekday, weekend and holiday service as SMART defines them.
8. **Works with a weak signal.** After the first visit it opens and counts down from saved data with no connection.

Not in version 1: live delays, whether you can reach the station in time, the ferry and bus connections printed in the timetable, fares, notifications, and looking up trains for a chosen future date.

## Main screen

```
MY USUAL TRIP
From [San Rafael v]   To [Cotati v]   [Swap]
  9 min      5:19 PM, arrives 6:06 PM   Train 34
  Then 5:51 PM, 6:23 PM
  [Later trains v]

CLOSEST STATION
San Rafael                    0.2 mi away
[Change station]     [Use my location]

SOUTHBOUND to Larkspur
  9 min      5:19 PM   Train 35
  Then 5:51 PM, 6:23 PM
  [Later trains v]

NORTHBOUND to Windsor
  9 min      5:19 PM   Train 34
  Then 5:51 PM, 6:23 PM
  [Later trains v]

Weekday schedule, effective April 12, 2026
Scheduled times, not live. [Official schedule]
```

This example is a weekday at 5:10 PM near San Rafael station. Opening "Later trains" on the trip card shows:

```
  6:55 PM, arrives 7:42 PM     Train 40
  7:27 PM, arrives 8:14 PM     Train 42
  7:59 PM, arrives 8:46 PM     Train 44
  9:03 PM, arrives 9:50 PM     Train 46
  10:07 PM, arrives 10:54 PM   Train 48
```

When another trip is chosen, the heading changes to "Trip". A "My usual trip" button appears then, and also after Swap.

| Situation | What the app shows |
|---|---|
| Finding location | The usual trip in its last direction and last station used, if there are any, marked "Finding your location" |
| Location denied, unavailable, or slower than 10 seconds | The usual trip in its last direction and station used, with a one-line reason. On a first visit, San Rafael to Cotati and the station menu. |
| More than 25 miles from every station | The nearest station and distance, plus "You're far from the SMART line" |
| No more trains today in one direction | "No more trains today", then the next service day's first trains with their day and times |
| No service today (such as Christmas) | "No SMART service today" and the holiday's name, then the next service day's first trains |
| At Windsor or Larkspur | Only the direction that departs. Trains ending there are not departures. |
| No connection and nothing saved | "Connect once to download the schedule" |

## Rules for your usual trip

- **Stations:** San Rafael and Cotati, kept as one setting in the front-end code so they are easy to change.
- **Starting station:** the closer of the two by straight-line distance, even when another station, such as Rohnert Park, is closer still.
- **When it shows:** each time the app is opened, so the usual trip is always the starting point.

## Rules for any trip

- **Choosing stations:** From and To each list all 14 stations, north to south. The station chosen in one menu is disabled in the other.
- **Direction:** worked out from `sort_order`. If To is further south, the trip is southbound, otherwise northbound.
- **Trains and arrival:** use trains in that direction. The departure is the train's time at From and the arrival is the same train's time at To. Every train stops at every station, so no transfers are needed.
- **Swap:** reverses From and To, for the usual trip or any other.
- **GPS:** sets the direction of the usual trip only. It never changes a trip chosen by hand or reversed with Swap.
- **Going back:** "My usual trip" restores San Rafael and Cotati, with GPS choosing the direction again. Closing the app does the same.
- **No trains left, or no service:** handled the same way as the station list.

## Rules for "Later trains"

- It starts closed, and lists every remaining train that day after the three already shown.
- Trip lists show departure, arrival and train number. Station lists show departure and train number.
- It is hidden when there is nothing more to list.
- When the card has moved on to the next service day, the dropdown lists the rest of that day's trains under its date.
- It stays open while the countdown updates, and closes when the trip or station changes.

## Rules for the next train

- **Time zone:** always use `America/Los_Angeles`, whatever the phone is set to.
- **Day type, in this order:** a matching row in `service_exceptions`, then Saturday or Sunday as `weekend`, otherwise `weekday`.
- **Next train:** the smallest `minutes` value at or after the current Pacific minute, for that station, direction and day type. A train leaving this minute shows "Now" and drops off when the minute ends.
- **After the last train:** step forward one date at a time, applying the day-type rule to each, until a date with service is found.
- **No overnight case:** every train in this timetable starts and finishes on the same date. The earliest leaves at 3:56 AM and the latest arrives at 11:21 PM.
- **Refresh:** recalculate every second while open, and immediately when the phone returns to the app. This uses the saved schedule and the last known location, so the countdown never triggers a location check.

## Rules for location checks

- **When:** once when the app opens, then at most once every 2 minutes while it is on screen. The interval is one setting in the code.
- **Paused:** no checks while the app is in the background or the phone is locked. On return, check only if the last one is more than 2 minutes old.
- **Not needed:** no automatic checks while both the trip and the station were chosen by hand, because nothing on screen uses location then.
- **On request:** "Use my location" checks immediately and asks for high accuracy.
- **Low power:** automatic checks use `getCurrentPosition` with `enableHighAccuracy: false`, `maximumAge` of 2 minutes and a 10-second timeout. Do not use `watchPosition`, which tracks continuously.
- **If a check fails:** keep the last known location and wait for the next one. If permission is denied, stop checking until "Use my location" is tapped.

## Architecture

One Cloudflare Worker serves the page and one API route. The page does the station and next-train calculations itself.

```
Phone browser  --->  Worker  --->  D1
 GPS, countdown       static files, /api/schedule     schedule tables
```

- **Front end:** TypeScript built with Vite, no UI framework. It is one screen, so a framework adds little.
- **Back end:** a Worker with static assets and a D1 binding, deployed with Wrangler.
- **API:** `GET /api/schedule` returns the newest schedule version already in effect, with its stations, trips, stop times and service exceptions. It returns an `ETag` and is cached for 1 hour.
- **Saved copy:** a service worker stores the page and the last schedule response. It shows the saved copy first, then updates it in the background.
- **Privacy:** location is used only in the browser. It is never sent to the Worker, logged or stored. The last station and the usual trip's last direction are kept in `localStorage`.
- **HTTPS:** browsers require it for GPS. The free `workers.dev` address already has it.

Doing the calculation on the phone means the countdown needs no repeat requests and keeps working in a dead spot.

### Free plan fit

| Limit (Workers Free) | Allowance | This app |
|---|---|---|
| Worker requests | 100,000 a day | About 1 each time the app is opened |
| Static files | Free, unlimited | The page itself |
| D1 rows read | 5 million a day | About 1,100 per uncached schedule request, so over 4,000 a day |
| D1 rows written | 100,000 a day | About 1,100 when a timetable is loaded, more counting indexes |
| D1 storage | 5 GB | Well under 1 MB |

Since September 1, 2026, D1 queries fail until midnight UTC once a daily limit is passed. The saved copy covers that case too.

## Database

```sql
CREATE TABLE schedule_versions (
  id INTEGER PRIMARY KEY,
  effective_from TEXT NOT NULL,           -- YYYY-MM-DD
  source_url TEXT NOT NULL
);
CREATE TABLE stations (
  id TEXT PRIMARY KEY,                    -- 'petaluma-downtown'
  name TEXT NOT NULL,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  sort_order INTEGER NOT NULL             -- 1 = Windsor (north) to 14 = Larkspur (south)
);
CREATE TABLE trips (
  id TEXT PRIMARY KEY,                    -- 'weekday-13'
  version_id INTEGER NOT NULL REFERENCES schedule_versions(id),
  day_type TEXT NOT NULL CHECK (day_type IN ('weekday', 'weekend')),
  direction TEXT NOT NULL CHECK (direction IN ('N', 'S')),
  number INTEGER NOT NULL,                -- train number printed in the timetable
  UNIQUE (version_id, day_type, number)
);
CREATE TABLE stop_times (
  trip_id TEXT NOT NULL REFERENCES trips(id),
  station_id TEXT NOT NULL REFERENCES stations(id),
  minutes INTEGER NOT NULL,               -- minutes after midnight, Pacific
  PRIMARY KEY (trip_id, station_id)
) WITHOUT ROWID;
CREATE TABLE service_exceptions (
  date TEXT PRIMARY KEY,                  -- YYYY-MM-DD
  service TEXT NOT NULL CHECK (service IN ('weekend', 'none')),
  label TEXT NOT NULL
);
```

`seed.sql`, delivered with this spec, fills these tables with 14 stations, 72 trips, 1,008 stop times and 13 holiday dates. Every train stops at every station.

Times are stored as minutes after midnight (8:11 AM is 491), so finding the next train is a number comparison. Day type is part of the trip because weekday and weekend trains reuse the same numbers.

### Stations

| # | Station | Latitude | Longitude |
|---|---|---|---|
| 1 | Windsor | 38.54853 | -122.81797 |
| 2 | Sonoma County Airport | 38.51 | -122.7842 |
| 3 | Santa Rosa North | 38.4553 | -122.7365 |
| 4 | Santa Rosa Downtown | 38.4377 | -122.7218 |
| 5 | Rohnert Park | 38.3472 | -122.7011 |
| 6 | Cotati | 38.3311 | -122.6911 |
| 7 | Petaluma North | 38.267786 | -122.655857 |
| 8 | Petaluma Downtown | 38.2374 | -122.6351 |
| 9 | Novato San Marin | 38.1208 | -122.5661 |
| 10 | Novato Downtown | 38.1063 | -122.5647 |
| 11 | Novato Hamilton | 38.0563 | -122.5239 |
| 12 | Marin Civic Center | 38.0016 | -122.5374 |
| 13 | San Rafael | 37.97083 | -122.5225 |
| 14 | Larkspur | 37.94785 | -122.51248 |

Coordinates come from each station's Wikipedia page. Check them on a map during the build.

### Holidays

| Date | Service |
|---|---|
| Dec 24, 2026 | Weekend schedule |
| Dec 25, 2026 | No service |
| Dec 31, 2026 | Weekend schedule |
| Jan 1, 2027 | No service |
| May 31, 2027 | Weekend schedule |
| Jul 4 and Jul 5, 2027 | Weekend schedule |
| Sep 6, 2027 (Labor Day) | Weekend schedule |
| Nov 25, 2027 | No service |
| Nov 26, 2027 | Weekend schedule |
| Dec 24, 2027 | Weekend schedule |
| Dec 25, 2027 | No service |
| Dec 31, 2027 | Weekend schedule |

SMART's page prints Labor Day 2027 as "Monday, September 7", but that Monday is September 6. The seed uses September 6. Confirm it before then. Holidays SMART does not list run the normal schedule for that day of the week.

## Updating the timetable

When SMART publishes a new timetable, add a new `schedule_versions` row with its start date, plus new trips and stop times, in a new SQL file run with Wrangler. The API switches on the start date by itself. Phones pick it up the next time they open with a connection. Add the next year's holidays each December.

## Done when

- [ ] Weekday, 8:10 AM, Petaluma Downtown: southbound 8:11, 8:43, 9:47 AM and northbound 8:16, 8:48, 9:20 AM.
- [ ] Weekend, 12:30 PM, San Rafael: southbound 12:48, 1:52, 2:56 PM and northbound 1:20, 2:24, 3:28 PM.
- [ ] Usual trip, weekday, 7:30 AM, nearer Cotati: 7:56 AM arriving 8:47 AM, then 8:28 and 9:32 AM.
- [ ] Usual trip, weekday, 5:10 PM, nearer San Rafael: 5:19 PM arriving 6:06 PM, then 5:51 and 6:23 PM.
- [ ] Usual trip, weekend, 12:30 PM, nearer San Rafael: 1:20 PM arriving 2:07 PM, then 2:24 and 3:28 PM.
- [ ] At Rohnert Park station, the trip starts from Cotati and the closest station is Rohnert Park.
- [ ] Swap reverses the trip, and "My usual trip" restores it.
- [ ] Petaluma Downtown to Larkspur, weekday, 9:00 AM: 9:47 AM arriving 10:30 AM, then 10:51 and 11:55 AM.
- [ ] Larkspur to Windsor, weekend, 6:00 PM: 6:33 PM arriving 7:54 PM, then 8:09 and 9:53 PM, with no "Later trains" dropdown.
- [ ] San Rafael to Cotati, weekday, 5:10 PM: "Later trains" lists 6:55, 7:27, 7:59, 9:03 and 10:07 PM.
- [ ] A location update does not change a trip chosen by hand.
- [ ] The same station cannot be chosen for both From and To.
- [ ] Thursday, December 24, 2026 uses the weekend schedule.
- [ ] December 24, 2026 at 11:00 PM, Cotati: skips Christmas and shows Saturday, December 26 at 7:34 AM southbound and 9:51 AM northbound.
- [ ] Windsor shows only southbound trains and Larkspur only northbound.
- [ ] A location of 38.2325, -122.6367 picks Petaluma Downtown.
- [ ] A phone set to New York time shows the same trains.
- [ ] With location denied, the station menu still gives correct times.
- [ ] In airplane mode after one visit, the app opens and counts down.
- [ ] Left open for 10 minutes, the app makes no more than 6 location checks, including the first.
- [ ] In the background for 10 minutes, it makes none, then one on return.
- [ ] No network request contains the user's location.

## Build order

1. Create the Worker and D1 database, then run the schema and `seed.sql`.
2. Build `/api/schedule`.
3. Write the day-type, next-train and trip functions, with the cases above as tests.
4. Build the screen with the trip card, station menu and "Later trains" dropdowns, then add GPS.
5. Add the saved copy for offline use, deploy, and try it at a station.

## Decisions

- **Usual trip:** San Rafael and Cotati, shown first (Justin, December 22, 2026).
- **Times:** the published timetable only, with no live delays (Justin, December 22, 2026).
- **Other trips:** any two stations can be chosen, with a dropdown for later trains (Justin, December 22, 2026).
- **Location checks:** every 2 minutes at most, not continuous (Justin, December 22, 2026).
- **Left out for now:** whether you can reach the station in time, and ferry and bus connections (Justin, December 22, 2026).

## Sources

- SMART printable schedule effective April 12, 2026, still the one linked on [SMART's schedule page](https://www.sonomamarintrain.org/schedules-fares) as of December 22, 2026
- [SMART holidays](https://www.sonomamarintrain.org/schedules-fares/holidays)
- [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) and the [D1 limit change](https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/)
