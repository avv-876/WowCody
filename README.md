# WowCody — AI Multi-Language Programming Assistant

**WowCody** answers programming questions and compares alternative programming languages where the same problem is easier or faster to solve across **Syntax Ergonomics**, **Idiomatic Approach**, and **Time Efficiency** — backed by verified user authentication, persistent database storage, 3D visual effects, and strict LLM token budgeting.

---

## Key Features

- **Multi-Language Problem Solver & Recommender**
  - Supports **Python, Java, Node.js, C++, Go, Rust, C#, Ruby, TypeScript, and Kotlin**.
  - Compares your starting language against top alternatives with a **5-axis SVG Radar Chart**, **3-pillar scorecards** (`Syntax`, `Approach`, `Time Efficiency`), Big-O complexity tags, LOC estimates, and a syntax-highlighted **Code Workbench** with Markdown export.
- **Verified Signup, Login & Persistent Storage**
  - Password strength validation + `scrypt` salted hashing (`crypto.scryptSync` + `crypto.timingSafeEqual`).
  - 6-digit email verification code flow (hashed with expiry & attempt limits) before account activation.
  - `HttpOnly` session cookies and atomic JSON persistence (`data/store.json`) storing users, sessions, saved analyses, favorites, and prompt cache.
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

---

## Project Structure

- `server.js` — HTTP server, static asset serving, auth & analysis REST APIs
- `src/env.js` — Zero-dependency `.env` loader
- `src/db.js` — Atomic file-backed persistence (`data/store.json`) & prompt cache
- `src/auth.js` — Validation, scrypt password hashing, 6-digit verification, session cookies & rate limiter
- `src/llm.js` — Token-precise Gemini / OpenAI / Offline analyzer client
- `public/index.html` & `public/styles.css` — Responsive cosmic glassmorphism UI
- `public/js/scene3d.js` — Real-time 3D canvas engine & 3D tilt cards
- `public/js/syntax.js` — Single-pass syntax highlighter & SVG radar chart
- `public/js/app.js` — Client state, auth verification flow, history & workbench
