import { describe, expect, it } from "vitest";
import { buildDictionary, nameKey, parseCsv, quotedNames, suggestMemberName } from "./names";

const characters = buildDictionary([
  { name_jp: "上原 歩夢", name_en: "Ayumu Uehara" },
  { name_jp: "嵐 千砂都", name_en: "Chisato Arashi" },
  { name_jp: "鬼塚 夏美", name_en: "Natsumi Onitsuka" },
]);

describe("nameKey", () => {
  it("ignores spacing and full-width differences", () => {
    expect(nameKey("高坂 穂乃果")).toBe(nameKey("高坂穂乃果"));
    expect(nameKey("みらくらぱーく！")).toBe(nameKey("みらくらぱーく!"));
    expect(nameKey("µ's")).toBe(nameKey("μ's")); // micro sign vs Greek mu
  });
});

describe("parseCsv", () => {
  it("reads a header and rows, ignoring a BOM, CRLF and blank lines", () => {
    expect(parseCsv("\uFEFFname_jp,name_en\r\n上原 歩夢,Ayumu Uehara\r\n\r\n")).toEqual([
      { name_jp: "上原 歩夢", name_en: "Ayumu Uehara" },
    ]);
  });

  it("refuses quoted fields rather than misread them", () => {
    expect(() => parseCsv('name_jp,name_en\n"a,b",c')).toThrow(/quotes/);
  });
});

describe("buildDictionary", () => {
  it("NFKC-normalizes English names", () => {
    expect(buildDictionary([{ name_jp: "CYaRon！", name_en: "CYaRon！" }]).get(nameKey("CYaRon！"))).toBe("CYaRon!");
  });

  it("accepts spelling variants that agree, and rejects ones that don't", () => {
    const variants = [
      { name_jp: "みらくらぱーく！", name_en: "Mira-Cra Park!" },
      { name_jp: "みらくらぱーく!", name_en: "Mira-Cra Park!" },
    ];
    expect(buildDictionary(variants).size).toBe(1);
    expect(() => buildDictionary([variants[0], { ...variants[1], name_en: "Miracle Park!" }])).toThrow();
  });
});

describe("suggestMemberName", () => {
  it("translates one character, whatever the spacing", () => {
    expect(suggestMemberName("上原歩夢", characters)).toEqual({ value: "Ayumu Uehara", missing: [] });
  });

  it("translates multi-character names joined by & or ＆", () => {
    expect(suggestMemberName("嵐 千砂都＆鬼塚夏美", characters)?.value).toBe("Chisato Arashi & Natsumi Onitsuka");
  });

  it("keeps unmatched parts in Japanese and lists them", () => {
    expect(suggestMemberName("上原歩夢&澁谷かのん", characters)).toEqual({
      value: "Ayumu Uehara & 澁谷かのん",
      missing: ["澁谷かのん"],
    });
  });

  it("suggests nothing when no part matches", () => {
    expect(suggestMemberName("澁谷かのん", characters)).toBeNull();
  });
});

describe("quotedNames", () => {
  it("lists 『』 and 「」 names once each", () => {
    expect(quotedNames("『虹ヶ咲』のメンバーと『虹ヶ咲』の「上原歩夢」")).toEqual({
      groups: ["虹ヶ咲"],
      quotes: ["上原歩夢"],
    });
  });

  it("leaves out quoted abilities", () => {
    expect(quotedNames("「上原歩夢」は「【常時】ライブの合計スコアを＋３する。」を得る。").quotes).toEqual(["上原歩夢"]);
  });
});
