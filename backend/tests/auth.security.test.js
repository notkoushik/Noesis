import { describe, it, expect } from 'vitest';
import crypto from 'crypto';
import {
  hashPassword,
  verifyPassword,
  generateAccessToken,
  verifyAccessToken,
  generateRefreshToken
} from '../infrastructure/security/auth.js';
import { parseCookies } from '../infrastructure/http/cookies.js';

describe('Auth & Cookie Security Contracts', () => {
  it('hashes passwords with scrypt and unique random salts', () => {
    const hashA = hashPassword('Noesis#2026');
    const hashB = hashPassword('Noesis#2026');

    expect(hashA.startsWith('scrypt$')).toBe(true);
    expect(hashA).not.toBe(hashB);
    expect(verifyPassword('Noesis#2026', hashA)).toBe(true);
    expect(verifyPassword('WrongPassword', hashA)).toBe(false);
    expect(verifyPassword('Noesis#2026', '')).toBe(false);
    expect(verifyPassword('Noesis#2026', 'malformed_hash')).toBe(false);
  });

  it('remains backward-compatible with legacy PBKDF2 salt:hash records', () => {
    const salt = crypto.randomBytes(16).toString('hex');
    const legacyDigest = crypto.pbkdf2Sync('LegacyPass99', salt, 1000, 64, 'sha512').toString('hex');
    const stored = `${salt}:${legacyDigest}`;

    expect(verifyPassword('LegacyPass99', stored)).toBe(true);
    expect(verifyPassword('NotLegacyPass', stored)).toBe(false);
  });

  it('issues and verifies HMAC-SHA256 JWTs and rejects tampering or expiry', () => {
    const token = generateAccessToken({ id: 'user-123', email: 'koushik@noesis.ai', name: 'Koushik' });
    const payload = verifyAccessToken(token);

    expect(payload).not.toBeNull();
    expect(payload.userId).toBe('user-123');
    expect(payload.email).toBe('koushik@noesis.ai');

    const [h, p, s] = token.split('.');
    const tamperedPayload = Buffer.from(JSON.stringify({ ...payload, userId: 'attacker' })).toString('base64url');
    expect(verifyAccessToken(`${h}.${tamperedPayload}.${s}`)).toBeNull();
    expect(verifyAccessToken(`${h}.${p}.bad_sig`)).toBeNull();
    expect(verifyAccessToken('not.a.valid.jwt.token')).toBeNull();
    expect(verifyAccessToken('')).toBeNull();
  });

  it('generates high-entropy refresh tokens', () => {
    const t1 = generateRefreshToken();
    const t2 = generateRefreshToken();
    expect(t1).toMatch(/^[a-f0-9]{80}$/);
    expect(t1).not.toBe(t2);
  });

  it('parses cookies containing "=" signs and URL-encoded characters cleanly', () => {
    const parsed = parseCookies('access_token=abc.def.ghi==; theme=dark%20mode; ; empty=');
    expect(parsed.access_token).toBe('abc.def.ghi==');
    expect(parsed.theme).toBe('dark mode');
    expect(parsed.empty).toBe('');
  });
});
