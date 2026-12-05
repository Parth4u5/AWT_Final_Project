import type {
  AdminStats,
  AdminUserResponse,
  AdminUsersQuery,
  AuditLogListResponse,
  AuditLogQuery,
  ContactListQuery,
  ContactListResponse,
  ContactMessageResponse,
  ExamplesListQuery,
  ExamplesListResponse,
  MessageResponse,
  UpdateAdminUserInput,
  UpdateContactStatusInput,
  User,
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

export const fetchAdminStatsApi = async (): Promise<AdminStats> =>
  apiRequest<AdminStats>("/admin/stats");

export const fetchAdminUsersPageApi = async (
  query?: Partial<AdminUsersQuery>,
): Promise<User[]> => {
  const data = await apiRequest<{ users: User[] }>(
    `/admin/users${toQueryString(query)}`,
  );
  return data.users;
};

export const updateAdminUserApi = async (
  id: string,
  payload: UpdateAdminUserInput,
): Promise<AdminUserResponse> =>
  apiRequest<AdminUserResponse>(`/admin/users/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

export const deleteAdminUserApi = async (id: string): Promise<void> => {
  await apiRequest<MessageResponse>(`/admin/users/${id}`, {
    method: "DELETE",
  });
};

export const fetchAdminExamplesApi = async (
  query?: Partial<ExamplesListQuery>,
): Promise<ExamplesListResponse> =>
  apiRequest<ExamplesListResponse>(`/admin/examples${toQueryString(query)}`);

export const fetchContactMessagesApi = async (
  query?: Partial<ContactListQuery>,
): Promise<ContactListResponse> =>
  apiRequest<ContactListResponse>(`/admin/messages${toQueryString(query)}`);

export const updateContactStatusApi = async (
  id: string,
  payload: UpdateContactStatusInput,
): Promise<ContactMessageResponse> =>
  apiRequest<ContactMessageResponse>(`/admin/messages/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

export const fetchAuditLogsApi = async (
  query?: Partial<AuditLogQuery>,
): Promise<AuditLogListResponse> =>
  apiRequest<AuditLogListResponse>(`/admin/audit-log${toQueryString(query)}`);
