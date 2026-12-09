import { AppUser, AuditLogEntry, CustomRoleDefinition, ModulePermissionMatrix, SecurityPolicy } from '../types';

const SESSION_TOKEN_KEY = 'autotds_session_token';

export function getStoredSessionToken(): string | null {
  try {
    return localStorage.getItem(SESSION_TOKEN_KEY) || sessionStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredSessionToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(SESSION_TOKEN_KEY, token);
      sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(SESSION_TOKEN_KEY);
      sessionStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore storage restriction errors
  }
}

export function getRbacHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extra,
  };
  const token = getStoredSessionToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function rbacFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...options,
    headers: getRbacHeaders(options.headers as Record<string, string> | undefined),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || `Request failed (${response.status})`);
  }
  return payload as T;
}

export interface RbacBootstrapResponse {
  user: AppUser;
  securityPolicy: SecurityPolicy;
  users: AppUser[];
  roles?: CustomRoleDefinition[];
  auditLogs: AuditLogEntry[];
}

export function fetchRbacBootstrap(): Promise<RbacBootstrapResponse> {
  return rbacFetch<RbacBootstrapResponse>('/api/rbac/bootstrap');
}

export function createRbacRole(payload: {
  name: string;
  label?: string;
  description?: string;
  modulePermissions?: ModulePermissionMatrix;
}): Promise<{ role: CustomRoleDefinition; roles: CustomRoleDefinition[] }> {
  return rbacFetch('/api/rbac/roles', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateRbacRole(
  roleId: string,
  payload: {
    name?: string;
    label?: string;
    description?: string;
    modulePermissions?: ModulePermissionMatrix;
    syncAssignedUsers?: boolean;
    applyToAssignedUsers?: boolean;
  },
): Promise<{ role: CustomRoleDefinition; roles: CustomRoleDefinition[]; users?: AppUser[] }> {
  return rbacFetch(`/api/rbac/roles/${encodeURIComponent(roleId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteRbacRole(roleId: string): Promise<{ roles: CustomRoleDefinition[] }> {
  return rbacFetch(`/api/rbac/roles/${encodeURIComponent(roleId)}`, {
    method: 'DELETE',
  });
}

export function createRbacUser(payload: {
  username: string;
  email: string;
  displayName: string;
  role: string;
  status: 'active' | 'suspended';
  password: string;
  mustChangePassword?: boolean;
  modulePermissions?: AppUser['modulePermissions'];
}): Promise<{ user: AppUser; users: AppUser[] }> {
  return rbacFetch('/api/rbac/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateRbacUser(
  userId: string,
  payload: Partial<AppUser>,
): Promise<{ user: AppUser; users: AppUser[] }> {
  return rbacFetch(`/api/rbac/users/${encodeURIComponent(userId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteRbacUser(userId: string): Promise<{ users: AppUser[] }> {
  return rbacFetch(`/api/rbac/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
}

export function resetRbacUserPassword(
  userId: string,
  newPassword: string,
  mustChangePassword = false,
): Promise<{ user: AppUser; users: AppUser[] }> {
  return rbacFetch(`/api/rbac/users/${encodeURIComponent(userId)}/reset-password`, {
    method: 'POST',
    body: JSON.stringify({ newPassword, mustChangePassword }),
  });
}

export function bulkRbacUsersAction(payload: {
  userIds: string[];
  action: 'activate' | 'suspend' | 'setRole' | 'delete';
  role?: string;
}): Promise<{ users: AppUser[] }> {
  return rbacFetch('/api/rbac/users/bulk', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateRbacSecurityPolicy(
  policy: SecurityPolicy,
): Promise<{ securityPolicy: SecurityPolicy }> {
  return rbacFetch('/api/rbac/security-policy', {
    method: 'PUT',
    body: JSON.stringify(policy),
  });
}

export function approveProtectedBackupAction(payload: {
  action: 'restore' | 'modify' | 'delete';
  backupId: string;
  backupName?: string;
  adminPassword: string;
}): Promise<{ approved: boolean; approvedBy: string; approvedAt: string }> {
  return rbacFetch('/api/rbac/backups/approve', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchServerAuditLogs(): Promise<{ logs: AuditLogEntry[] }> {
  return rbacFetch('/api/rbac/audit');
}

export function postServerAuditEvent(
  entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'userEmail' | 'userRole'>,
): Promise<{ log: AuditLogEntry }> {
  return rbacFetch('/api/rbac/audit', {
    method: 'POST',
    body: JSON.stringify(entry),
  });
}

export function clearServerAuditLogs(adminPassword: string): Promise<{ logs: AuditLogEntry[] }> {
  return rbacFetch('/api/rbac/audit', {
    method: 'DELETE',
    body: JSON.stringify({ adminPassword }),
  });
}
