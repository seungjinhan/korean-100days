import { describe, expect, it } from "vitest";
import { BODY_MAX, TITLE_MAX, toDoc, validate, type FormValues } from "../../src/lib/admin-form";

const ok: FormValues = {
  title: "인사",
  youtubeUrl: "https://youtu.be/dQw4w9WgXcQ?si=x",
  body: "줄1\n줄2",
  lang: "all",
  category: "conversation",
};

describe("admin form validate", () => {
  it("accepts a valid video and post", () => {
    expect(validate("videos", ok)).toEqual({});
    expect(validate("posts", { ...ok, youtubeUrl: "" })).toEqual({});
  });
  it("requires a title of at most 100 chars", () => {
    expect(validate("posts", { ...ok, title: "   " }).title).toMatch(/입력/);
    expect(validate("posts", { ...ok, title: "가".repeat(TITLE_MAX) }).title).toBeUndefined();
    expect(validate("posts", { ...ok, title: "가".repeat(TITLE_MAX + 1) }).title).toMatch(/100자/);
  });
  it("requires a YouTube link that yields an id, and says how to fix it", () => {
    expect(validate("videos", { ...ok, youtubeUrl: "" }).youtubeUrl).toMatch(/youtu/);
    const msg = validate("videos", { ...ok, youtubeUrl: "https://evil.com/watch?v=dQw4w9WgXcQ" }).youtubeUrl;
    expect(msg).toMatch(/youtu\.be/);
    expect(validate("posts", { ...ok, youtubeUrl: "junk" }).youtubeUrl).toBeUndefined();
  });
  it("limits the body to 5000 chars", () => {
    expect(validate("posts", { ...ok, body: "a".repeat(BODY_MAX) }).body).toBeUndefined();
    expect(validate("posts", { ...ok, body: "a".repeat(BODY_MAX + 1) }).body).toMatch(/5000자/);
  });
  it("only allows all or a site language", () => {
    expect(validate("posts", { ...ok, lang: "vi" }).lang).toBeUndefined();
    expect(validate("posts", { ...ok, lang: "ko" }).lang).toBeDefined();
  });
});

describe("admin form category", () => {
  it("is required and must be one of the 5 slugs", () => {
    expect(validate("posts", { ...ok, category: "" }).category).toMatch(/분류/);
    expect(validate("videos", { ...ok, category: "spam" }).category).toBeDefined();
    for (const c of ["conversation", "grammar", "pronunciation", "culture", "notice"]) {
      expect(validate("posts", { ...ok, category: c }).category).toBeUndefined();
    }
  });
});

describe("admin form toDoc", () => {
  it("video: stores the extracted youtubeId and maps body to description", () => {
    expect(toDoc("videos", { ...ok, title: " 인사 " })).toEqual({
      title: "인사",
      youtubeUrl: "https://youtu.be/dQw4w9WgXcQ?si=x",
      youtubeId: "dQw4w9WgXcQ",
      description: "줄1\n줄2",
      lang: "all",
      category: "conversation",
    });
  });
  it("post: title, body, lang only", () => {
    expect(toDoc("posts", ok)).toEqual({ title: "인사", body: "줄1\n줄2", lang: "all", category: "conversation" });
  });
  it("refuses to build a video doc without a valid id", () => {
    expect(() => toDoc("videos", { ...ok, youtubeUrl: "javascript:alert(1)" })).toThrow();
  });
});
