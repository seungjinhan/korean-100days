import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// A chosen answer is also :has(input:checked), which has higher specificity than `.option.option--x`.
// So each result state needs its own :has(input:checked) rule that follows the checked rule.
const css = readFileSync("src/components/Quiz.astro", "utf8");
const body = (sel: string) => css.match(new RegExp(`${sel.replace(/[.()[\]:]/g, "\\$&")}\\s*\\{([^}]*)\\}`))?.[1] ?? "";

describe("quiz result colours beat the checked state", () => {
  const checkedAt = css.indexOf(".option:has(input:checked) {");
  it("correct + checked is success, after the checked rule", () => {
    const sel = ".option.option--correct:has(input:checked)";
    expect(css.indexOf(`${sel} {`)).toBeGreaterThan(checkedAt);
    expect(body(sel)).toContain("var(--color-success)");
  });
  it("wrong + checked is danger, after the checked rule", () => {
    const sel = ".option.option--wrong:has(input:checked)";
    expect(css.indexOf(`${sel} {`)).toBeGreaterThan(checkedAt);
    expect(body(sel)).toContain("var(--color-danger)");
  });
});
