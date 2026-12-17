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

// Known data-entry errors on the official site, fixed before mapping. Each correction
// applies only while the site still has the wrong value (`from`); if the site fixes its
// data, the scraper warns that the entry is stale and can be deleted.
type SiteCorrection = { field: keyof ApiCard; from: string; to: string; why: string };
const SITE_CORRECTIONS: Record<string, SiteCorrection[]> = {
  "PL!-bp4-002-SEC": [
    {
      field: "blade_heart",
      from: "紫2",
      to: "紫1",
      why: "the printed card has one purple bladeheart, as do its R＋ and P prints",
    },
  ],
};

function applySiteCorrections(card: ApiCard): ApiCard {
  const corrections = SITE_CORRECTIONS[card.card_number];
  if (!corrections) return card;
  const fixed = { ...card };
  for (const { field, from, to } of corrections) {
    if (fixed[field] === from) {
      (fixed as Record<string, string>)[field] = to;
    } else {
      console.warn(
        `  ⚠ Stale site correction for ${card.card_number}.${String(field)}: expected "${from}", ` +
          `site now has "${fixed[field]}". If the site fixed it, remove the entry from parse.ts.`,
      );
    }
  }
  return fixed;
}

// Expansion release dates the site leaves blank, filled in by hand. Used only while the
// site has no date; if the site adds one, its date wins and the scraper warns that the
// entry can be removed.
const RELEASE_DATE_FALLBACKS: Record<string, { date: string; why: string }> = {
  PLSD01: {
    date: "2025-08-09",
    why: "blank on the site; its product page (/products/sd03/) gives 8月9日(土), a Saturday in 2025",
  },
};

export function resolveReleaseDate(expansionCode: string, siteDate: string | null): string | null {
  const fallback = RELEASE_DATE_FALLBACKS[expansionCode];
  if (fallback && siteDate) {
    console.warn(
      `  ⚠ The site now has a release date for ${expansionCode} (${siteDate}); ` +
        `remove its RELEASE_DATE_FALLBACKS entry (${fallback.date}) from parse.ts.`,
    );
  }
  return siteDate ?? fallback?.date ?? null;
}

// The site mixes full-width and half-width characters in some fields as a data-entry
// inconsistency (e.g. rarity "P＋" on 11 cards next to "P+" on 174). NFKC folds them
// together. Card numbers are NOT normalized: they're identifiers, and the stored ones
// keep the site's full-width ＋.
function normalizeWidth(value: string | null): string | null {
  return value === null ? null : value.normalize("NFKC");
}

// Some printings of the same card carry stray spaces before line breaks; trim them so
// identical cards have identical text.
function cleanText(value: string | null): string | null {
  if (value === null) return null;
  const cleaned = value.replace(/\r\n?/g, "\n").replace(/[ \t　]+\n/g, "\n").trim();
  return cleaned || null;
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

export function mapCard(apiCard: ApiCard, expansion: ExpansionRef): ScrapedCard {
  const card = applySiteCorrections(apiCard);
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
    rarity: normalizeWidth(present(card.rare)),
    // Energy is always parallel: it has no gameplay identity (like mana), so no Energy
    // card is ever a distinct card for deckbuilding. The site flags most Energy parallel
    // but leaves the 7 generic prints (LL-E-001..005 SD, LL-E-002/004 PR) unflagged.
    // For Members and Lives the site's flag matches our rule: one base print per card
    // number stem, every other print parallel.
    isParallel: cardTypeJp === "エネルギー" || card.parallel_param === "〇",
    cost: isMember ? toNumber(card.cost) : null,
    score: isLive ? toNumber(card.blade_heart) : null,
    blade: isMember ? toNumber(card.attack) : null,
    bladeheart: lookup(BLADEHEARTS, "bladeheart", bladeheartRaw, card.card_number),
    hearts,
    specialHeart: isLive
      ? lookup(SPECIAL_HEARTS, "special heart", present(card.cost), card.card_number)
      : null,
    seriesJp: splitList(card.work_title),
    idolGroupJp: splitList(card.group_name),
    unitJp: present(card.unit_name),
    textJp: cleanText(present(card.text)),
    imageUrl: CARD_IMAGE_BASE + card.picture,
  };
}
