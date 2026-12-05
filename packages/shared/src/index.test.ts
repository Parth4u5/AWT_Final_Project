import { expectTypeOf } from "expect-type";
import { describe, expect, it } from "vitest";

import {
  type AdminStats,
  adminStatsSchema,
  type AuthResponse,
  authResponseSchema,
  createContactSchema,
  createExampleSchema,
  type ErrorEnvelope,
  errorEnvelopeSchema,
  examplesListQuerySchema,
  type ExamplesListResponse,
  examplesListSchema,
  type LoginInput,
  loginSchema,
  type RegisterInput,
  registerSchema,
  updateAdminUserSchema,
  type User,
  userRoleSchema,
  userSchema,
} from "./index.js";

describe("shared contracts", () => {
  it("validates register and login payloads", () => {
    expect(
      registerSchema.safeParse({
        name: "Ada",
        email: "ada@example.com",
        password: "password123",
      }).success,
    ).toBe(true);

    expect(
      registerSchema.safeParse({
        name: "Ada",
        email: "ada@example.com",
        password: "short",
      }).success,
    ).toBe(false);

    expect(
      loginSchema.safeParse({
        email: "ada@example.com",
        password: "12345",
      }).success,
    ).toBe(false);
  });

  it("coerces pagination and filter query parameters", () => {
    const parsed = examplesListQuerySchema.parse({
      page: "2",
      limit: "15",
      sort: "popular",
      q: "recursion",
      difficulty: "advanced",
    });

    expect(parsed).toEqual({
      page: 2,
      limit: 15,
      sort: "popular",
      q: "recursion",
      difficulty: "advanced",
    });
  });

  it("validates error envelopes, contact honeypot, and admin updates", () => {
    expect(errorEnvelopeSchema.parse({ message: "Server error" })).toEqual({
      message: "Server error",
    });

    expect(
      createContactSchema.safeParse({
        name: "Ada",
        email: "ada@example.com",
        message: "Hello from the test suite",
      }).success,
    ).toBe(true);

    expect(
      createExampleSchema.safeParse({
        title: "Loop",
        code: "for (let i = 0; i < 3; i++) {}",
      }).success,
    ).toBe(true);

    expect(updateAdminUserSchema.safeParse({}).success).toBe(false);
    expect(updateAdminUserSchema.safeParse({ status: "banned" }).success).toBe(
      true,
    );
    expect(userRoleSchema.options).toEqual(["user", "moderator", "admin"]);
  });

  it("maintains exact TypeScript types inferred from Zod schemas", () => {
    expectTypeOf<RegisterInput>().toEqualTypeOf<{
      name: string;
      email: string;
      password: string;
    }>();
    expectTypeOf<LoginInput>().toEqualTypeOf<{
      email: string;
      password: string;
    }>();
    expectTypeOf<User["role"]>().toEqualTypeOf<
      "user" | "moderator" | "admin"
    >();
    expectTypeOf<User["status"]>().toEqualTypeOf<"active" | "banned">();
    expectTypeOf<AuthResponse>().toMatchTypeOf<{
      message: string;
      accessToken: string;
      user: User;
    }>();
    expectTypeOf<ErrorEnvelope>().toMatchTypeOf<{ message: string }>();
    expectTypeOf<
      ReturnType<typeof authResponseSchema.parse>
    >().toEqualTypeOf<AuthResponse>();
    expectTypeOf<
      ReturnType<typeof examplesListSchema.parse>
    >().toEqualTypeOf<ExamplesListResponse>();
    expectTypeOf<
      ReturnType<typeof adminStatsSchema.parse>
    >().toEqualTypeOf<AdminStats>();
    expectTypeOf<ReturnType<typeof userSchema.parse>>().toEqualTypeOf<User>();
  });
});
