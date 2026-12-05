import type { TutorRequest, TutorStatus } from "@jsflow/shared";

import {
  ApiClientError,
  apiRequest,
  BASE_URL,
  ensureCsrfToken,
  refreshAuthSession,
} from "./Client";
import { getAccessToken } from "./session";

export const fetchTutorStatus = async (): Promise<TutorStatus | null> => {
  try {
    return await apiRequest<TutorStatus>("/tutor/status");
  } catch {
    return null;
  }
};

export interface StreamTutorCallbacks {
  onDelta: (text: string) => void;
}

export interface TutorStreamResult {
  cached: boolean;
  model: string;
}

interface TutorStreamEvent {
  type?: string;
  text?: string;
  cached?: boolean;
  model?: string;
  message?: string;
}

/**
 * POST to the SSE tutor endpoint and invoke `onDelta` per text chunk.
 * Retries once after a token refresh (401) or CSRF rotation (403).
 */
export const streamTutorExplain = async (
  req: TutorRequest,
  callbacks: StreamTutorCallbacks,
  signal?: AbortSignal,
): Promise<TutorStreamResult> => {
  const doFetch = async (forceCsrf = false): Promise<Response> => {
    const csrfToken = await ensureCsrfToken(forceCsrf);
    const accessToken = getAccessToken();
    return fetch(`${BASE_URL}/tutor/explain`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
      },
      body: JSON.stringify(req),
      ...(signal ? { signal } : {}),
    });
  };

  let response = await doFetch();
  if (response.status === 401) {
    const refreshed = await refreshAuthSession();
    if (refreshed) response = await doFetch();
  }
  if (response.status === 403) {
    const payload = (await response
      .clone()
      .json()
      .catch(() => null)) as { code?: string } | null;
    if (payload?.code === "CSRF_INVALID") response = await doFetch(true);
  }

  if (!response.ok || !response.body) {
    let message = `Tutor request failed (${response.status})`;
    try {
      const payload = (await response.json()) as { message?: string };
      if (payload.message) message = payload.message;
    } catch {
      // Keep the status-based message.
    }
    throw new ApiClientError(message, response.status);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: TutorStreamResult = { cached: false, model: "" };

  const handleEvent = (block: string): void => {
    for (const line of block.split("\n")) {
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "") continue;
      let event: TutorStreamEvent;
      try {
        event = JSON.parse(data) as TutorStreamEvent;
      } catch {
        continue;
      }
      if (event.type === "delta" && event.text) {
        callbacks.onDelta(event.text);
      } else if (event.type === "done") {
        result = {
          cached: event.cached ?? false,
          model: event.model ?? "",
        };
      } else if (event.type === "error") {
        throw new ApiClientError(
          event.message ?? "Tutor request failed",
          0,
          "TUTOR_ERROR",
        );
      }
    }
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let separator = buffer.indexOf("\n\n");
      while (separator >= 0) {
        handleEvent(buffer.slice(0, separator));
        buffer = buffer.slice(separator + 2);
        separator = buffer.indexOf("\n\n");
      }
    }
    buffer += decoder.decode();
    if (buffer.trim() !== "") handleEvent(buffer);
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Stream already finished or aborted.
    }
    try {
      reader.releaseLock();
    } catch {
      // Already released.
    }
  }

  return result;
};
