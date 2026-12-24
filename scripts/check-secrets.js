#!/usr/bin/env node
/**
 * Pre-push GitHub secret scanner for WowCody.
 * Scans non-ignored source/config files for accidental API keys, private keys, or .env leakage.
 */
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const IGNORE_DIRS = new Set(['.git', 'node_modules', 'data', '.firebase']);
const IGNORED_FILES = new Set(['.env', '.wowcody.vault.enc', 'secrets.json']);
const ALLOWED_ENV_FILES = new Set(['.env.example']);

const SECRET_PATTERNS = [
  { name: 'Google / Firebase API Key (AIza...)', re: /\bAIza[0-9A-Za-z_-]{30,}\b/g },
  { name: 'Gemini / Google AQ Token (AQ....)', re: /\bAQ\.[0-9A-Za-z_-]{20,}\b/g },
  { name: 'OpenAI Secret Key (sk-...)', re: /\bsk-(?:proj-)?[0-9A-Za-z_-]{20,}\b/g },
  { name: 'Private Key Block', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  { name: 'Hardcoded GEMINI_API_KEY value', re: /GEMINI_API_KEY[ \t]*=[ \t]*(?!\r?\n|$|your_)[A-Za-z0-9._-]{10,}/g },
  { name: 'Hardcoded OPENAI_API_KEY value', re: /OPENAI_API_KEY[ \t]*=[ \t]*(?!\r?\n|$|your_)[A-Za-z0-9._-]{10,}/g },
  { name: 'Hardcoded SMTP_PASS value', re: /SMTP_PASS[ \t]*=[ \t]*(?!\r?\n|$|your_)[^\r\n]{6,}/g }
];

const findings = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(ROOT, full);
    if (entry.isDirectory()) {
      if (!IGNORE_DIRS.has(entry.name)) walk(full);
      continue;
    }
    if (IGNORED_FILES.has(entry.name) || entry.name.endsWith('.vault.enc')) continue;
    if (entry.name.startsWith('.env') && !ALLOWED_ENV_FILES.has(entry.name)) {
      findings.push({ file: rel, issue: 'Unignored .env file detected' });
      continue;
    }
    let content;
    try {
      content = fs.readFileSync(full, 'utf8');
    } catch (_) {
      continue;
    }
    for (const pat of SECRET_PATTERNS) {
      pat.re.lastIndex = 0;
      if (pat.re.test(content)) {
        findings.push({ file: rel, issue: pat.name });
      }
    }
  }
}

walk(ROOT);

if (findings.length > 0) {
  console.error('\n[SECRET CHECK FAILED] Potential secrets found in uploadable files:');
  for (const f of findings) {
    console.error(` - ${f.file}: ${f.issue}`);
  }
  console.error('\nRemove secrets or add the file to .gitignore before pushing to GitHub.\n');
  process.exit(1);
} else {
  console.log('\n[SECRET CHECK PASSED] No API keys or .env secrets found in uploadable project files.\n');
}
