const https = require('https');
const { URL } = require('url');
const { SUPPORTED_LANGUAGES } = require('./auth');
const { secrets } = require('./secrets');

// Ultra-compact system prompt to minimize per-request token spend
const SYSTEM_PROMPT = [
  'You are WowCody, a senior polyglot software architect.',
  'If source code is provided as text OR in attached screenshot(s), accurately read/transcribe the code, diagnose what it does, and show how a better language writes the exact same logic much more succinctly and idiomatically.',
  'Output ONLY raw JSON matching this schema (no markdown fences, no extra text):',
  '{',
  '  "title": "4-7 word title",',
  '  "directAnswer": "2 concise sentences explaining optimal algorithm",',
  '  "bestLanguage": "exact name from the requested languages",',
  '  "whyBest": "1-2 concise sentences why bestLanguage is more succinct, idiomatic, or faster here",',
  '  "succinctnessVerdict": "1 crisp sentence quantifying how much cleaner/shorter bestLanguage is vs the starting language",',
  '  "languages": [',
  '    {',
  '      "language": "name",',
  '      "syntaxScore": 1-100,',
  '      "approachScore": 1-100,',
  '      "timeEfficiencyScore": 1-100,',
  '      "devVelocityScore": 1-100,',
  '      "memoryScore": 1-100,',
  '      "timeComplexity": "Big-O",',
  '      "spaceComplexity": "Big-O",',
  '      "locEstimate": int,',
  '      "syntaxNote": "max 12 words on syntax ergonomics",',
  '      "approachNote": "max 12 words on paradigm/idioms",',
  '      "efficiencyNote": "max 12 words on runtime/time efficiency",',
  '      "code": "idiomatic runnable code, max 12 lines"',
  '    }',
  '  ]',
  '}',
  'Include EVERY language listed in the user prompt Languages field.'
].join('\n');

function detectCodeLanguage(code, fallback = 'Python') {
  const src = String(code || '');
  if (!src.trim()) return fallback;
  if (/#include\s*<|printf\s*\(|malloc\s*\(|free\s*\(|sizeof\s*\(/.test(src) && !/\bstd::|\bcout\b|\bvector\s*</.test(src)) return 'C';
  if (/#include\s*<|\bstd::|\bcout\b|\bvector\s*</.test(src)) return 'C++';
  if (/\bpackage\s+main\b|\bfunc\s+\w+\s*\(|\bfmt\.Print|\bchan\s+/.test(src)) return 'Go';
  if (/\bfn\s+\w+\s*\(|\blet\s+mut\b|\bprintln!\s*\(|\bimpl\b|\bVec</.test(src)) return 'Rust';
  if (/\bpublic\s+class\b|\bSystem\.out\.print|\bHashMap<|\bArrayList</.test(src)) return 'Java';
  if (/\bdef\s+\w+\s*\(.*\):|\bimport\s+\w+|\belif\b|\benumerate\(/.test(src)) return 'Python';
  if (/:\s*(?:string|number|boolean)\b|\binterface\s+\w+|\btype\s+\w+\s*=/.test(src)) return 'TypeScript';
  if (/\bconst\s+\w+\s*=\s*require\(|\basync\s+function\b|\bPromise\.all\(/.test(src)) return 'Node.js';
  if (/\bnamespace\s+\w+|\bConsole\.WriteLine|\bIEnumerable</.test(src)) return 'C#';
  if (/\bfun\s+\w+\s*\(|\bval\s+\w+\s*=/.test(src)) return 'Kotlin';
  if (/\bimport\s+Foundation|\bguard\s+let\b|\bstruct\s+\w+:\s*\w+/.test(src)) return 'Swift';
  if (/\b<\?php|\$\w+\s*=/.test(src)) return 'PHP';
  if (/\bdefmodule\s+\w+|\|\>\s*\w+/.test(src)) return 'Elixir';
  if (/\bvoid\s+main\s*\(\)|\bfinal\s+\w+\s*=/.test(src)) return 'Dart';
  if (/\bobject\s+\w+\s+extends|\bcase\s+class\b/.test(src)) return 'Scala';
  if (/\bputs\s+|\bdef\s+\w+.*\n.*\bend\b/.test(src)) return 'Ruby';
  return fallback;
}

function resolveProviderConfig() {
  const pref = (secrets.get('LLM_PROVIDER') || 'auto').toLowerCase();
  const hasGemini = secrets.has('GEMINI_API_KEY');
  const hasOpenAI = secrets.has('OPENAI_API_KEY');
  const geminiModel = secrets.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite';
  const openAiModel = secrets.get('OPENAI_MODEL') || 'gpt-4o-mini';

  if (pref === 'gemini' && hasGemini) {
    return { provider: 'gemini', model: geminiModel };
  }
  if (pref === 'openai' && hasOpenAI) {
    return { provider: 'openai', model: openAiModel };
  }
  if (pref === 'auto' || pref === 'race' || pref === 'fastest' || pref === 'best') {
    if (hasGemini && hasOpenAI) {
      return {
        provider: 'auto-race',
        model: `${geminiModel} + ${openAiModel} (Fastest)`,
        geminiModel,
        openAiModel
      };
    }
    if (hasGemini) return { provider: 'gemini', model: geminiModel };
    if (hasOpenAI) return { provider: 'openai', model: openAiModel };
  }
  return { provider: 'offline', model: 'wowcody-local-engine' };
}

function selectComparisonLanguages(primaryLanguage, requestedTargets = []) {
  const primary = SUPPORTED_LANGUAGES.includes(primaryLanguage) ? primaryLanguage : 'Python';

  if (
    requestedTargets === 'ALL' ||
    (Array.isArray(requestedTargets) && (requestedTargets.includes('ALL') || requestedTargets.length === 0)) ||
    !requestedTargets
  ) {
    return [primary, ...SUPPORTED_LANGUAGES.filter((l) => l !== primary)];
  }

  const cleanTargets = (Array.isArray(requestedTargets) ? requestedTargets : [])
    .filter((l) => SUPPORTED_LANGUAGES.includes(l) && l !== primary);

  const chosen = [primary];
  for (const t of cleanTargets) {
    if (!chosen.includes(t)) chosen.push(t);
  }
  return chosen;
}

function postJsonRaw(urlString, headers, bodyObj, timeoutMs, family, signal) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) {
      return reject(Object.assign(new Error('Request aborted'), { isAborted: true }));
    }
    const parsed = new URL(urlString);
    const payload = JSON.stringify(bodyObj);
    const opts = {
      hostname: parsed.hostname,
      port: parsed.port || 443,
      path: parsed.pathname + parsed.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
        ...headers
      }
    };
    if (family) opts.family = family;

    let settled = false;
    const finishErr = (err) => {
      if (settled) return;
      settled = true;
      if (signal && onAbort) signal.removeEventListener('abort', onAbort);
      reject(err);
    };

    const req = https.request(opts, (res) => {
      const chunks = [];
      res.on('data', (d) => chunks.push(d));
      res.on('end', () => {
        if (settled) return;
        settled = true;
        if (signal && onAbort) signal.removeEventListener('abort', onAbort);
        const raw = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try {
          json = JSON.parse(raw);
        } catch (_) {}
        if (res.statusCode >= 200 && res.statusCode < 300 && json) {
          resolve(json);
        } else {
          const msg =
            (json && json.error && (json.error.message || JSON.stringify(json.error))) ||
            `HTTP ${res.statusCode}: ${raw.slice(0, 220)}`;
          reject(new Error(secrets.redactText(msg)));
        }
      });
    });

    const onAbort = () => {
      const err = Object.assign(new Error('Request aborted'), { isAborted: true });
      req.destroy(err);
      finishErr(err);
    };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    req.setTimeout(timeoutMs, () => req.destroy(new Error('LLM request timed out')));
    req.on('error', finishErr);
    req.write(payload);
    req.end();
  });
}

async function postJson(urlString, headers, bodyObj, timeoutMs = 45000, signal = null) {
  try {
    return await postJsonRaw(urlString, headers, bodyObj, timeoutMs, undefined, signal);
  } catch (err) {
    if (err && err.isAborted) throw err;
    // Retry forcing IPv4 in case dual-stack DNS/IPv6 fails on Windows
    if (/ENOTFOUND|EAI_AGAIN|ENETUNREACH/i.test(err.message || err.code || '')) {
      try {
        return await postJsonRaw(urlString, headers, bodyObj, timeoutMs, 4, signal);
      } catch (retryErr) {
        retryErr.isNetworkError = true;
        throw retryErr;
      }
    }
    if (/ECONNREFUSED|ETIMEDOUT|timed out/i.test(err.message || err.code || '')) {
      err.isNetworkError = true;
    }
    throw err;
  }
}

function parseModelJson(text) {
  let s = String(text || '').trim();
  if (s.startsWith('```')) {
    s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  }
  const firstBrace = s.indexOf('{');
  const lastBrace = s.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    s = s.slice(firstBrace, lastBrace + 1);
  }
  return JSON.parse(s);
}

function clampScore(val, fallback = 75) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(100, Math.round(n)));
}

function normalizeResult(raw, langs) {
  const rawLangs = Array.isArray(raw && raw.languages) ? raw.languages : [];
  const mapped = langs.map((langName) => {
    const found =
      rawLangs.find((item) => String(item.language || '').toLowerCase() === langName.toLowerCase()) ||
      {};
    const code = String(found.code || `// Solution in ${langName}`).trim();
    return {
      language: langName,
      syntaxScore: clampScore(found.syntaxScore, 78),
      approachScore: clampScore(found.approachScore, 78),
      timeEfficiencyScore: clampScore(found.timeEfficiencyScore, 78),
      devVelocityScore: clampScore(found.devVelocityScore, 76),
      memoryScore: clampScore(found.memoryScore, 76),
      timeComplexity: String(found.timeComplexity || 'O(n)').slice(0, 32),
      spaceComplexity: String(found.spaceComplexity || 'O(n)').slice(0, 32),
      locEstimate: Math.max(1, Math.min(200, Number(found.locEstimate) || code.split('\n').length)),
      syntaxNote: String(found.syntaxNote || `Idiomatic ${langName} syntax.`).slice(0, 220),
      approachNote: String(found.approachNote || `Standard ${langName} library approach.`).slice(0, 220),
      efficiencyNote: String(found.efficiencyNote || `Balanced runtime and memory trade-offs.`).slice(0, 220),
      code
    };
  });

  let best = String((raw && raw.bestLanguage) || '').trim();
  const match = mapped.find((m) => m.language.toLowerCase() === best.toLowerCase());
  if (!match) {
    const scored = [...mapped].sort(
      (a, b) =>
        b.syntaxScore + b.approachScore + b.timeEfficiencyScore -
        (a.syntaxScore + a.approachScore + a.timeEfficiencyScore)
    );
    best = scored[0].language;
  } else {
    best = match.language;
  }

  const startLang = mapped[0];
  const bestLangObj = mapped.find((m) => m.language === best) || mapped[0];
  const locSaved =
    startLang && bestLangObj && startLang.language !== bestLangObj.language && startLang.locEstimate > bestLangObj.locEstimate
      ? `The same ${startLang.language} logic can be written in ${best} in ~${bestLangObj.locEstimate} lines instead of ${startLang.locEstimate} (${Math.round(((startLang.locEstimate - bestLangObj.locEstimate) / startLang.locEstimate) * 100)}% less boilerplate).`
      : `${best} expresses this solution with high clarity (~${bestLangObj.locEstimate} LOC) and ${bestLangObj.timeComplexity} efficiency.`;

  return {
    title: String((raw && raw.title) || 'Multi-Language Problem Analysis').slice(0, 90),
    directAnswer: String(
      (raw && raw.directAnswer) ||
        'Solved using the optimal algorithmic approach and compared across syntax, paradigm, and time efficiency.'
    ).slice(0, 600),
    bestLanguage: best,
    whyBest: String(
      (raw && raw.whyBest) ||
        `${best} provides the clearest balance of concise syntax, built-in abstractions, and time efficiency.`
    ).slice(0, 360),
    succinctnessVerdict: String((raw && raw.succinctnessVerdict) || locSaved).slice(0, 260),
    languages: mapped
  };
}

function buildUserPrompt(question, codeSnippet, langs, hasImages = false) {
  const maxQ = Number(process.env.MAX_QUESTION_CHARS) || 1200;
  const q = String(question || '').trim().slice(0, maxQ);
  const c = String(codeSnippet || '').trim().slice(0, 2000);
  let prompt = `Question: ${q}\nLanguages: ${langs.join(', ')}`;
  if (c) prompt += `\nCode:\n${c}`;
  if (hasImages) {
    prompt += '\nNote: Read and transcribe the code from the attached screenshot(s) accurately before comparing.';
  }
  return prompt;
}

async function callGemini(model, userPrompt, maxOutputTokens, images = [], signal = null) {
  const apiKey = secrets.get('GEMINI_API_KEY');
  const cleanModel = String(model || '').trim().replace(/^models\//i, '');
  const encodedModel = encodeURIComponent(cleanModel);
  const encodedKey = encodeURIComponent(apiKey);

  // Default to Google AI Studio (generativelanguage.googleapis.com) first;
  // fall back to Vertex AI Express Mode (aiplatform.googleapis.com) if needed.
  const preferVertex = String(process.env.GEMINI_USE_VERTEX || '').toLowerCase() === 'true';
  const aiStudioUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodedModel}:generateContent?key=${encodedKey}`;
  const vertexExpressUrl = `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodedModel}:generateContent?key=${encodedKey}`;
  const primaryEndpoint = preferVertex ? vertexExpressUrl : aiStudioUrl;
  const secondaryEndpoint = preferVertex ? aiStudioUrl : vertexExpressUrl;

  const userParts = [{ text: userPrompt }];
  if (Array.isArray(images)) {
    for (const img of images) {
      if (img && img.mimeType && img.data) {
        userParts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
      }
    }
  }

  const isGemini3 = /gemini-3/i.test(cleanModel);
  const buildBody = ({ withThinking, withTemperature }) => {
    const generationConfig = {
      maxOutputTokens,
      responseMimeType: 'application/json'
    };
    if (withTemperature && !isGemini3) {
      generationConfig.temperature = 0.2;
    }
    if (withThinking) {
      if (isGemini3) {
        generationConfig.thinkingConfig = { thinkingLevel: 'MINIMAL' };
      } else if (/2\.5|thinking/i.test(cleanModel)) {
        generationConfig.thinkingConfig = { thinkingBudget: 0 };
      }
    }
    return {
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: userParts }],
      generationConfig
    };
  };

  async function requestEndpoint(url) {
    try {
      return await postJson(url, {}, buildBody({ withThinking: true, withTemperature: true }), 45000, signal);
    } catch (err) {
      if (err && err.isAborted) throw err;
      if (/thinking|temperature/i.test(err.message)) {
        return await postJson(url, {}, buildBody({
          withThinking: !/thinking/i.test(err.message),
          withTemperature: !/temperature/i.test(err.message)
        }), 45000, signal);
      }
      throw err;
    }
  }

  let data;
  try {
    data = await requestEndpoint(primaryEndpoint);
  } catch (err) {
    if (err && err.isAborted) throw err;
    if (/HTTP 401|HTTP 403|HTTP 404|API_KEY|not supported/i.test(err.message)) {
      data = await requestEndpoint(secondaryEndpoint);
    } else {
      throw err;
    }
  }

  const text =
    data.candidates &&
    data.candidates[0] &&
    data.candidates[0].content &&
    data.candidates[0].content.parts &&
    data.candidates[0].content.parts.map((p) => p.text || '').join('');

  if (!text) throw new Error('Empty response returned by Gemini API');

  const parsed = parseModelJson(text);
  const usage = data.usageMetadata || {};
  return {
    parsed,
    tokens: {
      prompt: usage.promptTokenCount || 0,
      completion: usage.candidatesTokenCount || 0,
      total:
        usage.totalTokenCount ||
        (usage.promptTokenCount || 0) + (usage.candidatesTokenCount || 0)
    }
  };
}

async function callOpenAI(model, userPrompt, maxOutputTokens, images = [], signal = null) {
  const apiKey = secrets.get('OPENAI_API_KEY');
  const baseUrl = (secrets.get('OPENAI_BASE_URL') || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const endpoint = `${baseUrl}/chat/completions`;

  const hasImgs = Array.isArray(images) && images.length > 0;
  const userContent = hasImgs
    ? [
        { type: 'text', text: userPrompt },
        ...images
          .filter((img) => img && img.mimeType && img.data)
          .map((img) => ({
            type: 'image_url',
            image_url: { url: `data:${img.mimeType};base64,${img.data}` }
          }))
      ]
    : userPrompt;

  const body = {
    model,
    temperature: 0.2,
    max_tokens: maxOutputTokens,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userContent }
    ]
  };

  const data = await postJson(endpoint, { Authorization: `Bearer ${apiKey}` }, body, 45000, signal);

  const text =
    data.choices &&
    data.choices[0] &&
    data.choices[0].message &&
    data.choices[0].message.content;

  if (!text) throw new Error('Empty response returned by OpenAI-compatible API');

  const parsed = parseModelJson(text);
  const usage = data.usage || {};
  return {
    parsed,
    tokens: {
      prompt: usage.prompt_tokens || 0,
      completion: usage.completion_tokens || 0,
      total: usage.total_tokens || (usage.prompt_tokens || 0) + (usage.completion_tokens || 0)
    }
  };
}

// Curated offline algorithmic engine for immediate testing before an API key is configured
function runOfflineAnalyzer(question, langs, codeSnippet = '') {
  const qLower = String(question || '').toLowerCase();

  const templates = {
    twoSum: {
      match: /two\s*sum|pair.*sum|target\s*sum/,
      title: 'Two Sum in O(n) via Hash Lookup',
      directAnswer:
        'Iterate once while recording each seen value and its index in a hash table. At each element x, verify whether (target - x) was previously indexed in O(1) average time.',
      bestLanguage: 'Python',
      whyBest:
        'Python combines dictionary literals and enumerate() into 7 concise lines with zero type boilerplate.',
      snippets: {
        Python: {
          syntaxScore: 96, approachScore: 95, timeEfficiencyScore: 86, devVelocityScore: 98, memoryScore: 82,
          timeComplexity: 'O(n)', spaceComplexity: 'O(n)', locEstimate: 7,
          syntaxNote: 'Tuple unpacking with enumerate() and dict lookup keeps the loop minimal.',
          approachNote: 'Single-pass complement dictionary avoids sorting or nested loops.',
          efficiencyNote: 'O(n) time via C-backed hash table with low setup overhead.',
          code: `def two_sum(nums, target):\n    seen = {}\n    for i, num in enumerate(nums):\n        need = target - num\n        if need in seen:\n            return [seen[need], i]\n        seen[num] = i`
        },
        Java: {
          syntaxScore: 72, approachScore: 88, timeEfficiencyScore: 93, devVelocityScore: 74, memoryScore: 84,
          timeComplexity: 'O(n)', spaceComplexity: 'O(n)', locEstimate: 11,
          syntaxNote: 'Requires explicit HashMap generics and array allocation.',
          approachNote: 'Single-pass HashMap lookup with compile-time type safety.',
          efficiencyNote: 'JIT-compiled primitives deliver high sustained throughput.',
          code: `public int[] twoSum(int[] nums, int target) {\n    Map<Integer, Integer> seen = new HashMap<>();\n    for (int i = 0; i < nums.length; i++) {\n        int need = target - nums[i];\n        if (seen.containsKey(need)) {\n            return new int[]{seen.get(need), i};\n        }\n        seen.put(nums[i], i);\n    }\n    return new int[]{};\n}`
        },
        'Node.js': {
          syntaxScore: 90, approachScore: 92, timeEfficiencyScore: 90, devVelocityScore: 93, memoryScore: 83,
          timeComplexity: 'O(n)', spaceComplexity: 'O(n)', locEstimate: 8,
          syntaxNote: 'ES6 Map and concise array literals keep syntax clean.',
          approachNote: 'Map avoids Object prototype key collisions in a single pass.',
          efficiencyNote: 'V8 hidden-class optimization yields fast O(n) execution.',
          code: `function twoSum(nums, target) {\n  const seen = new Map();\n  for (let i = 0; i < nums.length; i++) {\n    const need = target - nums[i];\n    if (seen.has(need)) return [seen.get(need), i];\n    seen.set(nums[i], i);\n  }\n  return [];\n}`
        }
      }
    },
    asyncScrape: {
      match: /concurrent|parallel|async|scrape|fetch|http|api|endpoint/,
      title: 'Concurrent HTTP Fetching with Non-Blocking I/O',
      directAnswer:
        'Dispatch independent network requests concurrently using event-loop promises or lightweight goroutines so total latency tracks the slowest call rather than their sum.',
      bestLanguage: 'Node.js',
      whyBest:
        'Node.js has native fetch and Promise.all() built directly into the runtime without thread pool configuration.',
      snippets: {
        'Node.js': {
          syntaxScore: 94, approachScore: 96, timeEfficiencyScore: 92, devVelocityScore: 96, memoryScore: 88,
          timeComplexity: 'O(1) batch latency', spaceComplexity: 'O(n)', locEstimate: 6,
          syntaxNote: 'Native async/await + Promise.all needs zero concurrency boilerplate.',
          approachNote: 'Single-threaded event loop multiplexes sockets asynchronously.',
          efficiencyNote: 'Minimal per-request memory overhead for I/O-bound workloads.',
          code: `async function fetchAll(urls) {\n  return Promise.all(\n    urls.map(async (url) => (await fetch(url)).json())\n  );\n}`
        },
        Go: {
          syntaxScore: 84, approachScore: 97, timeEfficiencyScore: 98, devVelocityScore: 86, memoryScore: 95,
          timeComplexity: 'O(1) batch latency', spaceComplexity: 'O(n)', locEstimate: 16,
          syntaxNote: 'Explicit err handling adds lines; goroutine launch is one keyword.',
          approachNote: 'Goroutines + WaitGroup scale seamlessly across CPU cores.',
          efficiencyNote: 'Lightweight goroutine stacks support high concurrency with low per-task RAM.',
          code: `func fetchAll(urls []string) [][]byte {\n    var wg sync.WaitGroup\n    out := make([][]byte, len(urls))\n    for i, u := range urls {\n        wg.Add(1)\n        go func(idx int, url string) {\n            defer wg.Done()\n            if resp, err := http.Get(url); err == nil {\n                defer resp.Body.Close()\n                out[idx], _ = io.ReadAll(resp.Body)\n            }\n        }(i, u)\n    }\n    wg.Wait()\n    return out\n}`
        },
        Python: {
          syntaxScore: 91, approachScore: 88, timeEfficiencyScore: 85, devVelocityScore: 90, memoryScore: 84,
          timeComplexity: 'O(1) batch latency', spaceComplexity: 'O(n)', locEstimate: 9,
          syntaxNote: 'ThreadPoolExecutor.map expresses parallel fetching in 3 lines.',
          approachNote: 'Standard library threads overlap blocking socket waits cleanly.',
          efficiencyNote: 'I/O wait releases the GIL, though OS threads cost more RAM.',
          code: `from concurrent.futures import ThreadPoolExecutor\nimport urllib.request\n\ndef fetch_one(url):\n    with urllib.request.urlopen(url, timeout=10) as r:\n        return r.read().decode()\n\ndef fetch_all(urls):\n    with ThreadPoolExecutor(max_workers=8) as ex:\n        return list(ex.map(fetch_one, urls))`
        },
        Java: {
          syntaxScore: 76, approachScore: 86, timeEfficiencyScore: 94, devVelocityScore: 75, memoryScore: 82,
          timeComplexity: 'O(1) batch latency', spaceComplexity: 'O(n)', locEstimate: 10,
          syntaxNote: 'CompletableFuture chains are noticeably heavier than async/await.',
          approachNote: 'HttpClient.sendAsync or Java 21 Virtual Threads scale cleanly.',
          efficiencyNote: 'Strong JVM throughput under sustained concurrent load.',
          code: `List<String> fetchAll(List<String> urls) {\n    HttpClient client = HttpClient.newHttpClient();\n    var futures = urls.stream()\n        .map(u -> client.sendAsync(\n            HttpRequest.newBuilder(URI.create(u)).build(),\n            HttpResponse.BodyHandlers.ofString())\n            .thenApply(HttpResponse::body))\n        .toList();\n    return futures.stream().map(CompletableFuture::join).toList();\n}`
        }
      }
    },
    lruCache: {
      match: /lru\s*cache|least\s*recently\s*used/,
      title: 'O(1) LRU Cache via Ordered Map',
      directAnswer:
        'Combine a hash map for O(1) key lookup with a doubly linked list (or insertion-ordered map) to move accessed keys to the most-recent position and evict the oldest entry.',
      bestLanguage: 'Python',
      whyBest:
        'Python’s standard library provides OrderedDict (and dict preserves insertion order), turning a 40-line pointer structure into 12 clean lines.',
      snippets: {
        Python: {
          syntaxScore: 97, approachScore: 96, timeEfficiencyScore: 86, devVelocityScore: 98, memoryScore: 84,
          timeComplexity: 'O(1)', spaceComplexity: 'O(cap)', locEstimate: 12,
          syntaxNote: 'OrderedDict.move_to_end and popitem eliminate manual node pointers.',
          approachNote: 'Standard library linked-hash map guarantees O(1) order updates.',
          efficiencyNote: 'C-implemented OrderedDict keeps constant factors very low.',
          code: `from collections import OrderedDict\n\nclass LRUCache:\n    def __init__(self, cap: int):\n        self.cap = cap\n        self.cache = OrderedDict()\n\n    def get(self, key: int) -> int:\n        if key not in self.cache: return -1\n        self.cache.move_to_end(key)\n        return self.cache[key]\n\n    def put(self, key: int, val: int) -> None:\n        if key in self.cache: self.cache.move_to_end(key)\n        self.cache[key] = val\n        if len(self.cache) > self.cap:\n            self.cache.popitem(last=False)`
        },
        Java: {
          syntaxScore: 84, approachScore: 92, timeEfficiencyScore: 94, devVelocityScore: 85, memoryScore: 85,
          timeComplexity: 'O(1)', spaceComplexity: 'O(cap)', locEstimate: 13,
          syntaxNote: 'Subclassing LinkedHashMap(cap, 0.75f, true) is unusually concise.',
          approachNote: 'Built-in access-order mode handles LRU eviction automatically.',
          efficiencyNote: 'Fast JVM execution; wrap with Collections.synchronizedMap if threaded.',
          code: `class LRUCache extends LinkedHashMap<Integer, Integer> {\n    private final int cap;\n    LRUCache(int cap) {\n        super(cap, 0.75f, true);\n        this.cap = cap;\n    }\n    public int get(int key) {\n        return super.getOrDefault(key, -1);\n    }\n    protected boolean removeEldestEntry(Map.Entry<Integer, Integer> e) {\n        return size() > cap;\n    }\n}`
        },
        'Node.js': {
          syntaxScore: 92, approachScore: 94, timeEfficiencyScore: 90, devVelocityScore: 94, memoryScore: 86,
          timeComplexity: 'O(1)', spaceComplexity: 'O(cap)', locEstimate: 14,
          syntaxNote: 'ES6 Map preserves insertion order with minimal class syntax.',
          approachNote: 'Delete-and-reinsert refreshes recency; keys().next() finds oldest.',
          efficiencyNote: 'V8 Map operations execute in O(1) amortized time.',
          code: `class LRUCache {\n  constructor(cap) {\n    this.cap = cap;\n    this.map = new Map();\n  }\n  get(key) {\n    if (!this.map.has(key)) return -1;\n    const val = this.map.get(key);\n    this.map.delete(key);\n    this.map.set(key, val);\n    return val;\n  }\n  put(key, val) {\n    if (this.map.has(key)) this.map.delete(key);\n    this.map.set(key, val);\n    if (this.map.size > this.cap) {\n      this.map.delete(this.map.keys().next().value);\n    }\n  }\n}`
        },
        'C++': {
          syntaxScore: 70, approachScore: 88, timeEfficiencyScore: 99, devVelocityScore: 68, memoryScore: 96,
          timeComplexity: 'O(1)', spaceComplexity: 'O(cap)', locEstimate: 19,
          syntaxNote: 'Requires std::list iterators inside unordered_map.',
          approachNote: 'list::splice moves nodes in O(1) without memory reallocation.',
          efficiencyNote: 'Zero GC overhead and minimal memory footprint.',
          code: `class LRUCache {\n  int cap;\n  list<pair<int,int>> order;\n  unordered_map<int, list<pair<int,int>>::iterator> pos;\npublic:\n  LRUCache(int c) : cap(c) {}\n  int get(int k) {\n    auto it = pos.find(k);\n    if (it == pos.end()) return -1;\n    order.splice(order.begin(), order, it->second);\n    return it->second->second;\n  }\n  void put(int k, int v) {\n    if (pos.count(k)) { order.erase(pos[k]); }\n    else if ((int)order.size() == cap) { pos.erase(order.back().first); order.pop_back(); }\n    order.emplace_front(k, v);\n    pos[k] = order.begin();\n  }\n};`
        }
      }
    },
    csvStream: {
      match: /csv|stream|group|aggregat|filter.*row|parse.*file/,
      title: 'Streaming CSV Filter & Category Aggregation',
      directAnswer:
        'Stream the file line-by-line rather than loading everything into memory, accumulating category totals in a hash map as qualifying rows pass through.',
      bestLanguage: 'Python',
      whyBest:
        'Python includes csv.DictReader and defaultdict in its standard library, making streaming aggregation terse and readable.',
      snippets: {
        Python: {
          syntaxScore: 97, approachScore: 95, timeEfficiencyScore: 83, devVelocityScore: 98, memoryScore: 90,
          timeComplexity: 'O(n)', spaceComplexity: 'O(k) categories', locEstimate: 9,
          syntaxNote: 'Context manager + csv.DictReader + defaultdict eliminate boilerplate.',
          approachNote: 'Generator-based file iteration keeps memory constant O(k).',
          efficiencyNote: 'Streaming iteration handles large files with bounded memory; C-backed csv module.',
          code: `import csv\nfrom collections import defaultdict\n\ndef sum_by_category(path, min_val):\n    totals = defaultdict(float)\n    with open(path, newline='') as f:\n        for row in csv.DictReader(f):\n            val = float(row['amount'])\n            if val >= min_val:\n                totals[row['category']] += val\n    return dict(totals)`
        },
        Java: {
          syntaxScore: 75, approachScore: 89, timeEfficiencyScore: 94, devVelocityScore: 76, memoryScore: 92,
          timeComplexity: 'O(n)', spaceComplexity: 'O(k) categories', locEstimate: 11,
          syntaxNote: 'Files.lines + Collectors.groupingBy is expressive but verbose.',
          approachNote: 'Try-with-resources streams lines lazily without buffering the file.',
          efficiencyNote: 'JIT-compiled string splitting and primitive summing scale well.',
          code: `Map<String, Double> sumByCategory(Path path, double minVal) throws IOException {\n    try (var lines = Files.lines(path)) {\n        return lines.skip(1)\n            .map(l -> l.split(","))\n            .filter(c -> Double.parseDouble(c[2]) >= minVal)\n            .collect(Collectors.groupingBy(\n                c -> c[1],\n                Collectors.summingDouble(c -> Double.parseDouble(c[2]))));\n    }\n}`
        },
        'Node.js': {
          syntaxScore: 89, approachScore: 91, timeEfficiencyScore: 90, devVelocityScore: 90, memoryScore: 91,
          timeComplexity: 'O(n)', spaceComplexity: 'O(k) categories', locEstimate: 12,
          syntaxNote: 'for-await-of over readline.createInterface reads cleanly.',
          approachNote: 'Async iterator streams lines incrementally with low RAM.',
          efficiencyNote: 'Non-blocking I/O handles large files efficiently.',
          code: `const fs = require('fs');\nconst readline = require('readline');\n\nasync function sumByCategory(path, minVal) {\n  const totals = new Map();\n  const rl = readline.createInterface({ input: fs.createReadStream(path) });\n  for await (const line of rl) {\n    const [id, cat, amt] = line.split(',');\n    const val = Number(amt);\n    if (val >= minVal) totals.set(cat, (totals.get(cat) || 0) + val);\n  }\n  return Object.fromEntries(totals);\n}`
        }
      }
    }
  };

  let matched = null;
  const combinedText = `${qLower} ${String(codeSnippet || '').toLowerCase()}`;
  for (const key of Object.keys(templates)) {
    if (templates[key].match.test(combinedText)) {
      matched = templates[key];
      break;
    }
  }

  const profileDefaults = {
    Python: { syntaxScore: 95, approachScore: 92, timeEfficiencyScore: 78, devVelocityScore: 97, memoryScore: 76, timeComplexity: 'O(n)', spaceComplexity: 'O(n)', locEstimate: 6 },
    Java: { syntaxScore: 72, approachScore: 85, timeEfficiencyScore: 92, devVelocityScore: 74, memoryScore: 80, timeComplexity: 'O(n)', spaceComplexity: 'O(n)', locEstimate: 14 },
    'Node.js': { syntaxScore: 89, approachScore: 90, timeEfficiencyScore: 88, devVelocityScore: 92, memoryScore: 81, timeComplexity: 'O(n)', spaceComplexity: 'O(n)', locEstimate: 8 },
    C: { syntaxScore: 54, approachScore: 76, timeEfficiencyScore: 100, devVelocityScore: 52, memoryScore: 100, timeComplexity: 'O(n)', spaceComplexity: 'O(1)-O(n)', locEstimate: 24 },
    'C++': { syntaxScore: 68, approachScore: 84, timeEfficiencyScore: 99, devVelocityScore: 66, memoryScore: 98, timeComplexity: 'O(n)', spaceComplexity: 'O(1)-O(n)', locEstimate: 16 },
    Go: { syntaxScore: 84, approachScore: 90, timeEfficiencyScore: 96, devVelocityScore: 86, memoryScore: 94, timeComplexity: 'O(n)', spaceComplexity: 'O(n)', locEstimate: 11 },
    Rust: { syntaxScore: 74, approachScore: 93, timeEfficiencyScore: 99, devVelocityScore: 72, memoryScore: 99, timeComplexity: 'O(n)', spaceComplexity: 'O(n)', locEstimate: 12 },
    'C#': { syntaxScore: 82, approachScore: 88, timeEfficiencyScore: 92, devVelocityScore: 84, memoryScore: 84, timeComplexity: 'O(n)', spaceComplexity: 'O(n)', locEstimate: 11 },
    Ruby: { syntaxScore: 94, approachScore: 90, timeEfficiencyScore: 74, devVelocityScore: 95, memoryScore: 75, timeComplexity: 'O(n)', spaceComplexity: 'O(n)', locEstimate: 6 },
    TypeScript: { syntaxScore: 88, approachScore: 92, timeEfficiencyScore: 88, devVelocityScore: 90, memoryScore: 81, timeComplexity: 'O(n)', spaceComplexity: 'O(n)', locEstimate: 8 },
    Kotlin: { syntaxScore: 88, approachScore: 91, timeEfficiencyScore: 91, devVelocityScore: 88, memoryScore: 82, timeComplexity: 'O(n)', spaceComplexity: 'O(n)', locEstimate: 9 },
    Swift: { syntaxScore: 87, approachScore: 90, timeEfficiencyScore: 93, devVelocityScore: 86, memoryScore: 86, timeComplexity: 'O(n)', spaceComplexity: 'O(n)', locEstimate: 9 },
    PHP: { syntaxScore: 80, approachScore: 82, timeEfficiencyScore: 80, devVelocityScore: 84, memoryScore: 78, timeComplexity: 'O(n)', spaceComplexity: 'O(n)', locEstimate: 9 },
    Dart: { syntaxScore: 85, approachScore: 88, timeEfficiencyScore: 89, devVelocityScore: 86, memoryScore: 82, timeComplexity: 'O(n)', spaceComplexity: 'O(n)', locEstimate: 10 },
    Scala: { syntaxScore: 86, approachScore: 92, timeEfficiencyScore: 90, devVelocityScore: 82, memoryScore: 80, timeComplexity: 'O(n)', spaceComplexity: 'O(n)', locEstimate: 8 },
    Elixir: { syntaxScore: 92, approachScore: 94, timeEfficiencyScore: 82, devVelocityScore: 90, memoryScore: 82, timeComplexity: 'O(n)', spaceComplexity: 'O(n)', locEstimate: 7 }
  };

  const snippetLines = String(codeSnippet || '').trim() ? String(codeSnippet).trim().split('\n').length : 0;

  if (matched) {
    const languages = langs.map((lang, idx) => {
      if (matched.snippets[lang]) return { language: lang, ...matched.snippets[lang] };
      const p = profileDefaults[lang] || profileDefaults.Python;
      return {
        language: lang,
        ...p,
        locEstimate: idx === 0 && snippetLines > 2 ? snippetLines : p.locEstimate,
        syntaxNote: `${lang} implements this pattern using standard collection primitives.`,
        approachNote: `Relies on ${lang}'s idiomatic standard library abstractions.`,
        efficiencyNote: `Delivers predictable ${p.timeComplexity} execution in ${lang}.`,
        code: idx === 0 && snippetLines > 2 ? String(codeSnippet).trim() : generateGenericStub(lang, question)
      };
    });
    const best = langs.includes(matched.bestLanguage) ? matched.bestLanguage : langs[0];
    const startObj = languages[0];
    const bestObj = languages.find((l) => l.language === best) || languages[0];
    const pctSaved = startObj.locEstimate > bestObj.locEstimate
      ? Math.round(((startObj.locEstimate - bestObj.locEstimate) / startObj.locEstimate) * 100)
      : 0;
    return {
      title: matched.title,
      directAnswer: matched.directAnswer,
      bestLanguage: best,
      whyBest: matched.whyBest,
      succinctnessVerdict:
        pctSaved > 10
          ? `The same ${startObj.language} logic can be written in ${best} in ${bestObj.locEstimate} lines instead of ${startObj.locEstimate} (${pctSaved}% more succinct).`
          : `${best} achieves the cleanest balance of expressiveness (${bestObj.locEstimate} LOC) and ${bestObj.timeComplexity} runtime efficiency.`,
      languages
    };
  }

  const languages = langs.map((lang, idx) => {
    const p = profileDefaults[lang] || profileDefaults.Python;
    const loc = idx === 0 && snippetLines > 2 ? snippetLines : p.locEstimate;
    return {
      language: lang,
      ...p,
      locEstimate: loc,
      syntaxNote: `${lang} scores ${p.syntaxScore}/100 for expressiveness and boilerplate ratio.`,
      approachNote: `${lang} favors ${lang === 'Python' || lang === 'Ruby' || lang === 'Elixir' ? 'high-level comprehensions & built-in collections' : lang === 'Rust' || lang === 'C++' || lang === 'C' ? 'explicit memory control & deterministic speed' : 'structured typed collections & standard algorithms'}.`,
      efficiencyNote: `Runtime profile: ${p.timeEfficiencyScore}/100 execution speed, ${p.memoryScore}/100 memory efficiency.`,
      code: idx === 0 && snippetLines > 2 ? String(codeSnippet).trim() : generateGenericStub(lang, question)
    };
  });

  const best = [...languages].sort(
    (a, b) =>
      b.syntaxScore + b.approachScore + b.timeEfficiencyScore -
      (a.syntaxScore + a.approachScore + a.timeEfficiencyScore)
  )[0].language;

  const startObj = languages[0];
  const bestObj = languages.find((l) => l.language === best) || languages[0];
  const pctSaved = startObj.locEstimate > bestObj.locEstimate
    ? Math.round(((startObj.locEstimate - bestObj.locEstimate) / startObj.locEstimate) * 100)
    : 0;

  return {
    title: snippetLines > 0 ? `${startObj.language} → ${best} Succinctness Comparison` : 'Multi-Language Succinctness Preview',
    directAnswer:
      snippetLines > 0
        ? `Analyzed your ${startObj.language} snippet (${snippetLines} lines). ${best} eliminates manual boilerplate using built-in abstractions while preserving clean asymptotic performance.`
        : 'Showing baseline multi-language comparison. Sign in with your configured API key for live AI synthesis of any arbitrary code or prompt.',
    bestLanguage: best,
    whyBest: `${best} expresses the equivalent logic in ~${bestObj.locEstimate} lines with higher readability and standard library ergonomics.`,
    succinctnessVerdict:
      pctSaved > 10
        ? `The same ${startObj.language} logic could be written in ${best} in ~${bestObj.locEstimate} lines instead of ${startObj.locEstimate} (${pctSaved}% more succinct).`
        : `${best} scores highest for succinctness and idiomatic clarity across the compared runtimes.`,
    languages
  };
}

function generateGenericStub(lang, question) {
  const shortQ = String(question || 'Equivalent succinct logic').replace(/\s+/g, ' ').slice(0, 56);
  switch (lang) {
    case 'Python':
      return `# ${shortQ}\ndef solve(items):\n    return [x for x in items if x is not None]`;
    case 'C':
      return `/* ${shortQ} */\n#include <stddef.h>\nsize_t solve(void **in, void **out, size_t n) {\n    size_t k = 0;\n    for (size_t i = 0; i < n; i++) if (in[i]) out[k++] = in[i];\n    return k;\n}`;
    case 'C++':
      return `// ${shortQ}\nauto solve(const std::vector<std::optional<int>>& v) {\n  std::vector<int> out;\n  for (auto x : v) if (x) out.push_back(*x);\n  return out;\n}`;
    case 'Java':
      return `// ${shortQ}\nList<Object> solve(List<Object> items) {\n    return items.stream().filter(Objects::nonNull).toList();\n}`;
    case 'Node.js':
      return `// ${shortQ}\nconst solve = (items) => items.filter((x) => x != null);`;
    case 'TypeScript':
      return `// ${shortQ}\nconst solve = <T>(items: (T | null | undefined)[]): T[] => items.filter((x): x is T => x != null);`;
    case 'Go':
      return `// ${shortQ}\nfunc solve[T comparable](items []T, zero T) []T {\n    out := make([]T, 0, len(items))\n    for _, v := range items { if v != zero { out = append(out, v) } }\n    return out\n}`;
    case 'Rust':
      return `// ${shortQ}\nfn solve<T>(items: Vec<Option<T>>) -> Vec<T> {\n    items.into_iter().flatten().collect()\n}`;
    case 'C#':
      return `// ${shortQ}\nIEnumerable<T> Solve<T>(IEnumerable<T?> items) => items.Where(x => x is not null)!;`;
    case 'Kotlin':
      return `// ${shortQ}\nfun <T : Any> solve(items: List<T?>): List<T> = items.filterNotNull()`;
    case 'Swift':
      return `// ${shortQ}\nfunc solve<T>(_ items: [T?]) -> [T] { items.compactMap { $0 } }`;
    case 'Ruby':
      return `# ${shortQ}\ndef solve(items)\n  items.compact\nend`;
    case 'PHP':
      return `// ${shortQ}\n$solve = fn(array $items): array => array_values(array_filter($items, fn($x) => $x !== null));`;
    case 'Dart':
      return `// ${shortQ}\nList<T> solve<T>(List<T?> items) => items.whereType<T>().toList();`;
    case 'Scala':
      return `// ${shortQ}\ndef solve[T](items: List[Option[T]]): List[T] = items.flatten`;
    case 'Elixir':
      return `# ${shortQ}\ndef solve(items), do: Enum.reject(items, &is_nil/1)`;
    default:
      return `// ${shortQ}\n// Equivalent implementation in ${lang}.`;
  }
}

const GEMINI_FALLBACK_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash'
];

function isTransientDemandError(msg) {
  return /high demand|overloaded|resource_exhausted|quota|rate limit|temporarily unavailable|try again later|HTTP 429|HTTP 500|HTTP 502|HTTP 503|HTTP 504/i.test(
    String(msg || '')
  );
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function callGeminiWithFallback(primaryModel, userPrompt, maxOutputTokens, images = [], signal = null) {
  const candidates = [];
  const pushUnique = (m) => {
    const clean = String(m || '').trim().replace(/^models\//i, '');
    if (clean && !candidates.includes(clean)) candidates.push(clean);
  };
  pushUnique(primaryModel);
  GEMINI_FALLBACK_CHAIN.forEach(pushUnique);

  let lastErr = null;
  for (let i = 0; i < candidates.length; i++) {
    if (signal && signal.aborted) {
      throw Object.assign(new Error('Request aborted'), { isAborted: true });
    }
    const modelName = candidates[i];
    try {
      const res = await callGemini(modelName, userPrompt, maxOutputTokens, images, signal);
      return { ...res, actualModel: modelName };
    } catch (err) {
      if (err && err.isAborted) throw err;
      lastErr = err;
      const errMsg = err && err.message ? err.message : '';
      // If a model rejects thinking/image, is retired, or experiences high demand/404, try the next fallback model
      const recoverable =
        isTransientDemandError(errMsg) ||
        /HTTP 404|not found|not supported|no longer available|deprecated|retired/i.test(errMsg);
      if (!recoverable || i === candidates.length - 1) {
        if (!recoverable) throw err;
      } else {
        await sleep(300);
      }
    }
  }
  throw lastErr || new Error('All Gemini models are currently unavailable.');
}

function scoreCandidateQuality(parsed, langs) {
  const rawLangs = Array.isArray(parsed && parsed.languages) ? parsed.languages : [];
  if (!rawLangs.length) return { score: 0, isComplete: false };

  let validLangs = 0;
  let substantiveCodeCount = 0;
  for (const langName of langs) {
    const item = rawLangs.find((x) => String(x && x.language || '').toLowerCase() === langName.toLowerCase());
    if (!item) continue;
    validLangs++;
    const code = String(item.code || '').trim();
    if (code && !/^\/\/\s*Solution in\b/i.test(code) && code.length >= 10) {
      substantiveCodeCount++;
    }
  }

  const coverageRatio = validLangs / Math.max(1, langs.length);
  const codeRatio = substantiveCodeCount / Math.max(1, langs.length);
  const hasNarrative =
    Boolean(parsed && String(parsed.directAnswer || '').trim().length >= 20) &&
    Boolean(parsed && String(parsed.whyBest || '').trim().length >= 15);
  const hasBestMatch = Boolean(
    parsed &&
      langs.some((l) => l.toLowerCase() === String(parsed.bestLanguage || '').trim().toLowerCase())
  );

  const score = Math.round(
    coverageRatio * 45 + codeRatio * 35 + (hasNarrative ? 12 : 0) + (hasBestMatch ? 8 : 0)
  );
  const isComplete = coverageRatio >= 0.85 && codeRatio >= 0.75 && hasNarrative;
  return { score, isComplete };
}

/**
 * Races Gemini and OpenAI concurrently when both keys are configured.
 * The first candidate that produces a complete, quality-validated response wins immediately
 * and aborts the slower request; if the first is incomplete/partial or fails, the second finishes.
 */
async function raceGeminiAndOpenAI({ geminiModel, openAiModel, userPrompt, maxOutputTokens, images = [], langs = [] }) {
  const geminiCtrl = new AbortController();
  const openaiCtrl = new AbortController();

  const tasks = [
    {
      provider: 'gemini',
      defaultModel: geminiModel,
      otherCtrl: openaiCtrl,
      run: () => callGeminiWithFallback(geminiModel, userPrompt, maxOutputTokens, images, geminiCtrl.signal)
    },
    {
      provider: 'openai',
      defaultModel: openAiModel,
      otherCtrl: geminiCtrl,
      run: () => callOpenAI(openAiModel, userPrompt, maxOutputTokens, images, openaiCtrl.signal)
    }
  ];

  return new Promise((resolve, reject) => {
    let settled = false;
    let remaining = tasks.length;
    let bestPartial = null;
    const errors = [];

    tasks.forEach((task) => {
      const t0 = Date.now();
      task
        .run()
        .then((res) => {
          if (settled) return;
          const latencyMs = Date.now() - t0;
          const modelUsed = res.actualModel || task.defaultModel;
          const quality = scoreCandidateQuality(res.parsed, langs);
          const candidate = {
            provider: task.provider,
            model: modelUsed,
            response: res,
            latencyMs,
            quality
          };

          if (quality.isComplete) {
            settled = true;
            task.otherCtrl.abort();
            resolve(candidate);
            return;
          }

          if (!bestPartial || quality.score > bestPartial.quality.score) {
            bestPartial = candidate;
          }
          remaining--;
          if (remaining === 0) {
            settled = true;
            if (bestPartial) resolve(bestPartial);
            else reject(errors[0] || new Error('No provider returned a valid response.'));
          }
        })
        .catch((err) => {
          if (settled) return;
          if (!err || !err.isAborted) errors.push(err);
          remaining--;
          if (remaining === 0) {
            settled = true;
            if (bestPartial) {
              resolve(bestPartial);
            } else {
              const combinedMsg = errors.map((e) => e && e.message).filter(Boolean).join(' | ');
              const finalErr = new Error(combinedMsg || 'Both Gemini and OpenAI requests failed.');
              finalErr.isNetworkError = errors.length > 0 && errors.every((e) => Boolean(e && e.isNetworkError));
              finalErr.allTransient = errors.length > 0 && errsAllTransient(errors);
              reject(finalErr);
            }
          }
        });
    });
  });
}

function errsAllTransient(errors) {
  return errors.every((e) => isTransientDemandError(e && e.message));
}

async function analyzeProgrammingQuestion({
  question,
  codeSnippet,
  primaryLanguage,
  targetLanguages,
  images = [],
  forceOffline = false
}) {
  const cleanImages = Array.isArray(images) ? images : [];
  const resolvedPrimary =
    !primaryLanguage || primaryLanguage === 'auto'
      ? detectCodeLanguage(codeSnippet || question, 'Python')
      : primaryLanguage;
  const langs = selectComparisonLanguages(resolvedPrimary, targetLanguages);
  const config = resolveProviderConfig();
  const baseMax = Number(process.env.MAX_OUTPUT_TOKENS) || 1400;
  const maxOutputTokens = Math.max(baseMax, Math.min(8192, langs.length * 340 + 500));

  if (forceOffline || config.provider === 'offline') {
    const result = runOfflineAnalyzer(question, langs, codeSnippet);
    if (cleanImages.length > 0) {
      result.title = 'Screenshot Analysis Requires Live Vision Key';
      result.directAnswer =
        'Screenshot OCR and multimodal code synthesis require a live GEMINI_API_KEY or OPENAI_API_KEY in your .env file. Below is a baseline multi-language template until your API key is active.';
    }
    return {
      result,
      provider: 'offline',
      model: 'wowcody-local-engine',
      tokens: { prompt: 0, completion: 0, total: 0 },
      latencyMs: 0,
      langs
    };
  }

  const userPrompt = buildUserPrompt(question, codeSnippet, langs, cleanImages.length > 0);
  const tStart = Date.now();
  let response;
  let actualProvider = config.provider;
  let actualModel = config.model;
  let latencyMs = 0;

  try {
    if (config.provider === 'auto-race') {
      const winner = await raceGeminiAndOpenAI({
        geminiModel: config.geminiModel,
        openAiModel: config.openAiModel,
        userPrompt,
        maxOutputTokens,
        images: cleanImages,
        langs
      });
      response = winner.response;
      actualProvider = winner.provider;
      actualModel = winner.model;
      latencyMs = winner.latencyMs;
    } else if (config.provider === 'gemini') {
      response = await callGeminiWithFallback(config.model, userPrompt, maxOutputTokens, cleanImages);
      actualModel = response.actualModel || config.model;
      latencyMs = Date.now() - tStart;
    } else {
      response = await callOpenAI(config.model, userPrompt, maxOutputTokens, cleanImages);
      latencyMs = Date.now() - tStart;
    }
  } catch (err) {
    // Try OpenAI backup if configured when single-provider Gemini fails
    const hasOpenAI = secrets.has('OPENAI_API_KEY');
    if (config.provider === 'gemini' && hasOpenAI && isTransientDemandError(err.message)) {
      const openAiModel = secrets.get('OPENAI_MODEL') || 'gpt-4o-mini';
      response = await callOpenAI(openAiModel, userPrompt, maxOutputTokens, cleanImages);
      actualProvider = 'openai';
      actualModel = openAiModel;
      latencyMs = Date.now() - tStart;
    } else if (
      err.allTransient ||
      isTransientDemandError(err.message) ||
      err.isNetworkError ||
      /no credits|billing|no longer available|deprecated|retired/i.test(String(err.message || ''))
    ) {
      // Seamless degraded fallback so high-demand spikes, billing limits, or retired models never block the user workflow
      const fallbackResult = runOfflineAnalyzer(question, langs, codeSnippet);
      fallbackResult.directAnswer =
        `[Local fallback — cloud API returned: ${secrets.redactText(err.message).slice(0, 140)}] ${fallbackResult.directAnswer}`;
      return {
        result: fallbackResult,
        provider: 'offline',
        model: 'wowcody-fallback-engine',
        tokens: { prompt: 0, completion: 0, total: 0 },
        latencyMs: Date.now() - tStart,
        fallbackNotice: `Cloud LLM unavailable (${secrets.redactText(err.message).slice(0, 120)}); showing instant local analysis.`,
        langs
      };
    } else {
      throw err;
    }
  }

  return {
    result: normalizeResult(response.parsed, langs),
    provider: actualProvider,
    model: actualModel,
    tokens: response.tokens,
    latencyMs,
    langs
  };
}

module.exports = {
  resolveProviderConfig,
  selectComparisonLanguages,
  detectCodeLanguage,
  analyzeProgrammingQuestion
};
