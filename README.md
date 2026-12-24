# WowCody — AI Multi-Language Programming Assistant

**Live Demo:** _Add your deployed Render URL here once live (e.g., `https://wowcody.onrender.com`)_

**WowCody** answers programming questions and compares alternative programming languages where the same problem is easier or faster to solve across **Syntax Ergonomics**, **Idiomatic Approach**, and **Time Efficiency** — backed by verified user authentication, persistent database storage, 3D visual effects, and strict LLM token budgeting.

---

## One-Click Free Deploy (Render)

WowCody includes a ready-to-use [`render.yaml`](./render.yaml) Blueprint (zero npm dependencies, free Node.js web service, auto-generated `SESSION_SECRET`, health check at `/api/health`).

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/avv-876/WowCody)

1. Click **Deploy to Render** above (sign in with GitHub `avv-876`).
2. Fill in the prompted secret environment variables (`GEMINI_API_KEY`, `FIREBASE_API_KEY`, and optionally `OPENAI_API_KEY`).
3. After Render deploys, add your live domain (e.g. `wowcody.onrender.com`) in **Firebase Console → Authentication → Settings → Authorized domains**.
4. Update the **Live Demo** line at the top of this `README.md` with your deployed URL.

---

## Key Features

- **Multi-Language Problem Solver & Recommender**
  - Supports **Python, Go, Rust, TypeScript, Node.js, Java, C, C++, C#, Kotlin, Swift, Ruby, PHP, Dart, Scala, and Elixir** (16 languages).
  - Compares your starting language against top alternatives with a **5-axis SVG Radar Chart**, **3-pillar scorecards** (`Syntax`, `Approach`, `Time Efficiency`), Big-O complexity tags, LOC estimates, and a syntax-highlighted **Code Workbench** with Markdown export.
- **Verified Signup, Google Firebase Gmail Verification & Data Controls**
  - Password strength validation + `scrypt` salted hashing (`crypto.scryptSync` + `crypto.timingSafeEqual`).
  - Supports **Google Firebase Authentication** (Google Sign-In popup + Gmail verification links) and **6-digit SMTP email verification codes**.
  - Explicit age-group & child-safety consent (COPPA / GDPR-K), Terms/Privacy/Cookie consents, one-click **JSON Data Export** (`/api/auth/export`), and permanent **Account & Data Deletion** (`/api/auth/account`).
  - `HttpOnly` session cookies and atomic JSON persistence (`data/store.json`) storing users, sessions, saved analyses, favorites, and prompt cache.
- **Legal, Cookie Consent & Accessibility Compliance**
  - Dedicated standalone & in-app **Privacy Policy** (`/privacy`), **Terms of Service** (`/terms`), **Refund Policy** (`/refund-policy`), and **Cookie Policy & Third-Party SDK Audit** (`/cookie-policy`).
  - Equal-weight non-dark-pattern Cookie Consent Banner gating optional external fonts, WCAG AA color contrast, descriptive alt text, and full keyboard navigation.
- **Token-Precision LLM Integration**
  - Supports **Google Gemini** (`gemini-3.5-flash-lite`) and **OpenAI / OpenAI-compatible** (`gpt-4o-mini`, Groq, OpenRouter, etc.) via `.env`.
  - **Zero-Waste Prompt Deduplication Cache:** Repeated normalized queries return instantly from `data/store.json` at `0` API tokens.
  - Compact JSON-only system prompt, minimal thinking overhead on Gemini 3.5 Flash-Lite, strict `MAX_OUTPUT_TOKENS` & `DAILY_USER_TOKEN_LIMIT` guardrails, and live prompt token estimation before submitting.
  - Built-in **Offline Preview Mode** when no API key is configured so the full UI can be tested immediately.
- **Interactive 3D Visuals**
  - Custom 60fps 3D perspective neural constellation + holographic icosahedron canvas (`public/js/scene3d.js`) with mouse parallax, processing acceleration, and 3D perspective tilt cards.

---

## Quick Start

> **Security:** Never commit `.env` or share `GEMINI_API_KEY`, `OPENAI_API_KEY`, `SMTP_PASS`, or `SESSION_SECRET`. Keep LLM credentials on the server only. `.env.example` is the only environment file that should be committed.

1. **Copy environment template**
   ```bash
   cp .env.example .env
   ```
   *(On Windows PowerShell: `Copy-Item .env.example .env`)*

2. **Add an LLM API key in `.env`** (recommended: Google Gemini)
   ```env
   LLM_PROVIDER=gemini
   GEMINI_API_KEY=your_gemini_api_key_here
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```
   Or use OpenAI / OpenAI-compatible:
   ```env
   LLM_PROVIDER=openai
   OPENAI_API_KEY=your_openai_api_key_here
   OPENAI_MODEL=gpt-4o-mini
   ```

3. **Run WowCody** (zero external npm dependencies required — works on Node.js 16+)
   ```bash
   npm start
   ```
   Then open **http://localhost:3000** in your browser.

4. **Optional: Enable Google Firebase Gmail Verification**
   - In your Firebase Console, enable **Authentication → Sign-in method → Email/Password** and **Google**, and add `localhost` under **Authorized domains** (or deploy `firebase.json` with `npx -y firebase-tools@latest deploy --only auth`).
   - Set `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, and `FIREBASE_PROJECT_ID` in `.env` and restart `node server.js`.

---

## Project Structure

- `server.js` — HTTP server, static/legal route serving, auth, data export/deletion & analysis REST APIs
- `src/env.js` — Zero-dependency `.env` loader
- `src/secrets.js` — Abstract `SecretProvider` & polymorphic secret backends (`EnvSecretProvider`, `EncryptedVaultSecretProvider`, `ExternalFileSecretProvider`, `CompositeSecretProvider`) with log/error redaction
- `src/db.js` — Atomic file-backed persistence (`data/store.json`), prompt cache & cascade user data deletion
- `src/auth.js` — Validation (including age & legal consents), scrypt hashing, verification, session cookies & rate limiter
- `src/legal.js` — Configurable business details & third-party SDK audit manifest
- `src/llm.js` — Token-precise Gemini / OpenAI / Offline analyzer client
- `scripts/check-secrets.js` & `scripts/vault-cli.js` — Pre-push GitHub secret scanner and AES-256-GCM vault / external-file CLI
- `public/index.html` & `public/styles.css` — Accessible espresso-atelier UI, cookie banner, consent flows & legal center
- `public/privacy.html`, `public/terms.html`, `public/refund.html`, `public/cookies.html` — Standalone policy & SDK audit pages
- `public/js/scene3d.js` — Real-time 3D canvas engine & magnetic surfaces
- `public/js/syntax.js` — Single-pass syntax highlighter & keyboard-accessible SVG radar chart
- `public/js/app.js` — Client state, Firebase/OTP verification, cookie manager, data deletion & workbench

---

## Secrets Protection Before Pushing to GitHub

1. Run `npm run check:secrets` to scan all uploadable files for accidental API keys or `.env` files.
2. Verify `.env` is ignored and never tracked in Git: `git status` and `git log --all -- .env`. (If `.env` was ever committed in an earlier commit, untrack it with `git rm --cached .env` and rotate the exposed key in Google AI Studio.)
3. Optionally move keys completely outside the repo folder with `npm run vault:external` (writes `~/.wowcody/secrets.json`) or encrypt them locally with `npm run vault:seal` (AES-256-GCM into `.wowcody.vault.enc`).
