import { describe, expect, it } from "vitest";

import { decodeShareCode, encodeShareCode } from "./share-link";

describe("share link codec", () => {
  it("round-trips plain code", () => {
    const code = "console.log(42);";
    expect(decodeShareCode(encodeShareCode(code))).toBe(code);
  });

  it("round-trips unicode code", () => {
    const code = "// héllo ✓\nconsole.log('wörld');";
    expect(decodeShareCode(encodeShareCode(code))).toBe(code);
  });

  it("produces url-safe output without padding", () => {
    const encoded = encodeShareCode("console.log('ÿÿÿ');");
    expect(encoded).not.toMatch(/[+/=]/);
  });

  it("returns null for missing or malformed params", () => {
    expect(decodeShareCode(null)).toBeNull();
    expect(decodeShareCode("!!!not-base64!!!")).toBeNull();
  });
});
