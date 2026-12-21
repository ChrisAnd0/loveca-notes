// Step 2 of drafting: checks a batch of English drafts and appends it to
// data/drafts/*.json.
//
//   npx tsx scripts/drafts/merge.ts            refuses to write if any check warns
//   npx tsx scripts/drafts/merge.ts --force    writes anyway (when every warning is expected; explain it in a note)
//
// Reads .work/batch.json and .work/stems.json (from dump.ts) and .work/en-<PRODUCT>.js,
// a CommonJS file shaped like:
//
//   module.exports = {
//     1: `[Entry]Draw 1 card.`,                       // text draft for batch text #1
//     2: [`[Live Start]...`, `A note shown in the editor`],
//     names: { "夢が僕らの太陽さ": "Yume ga Bokura no Taiyou sa", "...": ["EN", "note"] },
//   };
//
// Every draft goes through the editor's own checks (checkTranslation / checkName).
// Song titles that are already non-Japanese get an identity draft automatically.
// The drafts are pre-fill only (src/lib/drafts.ts): nothing here touches the database.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { checkName, checkTranslation } from "../../src/lib/card-text/checks";
import type { Stem } from "./dump";

const WORK = path.join("scripts", "drafts", ".work");
type Draft = string | [string, string];
type Batch = { products: string[]; texts: { id: number; jp: string }[]; names: string[] };

const force = process.argv.includes("--force");
const batch = JSON.parse(readFileSync(path.join(WORK, "batch.json"), "utf8")) as Batch;
const stems = JSON.parse(readFileSync(path.join(WORK, "stems.json"), "utf8")) as Stem[];
const enFile = path.resolve(WORK, `en-${batch.products[0]}.js`);
const en = createRequire(import.meta.url)(enFile) as Record<string, Draft> & { names?: Record<string, Draft> };

const tf = path.join("data", "drafts", "text-drafts.json");
const nf = path.join("data", "drafts", "name-drafts.json");
const texts = JSON.parse(readFileSync(tf, "utf8")) as Record<string, unknown>[];
const names = JSON.parse(readFileSync(nf, "utf8")) as Record<string, unknown>[];
const split = (d: Draft): [string, string | undefined] => (Array.isArray(d) ? d : [d, undefined]);

let warnings = 0;
for (const t of batch.texts) {
  const draft = en[t.id];
  if (!draft) { console.log(`MISSING #${t.id}`); warnings++; continue; }
  const [textEn, note] = split(draft);
  const w = checkTranslation(t.jp, textEn);
  if (w.length) { warnings++; console.log(`#${t.id} ${w.map((x) => x.message).join(" | ")}`); }
  texts.push({ stems: stems.filter((s) => s.textJp === t.jp).map((s) => s.stem).sort(), textJp: t.jp, textEn, ...(note && { note }) });
}
const JP = /[\u3040-\u30ff\u3400-\u9fff\uff01-\uff5e]/;
for (const nameJp of batch.names) {
  const given = en.names?.[nameJp];
  const [nameEn, note] = given ? split(given) : [JP.test(nameJp) ? null : nameJp, undefined];
  if (!nameEn) { console.log(`NAME MISSING ${nameJp}`); warnings++; continue; }
  const w = checkName(nameEn);
  if (w.length) { warnings++; console.log(`${nameJp}: ${w.map((x) => x.message).join(" | ")}`); }
  names.push({ stems: stems.filter((s) => s.type === "live" && s.nameJp === nameJp).map((s) => s.stem).sort(), nameJp, nameEn, ...(note && { note }) });
}

if (warnings && !force) {
  console.log(`${warnings} warning(s): nothing written. Fix them, or rerun with --force if they're all expected.`);
  process.exit(1);
}
writeFileSync(tf, JSON.stringify(texts, null, 2) + "\n");
writeFileSync(nf, JSON.stringify(names, null, 2) + "\n");
console.log(`${batch.products.join("+")}: added ${batch.texts.length} texts, ${batch.names.length} names. Totals: ${texts.length} texts, ${names.length} names.`);
