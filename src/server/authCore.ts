import crypto from 'node:crypto';
import type { AuthUser, UserRole } from '../types/pos.ts';

export interface StoredUserRecord {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  passwordHash: string;
  passwordSalt: string;
  financePinHash?: string;
  financePinSalt?: string;
  tokenVersion: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SessionPayload {
  sub: string;
  username: string;
  role: UserRole;
  tokenVersion: number;
  scope?: 'POS' | 'FINANCE';
  exp: number;
}

const USERNAME_REGEX = /^[a-z0-9._-]{3,32}$/;
const PIN_REGEX = /^\d{4,8}$/;
const DEFAULT_TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 jam shift kasir

export function normalizeUsername(raw: string): string {
  return String(raw ?? '').trim().toLowerCase();
}

export function normalizeRoleValue(role: unknown): 'OWNER' | 'MANAGER' | 'KASIR' {
  if (role === 'OWNER' || role === 'ADMIN') return 'OWNER';
  if (role === 'MANAGER') return 'MANAGER';
  return 'KASIR';
}

export function validateUsername(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = normalizeUsername(raw);
  if (!normalized) {
    return { valid: false, normalized, error: 'Username wajib diisi ya.' };
  }
  if (!USERNAME_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error:
        'Username minimal 3–32 karakter (hanya huruf, angka, titik, garis bawah, atau strip).',
    };
  }
  return { valid: true, normalized };
}

export function validatePassword(raw: string): {
  valid: boolean;
  error?: string;
} {
  const pwd = String(raw ?? '');
  if (pwd.length < 4) {
    return {
      valid: false,
      error: 'Password minimal 4 karakter ya agar akun kasir tetap aman.',
    };
  }
  if (pwd.length > 100) {
    return {
      valid: false,
      error: 'Password terlalu panjang (maksimal 100 karakter).',
    };
  }
  return { valid: true };
}

export function validateFinancePin(raw: string): {
  valid: boolean;
  error?: string;
} {
  const pin = String(raw ?? '').trim();
  if (!PIN_REGEX.test(pin)) {
    return {
      valid: false,
      error: 'PIN keamanan harus berupa 4–8 digit angka (misal: 889900).',
    };
  }
  return { valid: true };
}

export function hashPassword(
  password: string,
  saltHex?: string
): { hash: string; salt: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(
  password: string,
  storedHash: string,
  storedSalt: string
): boolean {
  if (!storedHash || !storedSalt) return false;
  const candidate = crypto.scryptSync(password, storedSalt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export function constantTimeEqualText(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const mod = padded.length % 4;
  const padStr = mod === 0 ? '' : '='.repeat(4 - mod);
  return Buffer.from(padded + padStr, 'base64');
}

export function signSessionToken(
  payload: Omit<SessionPayload, 'exp'>,
  secret: string,
  ttlMs: number = DEFAULT_TOKEN_TTL_MS
): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + ttlMs,
  };
  const body = toBase64Url(JSON.stringify(fullPayload));
  const sig = toBase64Url(
    crypto.createHmac('sha256', secret).update(body).digest()
  );
  return `${body}.${sig}`;
}

export function verifySessionToken(
  token: string,
  secret: string
): SessionPayload | null {
  if (!token || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = toBase64Url(
    crypto.createHmac('sha256', secret).update(body).digest()
  );
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(fromBase64Url(body).toString('utf8')) as SessionPayload;
    if (
      !parsed ||
      typeof parsed.sub !== 'string' ||
      typeof parsed.username !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function toPublicUser(record: StoredUserRecord): AuthUser {
  return {
    id: record.id,
    username: record.username,
    displayName: record.displayName,
    role: normalizeRoleValue(record.role),
    isActive: record.isActive,
    hasFinancePin: Boolean(record.financePinHash),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

/**
 * Menentukan peran saat pendaftaran mandiri:
 * - Jika belum ada akun sama sekali, pendaftar pertama otomatis menjadi OWNER.
 * - Jika sudah ada akun Owner/staf, pendaftaran mandiri hanya diberi peran KASIR (least privilege).
 */
export function resolveRegistrationRole(existingUserCount: number): UserRole {
  return existingUserCount <= 0 ? 'OWNER' : 'KASIR';
}

