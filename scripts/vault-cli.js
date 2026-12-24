#!/usr/bin/env node
/**
 * Optional CLI to seal local .env keys into an AES-256-GCM vault (.wowcody.vault.enc)
 * or export them outside the repository (~/.wowcody/secrets.json), or check redacted status.
 */
const fs = require('fs');
const path = require('path');
const { loadEnv } = require('../src/env');
const {
  EncryptedVaultSecretProvider,
  DEFAULT_EXTERNAL_SECRETS_PATH,
  DEFAULT_VAULT_PATH,
  secrets
} = require('../src/secrets');

loadEnv();

const cmd = (process.argv[2] || 'status').toLowerCase();
const KEYS = [
  'GEMINI_API_KEY',
  'OPENAI_API_KEY',
  'FIREBASE_API_KEY',
  'FIREBASE_AUTH_DOMAIN',
  'FIREBASE_PROJECT_ID',
  'SMTP_USER',
  'SMTP_PASS',
  'SESSION_SECRET'
];

if (cmd === 'status') {
  console.log('\nWowCody Redacted Secret Status:');
  console.log(JSON.stringify(secrets.getRedactedDiagnostics(KEYS), null, 2));
  console.log(`\nExternal file path: ${DEFAULT_EXTERNAL_SECRETS_PATH}`);
  console.log(`Encrypted vault path: ${DEFAULT_VAULT_PATH}\n`);
  process.exit(0);
}

if (cmd === 'seal') {
  const passphrase = String(process.env.WOWCODY_VAULT_PASSPHRASE || '').trim();
  if (passphrase.length < 8) {
    console.error('Set WOWCODY_VAULT_PASSPHRASE (8+ characters) before running seal.');
    process.exit(1);
  }
  const bundle = {};
  for (const k of KEYS) {
    const v = secrets.get(k);
    if (v) bundle[k] = v;
  }
  const encrypted = EncryptedVaultSecretProvider.encryptSecrets(bundle, passphrase);
  fs.writeFileSync(DEFAULT_VAULT_PATH, encrypted, 'utf8');
  console.log(`Encrypted ${Object.keys(bundle).length} key(s) into ${path.basename(DEFAULT_VAULT_PATH)}.`);
  process.exit(0);
}

if (cmd === 'export-external') {
  const bundle = {};
  for (const k of KEYS) {
    const v = secrets.get(k);
    if (v) bundle[k] = v;
  }
  fs.mkdirSync(path.dirname(DEFAULT_EXTERNAL_SECRETS_PATH), { recursive: true });
  fs.writeFileSync(DEFAULT_EXTERNAL_SECRETS_PATH, JSON.stringify(bundle, null, 2), 'utf8');
  console.log(`Saved ${Object.keys(bundle).length} key(s) outside the repo at ${DEFAULT_EXTERNAL_SECRETS_PATH}.`);
  process.exit(0);
}

console.error('Usage: node scripts/vault-cli.js [status|seal|export-external]');
process.exit(1);
