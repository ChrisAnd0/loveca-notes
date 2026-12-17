export type ExpansionRef = {
  code: string;
  nameJp: string;
};

export type CardTypeJp = "メンバー" | "ライブ" | "エネルギー";

// A card as the official card-list API returns it (GET /card-list-user/detail -> .card).
// The fields are generic across card kinds, and several mean different things depending
// on card_kind. See mapCard in parse.ts for the mapping, verified against all 180 stored
// BP01 cards (2026-12-15). Every value arrives as a string; "-" or "" means "none".
export type ApiCard = {
  card_number: string;
  card_name: string;
  card_kind: string;
  rare: string;
  picture: string; // e.g. "BP01/PL!N-bp1-001-R.png", relative to the card image base URL
  cost: string; // Member: cost. Live: special heart (ドロー / スコア)
  attack: string; // Member: blade. Live: bladeheart
  blade_heart: string; // Member: bladeheart. Live: score
  heart0: string; // heart0..heart06: per-color heart counts (0 = colorless/無)
  work_title: string; // series title(s), "/"-joined on crossover cards
  group_name: string; // idol group(s), e.g. "μ's"; "/"-joined on crossover cards
  unit_name: string;
  text: string;
  parallel_param: string; // "〇" when the site classifies the print as a parallel
  [heartField: `heart${string}`]: string;
};

export type ScrapedCard = {
  cardNumber: string;
  nameJp: string;
  cardTypeJp: CardTypeJp;
  expansionCode: string;
  expansionNameJp: string;
  rarity: string | null;
  isParallel: boolean;
  cost: number | null;
  // スコア — a Live card's point value.
  score: number | null;
  // ブレード — a Member card's stat. Distinct from score, see 0002 migration.
  blade: number | null;
  // ブレードハート — a single when-revealed-via-Yell icon: a color (pink, blue, ...), all,
  // or colorless_double. See 0006 migration for the vocabulary. Absent on the earliest sets.
  bladeheart: string | null;
  // 基本ハート (Member) or 必要ハート (Live) — same shape, different label by card type.
  // Per-color counts keyed by color name, e.g. {"colorless": 7, "blue": 5}.
  hearts: Record<string, number> | null;
  // 特殊ハート — a Live card's single Yell-icon trigger: draw or score.
  specialHeart: string | null;
  // Series title(s), e.g. ラブライブ！サンシャイン!! — several on crossover cards.
  seriesJp: string[] | null;
  // Idol group(s), e.g. Aqours, 虹ヶ咲 (short forms, as in card text). Several on crossovers.
  idolGroupJp: string[] | null;
  unitJp: string | null;
  textJp: string | null;
  imageUrl: string;
};
