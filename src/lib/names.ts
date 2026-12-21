// Japanese → English name lookups for the admin translation page, built from the
// hand-written dictionaries in data/dictionaries/ (character-names.csv, group-names.csv).
//
// Pure functions only: no file access, so they run in tests and in the browser. The
// server-only loader is src/lib/dictionaries.ts.
//
// Matching ignores spacing and full-width/half-width differences, because the official
// data is inconsistent: 高坂 穂乃果 vs 高海千歌, みらくらぱーく！ vs みらくらぱーく!.

/** JP name → EN name. Keys are nameKey()s. */
export type NameDictionary = Map<string, string>;

/** The lookup key for a Japanese name: NFKC-folded (！ → !, µ → μ), whitespace removed. */
export function nameKey(name: string): string {
  return name.normalize("NFKC").replace(/\s+/g, "");
}

// A deliberately small CSV reader: one record per line, comma-separated, no quoting.
// The dictionaries don't need quotes (no names contain commas), so a quote means the
// file was saved by a tool that added them. Better to fail loudly than misread it.
export function parseCsv(text: string): Record<string, string>[] {
  const lines = text
    .replace(/^\uFEFF/, "") // a byte-order mark, which Excel adds when saving as UTF-8
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "");
  if (lines.length === 0) return [];
  if (lines.some((line) => line.includes('"'))) {
    throw new Error("Dictionary CSV contains quotes; this reader doesn't support quoted fields");
  }
  const header = lines[0].split(",").map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const fields = line.split(",");
    return Object.fromEntries(header.map((h, i) => [h, (fields[i] ?? "").trim()]));
  });
}

// Builds a dictionary from CSV rows with name_jp and name_en columns. English names are
// NFKC-normalized (CYaRon！ → CYaRon!), so they can be pasted with full-width
// punctuation. Rows that differ only in spelling quirks (みらくらぱーく! / ！) fold to the
// same key, which is fine when they agree; two rows that disagree are an error.
export function buildDictionary(rows: Record<string, string>[]): NameDictionary {
  const dict: NameDictionary = new Map();
  for (const row of rows) {
    if (!row.name_jp || !row.name_en) continue;
    const key = nameKey(row.name_jp);
    const en = row.name_en.normalize("NFKC");
    const existing = dict.get(key);
    if (existing !== undefined && existing !== en) {
      throw new Error(`Dictionary: "${row.name_jp}" is both "${existing}" and "${en}"`);
    }
    dict.set(key, en);
  }
  return dict;
}

export type MemberNameSuggestion = {
  /** The English name, with any unmatched part left in Japanese. */
  value: string;
  /** Parts with no dictionary entry. Empty when the whole name was found. */
  missing: string[];
};

// A Member card's name is its character's name, or several joined by & / ＆
// (嵐 千砂都＆鬼塚夏美). Each part is looked up separately and rejoined with " & ", as the
// official English Energy cards write it (MARGARETE & TOMARI).
export function suggestMemberName(nameJp: string, characters: NameDictionary): MemberNameSuggestion | null {
  const parts = nameJp
    .split(/[&＆]/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  const found = parts.map((part) => characters.get(nameKey(part)));
  if (found.every((en) => en === undefined)) return null;
  return {
    value: parts.map((part, i) => found[i] ?? part).join(" & "),
    missing: parts.filter((_, i) => found[i] === undefined),
  };
}

/** The names a card's text quotes: 『groups』 and 「cards or characters」, each listed once.
 *  「」 also quotes whole abilities a card grants (「【常時】…を＋３する。」): those, with
 *  tokens or a full stop in them, aren't names and are left out. */
export function quotedNames(textJp: string): { groups: string[]; quotes: string[] } {
  const unique = (pattern: RegExp) => [...new Set([...textJp.matchAll(pattern)].map((m) => m[1]))];
  const isAbility = (quote: string) => /[【[［。]/.test(quote);
  return {
    groups: unique(/『([^『』\n]+)』/g),
    quotes: unique(/「([^「」\n]+)」/g).filter((quote) => !isAbility(quote)),
  };
}
