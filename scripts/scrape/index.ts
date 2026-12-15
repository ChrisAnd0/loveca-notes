import "dotenv/config";
import { config as loadEnvLocal } from "dotenv";
loadEnvLocal({ path: ".env.local", override: true, quiet: true });

import { getJson } from "./http";
import { mapCard, parseExpansions, unmappedWarningCount } from "./parse";
import { getParallelOverrides, upsertCards, upsertExpansion } from "./supabase";
import type { ApiCard, ExpansionRef, ScrapedCard } from "./types";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const onlyExpansion = args.find((a) => a.startsWith("--expansion="))?.split("=")[1];

// The site's own page asks for 15 per page; the API honors larger pages, which keeps
// the request count down (BP01's 180 cards is 2 list requests instead of 12).
const LIST_PAGE_SIZE = 100;

type ListResponse = { total: number; items: { card_number: string }[] };
type DetailResponse = { card: ApiCard };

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

async function scrapeExpansion(expansion: ExpansionRef): Promise<ScrapedCard[]> {
  const cardNumbers = await listCardNumbers(expansion);
  console.log(`  ${expansion.code} (${expansion.nameJp}): ${cardNumbers.length} cards`);

  const cards: ScrapedCard[] = [];
  for (const cardNumber of cardNumbers) {
    const { card } = await getJson<DetailResponse>("detail", { cardno: cardNumber });
    cards.push(mapCard(card, expansion));
  }
  return cards;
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

  const parallelOverrides = dryRun ? new Map<string, boolean>() : await getParallelOverrides();

  for (const expansion of expansions) {
    const cards = await scrapeExpansion(expansion);

    if (dryRun) {
      console.log(JSON.stringify(cards.slice(0, 3), null, 2));
      console.log(`  (dry run — showing first 3 of ${cards.length}, not writing to Supabase)`);
      continue;
    }

    const expansionId = await upsertExpansion(expansion.code, expansion.nameJp);
    await upsertCards(cards, expansionId, parallelOverrides);
    console.log(`  wrote ${cards.length} cards for ${expansion.code}`);
  }

  const warnings = unmappedWarningCount();
  console.log(warnings ? `Done, with ${warnings} unmapped value(s): see ⚠ lines above.` : "Done.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
