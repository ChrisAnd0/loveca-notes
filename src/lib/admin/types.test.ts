import { describe, expect, it } from "vitest";
import { isProductCode, translateHref } from "./types";

describe("isProductCode", () => {
  it("accepts letters and digits, nothing that could change a filter", () => {
    expect(isProductCode("BP01")).toBe(true);
    expect(isProductCode("PBLL02")).toBe(true);
    expect(isProductCode("PR")).toBe(true);
    expect(isProductCode("BP01,x")).toBe(false);
    expect(isProductCode("")).toBe(false);
    expect(isProductCode(undefined)).toBe(false);
  });
});

describe("translateHref", () => {
  it("keeps the product queue and encodes the stem", () => {
    expect(translateHref("PL!N-bp1-001", "BP01")).toBe("/admin/translate?product=BP01&stem=PL%21N-bp1-001");
    expect(translateHref(null, null)).toBe("/admin/translate");
  });
});
