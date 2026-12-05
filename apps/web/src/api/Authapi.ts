import type {
  AuthResponse,
  ChangePasswordInput,
  CsrfResponse,
  LoginInput,
  MeResponse,
  MessageResponse,
  RegisterInput,
  UpdateMeInput,
  User,
} from "@jsflow/shared";

import { apiRequest } from "./Client";
import {
  clearAuthSession,
  getAccessToken,
  getCurrentSessionUser,
  setAuthSession,
  updateSessionUser,
} from "./session";

export const getCsrfApi = async (): Promise<CsrfResponse> =>
  apiRequest<CsrfResponse>("/auth/csrf");

export const registerApi = async (
  formData: RegisterInput,
): Promise<AuthResponse> => {
  const data = await apiRequest<AuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(formData),
  });
  setAuthSession(data.accessToken, data.user);
  return data;
};

export const loginApi = async (formData: LoginInput): Promise<AuthResponse> => {
  const data = await apiRequest<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(formData),
  });
  setAuthSession(data.accessToken, data.user);
  return data;
};

export const meApi = async (): Promise<MeResponse> => {
  const data = await apiRequest<MeResponse>("/auth/me");
  updateSessionUser(data.user);
  return data;
};

export const updateProfileApi = async (
  input: UpdateMeInput,
): Promise<MeResponse> => {
  const data = await apiRequest<MeResponse>("/users/me", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  updateSessionUser(data.user);
  return data;
};

export const changePasswordApi = async (
  input: ChangePasswordInput,
): Promise<MessageResponse> =>
  apiRequest<MessageResponse>("/users/me/password", {
    method: "PATCH",
    body: JSON.stringify(input),
  });

export const logoutApi = async (): Promise<void> => {
  try {
    await apiRequest<MessageResponse>("/auth/logout", {
      method: "POST",
    });
  } finally {
    clearAuthSession(true);
  }
};

export const getStoredUser = (): User | null => getCurrentSessionUser();

export const hasToken = (): boolean => Boolean(getAccessToken());
