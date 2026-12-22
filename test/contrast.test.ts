import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/app/style.css", import.meta.url), "utf8");
const root = css.match(/:root\s*{([^}]*)}/)![1];
const tokens = Object.fromEntries([...root.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));

/** WCAG 2 relative luminance and contrast ratio. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("dark theme contrast", () => {
  it("defines every color token", () => {
    for (const t of ["bg", "panel", "tile", "text", "muted", "line", "accent", "accent-soft", "warn"]) expect(tokens[t], t).toBeDefined();
  });

  for (const fg of ["text", "muted", "accent", "warn"]) {
    for (const bg of ["bg", "panel", "tile"]) {
      it(`--${fg} on --${bg} is at least 7:1 (WCAG AAA)`, () => {
        expect(contrast(tokens[fg], tokens[bg])).toBeGreaterThanOrEqual(7);
      });
    }
  }

  it("the filled pill (--bg on --text) is at least 7:1", () => {
    expect(contrast(tokens.bg, tokens.text)).toBeGreaterThanOrEqual(7);
  });

  it("the My usual trip pill (--accent on --accent-soft) is at least 4.5:1", () => {
    expect(contrast(tokens.accent, tokens["accent-soft"])).toBeGreaterThanOrEqual(4.5);
  });

  it("is dark only: no light theme or system-theme switch", () => {
    expect(css).not.toMatch(/prefers-color-scheme/);
    expect(css).toMatch(/color-scheme:\s*dark/);
    expect(luminance(tokens.bg)).toBeLessThan(0.02);
  });
});
