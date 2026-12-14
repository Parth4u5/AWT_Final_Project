import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const root = join(__dirname, "../..");
const files: string[] = [];
(function walk(dir: string) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.tsx?$/.test(entry)) files.push(path);
  }
})(root);

describe("design system", () => {
  it("has no native alert or confirm call sites", () => {
    const offenders = files.filter((file) => {
      const text = readFileSync(file, "utf8");
      return (
        /\balert\s*\(/.test(text) || /(?<!await )\bconfirm\s*\(/.test(text)
      );
    });
    expect(offenders).toEqual([]);
  });

  it("defines Tailwind v4 theme tokens", () => {
    const tokens = readFileSync(join(root, "styles/tokens.css"), "utf8");
    expect(tokens).toContain("@theme");
    expect(tokens).toContain("--color-accent");
  });

  it("defines the pure-bento tokens (tile radius, gutter, surfaces, shadows)", () => {
    const tokens = readFileSync(join(root, "styles/tokens.css"), "utf8");
    expect(tokens).toContain("--radius-tile: 1.5rem");
    expect(tokens).toContain("--radius-card: 1.5rem");
    expect(tokens).toContain("--radius-control: 0.75rem");
    expect(tokens).toContain("--space-gutter: 1rem");
    expect(tokens).toContain("--color-surface-muted");
    expect(tokens).toContain("--color-surface-dark");
    expect(tokens).toContain("--shadow-tile");
    expect(tokens).toContain("--shadow-tile-hover");
    expect(tokens).toContain("--duration-tile: 200ms");
  });

  it("gives .ui-card the hairline border and tile shadow its comment promises", () => {
    const css = readFileSync(join(root, "index.css"), "utf8");
    const uiCard = css.slice(css.indexOf(".ui-card"), css.indexOf(".ui-input"));
    expect(uiCard).toContain("border");
    expect(uiCard).toContain("shadow-tile");
  });
});
