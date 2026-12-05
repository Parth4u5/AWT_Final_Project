import type { FastifyRequest } from "fastify";
import type { Types } from "mongoose";

import AuditLog from "../models/AuditLog.js";

export interface AuditInput {
  actorId?: Types.ObjectId | string | null;
  actorEmail?: string;
  action: string;
  targetType: string;
  targetId?: string;
  meta?: Record<string, unknown>;
  request?: FastifyRequest;
}

export async function recordAuditLog(input: AuditInput): Promise<void> {
  try {
    await AuditLog.create({
      actor: input.actorId ?? null,
      ...(input.actorEmail !== undefined
        ? { actorEmail: input.actorEmail }
        : {}),
      action: input.action,
      targetType: input.targetType,
      ...(input.targetId !== undefined ? { targetId: input.targetId } : {}),
      ...(input.meta !== undefined ? { meta: input.meta } : {}),
      ...(input.request?.ip !== undefined ? { ip: input.request.ip } : {}),
    });
  } catch (error) {
    input.request?.log.error({ err: error }, "Failed to persist audit log");
  }
}
