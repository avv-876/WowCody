const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const util = require('util');

const SENSITIVE_KEYS = Object.freeze(new Set([
  'GEMINI_API_KEY',
  'OPENAI_API_KEY',
  'FIREBASE_API_KEY',
  'SMTP_PASS',
  'SESSION_SECRET',
  'WOWCODY_VAULT_PASSPHRASE'
]));

const DEFAULT_EXTERNAL_SECRETS_PATH = path.join(os.homedir(), '.wowcody', 'secrets.json');
const DEFAULT_VAULT_PATH = path.join(process.cwd(), '.wowcody.vault.enc');

/**
 * Redacts raw secret values so they cannot leak into logs, JSON responses, or error messages.
 * @param {string} value
 */
function maskSecret(value) {
  const s = String(value || '');
  if (!s) return '[UNSET]';
  if (s.length <= 8) return '***REDACTED***';
  return `${s.slice(0, 4)}...${s.slice(-3)} (len:${s.length})`;
}

/**
 * Abstract base class defining the SecretProvider contract.
 * Subclasses implement polymorphic secret storage backends (env, external file, encrypted vault, etc.).
 */
class SecretProvider {
  #providerName;

  constructor(providerName) {
    if (new.target === SecretProvider) {
      throw new TypeError('SecretProvider is an abstract class and cannot be instantiated directly.');
    }
    this.#providerName = providerName || new.target.name;
  }

  get providerName() {
    return this.#providerName;
  }

  /** @param {string} _key @returns {string} */
  get(_key) {
    throw new Error(`${this.providerName} must implement get(key).`);
  }

  /** @param {string} key @returns {boolean} */
  has(key) {
    return Boolean(this.get(key));
  }

  /** @param {string} key @returns {string} */
  getMasked(key) {
    return maskSecret(this.get(key));
  }

  toJSON() {
    return { provider: this.providerName, status: '[REDACTED]' };
  }

  toString() {
    return `[${this.providerName}: REDACTED]`;
  }

  [util.inspect.custom]() {
    return `[${this.providerName}: REDACTED]`;
  }
}

/**
 * Polymorphic provider reading from local process.env (populated by .env or host secrets).
 */
class EnvSecretProvider extends SecretProvider {
  #env;

  constructor(envSource = process.env) {
    super('EnvSecretProvider');
    this.#env = envSource;
  }

  get(key) {
    const val = this.#env && this.#env[key];
    return typeof val === 'string' ? val.trim() : '';
  }
}

/**
 * Polymorphic provider reading from a JSON file stored OUTSIDE the Git repository
 * (defaults to ~/.wowcody/secrets.json or WOWCODY_SECRETS_FILE).
 */
class ExternalFileSecretProvider extends SecretProvider {
  #filePath;
  #cache;

  constructor(filePath = process.env.WOWCODY_SECRETS_FILE || DEFAULT_EXTERNAL_SECRETS_PATH) {
    super('ExternalFileSecretProvider');
    this.#filePath = filePath;
    this.#cache = null;
  }

  #load() {
    if (this.#cache) return this.#cache;
    try {
      if (!this.#filePath || !fs.existsSync(this.#filePath)) {
        this.#cache = Object.freeze({});
        return this.#cache;
      }
      const parsed = JSON.parse(fs.readFileSync(this.#filePath, 'utf8'));
      this.#cache = Object.freeze(parsed && typeof parsed === 'object' ? { ...parsed } : {});
    } catch (_) {
      this.#cache = Object.freeze({});
    }
    return this.#cache;
  }

  reload() {
    this.#cache = null;
  }

  get(key) {
    const data = this.#load();
    const val = data[key];
    return typeof val === 'string' ? val.trim() : '';
  }
}

/**
 * Polymorphic provider backed by an AES-256-GCM encrypted local vault file (.wowcody.vault.enc).
 * Requires WOWCODY_VAULT_PASSPHRASE in the shell environment to decrypt in memory.
 */
class EncryptedVaultSecretProvider extends SecretProvider {
  #vaultPath;
  #getPassphrase;
  #cache;

  constructor(
    vaultPath = process.env.WOWCODY_VAULT_PATH || DEFAULT_VAULT_PATH,
    passphraseGetter = () => process.env.WOWCODY_VAULT_PASSPHRASE || ''
  ) {
    super('EncryptedVaultSecretProvider');
    this.#vaultPath = vaultPath;
    this.#getPassphrase = passphraseGetter;
    this.#cache = null;
  }

  static encryptSecrets(secretsObj, passphrase) {
    if (!passphrase || passphrase.length < 8) {
      throw new Error('Vault passphrase must be at least 8 characters.');
    }
    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12);
    const key = crypto.scryptSync(passphrase, salt, 32);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const plaintext = Buffer.from(JSON.stringify(secretsObj), 'utf8');
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    return JSON.stringify(
      {
        version: 1,
        alg: 'aes-256-gcm',
        kdf: 'scrypt',
        salt: salt.toString('hex'),
        iv: iv.toString('hex'),
        tag: tag.toString('hex'),
        data: ciphertext.toString('hex')
      },
      null,
      2
    );
  }

  static decryptPayload(rawJson, passphrase) {
    const payload = JSON.parse(rawJson);
    if (!payload || payload.alg !== 'aes-256-gcm') {
      throw new Error('Unsupported vault format.');
    }
    const salt = Buffer.from(payload.salt, 'hex');
    const iv = Buffer.from(payload.iv, 'hex');
    const tag = Buffer.from(payload.tag, 'hex');
    const data = Buffer.from(payload.data, 'hex');
    const key = crypto.scryptSync(passphrase, salt, 32);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(decrypted);
    return parsed && typeof parsed === 'object' ? parsed : {};
  }

  #load() {
    if (this.#cache) return this.#cache;
    const passphrase = String(this.#getPassphrase() || '').trim();
    if (!passphrase || !this.#vaultPath || !fs.existsSync(this.#vaultPath)) {
      this.#cache = Object.freeze({});
      return this.#cache;
    }
    try {
      const raw = fs.readFileSync(this.#vaultPath, 'utf8');
      this.#cache = Object.freeze(EncryptedVaultSecretProvider.decryptPayload(raw, passphrase));
    } catch (err) {
      console.warn(`[SecretVault] Could not decrypt ${path.basename(this.#vaultPath)}: ${err.message}`);
      this.#cache = Object.freeze({});
    }
    return this.#cache;
  }

  reload() {
    this.#cache = null;
  }

  get(key) {
    const data = this.#load();
    const val = data[key];
    return typeof val === 'string' ? val.trim() : '';
  }
}

/**
 * Composite polymorphic provider that resolves a secret from the first configured provider.
 */
class CompositeSecretProvider extends SecretProvider {
  #providers;

  /** @param {SecretProvider[]} providers */
  constructor(providers = []) {
    super('CompositeSecretProvider');
    for (const p of providers) {
      if (!(p instanceof SecretProvider)) {
        throw new TypeError('All entries must inherit from SecretProvider.');
      }
    }
    this.#providers = Object.freeze([...providers]);
    Object.freeze(this);
  }

  get(key) {
    for (const provider of this.#providers) {
      const val = provider.get(key);
      if (val) return val;
    }
    return '';
  }

  getNumber(key, fallback) {
    const raw = this.get(key);
    const n = Number(raw);
    return raw !== '' && Number.isFinite(n) ? n : fallback;
  }

  /**
   * Strips any known secret values or URL query API keys from arbitrary strings before logging/returning.
   * @param {string} text
   */
  redactText(text) {
    let out = String(text || '');
    out = out.replace(/([?&]key=)[^&\s]+/gi, '$1[REDACTED]');
    out = out.replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[REDACTED]');
    for (const keyName of SENSITIVE_KEYS) {
      const secretVal = this.get(keyName);
      if (secretVal && secretVal.length >= 6 && out.includes(secretVal)) {
        out = out.split(secretVal).join(`[REDACTED:${keyName}]`);
      }
    }
    return out;
  }

  getRedactedDiagnostics(keys = Array.from(SENSITIVE_KEYS)) {
    const out = {};
    for (const k of keys) {
      out[k] = this.getMasked(k);
    }
    return Object.freeze(out);
  }
}

const secrets = new CompositeSecretProvider([
  new EnvSecretProvider(process.env),
  new EncryptedVaultSecretProvider(),
  new ExternalFileSecretProvider()
]);

module.exports = {
  SecretProvider,
  EnvSecretProvider,
  ExternalFileSecretProvider,
  EncryptedVaultSecretProvider,
  CompositeSecretProvider,
  DEFAULT_EXTERNAL_SECRETS_PATH,
  DEFAULT_VAULT_PATH,
  maskSecret,
  secrets
};
