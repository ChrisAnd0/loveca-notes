import "dotenv/config";
import { config as loadEnvLocal } from "dotenv";
loadEnvLocal({ path: ".env.local", override: true, quiet: true });

import { getJson } from "./http";
import { mapCard, parseExpansions, resolveReleaseDate, unmappedWarningCount } from "./parse";
import { upsertCards, upsertExpansion } from "./supabase";
import type { ApiCard, ExpansionRef, ScrapedCard } from "./types";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const onlyExpansion = args.find((a) => a.startsWith("--expansion="))?.split("=")[1];

// The site's own page asks for 15 per page; the API honors larger pages, which keeps
// the request count down (BP01's 180 cards is 2 list requests instead of 12).
const LIST_PAGE_SIZE = 100;

type ListResponse = { total: number; items: { card_number: string }[] };
// Each detail response also lists the card's expansion(s), with release dates like "2025.02.08".
type DetailResponse = { card: ApiCard; expansions?: { id: string; release_date?: string }[] };

// "2025.02.08" -> "2025-02-08" (a Postgres date). Anything else -> null, rather than a bad date.
function toIsoDate(value: string | undefined): string | null {
  const match = value?.trim().match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);
  return match ? `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}` : null;
}

async function listCardNumbers(expansion: ExpansionRef): Promise<string[]> {
  const cardNumbers: string[] = [];
  for (let page = 1; ; page++) {
    const { total, items } = await getJson<ListResponse>("list", {
      title: expansion.code,
      page,
      per_page: LIST_PAGE_SIZE,
      sort: "new",
    });
    cardNumbers.push(...items.map((item) => item.card_number));
    if (items.length === 0 || cardNumbers.length >= total) return cardNumbers;
  }
}

async function scrapeExpansion(
  expansion: ExpansionRef,
): Promise<{ cards: ScrapedCard[]; releaseDate: string | null }> {
  const cardNumbers = await listCardNumbers(expansion);
  console.log(`  ${expansion.code} (${expansion.nameJp}): ${cardNumbers.length} cards`);

  const cards: ScrapedCard[] = [];
  let releaseDate: string | null = null;
  for (const cardNumber of cardNumbers) {
    const detail = await getJson<DetailResponse>("detail", { cardno: cardNumber });
    cards.push(mapCard(detail.card, expansion));
    releaseDate ??= toIsoDate(detail.expansions?.find((e) => e.id === expansion.code)?.release_date);
  }
  return { cards, releaseDate: resolveReleaseDate(expansion.code, releaseDate) };
}

async function main() {
  console.log("Fetching expansion list...");
  let expansions = parseExpansions(await getJson("createSearchForm"));
  if (onlyExpansion) {
    expansions = expansions.filter((e) => e.code === onlyExpansion);
    if (expansions.length === 0) {
      throw new Error(`No expansion found with code ${onlyExpansion}`);
    }
  }
  console.log(`Found ${expansions.length} expansion(s) to scrape.${dryRun ? " (dry run)" : ""}`);

  for (const expansion of expansions) {
    const { cards, releaseDate } = await scrapeExpansion(expansion);

    if (dryRun) {
      console.log(JSON.stringify(cards.slice(0, 3), null, 2));
      console.log(`  (dry run — showing first 3 of ${cards.length}; release date ${releaseDate}; not writing to Supabase)`);
      continue;
    }

    const expansionId = await upsertExpansion(expansion.code, expansion.nameJp, releaseDate);
    await upsertCards(cards, expansionId);
    console.log(`  wrote ${cards.length} cards for ${expansion.code} (released ${releaseDate ?? "unknown"})`);
  }

  const warnings = unmappedWarningCount();
  console.log(warnings ? `Done, with ${warnings} unmapped value(s): see ⚠ lines above.` : "Done.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
