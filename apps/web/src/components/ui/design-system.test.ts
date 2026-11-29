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
});
