import { describe, expect, it } from "vitest";
import { GLOSSARY, type GlossaryEntry } from "./glossary";
import { buildTokenTable, dropSpacesAfterKeywords, isKeyword, tokenize, type Segment } from "./tokenize";

// A compact view of segments for readable assertions: plain text as itself,
// tokens as "#id". e.g. ["#entry", "#energy", "を支払う"]
function shape(segments: Segment[]): string[] {
  return segments.map((s) => (s.kind === "text" ? s.text : `#${s.entry.id}`));
}

describe("tokenize: Japanese", () => {
  it("splits keywords, icons and text", () => {
    expect(shape(tokenize("【登場】[E][E]支払ってもよい：カードを1枚引く。"))).toEqual([
      "#entry",
      "#energy",
      "#energy",
      "支払ってもよい：カードを1枚引く。",
    ]);
  });

  it("matches tokens mid-text and at the end", () => {
    expect(shape(tokenize("このメンバーは[ブレード]を得る。[heart01]"))).toEqual([
      "このメンバーは",
      "#blade",
      "を得る。",
      "#heart-pink",
    ]);
  });

  it("accepts every spelling the glossary lists", () => {
    expect(shape(tokenize("[heart02][赤ハート]"))).toEqual(["#heart-red", "#heart-red"]);
    expect(shape(tokenize("[センター]【センター】"))).toEqual(["#center", "#center"]);
  });

  it("folds full-width brackets", () => {
    expect(shape(tokenize("［ターン1回］"))).toEqual(["#turn-1"]);
  });

  it("keeps the raw token as written, before folding", () => {
    const [segment] = tokenize("［ターン1回］");
    expect(segment).toMatchObject({ kind: "token", raw: "［ターン1回］" });
  });

  it("leaves unknown brackets as plain text", () => {
    expect(shape(tokenize("【登場】[これは不明]を得る"))).toEqual(["#entry", "[これは不明]を得る"]);
  });

  it("does not match bare words without brackets", () => {
    // ライブの合計スコア is "the live's total score": スコア must stay a word here.
    expect(shape(tokenize("ライブの合計スコアを＋1する。"))).toEqual(["ライブの合計スコアを＋1する。"]);
  });

  it("keeps line breaks in the text", () => {
    expect(shape(tokenize("【自動】A\n【常時】B"))).toEqual(["#auto", "A\n", "#continuous", "B"]);
  });

  it("does not match a bracket that spans lines", () => {
    expect(shape(tokenize("[E\n]"))).toEqual(["[E\n]"]);
  });

  it("returns nothing for empty text", () => {
    expect(tokenize("")).toEqual([]);
  });
});

describe("tokenize: English", () => {
  it("matches labels and aliases", () => {
    expect(shape(tokenize("[Entry] [1/Turn] Pay [E][E]: draw a card."))).toEqual([
      "#entry",
      " ",
      "#turn-1",
      " Pay ",
      "#energy",
      "#energy",
      ": draw a card.",
    ]);
  });

  it("ignores case", () => {
    expect(shape(tokenize("[blade][PINK HEART][live start]"))).toEqual([
      "#blade",
      "#heart-pink",
      "#live-start",
    ]);
  });

  it("accepts the label as well as aliases", () => {
    expect(shape(tokenize("[1 per Turn][Once per Turn][1/Turn]"))).toEqual(["#turn-1", "#turn-1", "#turn-1"]);
  });

  it("leaves unknown brackets as plain text", () => {
    expect(shape(tokenize("[Entry] Gain [Blades]."))).toEqual(["#entry", " Gain [Blades]."]);
  });
});

describe("the glossary", () => {
  it("has no spelling claimed by two entries", () => {
    expect(() => buildTokenTable(GLOSSARY)).not.toThrow();
  });

  it("has unique ids (they're also the icon file names)", () => {
    const ids = GLOSSARY.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives every keyword entry badge colors, and no icon entry any", () => {
    for (const entry of GLOSSARY) {
      expect(entry.badge !== undefined, entry.id).toBe(isKeyword(entry));
    }
  });

  it("would refuse an ambiguous spelling", () => {
    const clash: GlossaryEntry[] = [
      { id: "a", kind: "icon", tokensJp: ["[X]"], labelEn: "A", officialIcon: "a.png" },
      { id: "b", kind: "icon", tokensJp: ["[Y]"], labelEn: "B", aliasesEn: ["x"], officialIcon: "b.png" },
    ];
    expect(() => buildTokenTable(clash)).toThrow(/claimed by both "a" and "b"/);
  });
});

describe("dropSpacesAfterKeywords", () => {
  const spaced = (text: string) => shape(dropSpacesAfterKeywords(tokenize(text)));

  it("drops spaces between and after keyword badges", () => {
    expect(spaced("[Entry] [1/Turn] Pay [E][E]: draw.")).toEqual(["#entry", "#turn-1", "Pay ", "#energy", "#energy", ": draw."]);
  });

  it("renders spaced and unspaced text the same", () => {
    expect(spaced("[Entry] [1/Turn] Pay")).toEqual(spaced("[Entry][1/Turn]Pay"));
  });

  it("keeps the spaces around icons, which are words", () => {
    expect(spaced("gain [Blade] and [Pink Heart].")).toEqual(["gain ", "#blade", " and ", "#heart-pink", "."]);
  });

  it("keeps line breaks beside keywords", () => {
    expect(spaced("[Entry]Draw.\n[Live Start]Gain.")).toEqual(["#entry", "Draw.\n", "#live-start", "Gain."]);
  });

  it("keeps the space before a keyword mentioned mid-sentence", () => {
    expect(spaced("a member with [Live Start] abilities")).toEqual(["a member with ", "#live-start", "abilities"]);
  });

  it("drops ideographic spaces too", () => {
    expect(spaced("【登場】　カードを引く")).toEqual(["#entry", "カードを引く"]);
  });
});
