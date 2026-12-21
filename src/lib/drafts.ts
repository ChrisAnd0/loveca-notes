import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";

// Loads the AI translation drafts from data/drafts/*.json, once per server process.
//
// The drafts are pre-fill only: the editor shows one in the inputs, labeled as an AI
// draft, and nothing reaches the database until Chris checks it and saves. Keeping
// them in files (not the DB) means a draft never counts as a translation, and the
// drafts' history is in git.
//
// Text drafts are matched by the exact Japanese text, so every card with that text
// gets the draft, including cards scraped after the draft was written. Name drafts
// (Live song titles) are matched by the exact Japanese name. The `stems` lists in
// the files are only there to make them readable.
//
// Like the dictionaries, the files are read at runtime, so next.config.ts lists them
// under outputFileTracingIncludes for the /admin routes.

export type TextDraft = { stems: string[]; textJp: string; textEn: string; note?: string };
export type NameDraft = { stems: string[]; nameJp: string; nameEn: string; note?: string };
export type Drafts = { texts: Map<string, TextDraft>; names: Map<string, NameDraft> };

let cached: Drafts | undefined;

export function getDrafts(): Drafts {
  cached ??= {
    texts: new Map(load<TextDraft>("text-drafts.json").map((d) => [d.textJp, d])),
    names: new Map(load<NameDraft>("name-drafts.json").map((d) => [d.nameJp, d])),
  };
  return cached;
}

function load<T>(file: string): T[] {
  return JSON.parse(readFileSync(path.join(process.cwd(), "data", "drafts", file), "utf8")) as T[];
}
