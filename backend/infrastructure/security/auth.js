import crypto from 'crypto';

const JWT_SECRET = (() => {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16) {
    return process.env.JWT_SECRET.trim();
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('FATAL: JWT_SECRET environment variable (min 16 chars) is required in production.');
  }
  console.warn('⚠️ JWT_SECRET not set — using ephemeral dev secret (set JWT_SECRET in backend/.env).');
  return crypto.randomBytes(32).toString('hex');
})();

const PBKDF2_LEGACY_ITERATIONS = 1000;
const SCRYPT_KEYLEN = 64;

function constantTimeEqualHexOrUtf8(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// Hash password using Node native scrypt (OWASP-recommended memory-hard KDF)
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

// Verify password (supports modern scrypt$salt$hash and legacy PBKDF2 salt:hash)
export function verifyPassword(password, storedPasswordHash) {
  if (!storedPasswordHash) return false;

  if (storedPasswordHash.startsWith('scrypt$')) {
    const parts = storedPasswordHash.split('$');
    if (parts.length !== 3) return false;
    const [, salt, hash] = parts;
    const computedHash = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
    return constantTimeEqualHexOrUtf8(computedHash, hash);
  }

  const parts = storedPasswordHash.split(':');
  if (parts.length !== 2) return false;

  const [salt, hash] = parts;
  const computedHash = crypto.pbkdf2Sync(password, salt, PBKDF2_LEGACY_ITERATIONS, 64, 'sha512').toString('hex');
  return constantTimeEqualHexOrUtf8(computedHash, hash);
}

// Helper to base64url encode/decode (standard for JWT)
function base64url(str, encoding = 'utf8') {
  return Buffer.from(str, encoding).toString('base64url');
}

function base64urlDecode(str) {
  return Buffer.from(str, 'base64url').toString('utf8');
}

// Generate secure access token (JWT format) signed with HMAC-SHA256
export function generateAccessToken(user) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload = {
    userId: user.id,
    email: user.email,
    name: user.name || '',
    exp: Math.floor(Date.now() / 1000) + 15 * 60 // 15 minutes
  };

  const headerB64 = base64url(JSON.stringify(header));
  const payloadB64 = base64url(JSON.stringify(payload));
  const signature = crypto.createHmac('sha256', JWT_SECRET)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');

  return `${headerB64}.${payloadB64}.${signature}`;
}

// Verify secure access token
export function verifyAccessToken(token) {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, signature] = parts;
  const computedSignature = crypto.createHmac('sha256', JWT_SECRET)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');

  if (!constantTimeEqualHexOrUtf8(computedSignature, signature)) {
    return null; // Invalid signature
  }

  try {
    const payload = JSON.parse(base64urlDecode(payloadB64));
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && now > payload.exp) {
      return null; // Expired token
    }
    return payload;
  } catch (err) {
    return null; // Parsing error
  }
}

// Generate cryptographically secure random Refresh Token
export function generateRefreshToken() {
  return crypto.randomBytes(40).toString('hex');
}
