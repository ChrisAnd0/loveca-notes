// The card text glossary: every token that appears in official card text, with its
// English name. Card text marks keywords and icons with tokens like 【登場】, [E] or
// [heart01]; the renderer turns them into badges and icons. English translations use
// typed aliases instead ([Entry], [E], [Pink Heart]) that render identically.
//
// Source: the official site's card API returns a `textIcons` map (token -> icon file)
// with every detail response. That map is the authority for which tokens exist; the
// counts in comments are uses across the 1,143 base cards with text (2026-12-16).
// The English names are Chris's terminology decisions; the comments say why.
//
// Spacing in English text (Japanese has no spaces, so there's nothing to copy):
// - Keyword badges (ability, condition, limit) take no spaces between or after them,
//   as on the printed card: "[Entry][1/Turn]Pay [E][E]: draw a card." The renderer
//   gives badges their own margin and ignores stray spaces after them, so a typed
//   space still looks the same; the rule just keeps the source text consistent.
// - Icons inside a sentence are words, with normal spacing: "gain [Blade] and [Pink Heart]".
// - Repeated icons sit together, like a cost: "[E][E]", "[ALL Heart][ALL Heart]".

export type TokenKind =
  | "ability" // the ability type every ability starts with: 【登場】, 【常時】, ...
  | "condition" // where the member must be for the ability to work: 【センター】, ...
  | "limit" // how often the ability can be used: [ターン1回], ...
  | "icon"; // a game symbol with no text in it: [E], [ブレード], hearts, ...

export type GlossaryEntry = {
  /** Stable id, used in code and CSS, and as our icon file's name. Never shown. */
  id: string;
  kind: TokenKind;
  /** The official tokens, exactly as the site writes them. The first is the usual form. */
  tokensJp: string[];
  /** The English name: the badge text for keywords, the alt text/tooltip for icons. */
  labelEn: string;
  /** Extra English spellings accepted when typing translations. labelEn is always
   *  accepted too, and matching ignores case: [blade] = [Blade]. */
  aliasesEn?: string[];
  /** The official icon's file name under OFFICIAL_ICON_URL. Our copy is saved as
   *  `${id}.png` (see iconSrc). Keyword badges have Japanese text baked into their
   *  images, so English text renders those as our own badges instead. */
  officialIcon: string;
  /** Keyword entries only (every kind but "icon"): the English badge's colors, read
   *  from the official badge image (background, then text). Tested to be present. */
  badge?: { bg: string; fg: string };
};

// Where the icons come from. Only `npm run icons` (scripts/download-icons.ts) uses it.
export const OFFICIAL_ICON_URL = "https://llofficial-cardgame.com/wordpress/wp-content/images/texticon/";

// Where the app loads them from: our own copies in public/card-icons/, so card text
// keeps its icons if the official site goes down. Render them through <CardIcon>.
export const CARD_ICON_PATH = "/card-icons/";

/** The URL of an entry's icon, served from public/card-icons/. */
export function iconSrc(entry: GlossaryEntry): string {
  return `${CARD_ICON_PATH}${entry.id}.png`;
}

// Full-width brackets (［ターン1回］) appear on a few cards: the tokenizer folds them to
// [ ] before matching, so they aren't listed separately here.
export const GLOSSARY: GlossaryEntry[] = [
  // Ability types. Spelled out, like Loveca's own two-kanji badges, rather than
  // Weiss Schwarz/Vanguard's ACT/CONT/AUTO. No "On": the badges name a moment.
  { id: "entry", kind: "ability", tokensJp: ["【登場】"], labelEn: "Entry", officialIcon: "toujyou.png", badge: { bg: "#d01b79", fg: "#ffffff" } }, // 420
  { id: "live-start", kind: "ability", tokensJp: ["【ライブ開始時】"], labelEn: "Live Start", officialIcon: "live_start.png", badge: { bg: "#ed783e", fg: "#ffffff" } }, // 369
  { id: "live-success", kind: "ability", tokensJp: ["【ライブ成功時】"], labelEn: "Live Success", officialIcon: "live_success.png", badge: { bg: "#e73820", fg: "#ffffff" } }, // 171
  { id: "activate", kind: "ability", tokensJp: ["【起動】"], labelEn: "Activate", officialIcon: "kidou.png", badge: { bg: "#3db8eb", fg: "#ffffff" } }, // 182
  { id: "continuous", kind: "ability", tokensJp: ["【常時】"], labelEn: "Continuous", officialIcon: "jyouji.png", badge: { bg: "#784799", fg: "#ffffff" } }, // 181
  { id: "auto", kind: "ability", tokensJp: ["【自動】"], labelEn: "Auto", officialIcon: "jidou.png", badge: { bg: "#0da95f", fg: "#ffffff" } }, // 106

  // Position conditions. [センター] is a one-card site typo for 【センター】.
  { id: "center", kind: "condition", tokensJp: ["【センター】", "[センター]"], labelEn: "Center", officialIcon: "center.png", badge: { bg: "#8ec31f", fg: "#ffffff" } }, // 24 + 1
  { id: "left-side", kind: "condition", tokensJp: ["【左サイド】"], labelEn: "Left Side", officialIcon: "leftside.png", badge: { bg: "#00aebf", fg: "#ffffff" } }, // 8
  { id: "right-side", kind: "condition", tokensJp: ["【右サイド】"], labelEn: "Right Side", officialIcon: "rightside.png", badge: { bg: "#ec739c", fg: "#ffffff" } }, // 7

  // Usage limits. Written out on the badge (Loveca's badges favor clarity over
  // brevity); 1/Turn is the quick way to type it.
  { id: "turn-1", kind: "limit", tokensJp: ["[ターン1回]", "【ターン1回】"], labelEn: "1 per Turn", aliasesEn: ["1/Turn", "Once per Turn"], officialIcon: "turn1.png", badge: { bg: "#ede700", fg: "#784799" } }, // 155 + 4
  { id: "turn-2", kind: "limit", tokensJp: ["[ターン2回]"], labelEn: "2 per Turn", aliasesEn: ["2/Turn", "Twice per Turn"], officialIcon: "turn2.png", badge: { bg: "#784799", fg: "#ede700" } }, // 7
  { id: "turn-3", kind: "limit", tokensJp: ["[ターン3回]"], labelEn: "3 per Turn", aliasesEn: ["3/Turn"], officialIcon: "turn3.png", badge: { bg: "#0075c1", fg: "#ede700" } }, // 1

  // Icons. Language-neutral, so English text shows the official images too.
  { id: "energy", kind: "icon", tokensJp: ["[E]"], labelEn: "Energy", aliasesEn: ["E"], officialIcon: "icon_energy.png" }, // 199
  // The blade is a penlight (idol-fandom slang). Kept as Blade: it's the official
  // word (ブレード), and the icon explains it.
  { id: "blade", kind: "icon", tokensJp: ["[ブレード]"], labelEn: "Blade", officialIcon: "icon_blade.png" }, // 427

  // Hearts. The site accepts color words ([赤ハート]) as well as numbers ([heart02]).
  { id: "heart-colorless", kind: "icon", tokensJp: ["[heart0]", "[無ハート]"], labelEn: "Colorless Heart", officialIcon: "heart_00.png" }, // 61
  { id: "heart-pink", kind: "icon", tokensJp: ["[heart01]", "[桃ハート]"], labelEn: "Pink Heart", officialIcon: "heart_01.png" }, // 60
  { id: "heart-red", kind: "icon", tokensJp: ["[heart02]", "[赤ハート]"], labelEn: "Red Heart", officialIcon: "heart_02.png" }, // 79 + 3
  { id: "heart-yellow", kind: "icon", tokensJp: ["[heart03]", "[黄ハート]"], labelEn: "Yellow Heart", officialIcon: "heart_03.png" }, // 56
  { id: "heart-green", kind: "icon", tokensJp: ["[heart04]", "[緑ハート]"], labelEn: "Green Heart", officialIcon: "heart_04.png" }, // 63 + 1
  { id: "heart-blue", kind: "icon", tokensJp: ["[heart05]", "[青ハート]"], labelEn: "Blue Heart", officialIcon: "heart_05.png" }, // 59
  { id: "heart-purple", kind: "icon", tokensJp: ["[heart06]", "[紫ハート]"], labelEn: "Purple Heart", officialIcon: "heart_06.png" }, // 69
  { id: "heart-orange", kind: "icon", tokensJp: ["[橙ハート]"], labelEn: "Orange Heart", officialIcon: "heart_07.png" }, // 0 so far
  { id: "heart-all", kind: "icon", tokensJp: ["[ALLハート]"], labelEn: "ALL Heart", officialIcon: "icon_all.png" }, // 12

  // Bladehearts (one word): a heart with a penlight, revealed during Cheer.
  { id: "bladeheart-pink", kind: "icon", tokensJp: ["[桃ブレードハート]"], labelEn: "Pink Bladeheart", officialIcon: "blade_heart01.png" },
  { id: "bladeheart-red", kind: "icon", tokensJp: ["[赤ブレードハート]"], labelEn: "Red Bladeheart", officialIcon: "blade_heart02.png" },
  { id: "bladeheart-yellow", kind: "icon", tokensJp: ["[黄ブレードハート]"], labelEn: "Yellow Bladeheart", officialIcon: "blade_heart03.png" },
  { id: "bladeheart-green", kind: "icon", tokensJp: ["[緑ブレードハート]"], labelEn: "Green Bladeheart", officialIcon: "blade_heart04.png" },
  { id: "bladeheart-blue", kind: "icon", tokensJp: ["[青ブレードハート]"], labelEn: "Blue Bladeheart", officialIcon: "blade_heart05.png" },
  { id: "bladeheart-purple", kind: "icon", tokensJp: ["[紫ブレードハート]"], labelEn: "Purple Bladeheart", officialIcon: "blade_heart06.png" },
  { id: "bladeheart-orange", kind: "icon", tokensJp: ["[橙ブレードハート]"], labelEn: "Orange Bladeheart", officialIcon: "blade_heart08.png" },
  { id: "bladeheart-all", kind: "icon", tokensJp: ["[ALLブレード]", "[全ブレード]"], labelEn: "ALL Bladeheart", officialIcon: "icon_b_all.png" }, // 16
  { id: "bladeheart-colorless-double", kind: "icon", tokensJp: ["[無2]"], labelEn: "Double Colorless Bladeheart", officialIcon: "blade_heart07.png" }, // 1

  // Cheer-reveal icons on Live cards.
  { id: "score", kind: "icon", tokensJp: ["[スコア]"], labelEn: "Score", officialIcon: "icon_score.png" }, // 14
  { id: "draw", kind: "icon", tokensJp: ["[ドロー]"], labelEn: "Draw", officialIcon: "icon_draw.png" }, // 1
];

// The site's textIcons map also has bare スコア, ドロー, ALL1 and 無2 (no brackets).
// Those are for its stat fields, not card text: matched in text, bare スコア would turn
// the ordinary word in ライブの合計スコア ("the live's total score") into an icon. So
// they're deliberately left out.

// Game terms that are plain words in card text, not tokens. Listed for the glossary
// page and so the admin page can check English text uses them consistently.
// Capitalization is their only marker in English ("put into Wait"), so lowercase
// "wait"/"active" in a translation is probably a mistake.
export const PLAIN_TERMS: { termJp: string; termEn: string }[] = [
  { termJp: "エール", termEn: "Cheer" }, // Bushiroad's Hololive OCG term
  { termJp: "バトンタッチ", termEn: "Baton Pass" }, // Bushiroad's Hololive OCG term
  { termJp: "控え室", termEn: "Waiting Room" }, // Weiss Schwarz's term
  { termJp: "アクティブ", termEn: "Active" },
  { termJp: "ウェイト", termEn: "Wait" },
];
