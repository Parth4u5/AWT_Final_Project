import type { RefreshResponse, User } from "@jsflow/shared";
import { useSyncExternalStore } from "react";

export interface AuthSessionState {
  accessToken: string | null;
  user: User | null;
  initialized: boolean;
}

const AUTH_CHANNEL_NAME = "jsflow_auth";
const REFRESH_LOCK_NAME = "jsflow_auth_refresh";

let state: AuthSessionState = {
  accessToken: null,
  user: null,
  initialized: false,
};

const listeners = new Set<() => void>();
let inFlightRefresh: Promise<RefreshResponse | null> | null = null;
let inFlightBoot: Promise<void> | null = null;
let channel: BroadcastChannel | null = null;

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

function getChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === "undefined") return null;
  if (!channel) {
    channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
    channel.addEventListener("message", (event: MessageEvent) => {
      const data = event.data as
        | { type: "session_updated"; accessToken: string; user: User }
        | { type: "session_cleared" }
        | undefined;
      if (!data) return;

      if (data.type === "session_updated") {
        state = {
          accessToken: data.accessToken,
          user: data.user,
          initialized: true,
        };
        notify();
      } else if (data.type === "session_cleared") {
        state = {
          accessToken: null,
          user: null,
          initialized: true,
        };
        notify();
      }
    });
  }
  return channel;
}

export function getAuthSession(): AuthSessionState {
  return state;
}

export function getAccessToken(): string | null {
  return state.accessToken;
}

export function getCurrentSessionUser(): User | null {
  return state.user;
}

export function setAuthSession(
  accessToken: string,
  user: User,
  broadcast = true,
): void {
  state = {
    accessToken,
    user,
    initialized: true,
  };
  notify();
  if (broadcast) {
    getChannel()?.postMessage({
      type: "session_updated",
      accessToken,
      user,
    });
  }
}

export function updateSessionUser(user: User): void {
  if (!state.accessToken) return;
  setAuthSession(state.accessToken, user, true);
}

export function clearAuthSession(broadcast = true): void {
  state = {
    accessToken: null,
    user: null,
    initialized: true,
  };
  notify();
  if (broadcast) {
    getChannel()?.postMessage({ type: "session_cleared" });
  }
}

export function markSessionInitialized(): void {
  if (state.initialized) return;
  state = { ...state, initialized: true };
  notify();
}

export function subscribeAuthSession(listener: () => void): () => void {
  getChannel();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAuthSession(): AuthSessionState {
  return useSyncExternalStore(
    subscribeAuthSession,
    getAuthSession,
    getAuthSession,
  );
}

/**
 * Single-flight refresh mutex shared within the tab (promise deduplication)
 * and across tabs via `navigator.locks` + `BroadcastChannel`.
 */
export async function runSingleFlightRefresh(
  performRefresh: () => Promise<RefreshResponse | null>,
): Promise<RefreshResponse | null> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  const execute = async (): Promise<RefreshResponse | null> => {
    const tokenBeforeLock = state.accessToken;
    const run = async (): Promise<RefreshResponse | null> => {
      // Another tab may have already refreshed while we waited on the lock.
      if (
        tokenBeforeLock !== state.accessToken &&
        state.accessToken &&
        state.user
      ) {
        return { accessToken: state.accessToken, user: state.user };
      }

      const result = await performRefresh();
      if (result) {
        setAuthSession(result.accessToken, result.user, true);
      } else {
        clearAuthSession(true);
      }
      return result;
    };

    if (
      typeof navigator !== "undefined" &&
      navigator.locks &&
      typeof navigator.locks.request === "function"
    ) {
      return navigator.locks.request(REFRESH_LOCK_NAME, run);
    }

    return run();
  };

  inFlightRefresh = execute().finally(() => {
    inFlightRefresh = null;
  });

  return inFlightRefresh;
}

export async function runBootSilentRefresh(
  performRefresh: () => Promise<RefreshResponse | null>,
): Promise<void> {
  if (state.initialized) return;
  if (inFlightBoot) return inFlightBoot;

  inFlightBoot = runSingleFlightRefresh(performRefresh)
    .then(() => undefined)
    .catch(() => {
      clearAuthSession(false);
    })
    .finally(() => {
      markSessionInitialized();
      inFlightBoot = null;
    });

  return inFlightBoot;
}

/** Test-only helper to reset in-memory session state. */
export function resetAuthSessionForTests(): void {
  state = {
    accessToken: null,
    user: null,
    initialized: false,
  };
  inFlightRefresh = null;
  inFlightBoot = null;
}
