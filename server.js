const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');

const { loadEnv } = require('./src/env');
loadEnv();

const db = require('./src/db');
const auth = require('./src/auth');
const mailer = require('./src/mailer');
const {
  resolveProviderConfig,
  selectComparisonLanguages,
  detectCodeLanguage,
  analyzeProgrammingQuestion
} = require('./src/llm');

db.ensureLoaded();

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_BODY_BYTES = 64 * 1024;
const MAX_VISION_BODY_BYTES = 8 * 1024 * 1024;
const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

function sanitizeImages(rawImages) {
  if (!Array.isArray(rawImages)) return [];
  const out = [];
  for (const item of rawImages.slice(0, 3)) {
    if (!item || typeof item !== 'object') continue;
    let mimeType = String(item.mimeType || '').toLowerCase().trim();
    if (mimeType === 'image/jpg') mimeType = 'image/jpeg';
    let data = String(item.data || '').trim();
    const dataUrlMatch = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/.exec(data);
    if (dataUrlMatch) {
      mimeType = dataUrlMatch[1].toLowerCase();
      if (mimeType === 'image/jpg') mimeType = 'image/jpeg';
      data = dataUrlMatch[2];
    }
    if (!ALLOWED_IMAGE_MIMES.has(mimeType)) continue;
    data = data.replace(/\s+/g, '');
    if (!data || data.length > 4 * 1024 * 1024) continue;
    if (!/^[A-Za-z0-9+/=]+$/.test(data)) continue;
    out.push({ mimeType, data });
  }
  return out;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket && req.socket.remoteAddress ? req.socket.remoteAddress : 'local';
}

function getFirebaseConfig() {
  const apiKey = String(process.env.FIREBASE_API_KEY || '').trim();
  const projectId = String(process.env.FIREBASE_PROJECT_ID || '').trim();
  const authDomain =
    String(process.env.FIREBASE_AUTH_DOMAIN || '').trim() ||
    (projectId ? `${projectId}.firebaseapp.com` : '');
  return {
    enabled: Boolean(apiKey && projectId),
    apiKey,
    authDomain,
    projectId
  };
}

function verifyFirebaseIdToken(idToken) {
  return new Promise((resolve, reject) => {
    const fb = getFirebaseConfig();
    if (!fb.enabled) {
      return reject(new Error('Firebase Auth is not configured on the server.'));
    }
    const payload = JSON.stringify({ idToken: String(idToken || '').trim() });
    const req = https.request(
      {
        hostname: 'identitytoolkit.googleapis.com',
        port: 443,
        path: `/v1/accounts:lookup?key=${encodeURIComponent(fb.apiKey)}`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload)
        }
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = JSON.parse(raw);
          } catch (_) {}
          if (res.statusCode >= 200 && res.statusCode < 300 && json && Array.isArray(json.users) && json.users[0]) {
            resolve(json.users[0]);
          } else {
            const msg =
              (json && json.error && json.error.message) || `Firebase verification failed (${res.statusCode})`;
            reject(new Error(msg));
          }
        });
      }
    );
    req.setTimeout(10000, () => req.destroy(new Error('Firebase verification timed out')));
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    ...extraHeaders
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        req.destroy();
        reject(Object.assign(new Error('Request payload too large'), { statusCode: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (_) {
        reject(Object.assign(new Error('Invalid JSON body'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function getAuthenticatedSession(req) {
  const cookies = auth.parseCookies(req.headers.cookie);
  const rawToken = cookies[auth.COOKIE_NAME];
  if (!rawToken) return null;
  const tokenHash = auth.sha256(rawToken);
  const session = db.findSessionByTokenHash(tokenHash);
  if (!session) return null;
  const user = db.findUserById(session.userId);
  if (!user || !user.verified) return null;
  return { session, user, tokenHash };
}

function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const fullPath = path.resolve(PUBLIC_DIR, rel);

  if (rel.split(/[\\/]/).some((segment) => segment.startsWith('.'))) {
    sendJson(res, 404, { ok: false, error: 'Not found' });
    return;
  }

  if (fullPath !== PUBLIC_DIR && !fullPath.startsWith(PUBLIC_DIR + path.sep)) {
    sendJson(res, 403, { ok: false, error: 'Forbidden' });
    return;
  }

  fs.stat(fullPath, (err, stat) => {
    if (err || !stat.isFile()) {
      // SPA fallback to index.html for unknown non-api routes
      const indexFile = path.join(PUBLIC_DIR, 'index.html');
      fs.readFile(indexFile, (idxErr, content) => {
        if (idxErr) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not found');
          return;
        }
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
          'X-Frame-Options': 'DENY'
        });
        res.end(content);
      });
      return;
    }

    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    fs.readFile(fullPath, (readErr, data) => {
      if (readErr) {
        sendJson(res, 500, { ok: false, error: 'Failed to read asset' });
        return;
      }
      res.writeHead(200, {
        'Content-Type': contentType,
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'strict-origin-when-cross-origin'
      });
      res.end(data);
    });
  });
}

async function handleApi(req, res, parsedUrl) {
  const { pathname, searchParams } = parsedUrl;
  const method = req.method.toUpperCase();
  const ip = getClientIp(req);

  // Health & config status
  if (method === 'GET' && pathname === '/api/health') {
    const cfg = resolveProviderConfig();
    const smtpCfg = mailer.getSmtpConfig();
    const fbCfg = getFirebaseConfig();
    return sendJson(res, 200, {
      ok: true,
      provider: cfg.provider,
      model: cfg.model,
      hasApiKey: cfg.provider !== 'offline',
      smtpConfigured: smtpCfg.configured,
      firebase: fbCfg.enabled
        ? { enabled: true, apiKey: fbCfg.apiKey, authDomain: fbCfg.authDomain, projectId: fbCfg.projectId }
        : { enabled: false },
      supportedLanguages: auth.SUPPORTED_LANGUAGES,
      dailyTokenLimit: Number(process.env.DAILY_USER_TOKEN_LIMIT) || 50000,
      maxQuestionChars: Number(process.env.MAX_QUESTION_CHARS) || 1200
    });
  }

  // --- Auth Routes ---

  async function dispatchVerificationCode(email, name, code) {
    const smtpCfg = mailer.getSmtpConfig();
    if (!smtpCfg.configured) {
      throw Object.assign(
        new Error(
          'Real email delivery is not configured yet. Sign in with Google, or add FIREBASE_API_KEY + FIREBASE_PROJECT_ID (or SMTP_USER + SMTP_PASS) in .env.'
        ),
        { statusCode: 503, emailSetupRequired: true }
      );
    }
    await mailer.sendVerificationEmail(email, name, code);
    console.log(`[WowCody Verify] Verification email sent to ${email}`);
    return { deliveredViaEmail: true };
  }

  if (method === 'POST' && pathname === '/api/auth/signup') {
    const rl = auth.checkRateLimit(ip, 'signup', 10, 15 * 60 * 1000);
    if (!rl.allowed) {
      return sendJson(res, 429, {
        ok: false,
        error: `Too many signup attempts. Try again in ${rl.retryAfterSec}s.`
      });
    }

    const body = await readJsonBody(req);
    const validated = auth.validateSignupInput(body);
    if (!validated.ok) {
      return sendJson(res, 400, { ok: false, error: validated.error });
    }

    const { name, email, password, preferredLanguage } = validated.data;
    const realEmailCheck = await mailer.verifyRealEmailAddress(email);
    if (!realEmailCheck.ok) {
      return sendJson(res, 400, { ok: false, error: realEmailCheck.error });
    }

    const existing = db.findUserByEmail(email);
    if (existing) {
      if (!existing.verified) {
        const ver = auth.generateVerificationCode();
        const { salt, hash } = auth.hashPassword(password);
        await db.updateUser(existing.id, {
          name,
          preferredLanguage,
          salt,
          passwordHash: hash,
          verificationCodeHash: ver.codeHash,
          verificationExpiresAt: ver.expiresAt,
          verificationAttempts: 0
        });
        let dispatch;
        try {
          dispatch = await dispatchVerificationCode(email, name, ver.code);
        } catch (mailErr) {
          return sendJson(res, mailErr.statusCode || 502, {
            ok: false,
            emailSetupRequired: Boolean(mailErr.emailSetupRequired),
            error: mailErr.emailSetupRequired
              ? mailErr.message
              : `Could not send verification email to ${email}: ${mailErr.message}`
          });
        }
        return sendJson(res, 200, {
          ok: true,
          needsVerification: true,
          email,
          deliveredViaEmail: dispatch.deliveredViaEmail,
          message: `Verification code sent to ${email}. Check your Gmail inbox.`
        });
      }
      return sendJson(res, 409, {
        ok: false,
        error: 'An account with this email already exists. Please sign in.'
      });
    }

    const { salt, hash } = auth.hashPassword(password);
    const ver = auth.generateVerificationCode();
    const user = {
      id: crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex'),
      name,
      email,
      salt,
      passwordHash: hash,
      preferredLanguage,
      verified: false,
      verificationCodeHash: ver.codeHash,
      verificationExpiresAt: ver.expiresAt,
      verificationAttempts: 0,
      createdAt: new Date().toISOString(),
      lastLoginAt: null,
      totalTokensUsed: 0,
      totalQueries: 0,
      cacheHits: 0,
      dailyUsage: { date: new Date().toISOString().slice(0, 10), tokens: 0 }
    };

    let dispatch;
    try {
      dispatch = await dispatchVerificationCode(email, name, ver.code);
    } catch (mailErr) {
      return sendJson(res, mailErr.statusCode || 502, {
        ok: false,
        emailSetupRequired: Boolean(mailErr.emailSetupRequired),
        error: mailErr.emailSetupRequired
          ? mailErr.message
          : `Could not send verification email to ${email}: ${mailErr.message}`
      });
    }

    await db.createUser(user);

    return sendJson(res, 201, {
      ok: true,
      needsVerification: true,
      email,
      deliveredViaEmail: dispatch.deliveredViaEmail,
      message: `Account created! Check ${email} for your 6-digit verification code.`
    });
  }

  if (method === 'POST' && pathname === '/api/auth/verify') {
    const rl = auth.checkRateLimit(ip, 'verify', 15, 15 * 60 * 1000);
    if (!rl.allowed) {
      return sendJson(res, 429, {
        ok: false,
        error: `Too many verification attempts. Try again in ${rl.retryAfterSec}s.`
      });
    }

    const body = await readJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const code = String(body.code || '').trim();
    const user = db.findUserByEmail(email);

    if (!user) {
      return sendJson(res, 404, { ok: false, error: 'Account not found.' });
    }
    if (user.verified) {
      return sendJson(res, 400, { ok: false, error: 'Account is already verified. Please sign in.' });
    }
    if ((user.verificationAttempts || 0) >= auth.MAX_VERIFY_ATTEMPTS) {
      return sendJson(res, 429, {
        ok: false,
        error: 'Maximum verification attempts exceeded. Please request a new code.'
      });
    }

    const check = auth.verifySubmittedCode(
      code,
      user.verificationCodeHash,
      user.verificationExpiresAt
    );

    if (!check.valid) {
      await db.updateUser(user.id, {
        verificationAttempts: (user.verificationAttempts || 0) + 1
      });
      return sendJson(res, 400, { ok: false, error: check.reason });
    }

    const verifiedUser = await db.updateUser(user.id, {
      verified: true,
      verificationCodeHash: null,
      verificationExpiresAt: null,
      verificationAttempts: 0,
      lastLoginAt: new Date().toISOString()
    });

    const sess = auth.createSessionToken();
    await db.createSession({
      tokenHash: sess.tokenHash,
      userId: verifiedUser.id,
      createdAt: Date.now(),
      expiresAt: sess.expiresAt,
      userAgent: String(req.headers['user-agent'] || '').slice(0, 120)
    });

    return sendJson(
      res,
      200,
      { ok: true, user: auth.sanitizeUser(verifiedUser) },
      { 'Set-Cookie': auth.buildSessionCookie(sess.rawToken) }
    );
  }

  if (method === 'POST' && pathname === '/api/auth/resend') {
    const rl = auth.checkRateLimit(ip, 'resend', 6, 10 * 60 * 1000);
    if (!rl.allowed) {
      return sendJson(res, 429, {
        ok: false,
        error: `Please wait ${rl.retryAfterSec}s before requesting another code.`
      });
    }
    const body = await readJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const user = db.findUserByEmail(email);
    if (!user) {
      return sendJson(res, 404, { ok: false, error: 'Account not found.' });
    }
    if (user.verified) {
      return sendJson(res, 400, { ok: false, error: 'Account is already verified.' });
    }
    const ver = auth.generateVerificationCode();
    await db.updateUser(user.id, {
      verificationCodeHash: ver.codeHash,
      verificationExpiresAt: ver.expiresAt,
      verificationAttempts: 0
    });
    let dispatch;
    try {
      dispatch = await dispatchVerificationCode(user.email, user.name, ver.code);
    } catch (mailErr) {
      return sendJson(res, mailErr.statusCode || 502, {
        ok: false,
        emailSetupRequired: Boolean(mailErr.emailSetupRequired),
        error: mailErr.emailSetupRequired
          ? mailErr.message
          : `Could not send verification email: ${mailErr.message}`
      });
    }
    return sendJson(res, 200, {
      ok: true,
      deliveredViaEmail: dispatch.deliveredViaEmail,
      message: `A new 6-digit code was sent to ${user.email}.`
    });
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const rl = auth.checkRateLimit(ip, 'login', 15, 15 * 60 * 1000);
    if (!rl.allowed) {
      return sendJson(res, 429, {
        ok: false,
        error: `Too many login attempts. Try again in ${rl.retryAfterSec}s.`
      });
    }

    const body = await readJsonBody(req);
    const validated = auth.validateLoginInput(body);
    if (!validated.ok) {
      return sendJson(res, 400, { ok: false, error: validated.error });
    }

    const { email, password } = validated.data;
    const user = db.findUserByEmail(email);
    if (!user || !auth.verifyPassword(password, user.salt, user.passwordHash)) {
      return sendJson(res, 401, { ok: false, error: 'Invalid email or password.' });
    }

    if (!user.verified) {
      const ver = auth.generateVerificationCode();
      await db.updateUser(user.id, {
        verificationCodeHash: ver.codeHash,
        verificationExpiresAt: ver.expiresAt,
        verificationAttempts: 0
      });
      let dispatch;
      try {
        dispatch = await dispatchVerificationCode(user.email, user.name, ver.code);
      } catch (mailErr) {
        return sendJson(res, mailErr.statusCode || 502, {
          ok: false,
          emailSetupRequired: Boolean(mailErr.emailSetupRequired),
          error: mailErr.emailSetupRequired
            ? mailErr.message
            : `Could not send verification email: ${mailErr.message}`
        });
      }
      return sendJson(res, 403, {
        ok: false,
        code: 'NEEDS_VERIFICATION',
        email: user.email,
        deliveredViaEmail: dispatch.deliveredViaEmail,
        error: `Verification required. Check ${user.email} for your 6-digit code.`
      });
    }

    const updatedUser = await db.updateUser(user.id, {
      lastLoginAt: new Date().toISOString()
    });
    const sess = auth.createSessionToken();
    await db.createSession({
      tokenHash: sess.tokenHash,
      userId: user.id,
      createdAt: Date.now(),
      expiresAt: sess.expiresAt,
      userAgent: String(req.headers['user-agent'] || '').slice(0, 120)
    });

    return sendJson(
      res,
      200,
      { ok: true, user: auth.sanitizeUser(updatedUser) },
      { 'Set-Cookie': auth.buildSessionCookie(sess.rawToken) }
    );
  }

  if (method === 'POST' && pathname === '/api/auth/firebase') {
    const rl = auth.checkRateLimit(ip, 'firebase_auth', 20, 15 * 60 * 1000);
    if (!rl.allowed) {
      return sendJson(res, 429, {
        ok: false,
        error: `Too many authentication attempts. Try again in ${rl.retryAfterSec}s.`
      });
    }

    const body = await readJsonBody(req);
    const idToken = String(body.idToken || '').trim();
    if (!idToken) {
      return sendJson(res, 400, { ok: false, error: 'Missing Firebase ID token.' });
    }

    let fbUser;
    try {
      fbUser = await verifyFirebaseIdToken(idToken);
    } catch (err) {
      return sendJson(res, 401, { ok: false, error: err.message });
    }

    const email = String(fbUser.email || '').trim().toLowerCase();
    if (!email) {
      return sendJson(res, 400, { ok: false, error: 'Google account has no email address.' });
    }
    if (!fbUser.emailVerified) {
      return sendJson(res, 403, {
        ok: false,
        code: 'FIREBASE_EMAIL_UNVERIFIED',
        email,
        error: `Please verify ${email} via the confirmation link in your Gmail inbox, then click Continue.`
      });
    }

    const emailCheck = await mailer.verifyRealEmailAddress(email);
    if (!emailCheck.ok) {
      return sendJson(res, 400, { ok: false, error: emailCheck.error });
    }

    const displayName =
      String(fbUser.displayName || body.name || email.split('@')[0] || 'Developer').trim().slice(0, 60);
    const prefLang = auth.SUPPORTED_LANGUAGES.includes(body.preferredLanguage)
      ? body.preferredLanguage
      : 'Python';

    let user = db.findUserByEmail(email);
    if (!user) {
      const dummyPass = auth.hashPassword(crypto.randomBytes(24).toString('hex'));
      user = await db.createUser({
        id: crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex'),
        name: displayName,
        email,
        salt: dummyPass.salt,
        passwordHash: dummyPass.hash,
        preferredLanguage: prefLang,
        verified: true,
        authProvider: 'firebase',
        firebaseUid: fbUser.localId || null,
        createdAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
        totalTokensUsed: 0,
        totalQueries: 0,
        cacheHits: 0,
        dailyUsage: { date: new Date().toISOString().slice(0, 10), tokens: 0 }
      });
    } else {
      user = await db.updateUser(user.id, {
        verified: true,
        name: user.name || displayName,
        authProvider: 'firebase',
        firebaseUid: fbUser.localId || user.firebaseUid || null,
        lastLoginAt: new Date().toISOString()
      });
    }

    const sess = auth.createSessionToken();
    await db.createSession({
      tokenHash: sess.tokenHash,
      userId: user.id,
      createdAt: Date.now(),
      expiresAt: sess.expiresAt,
      userAgent: String(req.headers['user-agent'] || '').slice(0, 120)
    });

    return sendJson(
      res,
      200,
      { ok: true, user: auth.sanitizeUser(user) },
      { 'Set-Cookie': auth.buildSessionCookie(sess.rawToken) }
    );
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    const cookies = auth.parseCookies(req.headers.cookie);
    const rawToken = cookies[auth.COOKIE_NAME];
    if (rawToken) {
      await db.deleteSessionByTokenHash(auth.sha256(rawToken));
    }
    return sendJson(
      res,
      200,
      { ok: true },
      { 'Set-Cookie': auth.buildClearSessionCookie() }
    );
  }

  if (method === 'GET' && pathname === '/api/auth/me') {
    const authCtx = getAuthenticatedSession(req);
    if (!authCtx) {
      return sendJson(res, 401, { ok: false, error: 'Not authenticated' });
    }
    return sendJson(res, 200, { ok: true, user: auth.sanitizeUser(authCtx.user) });
  }

  if (method === 'PATCH' && pathname === '/api/auth/preferences') {
    const authCtx = getAuthenticatedSession(req);
    if (!authCtx) {
      return sendJson(res, 401, { ok: false, error: 'Authentication required' });
    }
    const body = await readJsonBody(req);
    const lang = auth.SUPPORTED_LANGUAGES.includes(body.preferredLanguage)
      ? body.preferredLanguage
      : authCtx.user.preferredLanguage;
    const updated = await db.updateUser(authCtx.user.id, { preferredLanguage: lang });
    return sendJson(res, 200, { ok: true, user: auth.sanitizeUser(updated) });
  }

  // --- Public Home Preview (0 API tokens, local knowledge engine) ---

  if (method === 'POST' && pathname === '/api/preview') {
    const rl = auth.checkRateLimit(ip, 'preview', 30, 5 * 60 * 1000);
    if (!rl.allowed) {
      return sendJson(res, 429, {
        ok: false,
        error: `Preview rate limit reached. Try again in ${rl.retryAfterSec}s.`
      });
    }
    const body = await readJsonBody(req);
    const codeSnippet = String(body.codeSnippet || '').trim().slice(0, 2000);
    let question = String(body.question || '').trim().slice(0, 1200);
    if (question.length < 5 && codeSnippet.length < 8) {
      return sendJson(res, 400, {
        ok: false,
        error: 'Paste a code snippet or enter a programming question.'
      });
    }
    if (question.length < 5) {
      question = 'Show how to write this logic in a much more succinct, idiomatic language.';
    }
    const primaryLanguage =
      body.primaryLanguage === 'auto' || !auth.SUPPORTED_LANGUAGES.includes(body.primaryLanguage)
        ? detectCodeLanguage(codeSnippet || question, 'C')
        : body.primaryLanguage;
    const targetLanguages = Array.isArray(body.targetLanguages) ? body.targetLanguages : [];
    const output = await analyzeProgrammingQuestion({
      question,
      codeSnippet,
      primaryLanguage,
      targetLanguages,
      forceOffline: true
    });
    return sendJson(res, 200, { ok: true, preview: output });
  }

  // --- WowCody Analysis & Persistent History Routes ---

  if (method === 'POST' && pathname === '/api/analyze') {
    const authCtx = getAuthenticatedSession(req);
    if (!authCtx) {
      return sendJson(res, 401, { ok: false, error: 'Please sign in to analyze code.' });
    }

    const rl = auth.checkRateLimit(ip, `analyze:${authCtx.user.id}`, 20, 5 * 60 * 1000);
    if (!rl.allowed) {
      return sendJson(res, 429, {
        ok: false,
        error: `Rate limit reached. Try again in ${rl.retryAfterSec}s.`
      });
    }

    const body = await readJsonBody(req, MAX_VISION_BODY_BYTES);
    const maxChars = Math.max(2000, Number(process.env.MAX_QUESTION_CHARS) || 1200);
    let question = String(body.question || '').trim();
    const codeSnippet = String(body.codeSnippet || '').trim().slice(0, 2000);
    const images = sanitizeImages(body.images);
    const primaryLanguage =
      body.primaryLanguage === 'auto'
        ? detectCodeLanguage(codeSnippet || question, authCtx.user.preferredLanguage || 'Python')
        : auth.SUPPORTED_LANGUAGES.includes(body.primaryLanguage)
        ? body.primaryLanguage
        : detectCodeLanguage(codeSnippet || question, authCtx.user.preferredLanguage || 'Python');
    const targetLanguages = body.targetLanguages === 'ALL' ? 'ALL' : Array.isArray(body.targetLanguages) ? body.targetLanguages : [];

    if (question.length < 5 && images.length > 0) {
      question =
        'Read the code shown in the attached screenshot(s), identify its source language and logic, and recommend which language writes the exact same logic in a much more succinct, idiomatic, and efficient manner.';
    } else if (question.length < 5 && codeSnippet.length >= 10) {
      question = `Analyze this ${primaryLanguage} code and recommend which language writes the exact same logic in a much more succinct, idiomatic, and efficient manner.`;
    }
    if (question.length < 5 && images.length === 0) {
      return sendJson(res, 400, {
        ok: false,
        error: 'Enter a question, paste code, or attach a screenshot of your code.'
      });
    }
    if (question.length > maxChars) {
      return sendJson(res, 400, {
        ok: false,
        error: `Input exceeds ${maxChars} characters to preserve LLM tokens.`
      });
    }

    const langs = selectComparisonLanguages(primaryLanguage, targetLanguages);
    const cacheKey = db.makeCacheKey(question, codeSnippet, langs[0], langs.slice(1), images);
    const providerCfg = resolveProviderConfig();
    const forceRefresh = Boolean(body.forceRefresh);
    const forceOffline = Boolean(body.forceOffline);

    // Check persistent prompt cache first (0 tokens!)
    const cached =
      !forceRefresh && !forceOffline && providerCfg.provider !== 'offline'
        ? db.getCachedAnalysis(cacheKey)
        : null;
    if (cached) {
      const entry = {
        id: crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(12).toString('hex'),
        userId: authCtx.user.id,
        question,
        codeSnippet,
        imageCount: images.length,
        primaryLanguage: langs[0],
        comparedLanguages: langs,
        result: cached.result,
        provider: cached.provider,
        model: cached.model,
        tokens: { prompt: 0, completion: 0, total: 0, savedByCache: cached.originalTokens || 0 },
        cached: true,
        isFavorite: false,
        createdAt: new Date().toISOString()
      };
      await db.addAnalysis(entry);
      await db.recordUserTokenUsage(authCtx.user.id, 0, true);
      const updatedUser = db.findUserById(authCtx.user.id);
      return sendJson(res, 200, { ok: true, analysis: entry, user: auth.sanitizeUser(updatedUser) });
    }

    // Enforce daily token guardrail before hitting external LLM
    const dailyLimit = Number(process.env.DAILY_USER_TOKEN_LIMIT) || 50000;
    const usedToday = db.getUserDailyTokens(authCtx.user);
    if (providerCfg.provider !== 'offline' && usedToday >= dailyLimit) {
      return sendJson(res, 429, {
        ok: false,
        error: `Daily token limit (${dailyLimit.toLocaleString()} tokens) reached for your account.`
      });
    }

    try {
      const output = await analyzeProgrammingQuestion({
        question,
        codeSnippet,
        primaryLanguage: langs[0],
        targetLanguages: langs.slice(1),
        images,
        forceOffline
      });

      if (output.provider !== 'offline') {
        await db.setCachedAnalysis(cacheKey, {
          result: output.result,
          provider: output.provider,
          model: output.model,
          originalTokens: output.tokens.total
        });
      }

      const entry = {
        id: crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(12).toString('hex'),
        userId: authCtx.user.id,
        question,
        codeSnippet,
        imageCount: images.length,
        primaryLanguage: langs[0],
        comparedLanguages: output.langs,
        result: output.result,
        provider: output.provider,
        model: output.model,
        tokens: output.tokens,
        cached: false,
        isFavorite: false,
        createdAt: new Date().toISOString()
      };

      await db.addAnalysis(entry);
      await db.recordUserTokenUsage(authCtx.user.id, output.tokens.total || 0, false);
      const updatedUser = db.findUserById(authCtx.user.id);

      return sendJson(res, 200, {
        ok: true,
        analysis: entry,
        ...(output.fallbackNotice ? { fallbackNotice: output.fallbackNotice } : {}),
        user: auth.sanitizeUser(updatedUser)
      });
    } catch (err) {
      console.error('[WowCody LLM Error]', err.message);
      const isNet = Boolean(
        err.isNetworkError || /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT|ENETUNREACH/i.test(err.message)
      );
      return sendJson(res, 502, {
        ok: false,
        networkError: isNet,
        error: isNet
          ? `Cannot reach LLM host (${err.message}). Check internet/DNS/VPN on the machine running node server.js.`
          : `LLM request failed: ${err.message}`
      });
    }
  }

  if (method === 'GET' && pathname === '/api/history') {
    const authCtx = getAuthenticatedSession(req);
    if (!authCtx) {
      return sendJson(res, 401, { ok: false, error: 'Authentication required' });
    }
    let items = db.listAnalysesByUser(authCtx.user.id, 60);
    const q = (searchParams.get('q') || '').trim().toLowerCase();
    const favOnly = searchParams.get('favorites') === '1';
    if (favOnly) {
      items = items.filter((item) => item.isFavorite);
    }
    if (q) {
      items = items.filter(
        (item) =>
          item.question.toLowerCase().includes(q) ||
          (item.result && item.result.title && item.result.title.toLowerCase().includes(q)) ||
          (item.comparedLanguages || []).some((l) => l.toLowerCase().includes(q))
      );
    }
    return sendJson(res, 200, { ok: true, items });
  }

  const favMatch = pathname.match(/^\/api\/history\/([^/]+)\/favorite$/);
  if (method === 'POST' && favMatch) {
    const authCtx = getAuthenticatedSession(req);
    if (!authCtx) return sendJson(res, 401, { ok: false, error: 'Authentication required' });
    const updated = await db.toggleAnalysisFavorite(favMatch[1], authCtx.user.id);
    if (!updated) return sendJson(res, 404, { ok: false, error: 'Analysis not found' });
    return sendJson(res, 200, { ok: true, item: updated });
  }

  const itemMatch = pathname.match(/^\/api\/history\/([^/]+)$/);
  if (method === 'DELETE' && itemMatch) {
    const authCtx = getAuthenticatedSession(req);
    if (!authCtx) return sendJson(res, 401, { ok: false, error: 'Authentication required' });
    const deleted = await db.deleteAnalysis(itemMatch[1], authCtx.user.id);
    if (!deleted) return sendJson(res, 404, { ok: false, error: 'Analysis not found' });
    return sendJson(res, 200, { ok: true });
  }

  return sendJson(res, 404, { ok: false, error: 'API route not found' });
}

const server = http.createServer(async (req, res) => {
  try {
    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (parsedUrl.pathname.startsWith('/api/')) {
      await handleApi(req, res, parsedUrl);
    } else {
      serveStatic(req, res, parsedUrl.pathname);
    }
  } catch (err) {
    const status = err.statusCode || 500;
    sendJson(res, status, { ok: false, error: err.message || 'Internal server error' });
  }
});

server.listen(PORT, () => {
  const cfg = resolveProviderConfig();
  console.log(`\n  WowCody running at http://localhost:${PORT}`);
  console.log(`  LLM Mode: ${cfg.provider} (${cfg.model})`);
  console.log(`  Database: ${path.join(process.cwd(), 'data', 'store.json')}\n`);
});
