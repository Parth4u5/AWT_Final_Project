import { scryptSync } from "node:crypto";

import bcrypt from "bcryptjs";
import { describe, expect, it } from "vitest";

import { hashPassword, verifyPassword } from "./password.js";

describe("password hashing & legacy migration", () => {
  it("hashes with Argon2id and verifies without needing rehash", async () => {
    const digest = await hashPassword("correct-horse-battery-staple");
    expect(digest.startsWith("$argon2id$")).toBe(true);

    const ok = await verifyPassword(digest, "correct-horse-battery-staple");
    expect(ok).toEqual({ valid: true, needsRehash: false });

    const bad = await verifyPassword(digest, "wrong-password");
    expect(bad).toEqual({ valid: false, needsRehash: false });
  });

  it("verifies legacy bcrypt hashes and flags needsRehash", async () => {
    const legacy = await bcrypt.hash("legacy1234", 4);
    const result = await verifyPassword(legacy, "legacy1234");
    expect(result).toEqual({ valid: true, needsRehash: true });

    const wrong = await verifyPassword(legacy, "nope");
    expect(wrong).toEqual({ valid: false, needsRehash: false });
  });

  it("verifies Phase 0 scrypt hashes and flags needsRehash", async () => {
    const salt = "0123456789abcdef";
    const hex = scryptSync("seed-password", salt, 64).toString("hex");
    const result = await verifyPassword(
      `scrypt$${salt}$${hex}`,
      "seed-password",
    );
    expect(result).toEqual({ valid: true, needsRehash: true });
  });
});
