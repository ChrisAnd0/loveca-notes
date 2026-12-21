import { describe, expect, it } from "vitest";
import { checkName, checkTranslation } from "./checks";

const kinds = (jp: string | null, en: string) => checkTranslation(jp, en).map((w) => w.kind);

describe("checkTranslation", () => {
  it("passes a faithful translation", () => {
    const jp = "【登場】[ターン1回][E][E]支払ってもよい：ライブ終了時まで、[ブレード]と[heart01]を得る。";
    const en = "[Entry][1/Turn]You may pay [E][E]: until the end of the live, gain [Blade] and [Pink Heart].";
    expect(checkTranslation(jp, en)).toEqual([]);
  });

  it("says nothing about an empty translation", () => {
    expect(checkTranslation("【登場】カードを1枚引く。", "  ")).toEqual([]);
  });

  it("counts tokens by glossary id, so JP and EN spellings match", () => {
    expect(kinds("[heart01][赤ハート]", "[pink heart][Red Heart]")).toEqual([]);
  });

  it("flags a swapped token both ways", () => {
    const warnings = checkTranslation("【ライブ開始時】[heart01]を得る。", "[Live Success]Gain [Pink Heart].");
    expect(warnings.map((w) => w.message)).toEqual([
      "[Live Start]: 1 in the Japanese, 0 in the English",
      "[Live Success]: 0 in the Japanese, 1 in the English",
    ]);
  });

  it("flags a missing repeat", () => {
    expect(checkTranslation("[E][E]支払う", "Pay [E].")[0].message).toBe("[Energy]: 2 in the Japanese, 1 in the English");
  });

  it("flags unknown brackets, once each", () => {
    const warnings = checkTranslation(null, "Gain [Pnk Heart] and [Pnk Heart] and 【Entry】.");
    // (【】 also trip the full-width check, which is fine: they don't belong in English.)
    expect(warnings.filter((w) => w.kind === "unknown-token").map((w) => w.message)).toEqual([
      "[Pnk Heart] isn't a known token, so it shows as plain text",
      "【Entry】 isn't a known token, so it shows as plain text",
    ]);
  });

  it("flags plain game terms that aren't capitalized", () => {
    const warnings = checkTranslation(null, "Put it into wait, then make it active. Put a card in the waiting room. Cheer.");
    expect(warnings.map((w) => w.message)).toEqual([
      '"waiting room": the game term is written "Waiting Room"',
      '"active": the game term is written "Active"',
      '"wait": the game term is written "Wait"',
    ]);
  });

  it("doesn't flag words that only contain a term", () => {
    expect(kinds(null, "Waits and inactive and Activate and Cheerful.")).toEqual([]);
  });

  it("flags leftover Japanese and full-width characters", () => {
    expect(checkTranslation(null, "a 『虹ヶ咲』 member: score ＋１.")[0].message).toBe(
      "Japanese or full-width characters left: 『 虹 ヶ 咲 』 ＋ １",
    );
  });

  it("doesn't count a JP token in English text as leftover Japanese", () => {
    expect(kinds("[ブレード]", "Gain [ブレード].")).toEqual([]);
  });
});

describe("checkName", () => {
  it("passes plain English and flags Japanese", () => {
    expect(checkName("Ayumu Uehara & Kanon Shibuya")).toEqual([]);
    expect(checkName("Ayumu Uehara & 澁谷かのん")).toHaveLength(1);
  });
});
