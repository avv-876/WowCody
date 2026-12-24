const crypto = require('crypto');
const { secrets } = require('./secrets');

const COOKIE_NAME = 'wowcody_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const VERIFY_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_VERIFY_ATTEMPTS = 5;

const SUPPORTED_LANGUAGES = [
  'Python',
  'Go',
  'Rust',
  'TypeScript',
  'Node.js',
  'Java',
  'C',
  'C++',
  'C#',
  'Kotlin',
  'Swift',
  'Ruby',
  'PHP',
  'Dart',
  'Scala',
  'Elixir'
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Simple sliding-window rate limiter per IP + bucket
const rateBuckets = new Map();

function checkRateLimit(ip, bucket, maxHits, windowMs) {
  const now = Date.now();
  const key = `${bucket}:${ip || 'local'}`;
  const hits = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (hits.length >= maxHits) {
    rateBuckets.set(key, hits);
    return { allowed: false, retryAfterSec: Math.ceil((windowMs - (now - hits[0])) / 1000) };
  }
  hits.push(now);
  rateBuckets.set(key, hits);
  return { allowed: true };
}

const VALID_AGE_BRACKETS = new Set(['adult', 'teen']);

function validateSignupInput({
  name,
  email,
  password,
  preferredLanguage,
  ageBracket,
  ageConsent,
  legalConsent
}) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawName = String(name || '').trim();
  const rawPass = String(password || '');
  const lang = SUPPORTED_LANGUAGES.includes(preferredLanguage) ? preferredLanguage : 'Python';

  if (!EMAIL_RE.test(cleanEmail) || cleanEmail.length > 120) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }

  let cleanName = rawName;
  if (cleanName) {
    if (cleanName.length < 2 || cleanName.length > 60) {
      return { ok: false, error: 'Display name must be between 2 and 60 characters (or leave blank).' };
    }
  } else {
    const prefix = cleanEmail.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 30);
    cleanName = prefix.length >= 2 ? prefix : 'Developer';
  }

  if (rawPass.length < 8 || rawPass.length > 128) {
    return { ok: false, error: 'Password must be between 8 and 128 characters.' };
  }
  if (!/[A-Z]/.test(rawPass) || !/[a-z]/.test(rawPass) || !/[0-9]/.test(rawPass)) {
    return {
      ok: false,
      error: 'Password must include at least 1 uppercase letter, 1 lowercase letter, and 1 number.'
    };
  }

  if (ageBracket === 'under13') {
    return {
      ok: false,
      error:
        'Accounts for children under 13 (or 16 in the EEA/UK) cannot be created directly. A parent or legal guardian must review the Privacy Policy and manage the account.'
    };
  }
  if (!VALID_AGE_BRACKETS.has(ageBracket)) {
    return { ok: false, error: 'Please select your age group to continue.' };
  }
  if (ageConsent !== true) {
    return {
      ok: false,
      error: 'Please confirm that you meet the minimum age requirement or have parent/guardian consent.'
    };
  }
  if (legalConsent !== true) {
    return {
      ok: false,
      error: 'Please agree to the Terms of Service, Privacy Policy, and Cookie Policy.'
    };
  }

  return {
    ok: true,
    data: {
      name: cleanName,
      email: cleanEmail,
      password: rawPass,
      preferredLanguage: lang,
      ageBracket
    }
  };
}

function validateLoginInput({ email, password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawPass = String(password || '');
  if (!EMAIL_RE.test(cleanEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (!rawPass || rawPass.length > 128) {
    return { ok: false, error: 'Password is required.' };
  }
  return { ok: true, data: { email: cleanEmail, password: rawPass } };
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, expectedHash) {
  if (!salt || !expectedHash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function sha256(value) {
  const secret = secrets.get('SESSION_SECRET') || 'wowcody-local-dev-secret';
  return crypto.createHmac('sha256', secret).update(String(value)).digest('hex');
}

function generateVerificationCode() {
  const code = String(crypto.randomInt(100000, 1000000));
  return {
    code,
    codeHash: sha256(code),
    expiresAt: Date.now() + VERIFY_TTL_MS
  };
}

function verifySubmittedCode(submittedCode, storedHash, expiresAt) {
  const clean = String(submittedCode || '').trim();
  if (!/^\d{6}$/.test(clean)) return { valid: false, reason: 'Enter a valid 6-digit verification code.' };
  if (!storedHash || !expiresAt || Date.now() > expiresAt) {
    return { valid: false, reason: 'Verification code has expired. Please request a new code.' };
  }
  const actualBuf = Buffer.from(sha256(clean), 'hex');
  const expectedBuf = Buffer.from(storedHash, 'hex');
  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    return { valid: false, reason: 'Incorrect verification code.' };
  }
  return { valid: true };
}

function createSessionToken() {
  const rawToken = crypto.randomBytes(32).toString('hex');
  return {
    rawToken,
    tokenHash: sha256(rawToken),
    expiresAt: Date.now() + SESSION_TTL_MS
  };
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch (_) {
      out[k] = v;
    }
  }
  return out;
}

function buildSessionCookie(rawToken, maxAgeSec = Math.floor(SESSION_TTL_MS / 1000)) {
  return `${COOKIE_NAME}=${encodeURIComponent(rawToken)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}`;
}

function buildClearSessionCookie() {
  return `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}

function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    preferredLanguage: user.preferredLanguage || 'Python',
    verified: Boolean(user.verified),
    authProvider: user.authProvider || 'email',
    consents: user.consents || null,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt || null,
    totalTokensUsed: user.totalTokensUsed || 0,
    totalQueries: user.totalQueries || 0,
    cacheHits: user.cacheHits || 0,
    dailyTokensUsed:
      user.dailyUsage && user.dailyUsage.date === new Date().toISOString().slice(0, 10)
        ? user.dailyUsage.tokens || 0
        : 0
  };
}

module.exports = {
  COOKIE_NAME,
  MAX_VERIFY_ATTEMPTS,
  SUPPORTED_LANGUAGES,
  checkRateLimit,
  validateSignupInput,
  validateLoginInput,
  hashPassword,
  verifyPassword,
  sha256,
  generateVerificationCode,
  verifySubmittedCode,
  createSessionToken,
  parseCookies,
  buildSessionCookie,
  buildClearSessionCookie,
  sanitizeUser
};
