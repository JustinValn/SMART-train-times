# SMART Next Train

Next SMART train for your usual San Rafael ⇄ Cotati trip, plus the closest station's next trains both ways. See `spec.md`.

## Run it locally

```sh
npm install
npm run db:local     # create the tables and load seed.sql into the local D1 (run once)
npm run dev          # build the page and serve it with the Worker at http://localhost:8787
npm test             # unit tests, run once in Pacific time and once in New York time
```

`npm run dev` uses Wrangler's local D1 (in `.wrangler/state`), so no Cloudflare account is needed. After changing front-end code, stop it and run `npm run dev` again; it rebuilds `dist/` first.

To try GPS on your phone over Wi-Fi, the page needs HTTPS (browsers only allow location on secure pages, and `localhost` counts as secure). On a computer, Chrome DevTools → **Sensors** lets you set a fake location, and **Network → Offline** lets you test the saved copy.

## Deploying (your steps)

1. `npx wrangler login`
2. `npx wrangler d1 create smart-train`, then paste the printed `database_id` into `wrangler.jsonc`, replacing the all-zeros placeholder.
3. `npm run db:remote`: creates the tables and loads `seed.sql` into the real database. Run it only once, because the inserts fail if the rows already exist.
4. `npm run deploy`: builds the page and deploys the Worker and static files to `*.workers.dev`.

## Where things are

| Path | What |
|---|---|
| `db/schema.sql` | Tables, copied from the spec |
| `seed.sql` | Timetable data, unchanged |
| `src/worker/` | Worker: `GET /api/schedule` (ETag, 1-hour cache); everything else is static files |
| `src/app/config.ts` | Usual trip stations, location-check interval, timeouts |
| `src/app/schedule.ts` | Day type, next trains, trips, rolling over to the next service day |
| `src/app/location.ts` | Low-power location checks: at most every 2 minutes, paused in the background |
| `src/app/state.ts` | Trip and station state: Swap, "My usual trip", manual choices vs. GPS |
| `public/sw.js` | Offline copy of the page and schedule |
| `test/` | Tests built from the spec's "Done when" list, run against the real `seed.sql` |

## New timetable

Add a SQL file with a new `schedule_versions` row (its `effective_from` date) plus its trips and stop times, then run it with `npx wrangler d1 execute smart-train --remote --file <file>`. The API switches over on that date. Add the next year's holidays to `service_exceptions` each December.
