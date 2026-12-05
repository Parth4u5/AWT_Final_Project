import type { AnonStatus } from "@jsflow/shared";

import { apiRequest } from "./Client";

export const getAnonStatusApi = async (): Promise<AnonStatus> =>
  apiRequest<AnonStatus>("/anon/status");

export const consumeAnonRunApi = async (): Promise<AnonStatus> =>
  apiRequest<AnonStatus>("/anon/run", {
    method: "POST",
  });
