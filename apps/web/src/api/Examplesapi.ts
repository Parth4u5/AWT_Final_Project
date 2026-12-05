import type {
  CreateExampleInput,
  Example,
  ExampleResponse,
  ExamplesListQuery,
  ExamplesListResponse,
  MessageResponse,
  RateExampleInput,
  UpdateExampleInput,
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

export const fetchExamplesPageApi = async (
  query?: Partial<ExamplesListQuery>,
): Promise<ExamplesListResponse> =>
  apiRequest<ExamplesListResponse>(`/examples${toQueryString(query)}`);

export const fetchExamplesApi = async (
  query?: Partial<ExamplesListQuery>,
): Promise<Example[]> => {
  const data = await fetchExamplesPageApi(query);
  return data.examples;
};

export const createExampleApi = async (
  payload: CreateExampleInput,
): Promise<Example> => {
  const data = await apiRequest<ExampleResponse>("/examples", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return data.example;
};

export const updateExampleApi = async (
  id: string,
  payload: UpdateExampleInput,
): Promise<Example> => {
  const data = await apiRequest<ExampleResponse>(`/examples/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return data.example;
};

export const deleteExampleApi = async (id: string): Promise<void> => {
  await apiRequest<MessageResponse>(`/examples/${id}`, { method: "DELETE" });
};

export const likeExampleApi = async (id: string): Promise<MessageResponse> =>
  apiRequest<MessageResponse>(`/examples/${id}/like`, { method: "POST" });

export const rateExampleApi = async (
  id: string,
  payload: RateExampleInput,
): Promise<MessageResponse> =>
  apiRequest<MessageResponse>(`/examples/${id}/rate`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
