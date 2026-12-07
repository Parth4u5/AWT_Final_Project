import type {
  Challenge,
  ChallengeResponse,
  ChallengesListQuery,
  ChallengesListResponse,
  CreateChallengeInput,
  LeaderboardRange,
  LeaderboardResponse,
  MessageResponse,
  ProgressListResponse,
  PublicProfileResponse,
  SubmitChallengeInput,
  SubmitChallengeResponse,
  UpdateChallengeInput,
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

export const fetchChallengesApi = async (
  query?: Partial<ChallengesListQuery>,
): Promise<ChallengesListResponse> =>
  apiRequest<ChallengesListResponse>(`/challenges${toQueryString(query)}`);

export const fetchChallengeApi = async (slug: string): Promise<Challenge> => {
  const data = await apiRequest<ChallengeResponse>(
    `/challenges/${encodeURIComponent(slug)}`,
  );
  return data.challenge;
};

export const submitChallengeApi = async (
  slug: string,
  payload: SubmitChallengeInput,
): Promise<SubmitChallengeResponse> =>
  apiRequest<SubmitChallengeResponse>(
    `/challenges/${encodeURIComponent(slug)}/submit`,
    { method: "POST", body: JSON.stringify(payload) },
  );

export const fetchProgressApi = async (): Promise<ProgressListResponse> =>
  apiRequest<ProgressListResponse>("/progress");

export const fetchLeaderboardApi = async (
  range: LeaderboardRange,
): Promise<LeaderboardResponse> =>
  apiRequest<LeaderboardResponse>(`/leaderboard${toQueryString({ range })}`);

export const fetchPublicProfileApi = async (
  userId: string,
): Promise<PublicProfileResponse> =>
  apiRequest<PublicProfileResponse>(
    `/users/${encodeURIComponent(userId)}/profile`,
  );

export const createChallengeApi = async (
  payload: CreateChallengeInput,
): Promise<Challenge> => {
  const data = await apiRequest<ChallengeResponse>("/challenges", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return data.challenge;
};

export const updateChallengeApi = async (
  id: string,
  payload: UpdateChallengeInput,
): Promise<Challenge> => {
  const data = await apiRequest<ChallengeResponse>(`/challenges/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return data.challenge;
};

export const deleteChallengeApi = async (id: string): Promise<void> => {
  await apiRequest<MessageResponse>(`/challenges/${id}`, {
    method: "DELETE",
  });
};
