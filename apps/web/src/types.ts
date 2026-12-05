import type {
  AdminStats,
  AdminUserResponse,
  AuditLogEntry,
  AuthResponse,
  ContactMessage,
  Example,
  User,
  UserRole,
  UserStatus,
} from "@jsflow/shared";

export type {
  AdminStats,
  AdminUserResponse,
  AuditLogEntry,
  AuthResponse,
  ContactMessage,
  Example,
  User,
  UserRole,
  UserStatus,
};

export interface ApiError {
  message: string;
  code?: string;
}

export type AuthUser = User;
export type AdminUser = User;
export type AdminExample = Example;

export interface RemoteExample {
  id: string;
  title: string;
  code: string;
}
