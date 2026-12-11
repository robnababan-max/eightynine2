import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { UserRole } from '../types/pos.ts';
import {
  hashPassword,
  normalizeRoleValue,
  normalizeUsername,
  type StoredUserRecord,
  validateFinancePin,
  validatePassword,
  validateUsername,
} from './authCore.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const USERS_FILE = path.resolve(DATA_DIR, 'pos-users.json');

export function readUsers(): StoredUserRecord[] {
  try {
    if (!fs.existsSync(USERS_FILE)) {
      return [];
    }
    const raw = fs.readFileSync(USERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as StoredUserRecord[];
  } catch {
    return [];
  }
}

export function writeUsers(users: StoredUserRecord[]): void {
  if (!USERS_FILE.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid user store path');
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempFile = path.resolve(DATA_DIR, `pos-users.${Date.now()}.tmp`);
  fs.writeFileSync(tempFile, JSON.stringify(users, null, 2), 'utf8');
  fs.renameSync(tempFile, USERS_FILE);
}

export function clearAllUsers(): void {
  if (!USERS_FILE.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid user store path');
  }
  if (fs.existsSync(USERS_FILE)) {
    fs.unlinkSync(USERS_FILE);
  }
}

export function countActiveAdmins(users: StoredUserRecord[]): number {
  return users.filter(
    (u) => normalizeRoleValue(u.role) === 'OWNER' && u.isActive
  ).length;
}

export function createUserRecord(params: {
  username: string;
  displayName: string;
  password: string;
  financePin?: string;
  role: UserRole;
  existingUsers: StoredUserRecord[];
}): { ok: true; user: StoredUserRecord } | { ok: false; error: string } {
  const userCheck = validateUsername(params.username);
  if (!userCheck.valid) {
    return { ok: false, error: userCheck.error! };
  }
  const passCheck = validatePassword(params.password);
  if (!passCheck.valid) {
    return { ok: false, error: passCheck.error! };
  }

  let pinHash: string | undefined;
  let pinSalt: string | undefined;
  const normalizedRole = normalizeRoleValue(params.role);

  if (params.financePin && params.financePin.trim().length > 0) {
    const pinCheck = validateFinancePin(params.financePin);
    if (!pinCheck.valid) {
      return { ok: false, error: pinCheck.error! };
    }
    const hashedPin = hashPassword(params.financePin.trim());
    pinHash = hashedPin.hash;
    pinSalt = hashedPin.salt;
  }

  const duplicate = params.existingUsers.some(
    (u) => normalizeUsername(u.username) === userCheck.normalized
  );
  if (duplicate) {
    return {
      ok: false,
      error: `Username "${userCheck.normalized}" sudah dipakai akun lain.`,
    };
  }

  const cleanDisplayName =
    String(params.displayName ?? '').trim() || userCheck.normalized;
  const { hash, salt } = hashPassword(params.password);
  const now = new Date().toISOString();

  return {
    ok: true,
    user: {
      id: `usr-${crypto.randomUUID()}`,
      username: userCheck.normalized,
      displayName: cleanDisplayName.slice(0, 60),
      role: normalizedRole,
      passwordHash: hash,
      passwordSalt: salt,
      ...(pinHash && pinSalt
        ? { financePinHash: pinHash, financePinSalt: pinSalt }
        : {}),
      tokenVersion: 1,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
  };
}
