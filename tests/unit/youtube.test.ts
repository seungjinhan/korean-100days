import { describe, expect, it } from "vitest";
import { embedUrl, extractYouTubeId, thumbnailUrl } from "../../src/lib/youtube";

describe("extractYouTubeId", () => {
  it.each([
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s", "dQw4w9WgXcQ"],
    ["https://youtu.be/dQw4w9WgXcQ?si=x", "dQw4w9WgXcQ"],
    ["https://m.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/shorts/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/embed/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["  https://youtu.be/dQw4w9WgXcQ  ", "dQw4w9WgXcQ"],
    ["javascript:alert(1)", null],
    ["https://evil.com/watch?v=dQw4w9WgXcQ", null],
    ["https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ", null],
    ["https://youtu.be/short", null],
    ["https://youtu.be/dQw4w9WgXc", null], // 10 chars
    ["https://youtu.be/dQw4w9WgXcQQ", null], // 12 chars
    ["https://www.youtube.com/watch?v=dQw4w9Wg%22Q", null],
    ["not a url", null],
    ["", null],
  ])("%s -> %s", (input, expected) => {
    expect(extractYouTubeId(input)).toBe(expected);
  });
});

describe("thumbnailUrl / embedUrl", () => {
  it("build fixed-format URLs from an id", () => {
    expect(thumbnailUrl("dQw4w9WgXcQ")).toBe("https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg");
    expect(embedUrl("dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1");
  });
  it("refuse anything that is not an 11-char id", () => {
    expect(() => embedUrl('x" onload="alert(1)')).toThrow();
    expect(() => thumbnailUrl("../../evil")).toThrow();
  });
});
