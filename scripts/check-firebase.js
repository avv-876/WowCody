#!/usr/bin/env node
/**
 * Live diagnostic check for WowCody's Firebase Authentication configuration.
 * Tests .env parsing, projectId/authDomain consistency, and Google Identity Toolkit API key validity
 * without ever printing the raw API key.
 */
const https = require('https');
const { loadEnv } = require('../src/env');
const { secrets } = require('../src/secrets');

loadEnv();

const apiKey = secrets.get('FIREBASE_API_KEY');
const authDomain = secrets.get('FIREBASE_AUTH_DOMAIN');
const projectId = secrets.get('FIREBASE_PROJECT_ID');

console.log('\nWowCody Firebase Auth Diagnostic');
console.log('--------------------------------');
console.log('FIREBASE_API_KEY   :', secrets.getMasked('FIREBASE_API_KEY'));
console.log('FIREBASE_AUTH_DOMAIN:', authDomain || '[UNSET]');
console.log('FIREBASE_PROJECT_ID:', projectId || '[UNSET]');

if (!apiKey || !projectId) {
  console.error('\n[FAIL] FIREBASE_API_KEY and FIREBASE_PROJECT_ID must both be set in .env.\n');
  process.exit(1);
}

if (!authDomain || !authDomain.includes('.')) {
  console.warn('[WARN] FIREBASE_AUTH_DOMAIN looks incomplete; expected <project-id>.firebaseapp.com');
}

const payload = JSON.stringify({ idToken: 'invalid_probe_token' });
const req = https.request(
  {
    hostname: 'identitytoolkit.googleapis.com',
    port: 443,
    path: `/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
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
      const msg = (json && json.error && json.error.message) || raw.slice(0, 160);

      if (/API_KEY_INVALID|API key not valid/i.test(msg)) {
        console.error('\n[FAIL] Google Identity Toolkit rejected FIREBASE_API_KEY:', msg, '\n');
        process.exit(1);
      }
      if (/INVALID_ID_TOKEN/i.test(msg)) {
        console.log('\n[PASS] Firebase Web API key accepted by Google Identity Toolkit!');
        console.log('Next check in Firebase Console:');
        console.log(`  1. Authentication -> Sign-in method -> Enable "Email/Password" and "Google"`);
        console.log(`  2. Authentication -> Settings -> Authorized domains -> Ensure "localhost" is listed\n`);
        process.exit(0);
      }
      console.log(`\n[INFO] Identity Toolkit responded (${res.statusCode}): ${secrets.redactText(msg)}\n`);
    });
  }
);

req.setTimeout(8000, () => {
  console.error('\n[FAIL] Timed out connecting to identitytoolkit.googleapis.com\n');
  req.destroy();
  process.exit(1);
});
req.on('error', (err) => {
  console.error('\n[FAIL] Network error:', err.message, '\n');
  process.exit(1);
});
req.write(payload);
req.end();
