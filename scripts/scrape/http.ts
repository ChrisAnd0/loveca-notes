// The official card list is rendered client-side from this JSON API (the site's
// "bushiroad-card-manager" plugin, since its late-2026 rebuild). These are the same
// plain GETs the site's own page makes: no auth, no tokens.
const API_BASE = "https://llofficial-cardgame.com/manage/card-list-user";

// Identify honestly as a bot. SCRAPER_CONTACT (optional, set in .env.local) appends a
// contact address so the site's operators can reach us; leave it unset to omit it.
export function userAgent(): string {
  const contact = process.env.SCRAPER_CONTACT?.trim();
  return `LovecaNotesBot/0.2 (+https://lovecanotes.com; fan project card data mirror${contact ? `; contact ${contact}` : ""})`;
}

// Single official site, low traffic tool — space requests out rather than hammering it.
const REQUEST_DELAY_MS = 400;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let lastRequestAt = 0;

async function throttle() {
  const elapsed = Date.now() - lastRequestAt;
  if (elapsed < REQUEST_DELAY_MS) {
    await sleep(REQUEST_DELAY_MS - elapsed);
  }
  lastRequestAt = Date.now();
}

// Waits before each retry of a temporary failure. Growing gaps give a struggling server
// room to recover instead of retrying into it.
const RETRY_DELAYS_MS = [5_000, 15_000, 45_000];

// Temporary failures: the server erroring (5xx) or asking us to slow down (429).
// Anything else (a 404, say) won't fix itself, so it fails immediately.
function isTemporary(status: number) {
  return status >= 500 || status === 429;
}

// endpoint is one of the API's actions: "createSearchForm", "list", "detail".
export async function getJson<T>(
  endpoint: string,
  params: Record<string, string | number> = {},
): Promise<T> {
  const query = new URLSearchParams(
    Object.entries(params).map(([key, value]) => [key, String(value)]),
  );
  const url = `${API_BASE}/${endpoint}${query.size ? `?${query}` : ""}`;

  for (let attempt = 0; ; attempt++) {
    await throttle();
    let failure: string;
    try {
      const res = await fetch(url, { headers: { "User-Agent": userAgent() } });
      if (res.ok) return (await res.json()) as T;
      failure = `${res.status} ${res.statusText}`;
      if (!isTemporary(res.status)) throw new Error(`GET ${url} failed: ${failure}`);
    } catch (err) {
      // fetch itself throws on network errors (connection reset, DNS, ...): also temporary.
      if (err instanceof Error && err.message.startsWith("GET ")) throw err;
      failure = err instanceof Error ? err.message : String(err);
    }
    const delay = RETRY_DELAYS_MS[attempt];
    if (delay === undefined) {
      throw new Error(`GET ${url} failed after ${attempt + 1} attempts: ${failure}`);
    }
    console.warn(`  ↻ ${failure} on ${endpoint}; retrying in ${delay / 1000}s`);
    await sleep(delay);
  }
}
