import type {
  CreateSessionInput,
  MessageResponse,
  Session,
  SessionResponse,
  SessionsListQuery,
  SessionsListResponse,
  UpdateSessionInput,
} from "@jsflow/shared";

import { apiRequest } from "./Client";

function toQueryString(params?: Record<string, unknown>): string {
  if (!params) return "";
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

export const fetchMySessionsApi = async (
  query?: Partial<SessionsListQuery>,
): Promise<SessionsListResponse> =>
  apiRequest<SessionsListResponse>(`/sessions${toQueryString(query)}`);

export const createSessionApi = async (
  payload: CreateSessionInput,
): Promise<Session> => {
  const data = await apiRequest<SessionResponse>("/sessions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return data.session;
};

export const fetchSessionBySlugApi = async (slug: string): Promise<Session> => {
  const data = await apiRequest<SessionResponse>(
    `/sessions/${encodeURIComponent(slug)}`,
  );
  return data.session;
};

export const updateSessionApi = async (
  id: string,
  payload: UpdateSessionInput,
): Promise<Session> => {
  const data = await apiRequest<SessionResponse>(`/sessions/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return data.session;
};

export const deleteSessionApi = async (id: string): Promise<void> => {
  await apiRequest<MessageResponse>(`/sessions/${id}`, { method: "DELETE" });
};

export const forkSessionApi = async (id: string): Promise<Session> => {
  const data = await apiRequest<SessionResponse>(`/sessions/${id}/fork`, {
    method: "POST",
  });
  return data.session;
};
