import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import type { AuthUser, ReportVersion, UserRole } from './src/types/pos.ts';
import {
  constantTimeEqualText,
  hashPassword,
  normalizeRoleValue,
  normalizeUsername,
  resolveRegistrationRole,
  signSessionToken,
  toPublicUser,
  validateFinancePin,
  validatePassword,
  validateUsername,
  verifyPassword,
  verifySessionToken,
  type StoredUserRecord,
} from './src/server/authCore.ts';
import {
  clearAllUsers,
  countActiveAdmins,
  createUserRecord,
  readUsers,
  writeUsers,
} from './src/server/userStore.ts';
import {
  appendAuditLog,
  clearPosState,
  readPosState,
  writePosState,
  type SharedPosSnapshot,
} from './src/server/posDb.ts';

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET =
  process.env.AUTH_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const ENV_ADMIN_ID = 'env-admin';
const FINANCE_SESSION_TTL_MS = 1000 * 60 * 10; // 10 menit sesi laporan keuangan terpisah

interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
  storedUser?: StoredUserRecord;
}

function getEnvAdminConfig(): {
  configured: boolean;
  username: string;
  password: string;
} {
  const password = process.env.POS_ADMIN_PASSWORD ?? '';
  const username = normalizeUsername(process.env.POS_ADMIN_USERNAME || 'admin');
  return {
    configured: password.trim().length > 0,
    username,
    password,
  };
}

function makeEnvAdminUser(username: string): AuthUser {
  const now = new Date().toISOString();
  return {
    id: ENV_ADMIN_ID,
    username,
    displayName: 'Owner Utama',
    role: 'OWNER',
    isActive: true,
    hasFinancePin: true,
    createdAt: now,
    updatedAt: now,
    isEnvAdmin: true,
  };
}

// Pembatas percobaan login gagal
const failedAttempts = new Map<string, { count: number; resetAt: number }>();

function checkLoginRateLimit(ip: string): boolean {
  const now = Date.now();
  const rec = failedAttempts.get(ip);
  if (!rec || rec.resetAt <= now) return true;
  return rec.count < 20;
}

function recordFailedLogin(ip: string): void {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const rec = failedAttempts.get(ip);
  if (!rec || rec.resetAt <= now) {
    failedAttempts.set(ip, { count: 1, resetAt: now + windowMs });
  } else {
    rec.count += 1;
  }
}

function clearFailedLogin(ip: string): void {
  failedAttempts.delete(ip);
}

// Pembatas khusus PIN Laporan Keuangan: Salah 3x -> kunci sementara 5 menit + audit log
const reportPinAttempts = new Map<
  string,
  { count: number; lockedUntil: number }
>();

function checkReportPinLock(key: string): { locked: boolean; remainingSec: number } {
  const rec = reportPinAttempts.get(key);
  const now = Date.now();
  if (!rec) return { locked: false, remainingSec: 0 };
  if (rec.lockedUntil > now) {
    return {
      locked: true,
      remainingSec: Math.ceil((rec.lockedUntil - now) / 1000),
    };
  }
  if (rec.lockedUntil > 0 && rec.lockedUntil <= now) {
    reportPinAttempts.delete(key);
  }
  return { locked: false, remainingSec: 0 };
}

function recordFailedReportPin(key: string): {
  attempts: number;
  lockedNow: boolean;
} {
  const rec = reportPinAttempts.get(key) ?? { count: 0, lockedUntil: 0 };
  rec.count += 1;
  let lockedNow = false;
  if (rec.count >= 3) {
    rec.lockedUntil = Date.now() + 5 * 60 * 1000; // Kunci 5 menit
    lockedNow = true;
  }
  reportPinAttempts.set(key, rec);
  return { attempts: rec.count, lockedNow };
}

function clearReportPinAttempts(key: string): void {
  reportPinAttempts.delete(key);
}

// SSE Subscribers untuk sinkronisasi real-time antar perangkat
const sseClients = new Set<Response>();

function broadcastPosSync(snapshot: SharedPosSnapshot, sourceClientId?: string): void {
  const payload = JSON.stringify({
    syncVersion: snapshot.syncVersion,
    updatedAt: snapshot.updatedAt,
    sourceClientId,
    snapshot,
  });
  for (const res of sseClients) {
    try {
      res.write(`event: pos_update\ndata: ${payload}\n\n`);
    } catch {
      sseClients.delete(res);
    }
  }
}

function verifyTokenAndLoadUser(token: string): {
  authUser: AuthUser;
  storedUser?: StoredUserRecord;
} | null {
  const payload = verifySessionToken(token, SESSION_SECRET);
  if (!payload) return null;

  const envAdmin = getEnvAdminConfig();
  if (payload.sub === ENV_ADMIN_ID) {
    if (!envAdmin.configured) return null;
    return { authUser: makeEnvAdminUser(envAdmin.username) };
  }

  const users = readUsers();
  const matched = users.find((u) => u.id === payload.sub);
  if (!matched || !matched.isActive || matched.tokenVersion !== payload.tokenVersion) {
    return null;
  }
  return { authUser: toPublicUser(matched), storedUser: matched };
}

function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi login diperlukan. Silakan masuk terlebih dahulu.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const resolved = verifyTokenAndLoadUser(token);
  if (!resolved) {
    res.status(401).json({ error: 'Sesi login sudah berakhir. Silakan login ulang.' });
    return;
  }
  req.authUser = resolved.authUser;
  req.storedUser = resolved.storedUser;
  next();
}

function requireOwner(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.authUser || normalizeRoleValue(req.authUser.role) !== 'OWNER') {
    res.status(403).json({ error: 'Hanya Owner yang memiliki hak akses penuh ini.' });
    return;
  }
  next();
}

function requirePrivilegedRole(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const r = normalizeRoleValue(req.authUser?.role);
  if (r !== 'OWNER' && r !== 'MANAGER') {
    res.status(403).json({
      error: 'Akses ditolak: menu ini khusus untuk Owner atau Manajer.',
    });
    return;
  }
  next();
}

function requireFinanceSession(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const finToken = String(req.headers['x-finance-token'] ?? '').trim();
  if (!finToken) {
    res.status(403).json({
      error: 'Sesi Laporan Keuangan terkunci. Masukkan PIN keamanan terlebih dahulu.',
    });
    return;
  }
  const payload = verifySessionToken(finToken, SESSION_SECRET);
  if (!payload || payload.scope !== 'FINANCE' || payload.sub !== req.authUser?.id) {
    res.status(403).json({
      error: 'Sesi Laporan Keuangan telah kedaluwarsa (idle timeout). Silakan buka ulang dengan PIN.',
    });
    return;
  }
  next();
}

function verifySecretForUser(
  secret: string,
  authUser: AuthUser,
  storedUser?: StoredUserRecord
): boolean {
  const envAdmin = getEnvAdminConfig();
  if (authUser.isEnvAdmin && envAdmin.configured) {
    return constantTimeEqualText(secret, envAdmin.password);
  }
  if (!storedUser) return false;
  if (storedUser.financePinHash && storedUser.financePinSalt) {
    return verifyPassword(secret, storedUser.financePinHash, storedUser.financePinSalt);
  }
  return verifyPassword(secret, storedUser.passwordHash, storedUser.passwordSalt);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  // 1. Status autentikasi (tanpa cache agar selalu akurat)
  app.get('/api/auth/status', (_req: Request, res: Response) => {
    const users = readUsers();
    const envAdmin = getEnvAdminConfig();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      needsSetup: users.length === 0,
      envAdminConfigured: envAdmin.configured,
    });
  });

  // 2. Setup akun Owner pertama kali + PIN Laporan Keuangan
  app.post('/api/auth/bootstrap', (req: Request, res: Response) => {
    const users = readUsers();
    if (users.length > 0) {
      res.status(409).json({
        error: 'Akun sudah tersedia. Silakan masuk lewat halaman login.',
      });
      return;
    }

    const { username, displayName, password, financePin } = (req.body ?? {}) as Record<
      string,
      unknown
    >;
    if (typeof username !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Username dan password wajib diisi.' });
      return;
    }

    const pinInput = typeof financePin === 'string' ? financePin.trim() : '';
    const pinCheck = validateFinancePin(pinInput);
    if (!pinCheck.valid) {
      res.status(400).json({ error: pinCheck.error });
      return;
    }

    const created = createUserRecord({
      username,
      displayName: typeof displayName === 'string' ? displayName : 'Owner Toko',
      password,
      financePin: pinInput,
      role: 'OWNER',
      existingUsers: users,
    });

    if (!created.ok) {
      res.status(400).json({ error: created.error });
      return;
    }

    writeUsers([created.user]);
    appendAuditLog({
      userId: created.user.id,
      userName: created.user.displayName,
      userRole: 'OWNER',
      action: 'BOOTSTRAP_OWNER',
      tableName: 'users',
      recordId: created.user.id,
      ip: req.ip,
      userAgent: req.get('user-agent') || 'unknown',
    });

    const token = signSessionToken(
      {
        sub: created.user.id,
        username: created.user.username,
        role: created.user.role,
        tokenVersion: created.user.tokenVersion,
        scope: 'POS',
      },
      SESSION_SECRET
    );

    res.status(201).json({
      token,
      user: toPublicUser(created.user),
    });
  });

  // 2b. Daftar Akun Baru (Owner pertama jika database kosong, atau Kasir jika sudah ada Owner)
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const { username, displayName, password, financePin } = (req.body ?? {}) as Record<
      string,
      unknown
    >;
    if (typeof username !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Username dan password wajib diisi.' });
      return;
    }

    const users = readUsers();
    const assignedRole = resolveRegistrationRole(users.length);
    const pinInput = typeof financePin === 'string' ? financePin.trim() : '';

    if (assignedRole === 'OWNER') {
      const pinCheck = validateFinancePin(pinInput);
      if (!pinCheck.valid) {
        res.status(400).json({ error: pinCheck.error });
        return;
      }
    }

    const created = createUserRecord({
      username,
      displayName:
        typeof displayName === 'string' && displayName.trim()
          ? displayName
          : assignedRole === 'OWNER'
            ? 'Owner Toko'
            : username,
      password,
      financePin: assignedRole === 'OWNER' ? pinInput : undefined,
      role: assignedRole,
      existingUsers: users,
    });

    if (!created.ok) {
      const isConflict = created.error.includes('sudah dipakai');
      res.status(isConflict ? 409 : 400).json({ error: created.error });
      return;
    }

    writeUsers([...users, created.user]);
    appendAuditLog({
      userId: created.user.id,
      userName: created.user.displayName,
      userRole: created.user.role,
      action: assignedRole === 'OWNER' ? 'BOOTSTRAP_OWNER' : 'REGISTER_KASIR',
      tableName: 'users',
      recordId: created.user.id,
      newValue: `${created.user.username} (${created.user.role})`,
      ip: req.ip,
      userAgent: req.get('user-agent') || 'unknown',
    });

    const token = signSessionToken(
      {
        sub: created.user.id,
        username: created.user.username,
        role: created.user.role,
        tokenVersion: created.user.tokenVersion,
        scope: 'POS',
      },
      SESSION_SECRET
    );

    res.status(201).json({
      token,
      user: toPublicUser(created.user),
    });
  });

  // 3. Login
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const clientIp = req.ip || 'local';
    if (!checkLoginRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Terlalu banyak percobaan login gagal. Tunggu beberapa menit lalu coba lagi.',
      });
      return;
    }

    const { username, password } = (req.body ?? {}) as Record<string, unknown>;
    if (typeof username !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Masukkan username dan password dengan benar.' });
      return;
    }

    const normalized = normalizeUsername(username);
    const envAdmin = getEnvAdminConfig();

    if (
      envAdmin.configured &&
      constantTimeEqualText(normalized, envAdmin.username) &&
      constantTimeEqualText(password, envAdmin.password)
    ) {
      clearFailedLogin(clientIp);
      const token = signSessionToken(
        {
          sub: ENV_ADMIN_ID,
          username: envAdmin.username,
          role: 'OWNER',
          tokenVersion: 1,
          scope: 'POS',
        },
        SESSION_SECRET
      );
      res.json({
        token,
        user: makeEnvAdminUser(envAdmin.username),
      });
      return;
    }

    const users = readUsers();
    const matched = users.find((u) => normalizeUsername(u.username) === normalized);
    if (!matched || !verifyPassword(password, matched.passwordHash, matched.passwordSalt)) {
      recordFailedLogin(clientIp);
      appendAuditLog({
        userId: matched?.id || 'anonymous',
        userName: normalized,
        userRole: matched?.role || 'UNKNOWN',
        action: 'FAILED_LOGIN',
        tableName: 'users',
        recordId: normalized,
        ip: req.ip,
        userAgent: req.get('user-agent') || 'unknown',
      });
      res.status(401).json({
        error: 'Username atau password salah. Coba periksa lagi ya.',
      });
      return;
    }

    if (!matched.isActive) {
      res.status(403).json({
        error: 'Akun ini sedang dinonaktifkan oleh Owner.',
      });
      return;
    }

    clearFailedLogin(clientIp);
    const token = signSessionToken(
      {
        sub: matched.id,
        username: matched.username,
        role: normalizeRoleValue(matched.role),
        tokenVersion: matched.tokenVersion,
        scope: 'POS',
      },
      SESSION_SECRET
    );

    appendAuditLog({
      userId: matched.id,
      userName: matched.displayName,
      userRole: normalizeRoleValue(matched.role),
      action: 'LOGIN',
      tableName: 'users',
      recordId: matched.id,
      ip: req.ip,
      userAgent: req.get('user-agent') || 'unknown',
    });

    res.json({
      token,
      user: toPublicUser(matched),
    });
  });

  // 4. Cek sesi aktif
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: req.authUser });
  });

  // 5. Ubah profil & PIN sendiri
  app.put('/api/auth/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.authUser?.isEnvAdmin || !req.storedUser) {
      res.status(400).json({
        error:
          'Akun admin server diatur dari Environment. Buat akun tambahan di tab Kelola Staf.',
      });
      return;
    }

    const { currentPassword, username, displayName, newPassword, newFinancePin } =
      (req.body ?? {}) as Record<string, unknown>;

    if (typeof currentPassword !== 'string' || !currentPassword) {
      res.status(400).json({
        error: 'Masukkan password saat ini untuk mengonfirmasi perubahan.',
      });
      return;
    }

    if (
      !verifyPassword(
        currentPassword,
        req.storedUser.passwordHash,
        req.storedUser.passwordSalt
      )
    ) {
      res.status(401).json({ error: 'Password saat ini tidak sesuai.' });
      return;
    }

    const users = readUsers();
    const targetIndex = users.findIndex((u) => u.id === req.storedUser!.id);
    if (targetIndex === -1) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }

    let nextUsername = users[targetIndex].username;
    if (typeof username === 'string' && username.trim()) {
      const userCheck = validateUsername(username);
      if (!userCheck.valid) {
        res.status(400).json({ error: userCheck.error });
        return;
      }
      const conflict = users.some(
        (u) =>
          u.id !== users[targetIndex].id &&
          normalizeUsername(u.username) === userCheck.normalized
      );
      if (conflict) {
        res.status(409).json({
          error: `Username "${userCheck.normalized}" sudah dipakai akun lain.`,
        });
        return;
      }
      nextUsername = userCheck.normalized;
    }

    const nextDisplayName =
      typeof displayName === 'string' && displayName.trim()
        ? displayName.trim().slice(0, 60)
        : users[targetIndex].displayName;

    let nextHash = users[targetIndex].passwordHash;
    let nextSalt = users[targetIndex].passwordSalt;
    if (typeof newPassword === 'string' && newPassword.length > 0) {
      const passCheck = validatePassword(newPassword);
      if (!passCheck.valid) {
        res.status(400).json({ error: passCheck.error });
        return;
      }
      const hashed = hashPassword(newPassword);
      nextHash = hashed.hash;
      nextSalt = hashed.salt;
    }

    let nextPinHash = users[targetIndex].financePinHash;
    let nextPinSalt = users[targetIndex].financePinSalt;
    if (typeof newFinancePin === 'string' && newFinancePin.trim().length > 0) {
      const pinCheck = validateFinancePin(newFinancePin);
      if (!pinCheck.valid) {
        res.status(400).json({ error: pinCheck.error });
        return;
      }
      const hashedPin = hashPassword(newFinancePin.trim());
      nextPinHash = hashedPin.hash;
      nextPinSalt = hashedPin.salt;
    }

    const updatedUser: StoredUserRecord = {
      ...users[targetIndex],
      username: nextUsername,
      displayName: nextDisplayName,
      passwordHash: nextHash,
      passwordSalt: nextSalt,
      financePinHash: nextPinHash,
      financePinSalt: nextPinSalt,
      tokenVersion: users[targetIndex].tokenVersion + 1,
      updatedAt: new Date().toISOString(),
    };

    users[targetIndex] = updatedUser;
    writeUsers(users);

    const newToken = signSessionToken(
      {
        sub: updatedUser.id,
        username: updatedUser.username,
        role: normalizeRoleValue(updatedUser.role),
        tokenVersion: updatedUser.tokenVersion,
        scope: 'POS',
      },
      SESSION_SECRET
    );

    res.json({
      token: newToken,
      user: toPublicUser(updatedUser),
    });
  });

  // 6. Kelola akun staf (Owner only)
  app.get(
    '/api/auth/users',
    requireAuth,
    requireOwner,
    (_req: AuthenticatedRequest, res: Response) => {
      const users = readUsers().map(toPublicUser);
      res.json({ users });
    }
  );

  app.post(
    '/api/auth/users',
    requireAuth,
    requireOwner,
    (req: AuthenticatedRequest, res: Response) => {
      const { username, displayName, password, role, financePin } = (req.body ??
        {}) as Record<string, unknown>;
      if (typeof username !== 'string' || typeof password !== 'string') {
        res.status(400).json({ error: 'Username dan password wajib diisi.' });
        return;
      }

      const users = readUsers();
      const created = createUserRecord({
        username,
        displayName: typeof displayName === 'string' ? displayName : username,
        password,
        financePin: typeof financePin === 'string' ? financePin : undefined,
        role: normalizeRoleValue(role) as UserRole,
        existingUsers: users,
      });

      if (!created.ok) {
        res.status(400).json({ error: created.error });
        return;
      }

      writeUsers([...users, created.user]);
      appendAuditLog({
        userId: req.authUser!.id,
        userName: req.authUser!.displayName,
        userRole: req.authUser!.role,
        action: 'CREATE_USER',
        tableName: 'users',
        recordId: created.user.id,
        newValue: `${created.user.username} (${created.user.role})`,
        ip: req.ip,
        userAgent: req.get('user-agent') || 'unknown',
      });
      res.status(201).json({ user: toPublicUser(created.user) });
    }
  );

  app.put(
    '/api/auth/users/:id',
    requireAuth,
    requireOwner,
    (req: AuthenticatedRequest, res: Response) => {
      const targetId = String(req.params.id || '');
      const users = readUsers();
      const idx = users.findIndex((u) => u.id === targetId);
      if (idx === -1) {
        res.status(404).json({ error: 'Akun tidak ditemukan.' });
        return;
      }

      const current = users[idx];
      const { username, displayName, role, isActive, newPassword, financePin } =
        (req.body ?? {}) as Record<string, unknown>;

      let nextUsername = current.username;
      if (typeof username === 'string' && username.trim()) {
        const userCheck = validateUsername(username);
        if (!userCheck.valid) {
          res.status(400).json({ error: userCheck.error });
          return;
        }
        const conflict = users.some(
          (u) =>
            u.id !== targetId &&
            normalizeUsername(u.username) === userCheck.normalized
        );
        if (conflict) {
          res.status(409).json({
            error: `Username "${userCheck.normalized}" sudah dipakai akun lain.`,
          });
          return;
        }
        nextUsername = userCheck.normalized;
      }

      const nextRole =
        role !== undefined
          ? normalizeRoleValue(role)
          : normalizeRoleValue(current.role);
      const nextIsActive =
        typeof isActive === 'boolean' ? isActive : current.isActive;

      const simulated = users.map((u) =>
        u.id === targetId ? { ...u, role: nextRole, isActive: nextIsActive } : u
      );
      if (countActiveAdmins(simulated) === 0 && !getEnvAdminConfig().configured) {
        res.status(400).json({
          error: 'Minimal harus ada 1 akun Owner aktif di sistem.',
        });
        return;
      }

      let nextHash = current.passwordHash;
      let nextSalt = current.passwordSalt;
      if (typeof newPassword === 'string' && newPassword.length > 0) {
        const passCheck = validatePassword(newPassword);
        if (!passCheck.valid) {
          res.status(400).json({ error: passCheck.error });
          return;
        }
        const hashed = hashPassword(newPassword);
        nextHash = hashed.hash;
        nextSalt = hashed.salt;
      }

      let nextPinHash = current.financePinHash;
      let nextPinSalt = current.financePinSalt;
      if (typeof financePin === 'string' && financePin.trim().length > 0) {
        const pinCheck = validateFinancePin(financePin);
        if (!pinCheck.valid) {
          res.status(400).json({ error: pinCheck.error });
          return;
        }
        const hashedPin = hashPassword(financePin.trim());
        nextPinHash = hashedPin.hash;
        nextPinSalt = hashedPin.salt;
      }

      const updated: StoredUserRecord = {
        ...current,
        username: nextUsername,
        displayName:
          typeof displayName === 'string' && displayName.trim()
            ? displayName.trim().slice(0, 60)
            : current.displayName,
        role: nextRole,
        isActive: nextIsActive,
        passwordHash: nextHash,
        passwordSalt: nextSalt,
        financePinHash: nextPinHash,
        financePinSalt: nextPinSalt,
        tokenVersion: current.tokenVersion + 1,
        updatedAt: new Date().toISOString(),
      };

      users[idx] = updated;
      writeUsers(users);

      let refreshedToken: string | undefined;
      if (req.authUser?.id === updated.id) {
        refreshedToken = signSessionToken(
          {
            sub: updated.id,
            username: updated.username,
            role: normalizeRoleValue(updated.role),
            tokenVersion: updated.tokenVersion,
            scope: 'POS',
          },
          SESSION_SECRET
        );
      }

      res.json({
        user: toPublicUser(updated),
        ...(refreshedToken ? { token: refreshedToken } : {}),
      });
    }
  );

  app.delete(
    '/api/auth/users/:id',
    requireAuth,
    requireOwner,
    (req: AuthenticatedRequest, res: Response) => {
      const targetId = String(req.params.id || '');
      if (req.authUser?.id === targetId) {
        res.status(400).json({ error: 'Kamu tidak bisa menghapus akun yang sedang dipakai.' });
        return;
      }

      const users = readUsers();
      const target = users.find((u) => u.id === targetId);
      if (!target) {
        res.status(404).json({ error: 'Akun tidak ditemukan.' });
        return;
      }

      const remaining = users.filter((u) => u.id !== targetId);
      if (countActiveAdmins(remaining) === 0 && !getEnvAdminConfig().configured) {
        res.status(400).json({
          error: 'Minimal harus ada 1 akun Owner aktif tersisa.',
        });
        return;
      }

      writeUsers(remaining);
      appendAuditLog({
        userId: req.authUser!.id,
        userName: req.authUser!.displayName,
        userRole: req.authUser!.role,
        action: 'DELETE_USER',
        tableName: 'users',
        recordId: targetId,
        oldValue: target.username,
        ip: req.ip,
        userAgent: req.get('user-agent') || 'unknown',
      });
      res.json({ ok: true });
    }
  );

  // 6b. Reset Database Awal (Khusus Owner dengan verifikasi password)
  app.post(
    '/api/auth/reset-all',
    requireAuth,
    requireOwner,
    (req: AuthenticatedRequest, res: Response) => {
      const { currentPassword } = (req.body ?? {}) as Record<string, unknown>;
      if (typeof currentPassword !== 'string' || !currentPassword) {
        res.status(400).json({
          error: 'Masukkan password Owner saat ini untuk mengonfirmasi reset database.',
        });
        return;
      }

      const envAdmin = getEnvAdminConfig();
      const verified = req.authUser?.isEnvAdmin
        ? envAdmin.configured && constantTimeEqualText(currentPassword, envAdmin.password)
        : Boolean(
            req.storedUser &&
              verifyPassword(
                currentPassword,
                req.storedUser.passwordHash,
                req.storedUser.passwordSalt
              )
          );

      if (!verified) {
        res.status(401).json({ error: 'Password Owner tidak sesuai.' });
        return;
      }

      clearAllUsers();
      clearPosState();
      res.json({ ok: true });
    }
  );

  // 7. Otorisasi PIN Manajer / Owner untuk aksi sensitif (Void/Refund, Koreksi Stok, Jurnal)
  app.post(
    '/api/auth/verify-pin',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const { pin, action, recordId, reason } = (req.body ?? {}) as Record<
        string,
        unknown
      >;
      if (typeof pin !== 'string' || !pin.trim()) {
        res.status(400).json({ error: 'PIN Otorisasi Manajer/Owner wajib diisi.' });
        return;
      }

      const lockKey = `pin:${req.authUser!.id}:${req.ip || 'local'}`;
      const lock = checkReportPinLock(lockKey);
      if (lock.locked) {
        res.status(423).json({
          error: `PIN terkunci sementara setelah 3x salah. Coba lagi dalam ${lock.remainingSec} detik.`,
          lockedUntilSec: lock.remainingSec,
        });
        return;
      }

      const users = readUsers();
      const privileged = users.filter(
        (u) =>
          u.isActive &&
          (normalizeRoleValue(u.role) === 'OWNER' ||
            normalizeRoleValue(u.role) === 'MANAGER')
      );

      let matchedAuthorizer: StoredUserRecord | undefined;
      for (const candidate of privileged) {
        if (
          candidate.financePinHash &&
          candidate.financePinSalt &&
          verifyPassword(pin.trim(), candidate.financePinHash, candidate.financePinSalt)
        ) {
          matchedAuthorizer = candidate;
          break;
        }
        if (verifyPassword(pin.trim(), candidate.passwordHash, candidate.passwordSalt)) {
          matchedAuthorizer = candidate;
          break;
        }
      }

      const envAdmin = getEnvAdminConfig();
      const matchedEnvAdmin =
        !matchedAuthorizer &&
        envAdmin.configured &&
        constantTimeEqualText(pin.trim(), envAdmin.password);

      if (!matchedAuthorizer && !matchedEnvAdmin) {
        const failInfo = recordFailedReportPin(lockKey);
        appendAuditLog({
          userId: req.authUser!.id,
          userName: req.authUser!.displayName,
          userRole: req.authUser!.role,
          action: 'FAILED_MANAGER_PIN',
          tableName: 'authorization',
          recordId: String(recordId || action || '-'),
          newValue: `Percobaan ke-${failInfo.attempts}${failInfo.lockedNow ? ' (TERKUNCI)' : ''}`,
          ip: req.ip,
          userAgent: req.get('user-agent') || 'unknown',
        });
        res.status(failInfo.lockedNow ? 423 : 401).json({
          error: failInfo.lockedNow
            ? 'Salah PIN 3x! Otorisasi dikunci sementara 5 menit & dicatat di Audit Log.'
            : `PIN Manajer/Owner salah (${failInfo.attempts}/3).`,
        });
        return;
      }

      clearReportPinAttempts(lockKey);
      const authorizerName = matchedAuthorizer
        ? matchedAuthorizer.displayName
        : 'Owner Utama';

      appendAuditLog({
        userId: req.authUser!.id,
        userName: req.authUser!.displayName,
        userRole: req.authUser!.role,
        action: String(action || 'PIN_AUTHORIZED_ACTION'),
        tableName: 'transactions',
        recordId: String(recordId || '-'),
        newValue: `Disetujui oleh ${authorizerName}${reason ? ` — Alasan: ${String(reason)}` : ''}`,
        ip: req.ip,
        userAgent: req.get('user-agent') || 'unknown',
      });

      broadcastPosSync(readPosState());
      res.json({ ok: true, authorizedBy: authorizerName });
    }
  );

  // 8. Keamanan Laporan Keuangan: Unlock dengan PIN/Password + 3x Lockout + Sesi Terpisah 10 Menit
  app.post(
    '/api/reports/unlock',
    requireAuth,
    requirePrivilegedRole,
    (req: AuthenticatedRequest, res: Response) => {
      const { pin } = (req.body ?? {}) as Record<string, unknown>;
      if (typeof pin !== 'string' || !pin.trim()) {
        res.status(400).json({ error: 'Masukkan PIN atau Password Laporan Keuangan.' });
        return;
      }

      const lockKey = `fin:${req.authUser!.id}:${req.ip || 'local'}`;
      const lock = checkReportPinLock(lockKey);
      if (lock.locked) {
        res.status(423).json({
          error: `Akses Laporan Keuangan terkunci sementara (${lock.remainingSec} detik tersisa).`,
          lockedUntilSec: lock.remainingSec,
        });
        return;
      }

      const ok = verifySecretForUser(pin.trim(), req.authUser!, req.storedUser);
      if (!ok) {
        const fail = recordFailedReportPin(lockKey);
        const updated = appendAuditLog({
          userId: req.authUser!.id,
          userName: req.authUser!.displayName,
          userRole: req.authUser!.role,
          action: 'FAILED_REPORT_UNLOCK',
          tableName: 'financial_reports',
          recordId: 'unlock',
          newValue: `Gagal ke-${fail.attempts}/3${fail.lockedNow ? ' [LOCKED 5 MENIT]' : ''}`,
          ip: req.ip,
          userAgent: req.get('user-agent') || 'unknown',
        });
        void updated;
        broadcastPosSync(readPosState());
        res.status(fail.lockedNow ? 423 : 401).json({
          error: fail.lockedNow
            ? 'PIN salah 3x! Akses Laporan dikunci sementara 5 menit dan tercatat di Audit Trail.'
            : `PIN Laporan Keuangan salah (${fail.attempts}/3).`,
        });
        return;
      }

      clearReportPinAttempts(lockKey);
      const financeToken = signSessionToken(
        {
          sub: req.authUser!.id,
          username: req.authUser!.username,
          role: req.authUser!.role,
          tokenVersion: req.storedUser?.tokenVersion ?? 1,
          scope: 'FINANCE',
        },
        SESSION_SECRET,
        FINANCE_SESSION_TTL_MS
      );

      appendAuditLog({
        userId: req.authUser!.id,
        userName: req.authUser!.displayName,
        userRole: req.authUser!.role,
        action: 'OPEN_FINANCIAL_REPORT',
        tableName: 'financial_reports',
        recordId: 'session',
        newValue: 'Sesi laporan keuangan dibuka (read-only)',
        ip: req.ip,
        userAgent: req.get('user-agent') || 'unknown',
      });
      broadcastPosSync(readPosState());

      res.json({
        financeToken,
        expiresInMs: FINANCE_SESSION_TTL_MS,
      });
    }
  );

  // 9. Proteksi Ekspor PDF/Excel Laporan Keuangan (wajib verifikasi PIN ulang + Audit Log)
  app.post(
    '/api/reports/export-verify',
    requireAuth,
    requirePrivilegedRole,
    requireFinanceSession,
    (req: AuthenticatedRequest, res: Response) => {
      const { pin, format } = (req.body ?? {}) as Record<string, unknown>;
      if (typeof pin !== 'string' || !pin.trim()) {
        res.status(400).json({ error: 'PIN ulang wajib diisi untuk ekspor laporan rahasia.' });
        return;
      }
      const ok = verifySecretForUser(pin.trim(), req.authUser!, req.storedUser);
      if (!ok) {
        appendAuditLog({
          userId: req.authUser!.id,
          userName: req.authUser!.displayName,
          userRole: req.authUser!.role,
          action: 'FAILED_EXPORT_REPORT',
          tableName: 'financial_reports',
          recordId: String(format || 'PDF/CSV'),
          ip: req.ip,
          userAgent: req.get('user-agent') || 'unknown',
        });
        broadcastPosSync(readPosState());
        res.status(401).json({ error: 'PIN konfirmasi ekspor tidak sesuai.' });
        return;
      }

      appendAuditLog({
        userId: req.authUser!.id,
        userName: req.authUser!.displayName,
        userRole: req.authUser!.role,
        action: `EXPORT_REPORT_${String(format || 'FILE').toUpperCase()}`,
        tableName: 'financial_reports',
        recordId: String(format || 'FILE'),
        newValue: `Watermark: ${req.authUser!.displayName} · RAHASIA`,
        ip: req.ip,
        userAgent: req.get('user-agent') || 'unknown',
      });
      broadcastPosSync(readPosState());

      res.json({
        ok: true,
        watermark: {
          userName: req.authUser!.displayName,
          generatedAt: new Date().toLocaleString('id-ID'),
          classification: 'RAHASIA',
        },
      });
    }
  );

  // 10. Versioning Laporan Keuangan & Jurnal Penyesuaian (Tidak menimpa versi lama)
  app.post(
    '/api/reports/versions',
    requireAuth,
    requirePrivilegedRole,
    requireFinanceSession,
    (req: AuthenticatedRequest, res: Response) => {
      const { reportType, periodLabel, note, snapshotJson } = (req.body ?? {}) as {
        reportType?: ReportVersion['reportType'];
        periodLabel?: string;
        note?: string;
        snapshotJson?: ReportVersion['snapshotJson'];
      };
      const current = readPosState();
      const sameType = current.reportVersions.filter(
        (v) => v.reportType === (reportType || 'LABA_RUGI')
      );
      const nextVersionNum =
        sameType.reduce((max, v) => Math.max(max, v.version), 0) + 1;

      const versionRecord: ReportVersion = {
        id: `repv-${crypto.randomUUID()}`,
        reportType: reportType || 'LABA_RUGI',
        version: nextVersionNum,
        periodLabel: periodLabel || new Date().toLocaleDateString('id-ID'),
        note: note?.trim() || 'Snapshot laporan final',
        snapshotJson: snapshotJson || {
          totalRevenue: 0,
          totalHpp: 0,
          grossProfit: 0,
          netProfit: 0,
          totalTransactions: 0,
        },
        createdBy: req.authUser!.displayName,
        createdAt: new Date().toISOString(),
      };

      const updated: SharedPosSnapshot = {
        ...current,
        syncVersion: current.syncVersion + 1,
        updatedAt: versionRecord.createdAt,
        reportVersions: [versionRecord, ...current.reportVersions],
      };
      writePosState(updated);

      appendAuditLog({
        userId: req.authUser!.id,
        userName: req.authUser!.displayName,
        userRole: req.authUser!.role,
        action: 'CREATE_REPORT_VERSION',
        tableName: 'report_versions',
        recordId: `v${nextVersionNum}`,
        newValue: `${versionRecord.reportType} v${nextVersionNum} (${versionRecord.note})`,
        ip: req.ip,
        userAgent: req.get('user-agent') || 'unknown',
      });
      broadcastPosSync(readPosState());

      res.status(201).json({ version: versionRecord });
    }
  );

  // 11. Audit Log (Hanya Owner yang boleh lihat)
  app.get(
    '/api/audit-logs',
    requireAuth,
    requireOwner,
    requireFinanceSession,
    (_req: AuthenticatedRequest, res: Response) => {
      const state = readPosState();
      res.json({ auditLogs: state.auditLogs });
    }
  );

  // 12. Real-time Sync Stream (SSE) antar HP / Perangkat
  app.get('/api/sync/stream', (req: Request, res: Response) => {
    const token = String(req.query.token ?? '').trim();
    const resolved = verifyTokenAndLoadUser(token);
    if (!resolved) {
      res.status(401).json({ error: 'Token sesi sinkronisasi tidak valid.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    sseClients.add(res);
    const snapshot = readPosState();
    res.write(
      `event: pos_init\ndata: ${JSON.stringify({
        syncVersion: snapshot.syncVersion,
        updatedAt: snapshot.updatedAt,
      })}\n\n`
    );

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // 13. Ambil & Simpan State POS Bersama (Real-time Multi-Device)
  app.get(
    '/api/pos/state',
    requireAuth,
    (_req: AuthenticatedRequest, res: Response) => {
      const state = readPosState();
      res.json({ snapshot: state });
    }
  );

  app.put(
    '/api/pos/state',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const { patch, clientId, audit } = (req.body ?? {}) as {
        patch?: Partial<SharedPosSnapshot>;
        clientId?: string;
        audit?: {
          action: string;
          tableName: string;
          recordId: string;
          oldValue?: string;
          newValue?: string;
        };
      };

      if (!patch || typeof patch !== 'object') {
        res.status(400).json({ error: 'Data sinkronisasi tidak valid.' });
        return;
      }

      const role = normalizeRoleValue(req.authUser!.role);
      const current = readPosState();

      // Least privilege check pada server: Kasir tidak boleh mengubah adjustmentJournals, reportVersions, atau auditLogs
      const sanitizedPatch: Partial<SharedPosSnapshot> = { ...patch };
      delete sanitizedPatch.auditLogs;
      delete sanitizedPatch.syncVersion;
      delete sanitizedPatch.updatedAt;

      if (role === 'KASIR') {
        delete sanitizedPatch.adjustmentJournals;
        delete sanitizedPatch.reportVersions;
        delete sanitizedPatch.storeSettings;
      }

      if (sanitizedPatch.storeSettings && role !== 'OWNER') {
        sanitizedPatch.storeSettings = {
          ...sanitizedPatch.storeSettings,
          bankAccounts: current.storeSettings.bankAccounts ?? [],
        };
      }

      const next: SharedPosSnapshot = {
        ...current,
        ...sanitizedPatch,
        syncVersion: current.syncVersion + 1,
        updatedAt: new Date().toISOString(),
      };

      writePosState(next);

      if (audit && audit.action) {
        appendAuditLog({
          userId: req.authUser!.id,
          userName: req.authUser!.displayName,
          userRole: role,
          action: audit.action,
          tableName: audit.tableName || 'pos',
          recordId: audit.recordId || '-',
          oldValue: audit.oldValue,
          newValue: audit.newValue,
          ip: req.ip,
          userAgent: req.get('user-agent') || 'unknown',
        });
      }

      const latest = readPosState();
      broadcastPosSync(latest, clientId);
      res.json({ snapshot: latest });
    }
  );

  // Semua /api/* yang tidak dikenal kembalikan JSON 404
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  const isProduction =
    process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);

  if (isProduction) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kasir UMKM Pro server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
