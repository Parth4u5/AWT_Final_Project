import { describe, expect, it } from "vitest";

import { createCsrfToken, hashToken, verifyCsrfToken } from "./tokens.js";

describe("token utilities", () => {
  const secret = "s".repeat(40);

  it("creates and verifies HMAC-signed CSRF tokens", () => {
    const token = createCsrfToken(secret);
    expect(verifyCsrfToken(token, secret)).toBe(true);
    expect(verifyCsrfToken(`${token}tamper`, secret)).toBe(false);
    expect(verifyCsrfToken(token, "other".repeat(10))).toBe(false);
    expect(verifyCsrfToken("malformed", secret)).toBe(false);
  });

  it("hashes refresh tokens deterministically", () => {
    expect(hashToken("abc")).toBe(hashToken("abc"));
    expect(hashToken("abc")).not.toBe(hashToken("def"));
    expect(hashToken("abc")).toHaveLength(64);
  });
});
