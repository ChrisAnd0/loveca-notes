// Step 1 of drafting: lists the ability texts and Live song names of one or more
// products that have no AI draft yet, numbered, so the English can be written
// against the numbers without retyping the Japanese.
//
//   npx tsx scripts/drafts/dump.ts BP06 PBSP02
//
// Reads the cards from the database (read-only) and data/drafts/*.json. Writes
// scripts/drafts/.work/batch.json (gitignored) and prints the batch. Then write
// scripts/drafts/.work/en-<FIRST PRODUCT>.js (see merge.ts) and run merge.ts.
//
// A product's cards are the stems whose base (non-parallel) print is in it, the same
// rule as the admin page's product queue. Energy is skipped: its names come from the
// dictionaries and are checked by hand.
import "dotenv/config";
import { config as loadEnvLocal } from "dotenv";
loadEnvLocal({ path: ".env.local", override: true, quiet: true });

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { getAdminClient } from "../scrape/supabase";

export const WORK = path.join("scripts", "drafts", ".work");

export type Stem = { stem: string; type: "member" | "live"; nameJp: string; textJp: string | null; product: string };

/** Every Member/Live stem with its base print's product. Also saved to .work/stems.json for merge.ts. */
export async function loadStems(): Promise<Stem[]> {
  const db = getAdminClient();
  const { data: expansions, error } = await db.from("expansions").select("id, code");
  if (error) throw error;
  const code = new Map(expansions.map((e) => [e.id as string, e.code as string]));
  const stems = new Map<string, Stem>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("cards")
      .select("card_stem, card_type, name_jp, text_jp, is_parallel, expansion_id")
      .neq("card_type", "energy")
      .eq("is_parallel", false)
      .order("card_number")
      .range(from, from + 999);
    if (error) throw error;
    for (const c of data) {
      stems.set(c.card_stem, { stem: c.card_stem, type: c.card_type, nameJp: c.name_jp, textJp: c.text_jp, product: code.get(c.expansion_id) ?? "?" });
    }
    if (data.length < 1000) break;
  }
  mkdirSync(WORK, { recursive: true });
  writeFileSync(path.join(WORK, "stems.json"), JSON.stringify([...stems.values()]));
  return [...stems.values()];
}

async function main() {
  const products = process.argv.slice(2).map((p) => p.toUpperCase());
  if (products.length === 0) throw new Error("Usage: npx tsx scripts/drafts/dump.ts BP06 [PBSP02 ...]");
  const stems = await loadStems();
  const read = (f: string) => JSON.parse(readFileSync(path.join("data", "drafts", f), "utf8")) as Record<string, string>[];
  const doneTexts = new Set(read("text-drafts.json").map((d) => d.textJp));
  const doneNames = new Set(read("name-drafts.json").map((d) => d.nameJp));

  const texts: { id: number; jp: string }[] = [];
  const names: string[] = [];
  for (const product of products) {
    for (const s of stems.filter((x) => x.product === product)) {
      if (s.textJp && !doneTexts.has(s.textJp) && !texts.some((t) => t.jp === s.textJp)) texts.push({ id: texts.length + 1, jp: s.textJp });
      if (s.type === "live" && !doneNames.has(s.nameJp) && !names.includes(s.nameJp)) names.push(s.nameJp);
    }
  }
  writeFileSync(path.join(WORK, "batch.json"), JSON.stringify({ products, texts, names }, null, 1));
  for (const t of texts) console.log(`#${t.id} ${t.jp}`);
  console.log(`LIVES: ${names.join(" | ")}`);
  console.log(`\n${texts.length} texts, ${names.length} names → ${path.join(WORK, `en-${products[0]}.js`)}`);
}

if (process.argv[1]?.endsWith("dump.ts")) main();
