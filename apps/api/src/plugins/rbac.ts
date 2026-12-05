import type { UserRole } from "@jsflow/shared";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { HydratedDocument } from "mongoose";

import RefreshToken from "../models/RefreshToken.js";
import User, { type IUser } from "../models/User.js";

export type Permission =
  | "examples:write"
  | "examples:delete"
  | "challenges:write"
  | "challenges:delete"
  | "users:read"
  | "users:manage-status"
  | "users:manage-role"
  | "users:delete"
  | "messages:read"
  | "messages:update"
  | "audit:read"
  | "stats:read";

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  user: [],
  moderator: [
    "examples:write",
    "challenges:write",
    "users:read",
    "users:manage-status",
    "messages:read",
    "messages:update",
  ],
  admin: [
    "examples:write",
    "examples:delete",
    "challenges:write",
    "challenges:delete",
    "users:read",
    "users:manage-status",
    "users:manage-role",
    "users:delete",
    "messages:read",
    "messages:update",
    "audit:read",
    "stats:read",
  ],
};

export interface AccessJwtPayload {
  userId: string;
  role: UserRole;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: "active" | "banned";
  doc: HydratedDocument<IUser>;
}

declare module "fastify" {
  interface FastifyRequest {
    authUser?: AuthenticatedUser;
  }
}

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  let payload: AccessJwtPayload;
  try {
    payload = await request.jwtVerify<AccessJwtPayload>();
  } catch {
    return reply.code(401).send({
      message: "Unauthorized",
      code: "UNAUTHORIZED",
    });
  }

  const user = await User.findById(payload.userId);
  if (!user) {
    return reply.code(401).send({
      message: "Unauthorized",
      code: "UNAUTHORIZED",
    });
  }

  if (user.status === "banned") {
    await RefreshToken.updateMany(
      { user: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
    return reply.code(403).send({
      message: "Account is banned",
      code: "ACCOUNT_BANNED",
    });
  }

  request.authUser = {
    id: String(user._id),
    email: user.email,
    name: user.name,
    role: user.role ?? "user",
    status: user.status ?? "active",
    doc: user,
  };
}

export async function optionalAuthenticate(
  request: FastifyRequest,
): Promise<void> {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return;
  }
  try {
    const payload = await request.jwtVerify<AccessJwtPayload>();
    const user = await User.findById(payload.userId);
    if (user && user.status !== "banned") {
      request.authUser = {
        id: String(user._id),
        email: user.email,
        name: user.name,
        role: user.role ?? "user",
        status: user.status ?? "active",
        doc: user,
      };
    }
  } catch {
    // Optional auth treats invalid/expired tokens as anonymous.
  }
}

export function requirePermission(permission: Permission) {
  return async function permissionGuard(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> {
    if (!request.authUser) {
      return reply.code(401).send({
        message: "Unauthorized",
        code: "UNAUTHORIZED",
      });
    }

    if (!hasPermission(request.authUser.role, permission)) {
      return reply.code(403).send({
        message: "Forbidden",
        code: "FORBIDDEN",
      });
    }
  };
}
