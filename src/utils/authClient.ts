import type {
  AuditLogEntry,
  AuthStatus,
  AuthUser,
  ReportVersion,
  UserRole,
} from '../types/pos';
import type { SharedPosSnapshot } from '../server/posDb';

async function parseJsonSafe<T>(res: Response): Promise<T & { error?: string }> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : 'Terjadi gangguan pada server. Coba lagi sebentar ya.'
    );
  }
  return data as T & { error?: string };
}

export async function fetchAuthStatus(): Promise<AuthStatus> {
  const res = await fetch('/api/auth/status', { cache: 'no-store' });
  return parseJsonSafe<AuthStatus>(res);
}

export async function bootstrapFirstAdmin(params: {
  username: string;
  displayName: string;
  password: string;
  financePin?: string;
}): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/bootstrap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonSafe<{ token: string; user: AuthUser }>(res);
}

export async function registerAccount(params: {
  username: string;
  displayName: string;
  password: string;
  financePin?: string;
}): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonSafe<{ token: string; user: AuthUser }>(res);
}

export async function resetAllDataOnServer(
  token: string,
  currentPassword: string
): Promise<{ ok: boolean }> {
  const res = await fetch('/api/auth/reset-all', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ currentPassword }),
  });
  return parseJsonSafe<{ ok: boolean }>(res);
}

export async function loginWithCredentials(params: {
  username: string;
  password: string;
}): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonSafe<{ token: string; user: AuthUser }>(res);
}

export async function updateMyProfile(
  token: string,
  params: {
    currentPassword: string;
    username?: string;
    displayName?: string;
    newPassword?: string;
    newFinancePin?: string;
  }
): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/profile', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  return parseJsonSafe<{ token: string; user: AuthUser }>(res);
}

export async function listAllUsers(token: string): Promise<AuthUser[]> {
  const res = await fetch('/api/auth/users', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const data = await parseJsonSafe<{ users: AuthUser[] }>(res);
  return data.users;
}

export async function createUserAccount(
  token: string,
  params: {
    username: string;
    displayName: string;
    password: string;
    role: UserRole;
    financePin?: string;
  }
): Promise<AuthUser> {
  const res = await fetch('/api/auth/users', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  const data = await parseJsonSafe<{ user: AuthUser }>(res);
  return data.user;
}

export async function updateUserAccount(
  token: string,
  userId: string,
  params: {
    username?: string;
    displayName?: string;
    role?: UserRole;
    isActive?: boolean;
    newPassword?: string;
    financePin?: string;
  }
): Promise<{ user: AuthUser; token?: string }> {
  const res = await fetch(`/api/auth/users/${encodeURIComponent(userId)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  return parseJsonSafe<{ user: AuthUser; token?: string }>(res);
}

export async function deleteUserAccount(
  token: string,
  userId: string
): Promise<void> {
  const res = await fetch(`/api/auth/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  await parseJsonSafe<{ ok: boolean }>(res);
}

export async function verifyManagerPin(
  token: string,
  params: {
    pin: string;
    action: string;
    recordId?: string;
    reason?: string;
  }
): Promise<{ ok: boolean; authorizedBy: string }> {
  const res = await fetch('/api/auth/verify-pin', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  return parseJsonSafe<{ ok: boolean; authorizedBy: string }>(res);
}

export async function unlockFinancialReports(
  token: string,
  pin: string
): Promise<{ financeToken: string; expiresInMs: number }> {
  const res = await fetch('/api/reports/unlock', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ pin }),
  });
  return parseJsonSafe<{ financeToken: string; expiresInMs: number }>(res);
}

export async function verifyReportExport(
  token: string,
  financeToken: string,
  params: { pin: string; format: 'CSV' | 'PDF' }
): Promise<{
  ok: boolean;
  watermark: { userName: string; generatedAt: string; classification: string };
}> {
  const res = await fetch('/api/reports/export-verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'X-Finance-Token': financeToken,
    },
    body: JSON.stringify(params),
  });
  return parseJsonSafe<{
    ok: boolean;
    watermark: { userName: string; generatedAt: string; classification: string };
  }>(res);
}

export async function createReportVersionApi(
  token: string,
  financeToken: string,
  params: {
    reportType: ReportVersion['reportType'];
    periodLabel: string;
    note?: string;
    snapshotJson: ReportVersion['snapshotJson'];
  }
): Promise<{ version: ReportVersion }> {
  const res = await fetch('/api/reports/versions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'X-Finance-Token': financeToken,
    },
    body: JSON.stringify(params),
  });
  return parseJsonSafe<{ version: ReportVersion }>(res);
}

export async function fetchAuditLogsApi(
  token: string,
  financeToken: string
): Promise<AuditLogEntry[]> {
  const res = await fetch('/api/audit-logs', {
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Finance-Token': financeToken,
    },
  });
  const data = await parseJsonSafe<{ auditLogs: AuditLogEntry[] }>(res);
  return data.auditLogs;
}

export async function fetchSharedPosState(
  token: string
): Promise<{ snapshot: SharedPosSnapshot }> {
  const res = await fetch('/api/pos/state', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  return parseJsonSafe<{ snapshot: SharedPosSnapshot }>(res);
}

export async function pushSharedPosState(
  token: string,
  params: {
    patch: Partial<SharedPosSnapshot>;
    clientId: string;
    audit?: {
      action: string;
      tableName: string;
      recordId: string;
      oldValue?: string;
      newValue?: string;
    };
  }
): Promise<{ snapshot: SharedPosSnapshot }> {
  const res = await fetch('/api/pos/state', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  return parseJsonSafe<{ snapshot: SharedPosSnapshot }>(res);
}
