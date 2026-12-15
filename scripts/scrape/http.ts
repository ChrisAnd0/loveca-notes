// The official card list is rendered client-side from this JSON API (the site's
// "bushiroad-card-manager" plugin, since its late-2026 rebuild). These are the same
// plain GETs the site's own page makes: no auth, no tokens.
const API_BASE = "https://llofficial-cardgame.com/manage/card-list-user";

// Identify honestly as a bot. SCRAPER_CONTACT (optional, set in .env.local) appends a
// contact address so the site's operators can reach us; leave it unset to omit it.
function userAgent(): string {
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

// endpoint is one of the API's actions: "createSearchForm", "list", "detail".
export async function getJson<T>(
  endpoint: string,
  params: Record<string, string | number> = {},
): Promise<T> {
  await throttle();
  const query = new URLSearchParams(
    Object.entries(params).map(([key, value]) => [key, String(value)]),
  );
  const url = `${API_BASE}/${endpoint}${query.size ? `?${query}` : ""}`;
  const res = await fetch(url, { headers: { "User-Agent": userAgent() } });
  if (!res.ok) {
    throw new Error(`GET ${url} failed: ${res.status} ${res.statusText}`);
  }
  return (await res.json()) as T;
}
