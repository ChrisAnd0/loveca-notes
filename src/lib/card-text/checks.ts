// Checks an English translation against its Japanese original, for the admin page.
// They only warn: each catches a likely mistake, but a translator can have a reason to
// differ, so saving is never blocked.
//
//   token-count       the EN text has a different number of some token than the JP:
//                     catches swaps like Heart for Bladeheart, Live Start for Live
//                     Success, Left Side for Right Side. Matched by glossary id, so
//                     [heart01] in JP and [Pink Heart] in EN count as the same token.
//   unknown-token     a bracket that isn't a glossary token ([Pnk Heart]): it would
//                     render as plain text.
//   term-case         a plain game term (Wait, Active, Cheer, ...) not in its
//                     capitalized form. Capitals are the only thing marking them as
//                     game terms in English ("put into Wait").
//   japanese-left     Japanese characters or full-width punctuation left over: 『』
//                     should become "...", ＋１ should become +1.
import { PLAIN_TERMS } from "./glossary";
import { tokenize, type Segment } from "./tokenize";

export type TranslationWarning = {
  kind: "token-count" | "unknown-token" | "term-case" | "japanese-left";
  message: string;
};

export function checkTranslation(textJp: string | null, textEn: string): TranslationWarning[] {
  if (textEn.trim() === "") return [];
  const en = tokenize(textEn);
  const plainEn = en.filter((s) => s.kind === "text").map((s) => s.text);
  return [
    ...(textJp ? tokenCountWarnings(tokenize(textJp), en) : []),
    ...unknownTokenWarnings(plainEn),
    ...termCaseWarnings(plainEn),
    ...japaneseLeftWarnings(plainEn.join("")),
  ];
}

/** For the English name field: only the leftover-Japanese check applies. */
export function checkName(nameEn: string): TranslationWarning[] {
  return japaneseLeftWarnings(nameEn);
}

function countTokens(segments: Segment[]) {
  const counts = new Map<string, { label: string; count: number }>();
  for (const s of segments) {
    if (s.kind !== "token") continue;
    const entry = counts.get(s.entry.id) ?? { label: s.entry.labelEn, count: 0 };
    entry.count++;
    counts.set(s.entry.id, entry);
  }
  return counts;
}

function tokenCountWarnings(jp: Segment[], en: Segment[]): TranslationWarning[] {
  const jpCounts = countTokens(jp);
  const enCounts = countTokens(en);
  const ids = new Set([...jpCounts.keys(), ...enCounts.keys()]);
  const warnings: TranslationWarning[] = [];
  for (const id of ids) {
    const j = jpCounts.get(id)?.count ?? 0;
    const e = enCounts.get(id)?.count ?? 0;
    if (j === e) continue;
    const label = (jpCounts.get(id) ?? enCounts.get(id))!.label;
    warnings.push({ kind: "token-count", message: `[${label}]: ${j} in the Japanese, ${e} in the English` });
  }
  return warnings;
}

// Anything bracketed that tokenize() left as text. Full-width ［］ count too.
const BRACKET = /【[^【】\n]*】|[[［][^[\]［］\n]*[\]］]/g;

function unknownTokenWarnings(plain: string[]): TranslationWarning[] {
  const unknown = new Set(plain.flatMap((text) => [...text.matchAll(BRACKET)].map((m) => m[0])));
  return [...unknown].map((raw) => ({
    kind: "unknown-token" as const,
    message: `${raw} isn't a known token, so it shows as plain text`,
  }));
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Each plain term, matched as whole words in any capitalization, with any spacing
// between words ("waiting  room"). A match that isn't exactly the canonical form is
// flagged.
const TERM_PATTERNS = PLAIN_TERMS.map(({ termEn }) => ({
  termEn,
  pattern: new RegExp(`\\b${termEn.split(" ").map(escapeRegExp).join("\\s+")}\\b`, "gi"),
}));

function termCaseWarnings(plain: string[]): TranslationWarning[] {
  const text = plain.join("");
  const warnings: TranslationWarning[] = [];
  for (const { termEn, pattern } of TERM_PATTERNS) {
    const wrong = new Set([...text.matchAll(pattern)].map((m) => m[0]).filter((m) => m !== termEn));
    for (const spelling of wrong) {
      warnings.push({ kind: "term-case", message: `"${spelling}": the game term is written "${termEn}"` });
    }
  }
  return warnings;
}

// Kana, kanji, CJK punctuation (『』「」、。) and full-width forms (＋１！).
const JAPANESE = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/g;

function japaneseLeftWarnings(text: string): TranslationWarning[] {
  const chars = [...new Set(text.match(JAPANESE) ?? [])];
  if (chars.length === 0) return [];
  const shown = chars.slice(0, 10).join(" ") + (chars.length > 10 ? " …" : "");
  return [{ kind: "japanese-left", message: `Japanese or full-width characters left: ${shown}` }];
}
