import "server-only";
import { getDictionaries } from "@/lib/dictionaries";
import { getDrafts } from "@/lib/drafts";
import { nameKey, quotedNames, suggestMemberName } from "@/lib/names";
import { createClient } from "@/lib/supabase/server";
import {
  CARD_TYPES,
  STATUSES,
  type CardType,
  type EditorData,
  type NameHint,
  type Print,
  type Status,
  type Translation,
  type Twin,
} from "./types";

// Reads for the admin translation pages. All through the signed-in user's client, so
// RLS applies (cards and translations are public-read anyway).
//
// Embeds: cards.card_stem is a foreign key to card_translations, so PostgREST can join
// both ways. From card_translations, cards(...) is a list (every print of the stem);
// from cards, card_translations(...) is a single object. `!inner` makes the join an
// inner join, so a filter on the embedded table (cards.card_type = 'member') filters
// the parent rows too, and counts count parent rows: one per stem.

// supabase-js returns untyped rows without generated types, so rows are cast to these.
type TranslationRow = { card_stem: string; name_en: string | null; text_en: string | null; status: Status; updated_at: string };
type PrintRow = {
  card_number: string;
  card_type: CardType;
  rarity: string | null;
  is_parallel: boolean;
  name_jp: string;
  text_jp: string | null;
  image_url: string | null;
  idol_group: string[] | null;
  unit: string[] | null;
  expansions: { code: string; name_jp: string } | null;
};
type TwinRow = { card_stem: string; card_translations: Omit<TranslationRow, "card_stem" | "updated_at"> };

function toTranslation(row: TranslationRow): Translation {
  return { cardStem: row.card_stem, nameEn: row.name_en, textEn: row.text_en, status: row.status, updatedAt: row.updated_at };
}

function toPrint(row: PrintRow): Print {
  return {
    cardNumber: row.card_number,
    cardType: row.card_type,
    rarity: row.rarity,
    isParallel: row.is_parallel,
    nameJp: row.name_jp,
    textJp: row.text_jp,
    imageUrl: row.image_url,
    idolGroup: row.idol_group,
    unit: row.unit,
    expansionCode: row.expansions?.code ?? null,
    expansionNameJp: row.expansions?.name_jp ?? null,
  };
}

function fail(what: string, error: { message: string }): never {
  throw new Error(`${what} failed: ${error.message}`);
}

// ---------------------------------------------------------------------------------
// Overview

export type Progress = Record<CardType, Record<Status, number>>;

/** Stems per card type and status: 9 count-only queries, run in parallel. */
export async function getProgress(): Promise<Progress> {
  const supabase = await createClient();
  const pairs = CARD_TYPES.flatMap((type) => STATUSES.map((status) => [type, status] as const));
  const counts = await Promise.all(
    pairs.map(async ([type, status]) => {
      const { count, error } = await supabase
        .from("card_translations")
        .select("card_stem, cards!inner(card_type)", { count: "exact", head: true })
        .eq("status", status)
        .eq("cards.card_type", type);
      if (error) fail("Counting translations", error);
      return count ?? 0;
    }),
  );
  const progress = Object.fromEntries(CARD_TYPES.map((t) => [t, { untranslated: 0, draft: 0, reviewed: 0 }])) as Progress;
  pairs.forEach(([type, status], i) => (progress[type][status] = counts[i]));
  return progress;
}

export type StemListFilters = {
  product: string | null;
  type: CardType | null;
  status: Status | null;
  q: string;
  page: number;
};
export type StemListRow = Translation & { cardType: CardType; nameJp: string; printCount: number };

export const PAGE_SIZE = 50;

export async function listStems(filters: StemListFilters): Promise<{ rows: StemListRow[]; total: number }> {
  const supabase = await createClient();
  const productId = filters.product ? await expansionId(filters.product) : null;
  if (filters.product && !productId) return { rows: [], total: 0 };

  // With a product filter, cards are embedded a second time under the alias "origin",
  // only to filter on: a stem is in the product if its base print is (or, for Energy,
  // any print). Filtering the first embed instead would also cut its list of prints
  // down to the matching one.
  const columns = "card_stem, name_en, text_en, status, updated_at, cards!inner(card_number, name_jp, card_type, is_parallel)";
  let query = supabase
    .from("card_translations")
    .select(productId ? `${columns}, origin:cards!inner(expansion_id, is_parallel, card_type)` : columns, {
      count: "exact",
    })
    .order("card_stem")
    .order("is_parallel", { referencedTable: "cards" })
    .range((filters.page - 1) * PAGE_SIZE, filters.page * PAGE_SIZE - 1);

  if (productId) {
    query = query
      .eq("origin.expansion_id", productId)
      .or("is_parallel.eq.false,card_type.eq.energy", { referencedTable: "origin" });
  }
  if (filters.type) query = query.eq("cards.card_type", filters.type);
  if (filters.status) query = query.eq("status", filters.status);

  // Strip characters that mean something in PostgREST's filter syntax or LIKE patterns.
  const q = filters.q.replace(/[,()*%\\:"]/g, "").trim();
  if (q) {
    // Japanese searches the card's name; anything else searches the stem and English name.
    query = /[^\x00-\x7f]/.test(q)
      ? query.ilike("cards.name_jp", `%${q}%`)
      : query.or(`card_stem.ilike.*${q}*,name_en.ilike.*${q}*`);
  }

  const { data, count, error } = await query;
  if (error) fail("Listing translations", error);
  type Row = TranslationRow & { cards: { name_jp: string; card_type: CardType }[] };
  const rows = (data as unknown as Row[]).map((row) => ({
    ...toTranslation(row),
    cardType: row.cards[0].card_type,
    nameJp: row.cards[0].name_jp,
    printCount: row.cards.length,
  }));
  return { rows, total: count ?? 0 };
}

// ---------------------------------------------------------------------------------
// Products
//
// "Work through BP01" means the cards that FIRST came out in BP01: the product of each
// stem's base (non-parallel) print. Later products reprint older cards (BP05 has
// PL!-bp3 prints), but always as parallels, so they don't count. The card number
// can't be used instead: pb1 is a different premium booster for every series (PBN,
// PBSP, PBLS, ...). Checked 2026-12-18: every Member/Live stem has exactly one base
// print, and each card-number group (PL!N-pb1, LL-bp1, ...) maps to one product.
// Energy is all parallel, so an Energy stem belongs to every product it's printed in
// (only the generic LL-E-002 and LL-E-004 are in two).

/** The expansions row id for a product code (BP01, PBN), or null if there's none. */
async function expansionId(code: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("expansions").select("id").eq("code", code.toUpperCase()).maybeSingle();
  if (error) fail("Looking up the product", error);
  return (data as { id: string } | null)?.id ?? null;
}

export type ProductProgress = {
  code: string;
  nameJp: string;
  releaseDate: string | null;
  total: number;
  /** Stems not reviewed yet. */
  toReview: number;
  /** Of those, how many have an AI draft of their text waiting (data/drafts). */
  drafted: number;
};

// Every product with its stem count and how many still need review. Counted here from
// all ~3,000 prints rather than with queries per product, fetched in pages because the
// API returns at most 1,000 rows per request.
export async function getProductProgress(): Promise<ProductProgress[]> {
  const supabase = await createClient();
  const { data: expansions, error } = await supabase.from("expansions").select("id, code, name_jp, release_date");
  if (error) fail("Loading products", error);

  const drafts = getDrafts().texts;
  const stems = new Map<string, { total: Set<string>; toReview: Set<string>; drafted: Set<string> }>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("cards")
      .select("card_stem, card_type, is_parallel, expansion_id, text_jp, card_translations(status)")
      .order("card_number")
      .range(from, from + 999);
    if (error) fail("Counting products", error);
    type Row = { card_stem: string; card_type: CardType; is_parallel: boolean; expansion_id: string | null; text_jp: string | null; card_translations: { status: Status } };
    for (const row of data as unknown as Row[]) {
      if (!row.expansion_id || (row.is_parallel && row.card_type !== "energy")) continue;
      const entry = stems.get(row.expansion_id) ?? { total: new Set(), toReview: new Set(), drafted: new Set() };
      entry.total.add(row.card_stem);
      if (row.card_translations.status !== "reviewed") {
        entry.toReview.add(row.card_stem);
        if (row.text_jp && drafts.has(row.text_jp)) entry.drafted.add(row.card_stem);
      }
      stems.set(row.expansion_id, entry);
    }
    if (data.length < 1000) break;
  }

  type Expansion = { id: string; code: string; name_jp: string; release_date: string | null };
  return (expansions as Expansion[])
    .filter((e) => stems.has(e.id))
    .map((e) => ({
      code: e.code,
      nameJp: e.name_jp,
      releaseDate: e.release_date,
      total: stems.get(e.id)!.total.size,
      toReview: stems.get(e.id)!.toReview.size,
      drafted: stems.get(e.id)!.drafted.size,
    }))
    // Release order; promos (no single release date) last.
    .sort((a, b) => (a.releaseDate ?? "9999").localeCompare(b.releaseDate ?? "9999") || a.code.localeCompare(b.code));
}

// ---------------------------------------------------------------------------------
// Queue

// The next stem not reviewed yet (untranslated, or saved as a draft): Members and Lives first (Energy names matter
// little), in card-number order, starting after `after` and wrapping around. With a
// product (BP01), only the cards that first came out in it, so a whole product can be
// worked through in one go.
export async function nextUnreviewedStem(after?: string, product?: string | null): Promise<string | null> {
  const supabase = await createClient();
  const productId = product ? await expansionId(product) : null;
  if (product && !productId) return null;

  const first = async (types: CardType[], gt?: string) => {
    let query = supabase
      .from("card_translations")
      .select("card_stem, cards!inner(card_type, is_parallel, expansion_id)")
      .neq("status", "reviewed")
      .in("cards.card_type", types)
      .order("card_stem")
      .limit(1);
    if (gt) query = query.gt("card_stem", gt);
    if (after) query = query.neq("card_stem", after);
    // Filters on the same embed apply to the same print: "a print of this stem that's
    // in the product, and (for Members/Lives) is the base print".
    if (productId) {
      query = query.eq("cards.expansion_id", productId);
      if (!types.includes("energy")) query = query.eq("cards.is_parallel", false);
    }
    const { data, error } = await query;
    if (error) fail("Finding the next card", error);
    return (data as { card_stem: string }[])[0]?.card_stem ?? null;
  };
  for (const types of [["member", "live"], ["energy"]] as CardType[][]) {
    const next = (after && (await first(types, after))) || (await first(types));
    if (next) return next;
  }
  return null;
}

// ---------------------------------------------------------------------------------
// Editor

export async function getEditorData(stem: string): Promise<EditorData | null> {
  const supabase = await createClient();

  const [translationResult, printsResult] = await Promise.all([
    supabase.from("card_translations").select("card_stem, name_en, text_en, status, updated_at").eq("card_stem", stem).maybeSingle(),
    supabase
      .from("cards")
      .select("card_number, card_type, rarity, is_parallel, name_jp, text_jp, image_url, idol_group, unit, expansions(code, name_jp)")
      .eq("card_stem", stem)
      .order("is_parallel")
      .order("card_number"),
  ]);
  if (translationResult.error) fail("Loading the translation", translationResult.error);
  if (printsResult.error) fail("Loading the prints", printsResult.error);
  if (!translationResult.data) return null;

  const translation = toTranslation(translationResult.data as TranslationRow);
  const prints = (printsResult.data as unknown as PrintRow[]).map(toPrint);
  const base = prints[0];
  if (!base) return null;

  // Other stems with the same Japanese text or name. Matching on the whole text is
  // exact on purpose: a one-character difference is a different ability.
  const twins = async (column: "text_jp" | "name_jp", value: string | null): Promise<Twin[]> => {
    if (!value) return [];
    const { data, error } = await supabase
      .from("cards")
      .select("card_stem, card_translations!inner(name_en, text_en, status)")
      .eq(column, value)
      .neq("card_stem", stem)
      .order("card_stem")
      .limit(100);
    if (error) fail("Finding identical cards", error);
    const byStem = new Map<string, Twin>();
    for (const row of data as unknown as TwinRow[]) {
      const t = row.card_translations;
      byStem.set(row.card_stem, { cardStem: row.card_stem, nameEn: t.name_en, textEn: t.text_en, status: t.status });
    }
    return [...byStem.values()];
  };
  const [textTwins, nameTwins] = await Promise.all([twins("text_jp", base.textJp), twins("name_jp", base.nameJp)]);

  const { characters, groups } = getDictionaries();

  // Name suggestion: the character dictionary first (Member and Energy names are
  // character names), then any twin that already has an English name (Live songs).
  let nameSuggestion: EditorData["nameSuggestion"] = null;
  const fromDictionary = base.cardType === "live" ? null : suggestMemberName(base.nameJp, characters);
  const translatedTwin = nameTwins.find((t) => t.nameEn);
  if (fromDictionary) {
    nameSuggestion = { value: fromDictionary.value, source: "character dictionary", missing: fromDictionary.missing };
  } else if (translatedTwin?.nameEn) {
    nameSuggestion = { value: translatedTwin.nameEn, source: `same name as ${translatedTwin.cardStem}`, missing: [] };
  }

  // 『』 and 「」 names in the text: dictionaries first, then translated card names.
  const nameHints: NameHint[] = [];
  if (base.textJp) {
    const { groups: quotedGroups, quotes } = quotedNames(base.textJp);
    const all = [...new Set([...quotedGroups, ...quotes])];
    const unknown = all.filter((jp) => !groups.has(nameKey(jp)) && !characters.has(nameKey(jp)));
    const fromCards = new Map<string, string>();
    if (unknown.length > 0) {
      const { data, error } = await supabase
        .from("cards")
        .select("name_jp, card_translations!inner(name_en)")
        .in("name_jp", unknown)
        .not("card_translations.name_en", "is", null);
      if (error) fail("Looking up quoted names", error);
      for (const row of data as unknown as { name_jp: string; card_translations: { name_en: string } }[]) {
        fromCards.set(row.name_jp, row.card_translations.name_en);
      }
    }
    for (const jp of all) {
      const key = nameKey(jp);
      nameHints.push({ jp, en: groups.get(key) ?? characters.get(key) ?? fromCards.get(jp) ?? null });
    }
  }

  // The AI draft, matched by exact Japanese text and (for Lives) name.
  const drafts = getDrafts();
  const textDraft = base.textJp ? drafts.texts.get(base.textJp) : undefined;
  const nameDraft = base.cardType === "live" ? drafts.names.get(base.nameJp) : undefined;
  const aiDraft: EditorData["aiDraft"] =
    textDraft || nameDraft
      ? {
          textEn: textDraft?.textEn ?? null,
          nameEn: nameDraft?.nameEn ?? null,
          notes: [textDraft?.note, nameDraft?.note].filter((n): n is string => Boolean(n)),
        }
      : null;

  return { translation, prints, textTwins, nameTwins, nameSuggestion, nameHints, aiDraft };
}
