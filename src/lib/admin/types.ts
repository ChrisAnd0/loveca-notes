// Shapes shared by the admin pages' server code and the editor (a client component).
// No server imports here, so the browser bundle can use the constants.

export const CARD_TYPES = ["member", "live", "energy"] as const;
export type CardType = (typeof CARD_TYPES)[number];

// Mirrors the translation_status enum (migration 0001).
export const STATUSES = ["untranslated", "draft", "reviewed"] as const;
export type Status = (typeof STATUSES)[number];

export function isStatus(value: unknown): value is Status {
  return STATUSES.includes(value as Status);
}

export function isCardType(value: unknown): value is CardType {
  return CARD_TYPES.includes(value as CardType);
}

export type Translation = {
  cardStem: string;
  nameEn: string | null;
  textEn: string | null;
  status: Status;
  updatedAt: string;
};

export type Print = {
  cardNumber: string;
  cardType: CardType;
  rarity: string | null;
  isParallel: boolean;
  nameJp: string;
  textJp: string | null;
  imageUrl: string | null;
  idolGroup: string[] | null;
  unit: string[] | null;
  /** The product this print came in (BP01, ブースターパック vol.1). Reprints of an older
   *  card come in later products, so prints of one stem can differ. */
  expansionCode: string | null;
  expansionNameJp: string | null;
};

/** Another stem whose Japanese name or text is identical to this one's. */
export type Twin = { cardStem: string; nameEn: string | null; textEn: string | null; status: Status };

export type NameHint = { jp: string; en: string | null };

export type EditorData = {
  translation: Translation;
  /** Every print of the stem, the base (non-parallel) print first. */
  prints: Print[];
  /** Stems with exactly the same Japanese text: translate once, reuse. */
  textTwins: Twin[];
  /** Stems with exactly the same Japanese name (Live songs, reprinted members). */
  nameTwins: Twin[];
  /** A suggested English name: from the character dictionary (Members) or a translated name twin. */
  nameSuggestion: { value: string; source: string; missing: string[] } | null;
  /** 『』 and 「」 names in the Japanese text, with known English names. */
  nameHints: NameHint[];
  /** The AI draft for this card's text and/or name (data/drafts), if there is one. */
  aiDraft: { textEn: string | null; nameEn: string | null; notes: string[] } | null;
};

/** A plausible product code (BP01, PBN, PBLL02, PR): letters and digits only. Where a
 *  stem's product comes from: see "Products" in translations.ts. */
export function isProductCode(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9]{1,16}$/.test(value);
}

/** The editor's URL for a stem, keeping the product queue if one is chosen. */
export function translateHref(stem: string | null, product: string | null): string {
  const params = new URLSearchParams();
  if (product) params.set("product", product);
  if (stem) params.set("stem", stem);
  const query = params.toString();
  return query ? `/admin/translate?${query}` : "/admin/translate";
}

export const STATUS_LABELS: Record<Status, string> = {
  untranslated: "Untranslated",
  draft: "Draft",
  reviewed: "Reviewed",
};
