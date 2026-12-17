// Splits card text into plain text and glossary tokens, for the renderer to draw.
//
//   tokenize("【登場】[E]を支払う")
//   → [token entry, token energy, text "を支払う"]
//
// How: find every bracketed chunk (【…】 or […]), then look it up in a table built
// from GLOSSARY. A chunk in the table becomes a token; anything else ([a note], 「…」)
// stays plain text. Finding brackets first, rather than one big pattern of every
// token, means an unknown bracket can never break the text around it.
//
// One table serves both languages: every JP token, plus every English label and alias
// in square brackets ([Entry], [1/Turn], [Pink Heart]). Lookups ignore case, which only
// matters for English ([blade] = [Blade]). Language decides how a token is DRAWN (the
// official badge image for JP, our CSS badge for English), not whether it's recognized.
import { GLOSSARY, type GlossaryEntry } from "./glossary";

export type Segment =
  | { kind: "text"; text: string }
  /** raw is the token exactly as written, before folding: for error messages. */
  | { kind: "token"; entry: GlossaryEntry; raw: string };

// Full-width square brackets appear on a few official cards (［ターン1回］).
// Same length as what they replace, so positions in the folded text match the original.
function foldBrackets(text: string): string {
  return text.replace(/［/g, "[").replace(/］/g, "]");
}

// The lookup key for a bracketed chunk: folded, case ignored.
function keyOf(chunk: string): string {
  return foldBrackets(chunk).toLowerCase();
}

// Builds the table, and refuses to start if two entries claim the same spelling: the
// glossary would be ambiguous, and which entry won would depend on list order.
export function buildTokenTable(glossary: GlossaryEntry[]): Map<string, GlossaryEntry> {
  const table = new Map<string, GlossaryEntry>();
  for (const entry of glossary) {
    const spellings = [
      ...entry.tokensJp,
      ...[entry.labelEn, ...(entry.aliasesEn ?? [])].map((name) => `[${name}]`),
    ];
    for (const spelling of spellings) {
      const key = keyOf(spelling);
      const existing = table.get(key);
      if (existing && existing !== entry) {
        throw new Error(`Glossary: "${spelling}" is claimed by both "${existing.id}" and "${entry.id}"`);
      }
      table.set(key, entry);
    }
  }
  return table;
}

const TOKEN_TABLE = buildTokenTable(GLOSSARY);

// A bracketed chunk: 【…】 or […] (after folding), with no nested or line-crossing brackets.
const BRACKETED = /【[^【】\n]*】|\[[^[\]\n]*\]/g;

export function tokenize(text: string, table: Map<string, GlossaryEntry> = TOKEN_TABLE): Segment[] {
  const segments: Segment[] = [];
  const folded = foldBrackets(text);
  let textStart = 0; // where the pending plain text begins

  for (const match of folded.matchAll(BRACKETED)) {
    const entry = table.get(match[0].toLowerCase());
    if (!entry) continue; // unknown bracket: leave it in the plain text

    const start = match.index;
    const end = start + match[0].length;
    if (start > textStart) segments.push({ kind: "text", text: text.slice(textStart, start) });
    segments.push({ kind: "token", entry, raw: text.slice(start, end) });
    textStart = end;
  }

  if (textStart < text.length) segments.push({ kind: "text", text: text.slice(textStart) });
  return segments;
}

/** Keyword badges: ability types, position conditions and usage limits. */
export function isKeyword(entry: GlossaryEntry): boolean {
  return entry.kind !== "icon";
}

function isKeywordSegment(segment: Segment | undefined): boolean {
  return segment?.kind === "token" && isKeyword(segment.entry);
}

// The spacing rule (see glossary.ts): keyword badges take no spaces after them, and
// the renderer gives them their own right margin. So a space typed after one is dropped,
// and "[Entry] [1/Turn] Pay" renders the same as "[Entry][1/Turn]Pay". Only spaces,
// not line breaks. Spaces BEFORE a keyword stay: one mentioned mid-sentence ("with
// [Live Start] abilities") still needs the space after "with".
export function dropSpacesAfterKeywords(segments: Segment[]): Segment[] {
  const result: Segment[] = [];
  segments.forEach((segment, i) => {
    if (segment.kind === "token") {
      result.push(segment);
      return;
    }
    let text = segment.text;
    if (isKeywordSegment(segments[i - 1])) text = text.replace(/^[ \t\u3000]+/, "");
    if (text) result.push({ kind: "text", text });
  });
  return result;
}
