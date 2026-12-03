import { describe, it, expect } from "vitest";
import { LANGS, htmlLang, nativeName, altLangPath, pickLang } from "../../src/i18n/langs";

describe("langs", () => {
  it("lists languages", () => {
    expect(LANGS).toEqual(["en", "vi", "ja", "zh-hant", "zh-hans", "th", "es", "id"]);
  });
  it("html lang and native names", () => {
    expect(htmlLang("zh-hant")).toBe("zh-Hant");
    expect(nativeName("th")).toBe("ไทย");
  });
  it("altLangPath", () => {
    expect(altLangPath("/korean-100days/vi/learn/day-3/", "ja")).toBe("/korean-100days/ja/learn/day-3/");
    expect(altLangPath("/korean-100days/", "es")).toBe("/korean-100days/es/");
  });
  it("pickLang", () => {
    expect(pickLang(["zh-TW", "en"])).toBe("zh-hant");
    expect(pickLang(["zh-CN"])).toBe("zh-hans");
    expect(pickLang(["id-ID"])).toBe("id");
    expect(pickLang(["ko-KR", "fr"])).toBe("en");
  });
});
