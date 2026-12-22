import { loadSchedule } from "./schedule-query";
import { pacificDate } from "../app/time";

interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
}

const CACHE_SECONDS = 3600;

async function sha1Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function withNotModified(request: Request, response: Response): Response {
  const etag = response.headers.get("ETag");
  const ifNoneMatch = request.headers.get("If-None-Match");
  if (etag && ifNoneMatch && ifNoneMatch.split(",").some((t) => t.trim() === etag)) {
    return new Response(null, { status: 304, headers: response.headers });
  }
  return response;
}

async function handleSchedule(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  // Edge cache keyed by URL only, so a cached copy serves everyone for an hour without touching D1.
  const cache = (caches as unknown as { default: Cache }).default;
  const cacheKey = new Request(new URL("/api/schedule", request.url).toString(), { method: "GET" });
  const cached = await cache.match(cacheKey);
  if (cached) return withNotModified(request, cached);

  const all = async (sql: string, ...params: unknown[]) =>
    (await env.DB.prepare(sql).bind(...params).all<Record<string, unknown>>()).results;

  let schedule;
  try {
    schedule = await loadSchedule(all, pacificDate(new Date()));
  } catch (err) {
    console.error("schedule query failed", err);
    return Response.json({ error: "Schedule unavailable" }, { status: 503 });
  }
  if (!schedule) return Response.json({ error: "No schedule in effect" }, { status: 404 });

  const body = JSON.stringify(schedule);
  const response = new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, max-age=${CACHE_SECONDS}`,
      ETag: `"${await sha1Hex(body)}"`,
    },
  });
  ctx.waitUntil(cache.put(cacheKey, response.clone()));
  return withNotModified(request, response);
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/schedule") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
      }
      return handleSchedule(request, env, ctx);
    }
    if (url.pathname.startsWith("/api/")) return new Response("Not found", { status: 404 });
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
