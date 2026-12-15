import type { ApiCard, CardTypeJp, ExpansionRef, ScrapedCard } from "./types";

const CARD_IMAGE_BASE = "https://llofficial-cardgame.com/wordpress/wp-content/images/cardlist/";

type SearchForm = {
  items: { fields?: { name?: string; master?: Record<string, string> }[] }[];
};

// The search form's "title" dropdown enumerates every expansion as code -> name.
// It's the same list the old HTML <select name="title"> had.
export function parseExpansions(form: SearchForm): ExpansionRef[] {
  const titleField = form.items
    .flatMap((item) => item.fields ?? [])
    .find((field) => field.name === "title");
  if (!titleField?.master) {
    throw new Error('Search form has no "title" field: the API shape may have changed.');
  }
  return Object.entries(titleField.master).map(([code, nameJp]) => ({ code, nameJp }));
}

const CARD_TYPES_JP: CardTypeJp[] = ["メンバー", "ライブ", "エネルギー"];

// Our stored names for hearts and icons are descriptive (see 0006 migration for the full
// vocabulary). These tables translate the API's values into them.

// The API's per-color heart count fields. Verified against each card's readable heart
// string (e.g. "赤1黄1") on all 132 BP01 cards that have hearts.
const HEART_FIELDS: Record<string, string> = {
  heart0: "colorless", // 無
  heart01: "pink", // 桃
  heart02: "red", // 赤
  heart03: "yellow", // 黄
  heart04: "green", // 緑
  heart05: "blue", // 青
  heart06: "purple", // 紫
};

// Bladeheart values as the API writes them ("青1", "ALL1", ...).
const BLADEHEARTS: Record<string, string> = {
  桃1: "pink",
  赤1: "red",
  黄1: "yellow",
  緑1: "green",
  青1: "blue",
  紫1: "purple",
  橙1: "orange",
  無2: "colorless_double", // the double-colorless icon: one icon, not two colorless hearts
  ALL1: "all",
  "[全ブレード]": "all", // same icon as ALL1, just entered differently on a few cards
};

// A Live card's special heart, which the API puts in its `cost` field.
const SPECIAL_HEARTS: Record<string, string> = {
  ドロー: "draw",
  スコア: "score",
};

// Unrecognized values are a signal the site added something new (a new icon, a new
// heart color). Warn once per value and store null, rather than guessing a name.
const warned = new Set<string>();
function warnUnmapped(field: string, value: string, cardNumber: string) {
  const key = `${field}:${value}`;
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(
    `  ⚠ Unmapped ${field} value "${value}" (first seen on ${cardNumber}). Stored as null; add it to parse.ts.`,
  );
}
export function unmappedWarningCount(): number {
  return warned.size;
}

// "-" and "" both mean "this card has none".
function present(value: string | undefined | null): string | null {
  const trimmed = value?.trim();
  return trimmed && trimmed !== "-" ? trimmed : null;
}

function toNumber(value: string | undefined | null): number | null {
  const v = present(value);
  if (v === null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function lookup(table: Record<string, string>, field: string, value: string | null, cardNumber: string) {
  if (value === null) return null;
  const mapped = table[value];
  if (!mapped) warnUnmapped(field, value, cardNumber);
  return mapped ?? null;
}

function splitList(value: string | undefined): string[] | null {
  const parts = (value ?? "").split("/").map((s) => s.trim()).filter(Boolean);
  return parts.length > 0 ? parts : null;
}

export function mapCard(card: ApiCard, expansion: ExpansionRef): ScrapedCard {
  const cardTypeJp = CARD_TYPES_JP.find((t) => t === card.card_kind);
  if (!cardTypeJp) {
    throw new Error(`Unrecognized card kind "${card.card_kind}" on ${card.card_number}`);
  }
  const isMember = cardTypeJp === "メンバー";
  const isLive = cardTypeJp === "ライブ";

  // Per-color heart counts, e.g. {"colorless": 7, "blue": 5}. Every heartNN field the API
  // sends is checked, so a new one (an orange heart field, say) warns instead of vanishing.
  let hearts: Record<string, number> | null = null;
  if (cardTypeJp !== "エネルギー") {
    hearts = {};
    for (const [field, value] of Object.entries(card)) {
      if (!/^heart\d+$/.test(field) || !(Number(value) > 0)) continue;
      const color = lookup(HEART_FIELDS, "heart field", field, card.card_number);
      if (color) hearts[color] = Number(value);
    }
    if (Object.keys(hearts).length === 0) hearts = null;
  }

  // The same API field means different things on Member and Live cards:
  //   Member: cost = cost,          attack = blade,      blade_heart = bladeheart
  //   Live:   cost = special heart, attack = bladeheart, blade_heart = score
  const bladeheartRaw = present(isLive ? card.attack : isMember ? card.blade_heart : null);

  return {
    cardNumber: card.card_number,
    nameJp: card.card_name.trim(),
    cardTypeJp,
    expansionCode: expansion.code,
    expansionNameJp: expansion.nameJp,
    rarity: present(card.rare),
    isParallel: card.parallel_param === "〇",
    cost: isMember ? toNumber(card.cost) : null,
    score: isLive ? toNumber(card.blade_heart) : null,
    blade: isMember ? toNumber(card.attack) : null,
    bladeheart: lookup(BLADEHEARTS, "bladeheart", bladeheartRaw, card.card_number),
    hearts,
    specialHeart: isLive
      ? lookup(SPECIAL_HEARTS, "special heart", present(card.cost), card.card_number)
      : null,
    groupsJp: splitList(card.work_title),
    unitJp: present(card.unit_name),
    textJp: present(card.text),
    imageUrl: CARD_IMAGE_BASE + card.picture,
  };
}
