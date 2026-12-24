const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const TMP_PATH = path.join(DATA_DIR, 'store.json.tmp');

const DEFAULT_STATE = {
  users: [],
  sessions: [],
  analyses: [],
  cache: {},
  meta: {
    version: 1,
    createdAt: new Date().toISOString()
  }
};

let state = null;
let writeQueue = Promise.resolve();

function ensureLoaded() {
  if (state) return state;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    state = JSON.parse(JSON.stringify(DEFAULT_STATE));
    fs.writeFileSync(STORE_PATH, JSON.stringify(state, null, 2), 'utf8');
    return state;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    state = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      analyses: Array.isArray(parsed.analyses) ? parsed.analyses : [],
      cache: parsed.cache && typeof parsed.cache === 'object' ? parsed.cache : {},
      meta: parsed.meta || DEFAULT_STATE.meta
    };
  } catch (err) {
    // Backup corrupted file and start fresh rather than crashing
    const backup = path.join(DATA_DIR, `store.corrupt.${Date.now()}.json`);
    try {
      fs.copyFileSync(STORE_PATH, backup);
    } catch (_) {}
    state = JSON.parse(JSON.stringify(DEFAULT_STATE));
    fs.writeFileSync(STORE_PATH, JSON.stringify(state, null, 2), 'utf8');
  }
  return state;
}

/**
 * Persists state atomically through a serialized promise queue.
 */
function persist() {
  ensureLoaded();
  const snapshot = JSON.stringify(state, null, 2);
  writeQueue = writeQueue.then(async () => {
    if (!fs.existsSync(DATA_DIR)) {
      await fs.promises.mkdir(DATA_DIR, { recursive: true });
    }
    await fs.promises.writeFile(TMP_PATH, snapshot, 'utf8');
    await fs.promises.rename(TMP_PATH, STORE_PATH);
  }).catch((err) => {
    console.error('[DB Persist Error]', err);
  });
  return writeQueue;
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

// --- Users ---

function findUserByEmail(email) {
  const db = ensureLoaded();
  const norm = String(email || '').trim().toLowerCase();
  return db.users.find((u) => u.email === norm) || null;
}

function findUserById(id) {
  const db = ensureLoaded();
  return db.users.find((u) => u.id === id) || null;
}

async function createUser(userObj) {
  const db = ensureLoaded();
  db.users.push(userObj);
  await persist();
  return userObj;
}

async function updateUser(id, updater) {
  const db = ensureLoaded();
  const idx = db.users.findIndex((u) => u.id === id);
  if (idx === -1) return null;
  db.users[idx] = { ...db.users[idx], ...updater };
  await persist();
  return db.users[idx];
}

function getUserDailyTokens(user) {
  if (!user || !user.dailyUsage) return 0;
  return user.dailyUsage.date === todayKey() ? (user.dailyUsage.tokens || 0) : 0;
}

async function recordUserTokenUsage(userId, tokensUsed, fromCache) {
  const db = ensureLoaded();
  const idx = db.users.findIndex((u) => u.id === userId);
  if (idx === -1) return;
  const user = db.users[idx];
  const today = todayKey();
  const prevDaily = user.dailyUsage && user.dailyUsage.date === today ? user.dailyUsage.tokens : 0;

  db.users[idx] = {
    ...user,
    totalTokensUsed: (user.totalTokensUsed || 0) + tokensUsed,
    totalQueries: (user.totalQueries || 0) + 1,
    cacheHits: (user.cacheHits || 0) + (fromCache ? 1 : 0),
    dailyUsage: {
      date: today,
      tokens: prevDaily + tokensUsed
    }
  };
  await persist();
}

// --- Sessions ---

async function createSession(sessionObj) {
  const db = ensureLoaded();
  const now = Date.now();
  // Prune expired sessions opportunistically
  db.sessions = db.sessions.filter((s) => s.expiresAt > now);
  db.sessions.push(sessionObj);
  await persist();
  return sessionObj;
}

function findSessionByTokenHash(tokenHash) {
  const db = ensureLoaded();
  const now = Date.now();
  return db.sessions.find((s) => s.tokenHash === tokenHash && s.expiresAt > now) || null;
}

async function deleteSessionByTokenHash(tokenHash) {
  const db = ensureLoaded();
  const before = db.sessions.length;
  db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
  if (db.sessions.length !== before) {
    await persist();
  }
}

// --- Analyses ---

async function addAnalysis(entry) {
  const db = ensureLoaded();
  db.analyses.unshift(entry);
  // Keep store bounded per installation (e.g., max 1500 entries)
  if (db.analyses.length > 1500) {
    db.analyses = db.analyses.slice(0, 1500);
  }
  await persist();
  return entry;
}

function listAnalysesByUser(userId, limit = 50) {
  const db = ensureLoaded();
  return db.analyses
    .filter((a) => a.userId === userId)
    .slice(0, limit);
}

function findAnalysisById(id, userId) {
  const db = ensureLoaded();
  return db.analyses.find((a) => a.id === id && a.userId === userId) || null;
}

async function toggleAnalysisFavorite(id, userId) {
  const db = ensureLoaded();
  const idx = db.analyses.findIndex((a) => a.id === id && a.userId === userId);
  if (idx === -1) return null;
  db.analyses[idx].isFavorite = !db.analyses[idx].isFavorite;
  await persist();
  return db.analyses[idx];
}

async function deleteAnalysis(id, userId) {
  const db = ensureLoaded();
  const before = db.analyses.length;
  db.analyses = db.analyses.filter((a) => !(a.id === id && a.userId === userId));
  if (db.analyses.length !== before) {
    await persist();
    return true;
  }
  return false;
}

async function deleteAnalysesByUser(userId) {
  const db = ensureLoaded();
  const before = db.analyses.length;
  db.analyses = db.analyses.filter((a) => a.userId !== userId);
  const removed = before - db.analyses.length;
  if (removed > 0) {
    await persist();
  }
  return removed;
}

async function deleteSessionsByUser(userId) {
  const db = ensureLoaded();
  const before = db.sessions.length;
  db.sessions = db.sessions.filter((s) => s.userId !== userId);
  const removed = before - db.sessions.length;
  if (removed > 0) {
    await persist();
  }
  return removed;
}

async function deleteUserAndAllData(userId) {
  const db = ensureLoaded();
  const prevUsers = db.users.length;
  const prevAnalyses = db.analyses.length;
  const prevSessions = db.sessions.length;

  db.users = db.users.filter((u) => u.id !== userId);
  db.analyses = db.analyses.filter((a) => a.userId !== userId);
  db.sessions = db.sessions.filter((s) => s.userId !== userId);

  const deletedUser = prevUsers - db.users.length > 0;
  const deletedAnalyses = prevAnalyses - db.analyses.length;
  const deletedSessions = prevSessions - db.sessions.length;

  if (deletedUser || deletedAnalyses > 0 || deletedSessions > 0) {
    await persist();
  }

  return { deletedUser, deletedAnalyses, deletedSessions };
}

function exportUserData(userId) {
  const db = ensureLoaded();
  const user = db.users.find((u) => u.id === userId);
  if (!user) return null;
  const analyses = db.analyses.filter((a) => a.userId === userId);
  return {
    exportedAt: new Date().toISOString(),
    account: {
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
      cacheHits: user.cacheHits || 0
    },
    savedAnalyses: analyses
  };
}

// --- Prompt Cache (saves LLM tokens on repeated questions) ---

function makeCacheKey(question, codeSnippet, primaryLanguage, targetLanguages, images = []) {
  const imageHashes = Array.isArray(images)
    ? images.map((img) => ({
        m: String(img.mimeType || ''),
        h: crypto.createHash('sha256').update(String(img.data || '')).digest('hex')
      }))
    : [];
  const normalized = JSON.stringify({
    q: String(question || '').trim().toLowerCase().replace(/\s+/g, ' '),
    c: String(codeSnippet || '').trim().replace(/\s+/g, ' '),
    p: String(primaryLanguage || '').toLowerCase(),
    t: [...(targetLanguages || [])].map((x) => String(x).toLowerCase()).sort(),
    i: imageHashes
  });
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

function getCachedAnalysis(cacheKey) {
  const db = ensureLoaded();
  const hit = db.cache[cacheKey];
  if (!hit) return null;
  // 14-day cache TTL
  if (Date.now() - hit.createdAtMs > 14 * 24 * 60 * 60 * 1000) {
    delete db.cache[cacheKey];
    return null;
  }
  return hit;
}

async function setCachedAnalysis(cacheKey, payload) {
  const db = ensureLoaded();
  const keys = Object.keys(db.cache);
  if (keys.length >= 400) {
    // Evict oldest entry
    let oldestKey = keys[0];
    for (const k of keys) {
      if ((db.cache[k].createdAtMs || 0) < (db.cache[oldestKey].createdAtMs || 0)) {
        oldestKey = k;
      }
    }
    delete db.cache[oldestKey];
  }
  db.cache[cacheKey] = {
    ...payload,
    createdAtMs: Date.now()
  };
  await persist();
}

module.exports = {
  ensureLoaded,
  findUserByEmail,
  findUserById,
  createUser,
  updateUser,
  getUserDailyTokens,
  recordUserTokenUsage,
  createSession,
  findSessionByTokenHash,
  deleteSessionByTokenHash,
  addAnalysis,
  listAnalysesByUser,
  findAnalysisById,
  toggleAnalysisFavorite,
  deleteAnalysis,
  deleteAnalysesByUser,
  deleteSessionsByUser,
  deleteUserAndAllData,
  exportUserData,
  makeCacheKey,
  getCachedAnalysis,
  setCachedAnalysis
};
