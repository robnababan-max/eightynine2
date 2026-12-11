import test from 'node:test';
import assert from 'node:assert/strict';
import {
  constantTimeEqualText,
  hashPassword,
  normalizeRoleValue,
  normalizeUsername,
  resolveRegistrationRole,
  signSessionToken,
  validateFinancePin,
  validatePassword,
  validateUsername,
  verifyPassword,
  verifySessionToken,
} from './authCore.ts';

test('normalizeUsername and validateUsername enforce clean rules', () => {
  assert.equal(normalizeUsername('  Rani_89  '), 'rani_89');
  assert.equal(validateUsername('ab').valid, false);
  assert.equal(validateUsername('bad user!').valid, false);
  const ok = validateUsername('Owner.89');
  assert.equal(ok.valid, true);
  assert.equal(ok.normalized, 'owner.89');
});

test('validatePassword enforces minimum length', () => {
  assert.equal(validatePassword('123').valid, false);
  assert.equal(validatePassword('kopi89').valid, true);
});

test('normalizeRoleValue and validateFinancePin enforce least privilege and PIN bounds', () => {
  assert.equal(normalizeRoleValue('ADMIN'), 'OWNER');
  assert.equal(normalizeRoleValue('OWNER'), 'OWNER');
  assert.equal(normalizeRoleValue('MANAGER'), 'MANAGER');
  assert.equal(normalizeRoleValue('KASIR'), 'KASIR');

  assert.equal(validateFinancePin('123').valid, false);
  assert.equal(validateFinancePin('889900').valid, true);
});

test('resolveRegistrationRole grants OWNER only when no users exist, and KASIR afterward', () => {
  assert.equal(resolveRegistrationRole(0), 'OWNER');
  assert.equal(resolveRegistrationRole(1), 'KASIR');
  assert.equal(resolveRegistrationRole(5), 'KASIR');
});

test('hashPassword and verifyPassword use salted scrypt accurately', () => {
  const { hash, salt } = hashPassword('rahasia89');
  assert.notEqual(hash, 'rahasia89');
  assert.equal(verifyPassword('rahasia89', hash, salt), true);
  assert.equal(verifyPassword('salah', hash, salt), false);
});

test('signSessionToken and verifySessionToken reject tampering and expiration', () => {
  const secret = 'test-secret-key-32-chars-minimum!';
  const token = signSessionToken(
    {
      sub: 'usr-1',
      username: 'owner89',
      role: 'OWNER',
      tokenVersion: 1,
    },
    secret,
    60_000
  );

  const verified = verifySessionToken(token, secret);
  assert.ok(verified);
  assert.equal(verified?.sub, 'usr-1');
  assert.equal(verified?.username, 'owner89');
  assert.equal(verified?.role, 'OWNER');

  // Tampered token fails
  assert.equal(verifySessionToken(token + 'x', secret), null);
  // Wrong secret fails
  assert.equal(verifySessionToken(token, 'other-secret'), null);

  // Expired token fails
  const expired = signSessionToken(
    { sub: 'usr-1', username: 'owner89', role: 'OWNER', tokenVersion: 1 },
    secret,
    -1000
  );
  assert.equal(verifySessionToken(expired, secret), null);
});

test('constantTimeEqualText matches identical strings only', () => {
  assert.equal(constantTimeEqualText('admin', 'admin'), true);
  assert.equal(constantTimeEqualText('admin', 'admin1'), false);
});
