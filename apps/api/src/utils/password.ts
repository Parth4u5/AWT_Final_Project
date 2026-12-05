import { scryptSync, timingSafeEqual } from "node:crypto";

import { hash, verify } from "@node-rs/argon2";
import bcrypt from "bcryptjs";

// Algorithm.Argon2id = 2 (literal avoids TS2748 on ambient const enum under verbatimModuleSyntax).
const ARGON2_OPTIONS = {
  algorithm: 2,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export interface PasswordVerifyResult {
  valid: boolean;
  needsRehash: boolean;
}

export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

function verifyLegacyScrypt(storedHash: string, password: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const salt = parts[1] ?? "";
  const expectedHex = parts[2] ?? "";
  if (!salt || !expectedHex) {
    return false;
  }
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (actual.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(actual, expected);
}

export async function verifyPassword(
  storedHash: string,
  password: string,
): Promise<PasswordVerifyResult> {
  if (!storedHash) {
    return { valid: false, needsRehash: false };
  }

  if (storedHash.startsWith("$argon2")) {
    try {
      const valid = await verify(storedHash, password);
      return { valid, needsRehash: false };
    } catch {
      return { valid: false, needsRehash: false };
    }
  }

  if (
    storedHash.startsWith("$2a$") ||
    storedHash.startsWith("$2b$") ||
    storedHash.startsWith("$2y$")
  ) {
    const valid = await bcrypt.compare(password, storedHash);
    return { valid, needsRehash: valid };
  }

  if (storedHash.startsWith("scrypt$")) {
    const valid = verifyLegacyScrypt(storedHash, password);
    return { valid, needsRehash: valid };
  }

  return { valid: false, needsRehash: false };
}
