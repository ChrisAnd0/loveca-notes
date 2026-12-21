import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildDictionary, parseCsv, type NameDictionary } from "./names";

// Loads the name dictionaries from data/dictionaries/*.csv, once per server process.
//
// Why files, not a DB table: they're small, hand-edited (by Chris, in a spreadsheet or
// the editor), and reviewed in git diffs like code. A table would need its own admin UI
// to be as easy to edit. If they ever need editing from the site, they can move.
//
// The CSVs are read at runtime, not imported, so deployments must ship them: Next only
// bundles files it can see being imported. next.config.ts lists them under
// outputFileTracingIncludes for the /admin routes, the only ones that use them.
//
// Extra columns (series, units, cards, kind, full_name_en) are ignored for now; the
// card pages will want full_name_en for groups later.

export type Dictionaries = { characters: NameDictionary; groups: NameDictionary };

let cached: Dictionaries | undefined;

export function getDictionaries(): Dictionaries {
  cached ??= {
    characters: load("character-names.csv"),
    // Groups, series and units share one namespace: card text quotes all of them in 『』.
    groups: load("group-names.csv"),
  };
  return cached;
}

function load(file: string): NameDictionary {
  const text = readFileSync(path.join(process.cwd(), "data", "dictionaries", file), "utf8");
  return buildDictionary(parseCsv(text));
}
