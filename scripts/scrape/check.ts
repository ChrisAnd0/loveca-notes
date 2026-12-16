// Verifies the database against the official site and our card rules. Run after a scrape:
//   npm run scrape:check
// Read-only. Costs about one list request per 100 cards on the site (no detail requests).
// Exits with code 1 if any FAIL check fails; NOTE lines are informational.
import "dotenv/config";
import { config as loadEnvLocal } from "dotenv";
loadEnvLocal({ path: ".env.local", override: true, quiet: true });

import { getJson } from "./http";
import { getAdminClient } from "./supabase";

type SiteListItem = { card_number: string; expansion: string };
type CardRow = {
  card_number: string;
  card_stem: string;
  card_type: "member" | "live" | "energy";
  rarity: string | null;
  is_parallel: boolean;
  cost: number | null;
  score: number | null;
  series: string[] | null;
  text_jp: string | null;
  image_url: string | null;
  expansion_id: string;
};

// The card number minus its rarity suffix: what makes cards "the same card" for
// deckbuilding. PL!N-sd1-001-SD and PL!N-sd1-001-P share the stem PL!N-sd1-001.
// Must match card_stem_of() in supabase/migrations/0009_card_translations.sql; the
// "Translations" checks below verify that it does.
const stemOf = (cardNumber: string) => cardNumber.replace(/-[^-]+$/, "");

let failures = 0;
function check(label: string, problems: string[]) {
  if (problems.length === 0) {
    console.log(`  ok    ${label}`);
  } else {
    failures++;
    console.log(`  FAIL  ${label}: ${problems.length}`);
    for (const p of problems.slice(0, 8)) console.log(`          ${p}`);
    if (problems.length > 8) console.log(`          … and ${problems.length - 8} more`);
  }
}
function note(label: string, items: string[]) {
  console.log(`  note  ${label}: ${items.length}${items.length ? `  e.g. ${items.slice(0, 4).join(" ")}` : ""}`);
}

async function fetchSiteCatalog(): Promise<SiteListItem[]> {
  const items: SiteListItem[] = [];
  for (let page = 1; ; page++) {
    const res = await getJson<{ total: number; items: SiteListItem[] }>("list", {
      page,
      per_page: 100,
      sort: "new",
    });
    items.push(...res.items);
    if (res.items.length === 0 || items.length >= res.total) return items;
  }
}

// Supabase returns at most 1000 rows per request, so page through.
async function fetchAll<T>(table: string, columns: string): Promise<T[]> {
  const supabase = getAdminClient();
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select(columns).range(from, from + 999);
    if (error) throw new Error(`Reading ${table} failed: ${error.message}`);
    rows.push(...(data as T[]));
    if (data.length < 1000) return rows;
  }
}

async function main() {
  console.log("Fetching the site catalog and the database...");
  const [site, cards, expansions, translations] = await Promise.all([
    fetchSiteCatalog(),
    fetchAll<CardRow>(
      "cards",
      "card_number,card_stem,card_type,rarity,is_parallel,cost,score,series,text_jp,image_url,expansion_id",
    ),
    fetchAll<{ id: string; code: string; release_date: string | null }>(
      "expansions",
      "id,code,release_date",
    ),
    fetchAll<{ card_stem: string; status: "untranslated" | "draft" | "reviewed" }>(
      "card_translations",
      "card_stem,status",
    ),
  ]);
  const codeOf = new Map(expansions.map((e) => [e.id, e.code]));
  console.log(`  site: ${site.length} cards · database: ${cards.length} cards, ${expansions.length} expansions\n`);

  console.log("Database vs site");
  const siteNumbers = new Set(site.map((i) => i.card_number));
  const dbNumbers = new Set(cards.map((c) => c.card_number));
  check("cards on the site but missing from the database", site.filter((i) => !dbNumbers.has(i.card_number)).map((i) => i.card_number));
  check("cards in the database but no longer on the site", cards.filter((c) => !siteNumbers.has(c.card_number)).map((c) => c.card_number));
  const count = (codes: string[]) => codes.reduce<Record<string, number>>((m, c) => ((m[c] = (m[c] ?? 0) + 1), m), {});
  const siteCounts = count(site.map((i) => i.expansion));
  const dbCounts = count(cards.map((c) => codeOf.get(c.expansion_id) ?? "?"));
  check(
    "expansions whose card count differs from the site",
    Object.keys({ ...siteCounts, ...dbCounts })
      .filter((code) => siteCounts[code] !== dbCounts[code])
      .map((code) => `${code}: site ${siteCounts[code] ?? 0}, db ${dbCounts[code] ?? 0}`),
  );

  console.log("\nCard rules");
  const baseCounts = new Map<string, number>();
  for (const c of cards.filter((c) => c.card_type !== "energy")) {
    const stem = c.card_stem;
    baseCounts.set(stem, (baseCounts.get(stem) ?? 0) + (c.is_parallel ? 0 : 1));
  }
  check(
    `Member/Live card-number groups without exactly one base (non-parallel) print, of ${baseCounts.size}`,
    [...baseCounts].filter(([, n]) => n !== 1).map(([stem, n]) => `${stem}: ${n} base prints`),
  );
  check("Energy cards not marked parallel", cards.filter((c) => c.card_type === "energy" && !c.is_parallel).map((c) => c.card_number));

  console.log("\nTranslations");
  check("cards whose database stem differs from stemOf()", cards.filter((c) => c.card_stem !== stemOf(c.card_number)).map((c) => `${c.card_number}: ${c.card_stem}`));
  const statusOf = new Map(translations.map((t) => [t.card_stem, t.status]));
  check("card stems without a translation row", [...new Set(cards.filter((c) => !statusOf.has(c.card_stem)).map((c) => c.card_stem))]);
  const cardStems = new Set(cards.map((c) => c.card_stem));
  note("translation rows whose cards are all gone", translations.filter((t) => !cardStems.has(t.card_stem)).map((t) => t.card_stem));
  const byStatus = count([...baseCounts.keys()].map((stem) => statusOf.get(stem) ?? "missing"));
  console.log(
    `  info  Member/Live translations: ${byStatus.reviewed ?? 0} reviewed, ${byStatus.draft ?? 0} draft, ` +
      `${byStatus.untranslated ?? 0} untranslated, of ${baseCounts.size} cards`,
  );

  console.log("\nData quality");
  check("rarities with full-width characters", cards.filter((c) => c.rarity !== c.rarity?.normalize("NFKC")).map((c) => `${c.card_number}: ${c.rarity}`));
  check("texts with stray whitespace", cards.filter((c) => c.text_jp && (/[ \t　]\n/.test(c.text_jp) || c.text_jp !== c.text_jp.trim())).map((c) => c.card_number));
  check("cards without an image URL", cards.filter((c) => !c.image_url).map((c) => c.card_number));
  check("Members without a cost", cards.filter((c) => c.card_type === "member" && c.cost === null).map((c) => c.card_number));
  check("Live cards without a score", cards.filter((c) => c.card_type === "live" && c.score === null).map((c) => c.card_number));
  note("cards without a series", cards.filter((c) => !c.series).map((c) => c.card_number));
  note("expansions without a release date", expansions.filter((e) => !e.release_date).map((e) => e.code));

  console.log(failures ? `\n${failures} check(s) failed.` : "\nAll checks passed.");
  if (failures) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
