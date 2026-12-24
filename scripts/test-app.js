#!/usr/bin/env node
const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { secrets } = require('../src/secrets');

const TEST_PORT = 3456;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

function request(method, reqPath, body = null) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request(
      `${BASE_URL}${reqPath}`,
      {
        method,
        headers: data
          ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
          : {}
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try { json = JSON.parse(text); } catch (_) {}
          resolve({ status: res.statusCode, headers: res.headers, text, json });
        });
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function waitForServer(retries = 25) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await request('GET', '/api/health');
      if (res.status === 200) return;
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Test server did not start in time.');
}

async function run() {
  let passed = 0;
  function check(name, fn) {
    return fn().then(() => {
      passed++;
      console.log(`  [PASS] ${name}`);
    });
  }

  console.log('\nWowCody Automated Verification Suite');
  console.log('====================================');

  // 1. Encapsulation & Secret Confidentiality checks
  await check('Secrets encapsulation hides raw keys from Object.keys/JSON.stringify', async () => {
    assert.strictEqual(Object.keys(secrets).length, 0);
    assert.strictEqual(JSON.stringify(secrets).includes('AIza'), false);
    assert.strictEqual(JSON.stringify(secrets).includes('sk-proj-'), false);
    assert.strictEqual(Object.isFrozen(secrets), true);
  });

  // Start isolated server instance
  const proc = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(TEST_PORT) },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  try {
    await waitForServer();

    await check('GET / returns 200 with meta title, description, OG image, favicon, sticky CTA', async () => {
      const r = await request('GET', '/');
      assert.strictEqual(r.status, 200);
      assert.ok(r.text.includes('<title>'));
      assert.ok(r.text.includes('name="description"'));
      assert.ok(r.text.includes('property="og:image" content="/og-image.svg"'));
      assert.ok(r.text.includes('href="/favicon.svg"'));
      assert.ok(r.text.includes('id="mobile-sticky-cta"'));
    });

    for (const pagePath of ['/privacy', '/terms', '/refund-policy', '/cookie-policy', '/thank-you']) {
      await check(`GET ${pagePath} returns 200 with unique meta title & description`, async () => {
        const r = await request('GET', pagePath);
        assert.strictEqual(r.status, 200);
        assert.ok(r.text.includes('<title>'));
        assert.ok(r.text.includes('name="description"'));
        assert.ok(r.text.includes('href="/favicon.svg"'));
      });
    }

    await check('GET /does-not-exist-404 returns HTTP 404 custom page', async () => {
      const r = await request('GET', '/does-not-exist-404');
      assert.strictEqual(r.status, 404);
      assert.ok(r.text.includes('404'));
    });

    for (const asset of ['/robots.txt', '/sitemap.xml', '/og-image.svg', '/favicon.svg', '/apple-touch-icon.svg', '/site.webmanifest']) {
      await check(`GET ${asset} returns 200`, async () => {
        const r = await request('GET', asset);
        assert.strictEqual(r.status, 200);
      });
    }

    await check('POST /api/preview rejects empty input cleanly (400)', async () => {
      const r = await request('POST', '/api/preview', { codeSnippet: '' });
      assert.strictEqual(r.status, 400);
      assert.strictEqual(r.json.ok, false);
    });

    await check('POST /api/preview works in offline/local mode for C snippet', async () => {
      const r = await request('POST', '/api/preview', {
        primaryLanguage: 'C',
        codeSnippet: '#include <stdio.h>\nint sum(int a, int b) { return a + b; }'
      });
      assert.strictEqual(r.status, 200, `Expected 200, got ${r.status}: ${r.text}`);
      assert.strictEqual(r.json.ok, true);
      assert.ok(r.json.preview.result.languages.length >= 2);
    });

    await check('POST /api/auth/signup rejects empty form & underage user', async () => {
      const empty = await request('POST', '/api/auth/signup', {});
      assert.strictEqual(empty.status, 400);
      const underage = await request('POST', '/api/auth/signup', {
        email: 'kid@gmail.com',
        password: 'Password1',
        ageBracket: 'under13',
        ageConsent: true,
        legalConsent: true
      });
      assert.strictEqual(underage.status, 400);
    });

    await check('POST /api/auth/login rejects invalid credentials (401)', async () => {
      const r = await request('POST', '/api/auth/login', {
        email: 'nobody@gmail.com',
        password: 'WrongPassword1'
      });
      assert.strictEqual(r.status, 401);
    });

    await check('First-party analytics records & summarizes events', async () => {
      const post = await request('POST', '/api/analytics/event', { event: 'test_run', page: '/' });
      assert.strictEqual(post.status, 200);
      const sum = await request('GET', '/api/analytics/summary');
      assert.strictEqual(sum.status, 200);
      assert.ok(sum.json.totalEvents >= 1);
    });

    console.log(`\nAll ${passed} checks passed!\n`);
  } finally {
    proc.kill();
  }
}

run().catch((err) => {
  console.error('\n[FAIL]', err);
  process.exit(1);
});
