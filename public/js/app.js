(function () {
  const { escapeHtml, highlightCode, renderRadarChart } = window.WowCodyUI;

  const LANG_COLORS = {
    Python: '#3b82f6',
    Go: '#22d3ee',
    Rust: '#f97316',
    TypeScript: '#38bdf8',
    'Node.js': '#4ade80',
    Java: '#f59e0b',
    C: '#94a3b8',
    'C++': '#60a5fa',
    'C#': '#a78bfa',
    Kotlin: '#c084fc',
    Swift: '#fb7185',
    Ruby: '#f43f5e',
    PHP: '#818cf8',
    Dart: '#2dd4bf',
    Scala: '#ef4444',
    Elixir: '#d946ef'
  };

  const HOME_PRESETS = {
    c_filter: {
      lang: 'C',
      question: 'Filter positive numbers and compute their squares without manual buffer indexing.',
      code: `#include <stdio.h>\nint filter_pos_sq(const int *in, int n, int *out) {\n    int k = 0;\n    for (int i = 0; i < n; i++) {\n        if (in[i] > 0) {\n            out[k++] = in[i] * in[i];\n        }\n    }\n    return k;\n}`
    },
    java_map: {
      lang: 'Java',
      question: 'Find two indices in an array that sum to a target value in O(n) time.',
      code: `public int[] twoSum(int[] nums, int target) {\n    Map<Integer, Integer> seen = new HashMap<>();\n    for (int i = 0; i < nums.length; i++) {\n        int need = target - nums[i];\n        if (seen.containsKey(need)) return new int[]{seen.get(need), i};\n        seen.put(nums[i], i);\n    }\n    return new int[]{};\n}`
    },
    go_http: {
      lang: 'Go',
      question: 'Fetch multiple API endpoints concurrently with minimal boilerplate.',
      code: `func fetchAll(urls []string) [][]byte {\n    var wg sync.WaitGroup\n    out := make([][]byte, len(urls))\n    for i, u := range urls {\n        wg.Add(1)\n        go func(idx int, url string) {\n            defer wg.Done()\n            if r, err := http.Get(url); err == nil {\n                defer r.Body.Close()\n                out[idx], _ = io.ReadAll(r.Body)\n            }\n        }(i, u)\n    }\n    wg.Wait()\n    return out\n}`
    }
  };

  const state = {
    user: null,
    activeSurface: 'home',
    health: null,
    supportedLanguages: [
      'Python', 'Go', 'Rust', 'TypeScript', 'Node.js', 'Java', 'C', 'C++',
      'C#', 'Kotlin', 'Swift', 'Ruby', 'PHP', 'Dart', 'Scala', 'Elixir'
    ],
    selectedTargets: [],
    history: [],
    favoritesOnly: false,
    currentAnalysis: null,
    activeCodeLang: null,
    splitView: false,
    pendingVerifyEmail: '',
    homePreview: null,
    homePreviewLang: null,
    preferredLens: 'overview',
    activeLens: 'overview',
    metricFilter: 'all',
    scopeMode: 'all',
    attachedImages: []
  };

  const els = {
    headerNav: document.getElementById('header-nav'),
    openCmdBtn: document.getElementById('open-cmd-btn'),
    llmStatusPill: document.getElementById('llm-status-pill'),
    llmStatusText: document.getElementById('llm-status-text'),
    guestControls: document.getElementById('guest-controls'),
    openLoginBtn: document.getElementById('open-login-btn'),
    openSignupBtn: document.getElementById('open-signup-btn'),
    userControls: document.getElementById('user-controls'),
    viewSwitchBtn: document.getElementById('view-switch-btn'),
    accountBtn: document.getElementById('account-btn'),
    userAvatar: document.getElementById('user-avatar'),
    userNameLabel: document.getElementById('user-name-label'),
    logoutBtn: document.getElementById('logout-btn'),

    homeView: document.getElementById('home-view'),
    gridOverlay: document.getElementById('grid-overlay'),
    workspaceView: document.getElementById('workspace-view'),
    heroSigninBtn: document.getElementById('hero-signin-btn'),

    wipeCCode: document.getElementById('wipe-c-code'),
    wipePyCode: document.getElementById('wipe-py-code'),

    homePresets: document.getElementById('home-presets'),
    homeSourceLang: document.getElementById('home-source-lang'),
    homeDetectedBadge: document.getElementById('home-detected-badge'),
    homeCodeInput: document.getElementById('home-code-input'),
    homeAnalyzeBtn: document.getElementById('home-analyze-btn'),
    homeFullStudioBtn: document.getElementById('home-full-studio-btn'),
    homePreviewResult: document.getElementById('home-preview-result'),
    homeVerdictText: document.getElementById('home-verdict-text'),
    homeResultTabs: document.getElementById('home-result-tabs'),
    homeResultCode: document.getElementById('home-result-code'),

    authModal: document.getElementById('auth-modal'),
    closeAuthModal: document.getElementById('close-auth-modal'),
    authTabs: document.getElementById('auth-tabs'),
    authTabIndicator: document.getElementById('auth-tab-indicator'),
    authAlert: document.getElementById('auth-alert'),
    loginForm: document.getElementById('login-form'),
    loginEmail: document.getElementById('login-email'),
    loginPassword: document.getElementById('login-password'),
    signupForm: document.getElementById('signup-form'),
    signupName: document.getElementById('signup-name'),
    signupEmail: document.getElementById('signup-email'),
    signupLanguage: document.getElementById('signup-language'),
    signupPassword: document.getElementById('signup-password'),
    strengthBar: document.getElementById('password-strength-bar'),
    strengthHint: document.getElementById('password-strength-hint'),
    verifyForm: document.getElementById('verify-form'),
    verifyEmailLabel: document.getElementById('verify-email-label'),
    verifyCode: document.getElementById('verify-code'),
    otpSlots: Array.from(document.querySelectorAll('.otp-slot')),
    googleAuthWrap: document.getElementById('google-auth-wrap'),
    googleSigninBtn: document.getElementById('google-signin-btn'),
    otpVerifySection: document.getElementById('otp-verify-section'),
    firebaseVerifySection: document.getElementById('firebase-verify-section'),
    firebaseCheckVerifiedBtn: document.getElementById('firebase-check-verified-btn'),
    firebaseResendLinkBtn: document.getElementById('firebase-resend-link-btn'),
    firebaseBackBtn: document.getElementById('firebase-back-btn'),
    resendCodeBtn: document.getElementById('resend-code-btn'),
    backToAuthBtn: document.getElementById('back-to-auth-btn'),

    cmdModal: document.getElementById('cmd-modal'),
    cmdInput: document.getElementById('cmd-input'),
    cmdList: document.getElementById('cmd-list'),

    apiKeyBanner: document.getElementById('api-key-banner'),
    toggleSidebarBtn: document.getElementById('toggle-sidebar-btn'),
    historyCount: document.getElementById('history-count'),
    favFilterBtn: document.getElementById('fav-filter-btn'),
    historySearch: document.getElementById('history-search'),
    historyList: document.getElementById('history-list'),

    analyzeForm: document.getElementById('analyze-form'),
    unifiedEditorWrap: document.getElementById('unified-editor-wrap'),
    questionInput: document.getElementById('question-input'),
    composerAttachments: document.getElementById('composer-attachments'),
    screenshotFileInput: document.getElementById('screenshot-file-input'),
    attachScreenshotBtn: document.getElementById('attach-screenshot-btn'),
    charCounter: document.getElementById('char-counter'),
    estTokens: document.getElementById('est-tokens'),
    studioDetectedBadge: document.getElementById('studio-detected-badge'),
    primaryLangSelect: document.getElementById('primary-lang-select'),
    scopeSelector: document.getElementById('scope-selector'),
    customLangDrawer: document.getElementById('custom-lang-drawer'),
    clearTargetsBtn: document.getElementById('clear-targets-btn'),
    compareChips: document.getElementById('compare-chips'),
    focusSelector: document.getElementById('focus-selector'),
    analyzeError: document.getElementById('analyze-error'),
    analyzeSubmitBtn: document.getElementById('analyze-submit-btn'),
    analyzeBtnLabel: document.getElementById('analyze-btn-label'),
    loadingState: document.getElementById('loading-state'),

    resultsArena: document.getElementById('results-arena'),
    resultLensBar: document.getElementById('result-lens-bar'),
    lensTabIndicator: document.getElementById('lens-tab-indicator'),
    metricFilterRow: document.getElementById('metric-filter-row'),
    matrixTableWrap: document.getElementById('matrix-table-wrap'),
    resBestLang: document.getElementById('res-best-lang'),
    resTokenBadge: document.getElementById('res-token-badge'),
    resTitle: document.getElementById('res-title'),
    resSuccinctText: document.getElementById('res-succinct-text'),
    resDirectAnswer: document.getElementById('res-direct-answer'),
    resWhyBest: document.getElementById('res-why-best'),
    resRegenBtn: document.getElementById('res-regen-btn'),
    resFavBtn: document.getElementById('res-fav-btn'),
    exportMdBtn: document.getElementById('export-md-btn'),
    downloadMdBtn: document.getElementById('download-md-btn'),
    followupRow: document.getElementById('followup-row'),
    radarChartContainer: document.getElementById('radar-chart-container'),
    radarTooltip: document.getElementById('radar-tooltip'),
    radarLegend: document.getElementById('radar-legend'),
    pillarCards: document.getElementById('pillar-cards'),
    codeTabs: document.getElementById('code-tabs'),
    splitViewBtn: document.getElementById('split-view-btn'),
    copyCodeBtn: document.getElementById('copy-code-btn'),
    codeMetaStrip: document.getElementById('code-meta-strip'),
    singleCodePane: document.getElementById('single-code-pane'),
    splitCodePane: document.getElementById('split-code-pane'),
    splitLeftHead: document.getElementById('split-left-head'),
    splitRightHead: document.getElementById('split-right-head'),
    splitLeftCode: document.getElementById('split-left-code'),
    splitRightCode: document.getElementById('split-right-code'),
    codeDisplay: document.getElementById('code-display'),

    accountModal: document.getElementById('account-modal'),
    closeAccountModal: document.getElementById('close-account-modal'),
    modalAvatar: document.getElementById('modal-avatar'),
    modalName: document.getElementById('modal-name'),
    modalEmail: document.getElementById('modal-email'),
    statQueries: document.getElementById('stat-queries'),
    statCacheHits: document.getElementById('stat-cache-hits'),
    statDailyTokens: document.getElementById('stat-daily-tokens'),
    statTotalTokens: document.getElementById('stat-total-tokens'),
    budgetPctLabel: document.getElementById('budget-pct-label'),
    budgetBarFill: document.getElementById('budget-bar-fill'),
    modalPrefLang: document.getElementById('modal-pref-lang'),
    savePrefBtn: document.getElementById('save-pref-btn'),

    toast: document.getElementById('toast')
  };

  let toastTimer = null;

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    els.toast.classList.remove('is-visible');
    void els.toast.offsetWidth;
    els.toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.remove('is-visible');
      setTimeout(() => els.toast.classList.add('hidden'), 220);
    }, 3000);
  }

  function flashButtonCopied(btn, originalText, copiedText = 'Copied') {
    if (!btn) return;
    btn.textContent = copiedText;
    btn.classList.add('is-copied');
    setTimeout(() => {
      btn.textContent = originalText;
      btn.classList.remove('is-copied');
    }, 1600);
  }

  async function api(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      ...options
    });
    const data = await res.json().catch(() => ({ ok: false, error: 'Invalid server response' }));
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function detectLanguageClient(src) {
    const s = String(src || '');
    if (!s.trim()) return null;
    if (/#include\s*<|printf\s*\(|malloc\s*\(|free\s*\(|sizeof\s*\(/.test(s) && !/\bstd::|\bcout\b|\bvector\s*</.test(s)) return 'C';
    if (/#include\s*<|\bstd::|\bcout\b|\bvector\s*</.test(s)) return 'C++';
    if (/\bpackage\s+main\b|\bfunc\s+\w+\s*\(|\bfmt\.Print|\bchan\s+/.test(s)) return 'Go';
    if (/\bfn\s+\w+\s*\(|\blet\s+mut\b|\bprintln!\s*\(|\bimpl\b|\bVec</.test(s)) return 'Rust';
    if (/\bpublic\s+class\b|\bSystem\.out\.print|\bHashMap<|\bArrayList</.test(s)) return 'Java';
    if (/\bdef\s+\w+\s*\(.*\):|\bimport\s+\w+|\belif\b|\benumerate\(/.test(s)) return 'Python';
    if (/:\s*(?:string|number|boolean)\b|\binterface\s+\w+|\btype\s+\w+\s*=/.test(s)) return 'TypeScript';
    if (/\bconst\s+\w+\s*=\s*require\(|\basync\s+function\b|\bPromise\.all\(/.test(s)) return 'Node.js';
    if (/\bnamespace\s+\w+|\bConsole\.WriteLine|\bIEnumerable</.test(s)) return 'C#';
    if (/\bfun\s+\w+\s*\(|\bval\s+\w+\s*=/.test(s)) return 'Kotlin';
    if (/\bimport\s+Foundation|\bguard\s+let\b/.test(s)) return 'Swift';
    if (/<\?php|\$\w+\s*=/.test(s)) return 'PHP';
    if (/\bdefmodule\s+\w+|\|\>\s*\w+/.test(s)) return 'Elixir';
    if (/\bputs\s+|\bdef\s+\w+/.test(s)) return 'Ruby';
    return null;
  }

  function updateDetectedBadges() {
    if (els.homeCodeInput && els.homeDetectedBadge) {
      const lang = detectLanguageClient(els.homeCodeInput.value);
      els.homeDetectedBadge.textContent = lang ? `Detected: ${lang}` : 'Paste Code';
    }
    if (els.questionInput && els.studioDetectedBadge) {
      const val = els.questionInput.value;
      const lang = detectLanguageClient(val);
      if (state.attachedImages.length > 0 && !lang) {
        els.studioDetectedBadge.textContent = `${state.attachedImages.length} screenshot${state.attachedImages.length > 1 ? 's' : ''} · Vision OCR`;
      } else {
        els.studioDetectedBadge.textContent = lang
          ? `Detected: ${lang}`
          : val.trim()
          ? 'Prompt'
          : 'Auto-detect';
      }
    }
  }

  // --- Command Palette (Ctrl+K) ---

  function getCommands() {
    const cmds = [
      {
        title: 'Load C → Python Succinctness Preset',
        hint: 'Preset',
        action: () => {
          if (state.user && state.activeSurface === 'workspace') {
            els.questionInput.value = HOME_PRESETS.c_filter.code;
            els.primaryLangSelect.value = 'C';
            renderCompareChips();
            updateTokenEstimate();
            updateDetectedBadges();
          } else {
            els.homeSourceLang.value = 'C';
            els.homeCodeInput.value = HOME_PRESETS.c_filter.code;
            updateDetectedBadges();
            const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
            window.scrollTo({ top: maxScroll * 0.94, behavior: 'smooth' });
            runHomePreview();
          }
        }
      },
      {
        title: 'Jump to Live Code Analyzer (Home Stage)',
        hint: 'Navigate',
        action: () => {
          state.activeSurface = 'home';
          applyAuthUI();
          requestAnimationFrame(() => {
            const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
            window.scrollTo({ top: maxScroll * 0.94, behavior: 'smooth' });
          });
        }
      }
    ];

    if (state.user) {
      cmds.unshift(
        {
          title: state.activeSurface === 'workspace' ? 'Switch to 3D Bronze Stage' : 'Open AI Studio Workbench',
          hint: 'View',
          action: () => {
            state.activeSurface = state.activeSurface === 'workspace' ? 'home' : 'workspace';
            applyAuthUI();
          }
        },
        {
          title: 'Open Account & Token Telemetry',
          hint: 'Account',
          action: () => {
            updateAccountModalStats();
            els.accountModal.classList.remove('hidden');
          }
        },
        {
          title: 'Toggle Saved History Drawer',
          hint: 'Studio',
          action: () => {
            if (state.activeSurface !== 'workspace') {
              state.activeSurface = 'workspace';
              applyAuthUI();
            }
            els.workspaceView.classList.toggle('sidebar-collapsed');
          }
        }
      );
    } else {
      cmds.unshift(
        { title: 'Sign In with Verified Email', hint: 'Auth', action: () => openAuthModal('login') },
        { title: 'Create Verified Account (Gmail / Email)', hint: 'Auth', action: () => openAuthModal('signup') }
      );
    }
    return cmds;
  }

  function renderCmdList(query = '') {
    const q = query.trim().toLowerCase();
    const list = getCommands().filter((c) => c.title.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q));
    if (!list.length) {
      els.cmdList.innerHTML = `<div class="empty-history">No matching commands.</div>`;
      return;
    }
    els.cmdList.innerHTML = list
      .map(
        (c, i) => `
          <button type="button" class="cmd-item" data-cmd-idx="${i}">
            <span>${escapeHtml(c.title)}</span>
            <span class="cmd-hint">${escapeHtml(c.hint)}</span>
          </button>
        `
      )
      .join('');
    els.cmdList._filtered = list;
  }

  function openCmdModal() {
    els.cmdInput.value = '';
    renderCmdList('');
    els.cmdModal.classList.remove('hidden');
    setTimeout(() => els.cmdInput.focus(), 40);
  }

  function closeCmdModal() {
    els.cmdModal.classList.add('hidden');
  }

  // --- Home Slide 2 & Slide 4 ---

  function renderWipeShowcase() {
    if (els.wipeCCode) {
      els.wipeCCode.innerHTML = highlightCode(
        `int *seen = calloc(MAX, sizeof(int));\nfor (int i = 0; i < n; i++) {\n    int need = target - nums[i];\n    if (seen[need]) {\n        out[0] = seen[need] - 1; out[1] = i;\n        free(seen); return out;\n    }\n    seen[nums[i]] = i + 1;\n}`
      );
    }
    if (els.wipePyCode) {
      els.wipePyCode.innerHTML = highlightCode(
        `seen = {}\nfor i, x in enumerate(nums):\n    if target - x in seen: return [seen[target - x], i]\n    seen[x] = i`
      );
    }
    if (els.homeCodeInput && !els.homeCodeInput.value) {
      els.homeCodeInput.value = HOME_PRESETS.c_filter.code;
    }
    updateDetectedBadges();
  }

  function renderHomePreviewResult() {
    const preview = state.homePreview;
    if (!preview || !preview.result) return;
    const r = preview.result;
    const langs = r.languages || [];
    if (!langs.length) return;

    if (!langs.some((l) => l.language === state.homePreviewLang)) {
      state.homePreviewLang = r.bestLanguage || langs[0].language;
    }
    const activeObj = langs.find((l) => l.language === state.homePreviewLang) || langs[0];

    els.homePreviewResult.classList.remove('hidden');
    els.homeVerdictText.textContent = r.succinctnessVerdict || r.whyBest;
    els.homeResultTabs.innerHTML = langs
      .map((l) => {
        const isBest = l.language === r.bestLanguage;
        const active = l.language === activeObj.language;
        return `<button type="button" class="code-tab ${active ? 'active' : ''}" data-lang="${escapeHtml(l.language)}">${escapeHtml(l.language)}${isBest ? ' ★' : ''}</button>`;
      })
      .join('');
    els.homeResultCode.innerHTML = highlightCode(activeObj.code);
  }

  async function runHomePreview() {
    const codeSnippet = (els.homeCodeInput.value || '').trim();
    const primaryLanguage = els.homeSourceLang.value || 'auto';
    if (codeSnippet.length < 8) {
      showToast('Paste at least a few characters of code to analyze.');
      return;
    }
    els.homeAnalyzeBtn.disabled = true;
    try {
      const data = await api('/api/preview', {
        method: 'POST',
        body: JSON.stringify({ codeSnippet, primaryLanguage })
      });
      state.homePreview = data.preview;
      state.homePreviewLang = data.preview.result.bestLanguage;
      renderHomePreviewResult();
    } catch (err) {
      showToast(err.message);
    } finally {
      els.homeAnalyzeBtn.disabled = false;
    }
  }

  // --- Auth Modal & Real Gmail Verification UX ---

  function openAuthModal(mode = 'login') {
    if (state.user) {
      state.activeSurface = 'workspace';
      applyAuthUI();
      return;
    }
    switchAuthMode(mode);
    els.authModal.classList.remove('hidden');
    setTimeout(() => {
      if (mode === 'login' && els.loginEmail) els.loginEmail.focus();
      if (mode === 'signup' && els.signupName) els.signupName.focus();
    }, 60);
  }

  function closeAuthModal() {
    els.authModal.classList.add('hidden');
  }

  function syncOtpValue() {
    const code = els.otpSlots.map((slot) => slot.value.replace(/\D/g, '')).join('');
    els.verifyCode.value = code;
    els.otpSlots.forEach((slot) => {
      slot.classList.toggle('is-filled', Boolean(slot.value));
    });
    return code;
  }

  function clearOtpSlots() {
    els.otpSlots.forEach((slot) => {
      slot.value = '';
      slot.classList.remove('is-filled');
    });
    els.verifyCode.value = '';
  }

  function showAuthAlert(msg, type = 'error') {
    els.authAlert.textContent = msg;
    els.authAlert.className = `alert ${type}`;
    els.authAlert.classList.remove('hidden');
  }

  function clearAuthAlert() {
    els.authAlert.classList.add('hidden');
    els.authAlert.textContent = '';
  }

  let firebaseSdkPromise = null;

  async function ensureFirebaseAuth() {
    const fbCfg = state.health && state.health.firebase;
    if (!fbCfg || !fbCfg.enabled) return null;
    if (!firebaseSdkPromise) {
      firebaseSdkPromise = (async () => {
        const [{ initializeApp, getApps }, authMod] = await Promise.all([
          import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),
          import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js')
        ]);
        const app = getApps().length
          ? getApps()[0]
          : initializeApp({
              apiKey: fbCfg.apiKey,
              authDomain: fbCfg.authDomain,
              projectId: fbCfg.projectId
            });
        return { fbAuth: authMod.getAuth(app), authMod };
      })();
    }
    return firebaseSdkPromise;
  }

  function switchAuthMode(mode) {
    clearAuthAlert();
    const isVerify = mode === 'verify';
    els.authTabs.classList.toggle('hidden', isVerify);
    if (els.googleAuthWrap) {
      const fbEnabled = Boolean(state.health && state.health.firebase && state.health.firebase.enabled);
      els.googleAuthWrap.classList.toggle('hidden', isVerify || !fbEnabled);
    }

    if (els.authTabIndicator && !isVerify) {
      els.authTabIndicator.style.transform = mode === 'signup' ? 'translateX(100%)' : 'translateX(0%)';
    }

    const forms = [
      { el: els.loginForm, active: mode === 'login' },
      { el: els.signupForm, active: mode === 'signup' },
      { el: els.verifyForm, active: mode === 'verify' }
    ];
    forms.forEach(({ el, active }) => {
      el.classList.toggle('hidden', !active);
      el.classList.remove('is-active');
      if (active) {
        void el.offsetWidth;
        el.classList.add('is-active');
      }
    });

    els.authTabs.querySelectorAll('.auth-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === mode);
    });
  }

  function openVerifyStep(email, verifyMode = 'otp', noticeMsg = '') {
    state.pendingVerifyEmail = email;
    els.verifyEmailLabel.textContent = email;
    clearOtpSlots();

    const isFirebaseLink = verifyMode === 'firebase';
    if (els.otpVerifySection) els.otpVerifySection.classList.toggle('hidden', isFirebaseLink);
    if (els.firebaseVerifySection) els.firebaseVerifySection.classList.toggle('hidden', !isFirebaseLink);

    els.authModal.classList.remove('hidden');
    switchAuthMode('verify');
    if (noticeMsg) showAuthAlert(noticeMsg, 'success');
    if (!isFirebaseLink) {
      setTimeout(() => {
        if (els.otpSlots[0]) els.otpSlots[0].focus();
      }, 80);
    }
  }

  function populateLanguageSelects() {
    const langs = state.supportedLanguages;
    const optionsHtml = langs.map((l) => `<option value="${escapeHtml(l)}">${escapeHtml(l)}</option>`).join('');
    els.signupLanguage.innerHTML = optionsHtml;
    els.modalPrefLang.innerHTML = optionsHtml;
    els.primaryLangSelect.innerHTML = `<option value="auto">Auto-Detect from Code</option>` + optionsHtml;
    if (els.homeSourceLang) {
      els.homeSourceLang.innerHTML = `<option value="auto">Auto-Detect Code</option>` + optionsHtml;
    }
    els.signupLanguage.value = 'Python';
    els.primaryLangSelect.value = 'auto';
  }

  function renderCompareChips() {
    const primary = els.primaryLangSelect.value;
    state.selectedTargets = state.selectedTargets.filter((l) => l !== primary);

    els.compareChips.innerHTML = state.supportedLanguages
      .map((lang) => {
        const isPrimary = lang === primary;
        const isSelected = state.selectedTargets.includes(lang);
        const dotColor = LANG_COLORS[lang] || '#94a3b8';
        return `<button type="button" class="lang-chip ${isSelected ? 'selected' : ''}" data-lang="${escapeHtml(lang)}" ${isPrimary ? 'disabled title="Selected as starting language"' : ''}><span class="chip-dot" style="background:${dotColor}"></span>${escapeHtml(lang)}</button>`;
      })
      .join('');
  }

  function updateTokenEstimate() {
    const qLen = els.questionInput.value.length;
    els.charCounter.textContent = `${qLen} / 2000`;
    const estInput = Math.ceil(qLen / 4) + 120;
    els.estTokens.textContent = `~${estInput} tokens`;
  }

  function evaluatePasswordStrength(pw) {
    let score = 0;
    if (pw.length >= 8) score++;
    if (/[A-Z]/.test(pw)) score++;
    if (/[a-z]/.test(pw)) score++;
    if (/[0-9]/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;

    const pct = Math.min(100, score * 20);
    const colors = ['#d96b6b', '#d96b6b', '#d49a59', '#c8b8a6', '#83c092', '#83c092'];
    els.strengthBar.style.width = `${pct}%`;
    els.strengthBar.style.background = colors[score];

    if (!pw) {
      els.strengthHint.textContent = 'Use 8+ chars with uppercase, lowercase, and a number.';
    } else if (score < 4) {
      els.strengthHint.textContent = 'Needs 8+ chars, uppercase, lowercase, and a number.';
    } else {
      els.strengthHint.textContent = 'Strong password ready.';
    }
  }

  function applyAuthUI() {
    const loggedIn = Boolean(state.user);
    if (!loggedIn) state.activeSurface = 'home';
    const showWorkspace = loggedIn && state.activeSurface === 'workspace';

    document.body.classList.toggle('in-workspace', showWorkspace);
    els.homeView.classList.toggle('hidden', showWorkspace);
    els.gridOverlay.classList.toggle('hidden', showWorkspace);
    els.workspaceView.classList.toggle('hidden', !showWorkspace);
    els.guestControls.classList.toggle('hidden', loggedIn);
    els.userControls.classList.toggle('hidden', !loggedIn);
    if (els.headerNav) els.headerNav.classList.toggle('hidden', showWorkspace);

    if (els.heroSigninBtn) {
      els.heroSigninBtn.textContent = loggedIn ? 'Enter Studio' : 'Open Studio';
    }

    if (loggedIn) {
      const initial = (state.user.name || 'W').trim().charAt(0).toUpperCase();
      els.userAvatar.textContent = initial;
      els.userNameLabel.textContent = state.user.name;
      if (els.viewSwitchBtn) {
        els.viewSwitchBtn.textContent = showWorkspace ? '3D Stage' : 'Open Studio';
      }
      if (showWorkspace) {
        renderCompareChips();
        updateAccountModalStats();
        loadHistory();
      }
    }
    if (window.WowCody3D) window.WowCody3D.refreshTilt();
  }

  function updateAccountModalStats() {
    if (!state.user) return;
    const dailyLimit = (state.health && state.health.dailyTokenLimit) || 50000;
    const dailyUsed = state.user.dailyTokensUsed || 0;
    const pct = Math.min(100, Math.round((dailyUsed / dailyLimit) * 100));

    els.modalAvatar.textContent = (state.user.name || 'W').trim().charAt(0).toUpperCase();
    els.modalName.textContent = state.user.name;
    els.modalEmail.textContent = state.user.email;
    els.statQueries.textContent = (state.user.totalQueries || 0).toLocaleString();
    els.statCacheHits.textContent = (state.user.cacheHits || 0).toLocaleString();
    els.statDailyTokens.textContent = dailyUsed.toLocaleString();
    els.statTotalTokens.textContent = (state.user.totalTokensUsed || 0).toLocaleString();
    els.budgetPctLabel.textContent = `${dailyUsed.toLocaleString()} / ${dailyLimit.toLocaleString()} (${pct}%)`;
    els.budgetBarFill.style.width = `${pct}%`;
    els.budgetBarFill.style.background = pct > 85 ? '#d96b6b' : '#d49a59';
    els.modalPrefLang.value = state.user.preferredLanguage || 'Python';
  }

  async function loadHealth() {
    try {
      const health = await api('/api/health');
      state.health = health;
      if (Array.isArray(health.supportedLanguages) && health.supportedLanguages.length) {
        state.supportedLanguages = health.supportedLanguages;
      }
      populateLanguageSelects();
      renderCompareChips();

      if (els.googleAuthWrap) {
        const fbEnabled = Boolean(health.firebase && health.firebase.enabled);
        els.googleAuthWrap.classList.toggle('hidden', !fbEnabled);
      }

      if (health.hasApiKey) {
        els.llmStatusPill.classList.remove('offline');
        els.llmStatusText.textContent = `${health.provider} · ${health.model}`;
        els.apiKeyBanner.classList.add('hidden');
      } else {
        els.llmStatusPill.classList.add('offline');
        els.llmStatusText.textContent = 'Local Mode';
        els.apiKeyBanner.classList.remove('hidden');
      }
    } catch (_) {
      els.llmStatusText.textContent = 'Offline';
    }
  }

  async function checkSession() {
    try {
      const data = await api('/api/auth/me');
      state.user = data.user;
      state.activeSurface = 'workspace';
    } catch (_) {
      state.user = null;
      state.activeSurface = 'home';
    }
    applyAuthUI();
  }

  async function loadHistory() {
    if (!state.user) return;
    const params = new URLSearchParams();
    if (els.historySearch.value.trim()) params.set('q', els.historySearch.value.trim());
    if (state.favoritesOnly) params.set('favorites', '1');

    try {
      const data = await api(`/api/history?${params.toString()}`);
      state.history = data.items || [];
      renderHistoryList();
    } catch (_) {
      showToast('Could not load saved history.');
    }
  }

  function renderHistoryList() {
    els.historyCount.textContent = `${state.history.length} stored`;
    if (!state.history.length) {
      els.historyList.innerHTML = `<div class="empty-history">${
        state.favoritesOnly ? 'No starred analyses yet.' : 'Ask a question or paste code to store your first comparison.'
      }</div>`;
      return;
    }

    els.historyList.innerHTML = state.history
      .map((item) => {
        const isActive = state.currentAnalysis && state.currentAnalysis.id === item.id;
        const tokenLabel = item.cached
          ? '0t cached'
          : item.provider === 'offline'
          ? 'local'
          : `${(item.tokens && item.tokens.total) || 0}t`;
        const title = (item.result && item.result.title) || item.question;
        return `
          <div class="history-item ${isActive ? 'active' : ''}" data-id="${escapeHtml(item.id)}">
            <div class="history-item-title">${escapeHtml(title)}</div>
            <div class="history-item-meta">
              <span>${escapeHtml((item.comparedLanguages || []).join(' vs '))} · ${escapeHtml(tokenLabel)}</span>
              <span class="history-item-actions">
                <button type="button" class="tiny-icon-btn ${item.isFavorite ? 'fav' : ''}" data-action="fav" data-id="${escapeHtml(item.id)}" title="Toggle Star">${item.isFavorite ? '★' : '☆'}</button>
                <button type="button" class="tiny-icon-btn" data-action="delete" data-id="${escapeHtml(item.id)}" title="Delete">✕</button>
              </span>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function animateResultBars() {
    requestAnimationFrame(() => {
      els.pillarCards.querySelectorAll('.score-bar-fill[data-target-width]').forEach((bar) => {
        bar.style.width = `${bar.dataset.targetWidth}%`;
      });
    });
  }

  function buildMarkdownReport(a) {
    const r = a.result;
    return [
      `# ${r.title}`,
      `**Question:** ${a.question}`,
      `**Recommended Language:** ${r.bestLanguage} — ${r.whyBest}`,
      r.succinctnessVerdict ? `**Succinctness:** ${r.succinctnessVerdict}` : '',
      '',
      `## Direct Answer\n${r.directAnswer}`,
      '',
      ...r.languages.map(
        (l) =>
          `## ${l.language} (Syntax ${l.syntaxScore} | Approach ${l.approachScore} | Speed ${l.timeEfficiencyScore})\n` +
          `- **Time / Space:** ${l.timeComplexity} / ${l.spaceComplexity}\n` +
          `- **Syntax:** ${l.syntaxNote}\n` +
          `- **Approach:** ${l.approachNote}\n` +
          `- **Efficiency:** ${l.efficiencyNote}\n\n` +
          '```' + l.language.toLowerCase() + '\n' + l.code + '\n```'
      )
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  const LENS_ORDER = ['overview', 'code', 'metrics', 'matrix'];

  function switchResultLens(lens) {
    const clean = LENS_ORDER.includes(lens) ? lens : 'overview';
    state.activeLens = clean;
    const idx = LENS_ORDER.indexOf(clean);
    if (els.lensTabIndicator) {
      els.lensTabIndicator.style.transform = `translateX(${idx * 100}%)`;
    }
    if (els.resultLensBar) {
      els.resultLensBar.querySelectorAll('.lens-tab').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.lens === clean);
      });
    }
    LENS_ORDER.forEach((name) => {
      const panel = document.getElementById(`lens-panel-${name}`);
      if (!panel) return;
      const isMatch = name === clean;
      panel.classList.toggle('hidden', !isMatch);
      panel.classList.remove('is-active');
      if (isMatch) {
        void panel.offsetWidth;
        panel.classList.add('is-active');
      }
    });
    if (clean === 'metrics' && state.currentAnalysis) {
      renderRadarChart(els.radarChartContainer, els.radarLegend, state.currentAnalysis.result.languages, els.radarTooltip);
      renderPillarCards();
    }
  }

  function renderPillarCards() {
    if (!state.currentAnalysis) return;
    const r = state.currentAnalysis.result;
    const filter = state.metricFilter || 'all';

    if (els.metricFilterRow) {
      els.metricFilterRow.querySelectorAll('[data-metric]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.metric === filter);
      });
    }

    els.pillarCards.innerHTML = r.languages
      .map((lang) => {
        const isWinner = lang.language.toLowerCase() === r.bestLanguage.toLowerCase();
        const showSyntax = filter === 'all' || filter === 'syntax';
        const showApproach = filter === 'all' || filter === 'approach';
        const showSpeed = filter === 'all' || filter === 'speed';

        return `
          <article class="studio-panel spotlight-surface pillar-card ${isWinner ? 'is-winner' : ''}">
            <div class="pillar-top">
              <span class="pillar-lang">${escapeHtml(lang.language)}</span>
              ${isWinner ? '<span class="winner-tag">Recommended</span>' : ''}
            </div>
            <div class="pillar-meta-line">
              ${escapeHtml(lang.timeComplexity)} time · ${escapeHtml(lang.spaceComplexity)} space · ~${escapeHtml(lang.locEstimate)} lines
            </div>

            ${showSyntax ? `
              <div class="score-row">
                <div class="score-head"><span>Syntax Ergonomics</span><span>${lang.syntaxScore}/100</span></div>
                <div class="score-bar-track"><div class="score-bar-fill" data-target-width="${lang.syntaxScore}" style="width:0%;background:#d49a59"></div></div>
                <p class="score-note">${escapeHtml(lang.syntaxNote)}</p>
              </div>` : ''}

            ${showApproach ? `
              <div class="score-row">
                <div class="score-head"><span>Approach &amp; Idioms</span><span>${lang.approachScore}/100</span></div>
                <div class="score-bar-track"><div class="score-bar-fill" data-target-width="${lang.approachScore}" style="width:0%;background:#efe3d3"></div></div>
                <p class="score-note">${escapeHtml(lang.approachNote)}</p>
              </div>` : ''}

            ${showSpeed ? `
              <div class="score-row">
                <div class="score-head"><span>Time Efficiency</span><span>${lang.timeEfficiencyScore}/100</span></div>
                <div class="score-bar-track"><div class="score-bar-fill" data-target-width="${lang.timeEfficiencyScore}" style="width:0%;background:#83c092"></div></div>
                <p class="score-note">${escapeHtml(lang.efficiencyNote)}</p>
              </div>` : ''}
          </article>
        `;
      })
      .join('');

    animateResultBars();
  }

  function renderMatrixTable() {
    if (!state.currentAnalysis || !els.matrixTableWrap) return;
    const r = state.currentAnalysis.result;
    els.matrixTableWrap.innerHTML = `
      <table class="matrix-table">
        <thead>
          <tr>
            <th>Language</th>
            <th>Est. LOC</th>
            <th>Time</th>
            <th>Space</th>
            <th>Syntax</th>
            <th>Idioms</th>
            <th>Speed</th>
            <th>Key Takeaway</th>
          </tr>
        </thead>
        <tbody>
          ${r.languages
            .map((l) => {
              const isWinner = l.language.toLowerCase() === r.bestLanguage.toLowerCase();
              return `
                <tr class="${isWinner ? 'is-winner-row' : ''}" data-open-lang="${escapeHtml(l.language)}">
                  <td><strong>${escapeHtml(l.language)}</strong>${isWinner ? ' <span class="winner-tag">Best</span>' : ''}</td>
                  <td class="mono-cell">${escapeHtml(l.locEstimate)}</td>
                  <td class="mono-cell">${escapeHtml(l.timeComplexity)}</td>
                  <td class="mono-cell">${escapeHtml(l.spaceComplexity)}</td>
                  <td class="mono-cell">${l.syntaxScore}</td>
                  <td class="mono-cell">${l.approachScore}</td>
                  <td class="mono-cell">${l.timeEfficiencyScore}</td>
                  <td>${escapeHtml(l.efficiencyNote)}</td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;
  }

  function renderAnalysis(entry) {
    state.currentAnalysis = entry;
    const r = entry.result;
    els.resultsArena.classList.remove('hidden');

    els.resBestLang.textContent = r.bestLanguage;
    els.resTitle.textContent = r.title;
    els.resSuccinctText.textContent =
      r.succinctnessVerdict ||
      `${r.bestLanguage} expresses this solution with high clarity and minimal boilerplate.`;
    els.resDirectAnswer.textContent = r.directAnswer;
    els.resWhyBest.textContent = r.whyBest;

    if (entry.cached) {
      const saved = (entry.tokens && entry.tokens.savedByCache) || 0;
      els.resTokenBadge.textContent = `0 tokens (Cached · saved ~${saved}t)`;
      els.resRegenBtn.classList.remove('hidden');
    } else if (entry.provider === 'offline') {
      els.resTokenBadge.textContent = 'Local Mode (0 API tokens)';
      els.resRegenBtn.classList.add('hidden');
    } else {
      const tot = (entry.tokens && entry.tokens.total) || 0;
      els.resTokenBadge.textContent = `${tot} tokens · ${entry.model}`;
      els.resRegenBtn.classList.add('hidden');
    }

    els.resFavBtn.textContent = entry.isFavorite ? 'Starred ★' : 'Star';
    els.resFavBtn.classList.toggle('active', Boolean(entry.isFavorite));

    state.activeCodeLang = r.bestLanguage;
    renderCodeWorkbench();
    renderPillarCards();
    renderMatrixTable();
    renderHistoryList();
    switchResultLens(state.preferredLens || 'overview');
    if (window.WowCody3D) window.WowCody3D.refreshTilt();
  }

  function renderCodeWorkbench() {
    if (!state.currentAnalysis) return;
    const langs = state.currentAnalysis.result.languages;
    const activeObj = langs.find((l) => l.language === state.activeCodeLang) || langs[0];
    state.activeCodeLang = activeObj.language;

    els.codeTabs.innerHTML = langs
      .map((l) => {
        const active = l.language === activeObj.language;
        const isBest = l.language === state.currentAnalysis.result.bestLanguage;
        return `<button type="button" class="code-tab ${active ? 'active' : ''}" data-lang="${escapeHtml(l.language)}">${escapeHtml(l.language)}${isBest ? ' <span class="tab-best-dot" aria-label="Recommended"></span>' : ''}</button>`;
      })
      .join('');

    els.codeMetaStrip.innerHTML = `
      <span>Time: <strong>${escapeHtml(activeObj.timeComplexity)}</strong></span>
      <span>Space: <strong>${escapeHtml(activeObj.spaceComplexity)}</strong></span>
      <span>Est. Length: <strong>${escapeHtml(activeObj.locEstimate)} lines</strong></span>
      <span>Syntax ${activeObj.syntaxScore} · Approach ${activeObj.approachScore} · Speed ${activeObj.timeEfficiencyScore}</span>
    `;

    els.splitViewBtn.classList.toggle('active', state.splitView);
    els.singleCodePane.classList.toggle('hidden', state.splitView);
    els.splitCodePane.classList.toggle('hidden', !state.splitView);

    if (state.splitView) {
      const startObj = langs[0];
      const bestObj =
        langs.find((l) => l.language === state.currentAnalysis.result.bestLanguage) ||
        langs[1] ||
        langs[0];
      els.splitLeftHead.textContent = `${startObj.language} (Starting · ${startObj.locEstimate} LOC)`;
      els.splitRightHead.textContent = `${bestObj.language} (Recommended ★ · ${bestObj.locEstimate} LOC)`;
      els.splitLeftCode.innerHTML = highlightCode(startObj.code);
      els.splitRightCode.innerHTML = highlightCode(bestObj.code);
    } else {
      els.codeDisplay.innerHTML = highlightCode(activeObj.code);
    }
  }

  async function runAnalysis({
    question,
    codeSnippet,
    primaryLanguage,
    targetLanguages,
    images = [],
    forceRefresh = false,
    forceOffline = false
  }) {
    els.analyzeError.classList.add('hidden');
    els.analyzeSubmitBtn.disabled = true;
    els.analyzeBtnLabel.textContent = images.length ? 'Reading screenshot...' : 'Analyzing...';
    els.loadingState.classList.remove('hidden');
    if (window.WowCody3D) window.WowCody3D.setProcessing(true);

    try {
      const data = await api('/api/analyze', {
        method: 'POST',
        body: JSON.stringify({
          question,
          codeSnippet,
          primaryLanguage,
          targetLanguages,
          images,
          forceRefresh,
          forceOffline
        })
      });

      state.user = data.user;
      updateAccountModalStats();
      await loadHistory();
      renderAnalysis(data.analysis);
      if (data.fallbackNotice) {
        showToast(data.fallbackNotice);
      }
      els.resultsArena.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      if (err.data && err.data.networkError) {
        els.analyzeError.innerHTML = `${escapeHtml(err.message)} <button type="button" id="fallback-offline-btn" class="btn-secondary small">Run Local Mode</button>`;
        const fbBtn = document.getElementById('fallback-offline-btn');
        if (fbBtn) {
          fbBtn.addEventListener('click', () => {
            runAnalysis({
              question,
              codeSnippet,
              primaryLanguage,
              targetLanguages,
              forceOffline: true
            });
          });
        }
      } else {
        els.analyzeError.textContent = err.message;
      }
      els.analyzeError.classList.remove('hidden');
    } finally {
      els.analyzeSubmitBtn.disabled = false;
      els.analyzeBtnLabel.textContent = 'Analyze & Compare';
      els.loadingState.classList.add('hidden');
      if (window.WowCody3D) window.WowCody3D.setProcessing(false);
    }
  }

  // --- Event Listeners ---

  if (els.openCmdBtn) els.openCmdBtn.addEventListener('click', openCmdModal);
  if (els.cmdModal) {
    els.cmdModal.addEventListener('click', (e) => {
      if (e.target === els.cmdModal) closeCmdModal();
    });
  }
  if (els.cmdInput) {
    els.cmdInput.addEventListener('input', () => renderCmdList(els.cmdInput.value));
    els.cmdInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const first = els.cmdList._filtered && els.cmdList._filtered[0];
        if (first) {
          closeCmdModal();
          first.action();
        }
      }
    });
  }
  if (els.cmdList) {
    els.cmdList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cmd-idx]');
      if (!btn) return;
      const item = els.cmdList._filtered && els.cmdList._filtered[Number(btn.dataset.cmdIdx)];
      if (item) {
        closeCmdModal();
        item.action();
      }
    });
  }

  if (els.openLoginBtn) els.openLoginBtn.addEventListener('click', () => openAuthModal('login'));
  if (els.openSignupBtn) els.openSignupBtn.addEventListener('click', () => openAuthModal('signup'));
  if (els.heroSigninBtn) els.heroSigninBtn.addEventListener('click', () => openAuthModal('signup'));
  if (els.homeFullStudioBtn) {
    els.homeFullStudioBtn.addEventListener('click', () => {
      if (state.user) {
        state.activeSurface = 'workspace';
        applyAuthUI();
        if (els.homeCodeInput && els.homeCodeInput.value.trim()) {
          els.questionInput.value = els.homeCodeInput.value.trim();
          updateTokenEstimate();
          updateDetectedBadges();
        }
      } else {
        openAuthModal('signup');
      }
    });
  }
  if (els.closeAuthModal) els.closeAuthModal.addEventListener('click', closeAuthModal);
  if (els.authModal) {
    els.authModal.addEventListener('click', (e) => {
      if (e.target === els.authModal) closeAuthModal();
    });
  }

  if (els.viewSwitchBtn) {
    els.viewSwitchBtn.addEventListener('click', () => {
      state.activeSurface = state.activeSurface === 'workspace' ? 'home' : 'workspace';
      applyAuthUI();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  if (els.homePresets) {
    els.homePresets.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-preset]');
      if (!btn) return;
      const preset = HOME_PRESETS[btn.dataset.preset];
      if (!preset) return;
      els.homeSourceLang.value = preset.lang;
      els.homeCodeInput.value = preset.code;
      updateDetectedBadges();
      runHomePreview();
    });
  }

  if (els.homeCodeInput) els.homeCodeInput.addEventListener('input', updateDetectedBadges);
  if (els.homeAnalyzeBtn) els.homeAnalyzeBtn.addEventListener('click', runHomePreview);
  if (els.homeResultTabs) {
    els.homeResultTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('.code-tab');
      if (!tab) return;
      state.homePreviewLang = tab.dataset.lang;
      renderHomePreviewResult();
    });
  }

  els.otpSlots.forEach((slot, idx) => {
    slot.addEventListener('input', () => {
      const clean = slot.value.replace(/\D/g, '');
      slot.value = clean.slice(-1);
      syncOtpValue();
      if (slot.value && idx < els.otpSlots.length - 1) els.otpSlots[idx + 1].focus();
    });

    slot.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !slot.value && idx > 0) {
        els.otpSlots[idx - 1].focus();
        els.otpSlots[idx - 1].value = '';
        syncOtpValue();
      } else if (e.key === 'ArrowLeft' && idx > 0) {
        els.otpSlots[idx - 1].focus();
      } else if (e.key === 'ArrowRight' && idx < els.otpSlots.length - 1) {
        els.otpSlots[idx + 1].focus();
      }
    });

    slot.addEventListener('paste', (e) => {
      e.preventDefault();
      const pasted = (e.clipboardData || window.clipboardData)
        .getData('text')
        .replace(/\D/g, '')
        .slice(0, 6);
      if (!pasted) return;
      pasted.split('').forEach((ch, i) => {
        if (els.otpSlots[i]) els.otpSlots[i].value = ch;
      });
      syncOtpValue();
      const focusIdx = Math.min(pasted.length, els.otpSlots.length - 1);
      els.otpSlots[focusIdx].focus();
    });
  });

  document.querySelectorAll('.toggle-pw-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.target);
      if (!input) return;
      const isHidden = input.type === 'password';
      input.type = isHidden ? 'text' : 'password';
      btn.textContent = isHidden ? 'Hide' : 'Show';
    });
  });

  els.authTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.auth-tab');
    if (btn) switchAuthMode(btn.dataset.tab);
  });

  els.signupPassword.addEventListener('input', () => {
    evaluatePasswordStrength(els.signupPassword.value);
  });

  if (els.googleSigninBtn) {
    els.googleSigninBtn.addEventListener('click', async () => {
      clearAuthAlert();
      try {
        const sdk = await ensureFirebaseAuth();
        if (!sdk) {
          showAuthAlert('Firebase Google Auth is not configured on this server.', 'error');
          return;
        }
        const { fbAuth, authMod } = sdk;
        const provider = new authMod.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        const cred = await authMod.signInWithPopup(fbAuth, provider);
        const idToken = await cred.user.getIdToken(true);
        const data = await api('/api/auth/firebase', {
          method: 'POST',
          body: JSON.stringify({
            idToken,
            preferredLanguage: els.signupLanguage ? els.signupLanguage.value : 'Python'
          })
        });
        state.user = data.user;
        state.activeSurface = 'workspace';
        closeAuthModal();
        applyAuthUI();
        showToast(`Signed in via Google as ${state.user.name}`);
      } catch (err) {
        showAuthAlert(err.message || 'Google sign-in failed.', 'error');
      }
    });
  }

  els.loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAuthAlert();
    const email = els.loginEmail.value.trim();
    const password = els.loginPassword.value;
    try {
      const fbEnabled = Boolean(state.health && state.health.firebase && state.health.firebase.enabled);
      const smtpEnabled = Boolean(state.health && state.health.smtpConfigured);

      if (fbEnabled && !smtpEnabled) {
        const sdk = await ensureFirebaseAuth();
        const { fbAuth, authMod } = sdk;
        const cred = await authMod.signInWithEmailAndPassword(fbAuth, email, password);
        await cred.user.reload();
        if (!cred.user.emailVerified) {
          openVerifyStep(email, 'firebase', `Please verify ${email} via the link in your Gmail inbox first.`);
          return;
        }
        const idToken = await cred.user.getIdToken(true);
        const data = await api('/api/auth/firebase', {
          method: 'POST',
          body: JSON.stringify({ idToken })
        });
        state.user = data.user;
        state.activeSurface = 'workspace';
        closeAuthModal();
        applyAuthUI();
        showToast(`Signed in as ${state.user.name}`);
        return;
      }

      const data = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      state.user = data.user;
      state.activeSurface = 'workspace';
      closeAuthModal();
      applyAuthUI();
      showToast(`Signed in as ${state.user.name}`);
    } catch (err) {
      if (err.data && err.data.code === 'NEEDS_VERIFICATION') {
        openVerifyStep(err.data.email, 'otp', err.message);
      } else {
        showAuthAlert(err.message, 'error');
      }
    }
  });

  els.signupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAuthAlert();
    const name = els.signupName.value.trim();
    const email = els.signupEmail.value.trim();
    const preferredLanguage = els.signupLanguage.value;
    const password = els.signupPassword.value;

    try {
      const fbEnabled = Boolean(state.health && state.health.firebase && state.health.firebase.enabled);
      const smtpEnabled = Boolean(state.health && state.health.smtpConfigured);

      // Prefer Firebase real email verification when Firebase is configured and custom SMTP is off
      if (fbEnabled && !smtpEnabled) {
        const sdk = await ensureFirebaseAuth();
        const { fbAuth, authMod } = sdk;
        const cred = await authMod.createUserWithEmailAndPassword(fbAuth, email, password);
        if (name) await authMod.updateProfile(cred.user, { displayName: name });
        await authMod.sendEmailVerification(cred.user);
        openVerifyStep(
          email,
          'firebase',
          `Verification link sent to ${email}. Click the link in your real Gmail inbox, then press Continue below.`
        );
        return;
      }

      const data = await api('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ name, email, preferredLanguage, password })
      });
      openVerifyStep(data.email, 'otp', data.message);
    } catch (err) {
      showAuthAlert(err.message, 'error');
    }
  });

  if (els.firebaseCheckVerifiedBtn) {
    els.firebaseCheckVerifiedBtn.addEventListener('click', async () => {
      clearAuthAlert();
      try {
        const sdk = await ensureFirebaseAuth();
        if (!sdk || !sdk.fbAuth.currentUser) {
          showAuthAlert('Session expired — please sign in again.', 'error');
          switchAuthMode('login');
          return;
        }
        await sdk.fbAuth.currentUser.reload();
        if (!sdk.fbAuth.currentUser.emailVerified) {
          showAuthAlert('Your Gmail is not verified yet. Open the confirmation link sent to your inbox first.', 'error');
          return;
        }
        const idToken = await sdk.fbAuth.currentUser.getIdToken(true);
        const data = await api('/api/auth/firebase', {
          method: 'POST',
          body: JSON.stringify({
            idToken,
            preferredLanguage: els.signupLanguage ? els.signupLanguage.value : 'Python'
          })
        });
        state.user = data.user;
        state.activeSurface = 'workspace';
        closeAuthModal();
        applyAuthUI();
        showToast('Gmail verified & signed in.');
      } catch (err) {
        showAuthAlert(err.message, 'error');
      }
    });
  }

  if (els.firebaseResendLinkBtn) {
    els.firebaseResendLinkBtn.addEventListener('click', async () => {
      clearAuthAlert();
      try {
        const sdk = await ensureFirebaseAuth();
        if (!sdk || !sdk.fbAuth.currentUser) {
          showAuthAlert('Please sign in first to resend the verification email.', 'error');
          return;
        }
        await sdk.authMod.sendEmailVerification(sdk.fbAuth.currentUser);
        showAuthAlert(`Sent a fresh verification link to ${state.pendingVerifyEmail}.`, 'success');
      } catch (err) {
        showAuthAlert(err.message, 'error');
      }
    });
  }

  if (els.firebaseBackBtn) {
    els.firebaseBackBtn.addEventListener('click', () => switchAuthMode('login'));
  }

  els.verifyForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAuthAlert();
    const code = syncOtpValue();
    if (!/^\d{6}$/.test(code)) {
      showAuthAlert('Enter all 6 digits of your verification code.', 'error');
      const firstEmpty = els.otpSlots.find((s) => !s.value) || els.otpSlots[0];
      if (firstEmpty) firstEmpty.focus();
      return;
    }
    try {
      const data = await api('/api/auth/verify', {
        method: 'POST',
        body: JSON.stringify({
          email: state.pendingVerifyEmail,
          code
        })
      });
      state.user = data.user;
      state.activeSurface = 'workspace';
      closeAuthModal();
      applyAuthUI();
      showToast('Account verified & signed in.');
    } catch (err) {
      showAuthAlert(err.message, 'error');
    }
  });

  els.resendCodeBtn.addEventListener('click', async () => {
    clearAuthAlert();
    try {
      const data = await api('/api/auth/resend', {
        method: 'POST',
        body: JSON.stringify({ email: state.pendingVerifyEmail })
      });
      openVerifyStep(state.pendingVerifyEmail, 'otp', data.message);
    } catch (err) {
      showAuthAlert(err.message, 'error');
    }
  });

  els.backToAuthBtn.addEventListener('click', () => switchAuthMode('login'));

  els.logoutBtn.addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    state.user = null;
    state.activeSurface = 'home';
    state.history = [];
    state.currentAnalysis = null;
    els.historySearch.value = '';
    els.resultsArena.classList.add('hidden');
    applyAuthUI();
    switchAuthMode('login');
    window.scrollTo({ top: 0 });
    showToast('Signed out.');
  });

  els.toggleSidebarBtn.addEventListener('click', () => {
    els.workspaceView.classList.toggle('sidebar-collapsed');
  });

  els.questionInput.addEventListener('input', () => {
    updateTokenEstimate();
    updateDetectedBadges();
  });

  els.questionInput.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      els.analyzeForm.requestSubmit();
    }
  });

  function renderAttachmentTray() {
    if (!els.composerAttachments) return;
    if (!state.attachedImages.length) {
      els.composerAttachments.classList.add('hidden');
      els.composerAttachments.innerHTML = '';
      if (els.studioDetectedBadge && !detectLanguageClient(els.questionInput.value)) {
        els.studioDetectedBadge.textContent = 'Auto-detect';
      }
      return;
    }
    els.composerAttachments.classList.remove('hidden');
    els.composerAttachments.innerHTML = state.attachedImages
      .map(
        (img) => `
          <div class="attachment-chip">
            <img src="${img.dataUrl}" alt="${escapeHtml(img.name)}" class="attachment-thumb" />
            <div class="attachment-info">
              <span class="attachment-name">${escapeHtml(img.name)}</span>
              <span class="attachment-meta">${img.width}×${img.height} · ${img.kb} KB</span>
            </div>
            <button type="button" class="attachment-remove" data-remove-img="${escapeHtml(img.id)}" aria-label="Remove screenshot">×</button>
          </div>
        `
      )
      .join('');
    if (els.studioDetectedBadge) {
      els.studioDetectedBadge.textContent = `${state.attachedImages.length} screenshot${state.attachedImages.length > 1 ? 's' : ''} · Vision OCR`;
    }
  }

  function processScreenshotFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\/(png|jpe?g|webp|gif)$/i.test(file.type)) {
        return reject(new Error('Only PNG, JPEG, WebP, or GIF screenshots are supported.'));
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read image file.'));
      reader.onload = () => {
        const imgEl = new Image();
        imgEl.onerror = () => reject(new Error('Invalid image data.'));
        imgEl.onload = () => {
          const maxDim = 1600;
          let targetW = imgEl.naturalWidth || imgEl.width;
          let targetH = imgEl.naturalHeight || imgEl.height;
          if (targetW > maxDim || targetH > maxDim) {
            const ratio = Math.min(maxDim / targetW, maxDim / targetH);
            targetW = Math.round(targetW * ratio);
            targetH = Math.round(targetH * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(imgEl, 0, 0, targetW, targetH);

          // Preserve PNG when small/crisp text, fall back to high-quality JPEG if large
          let outMime = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
          let dataUrl = canvas.toDataURL(outMime, 0.92);
          if (dataUrl.length > 1.6 * 1024 * 1024) {
            outMime = 'image/jpeg';
            dataUrl = canvas.toDataURL('image/jpeg', 0.88);
          }
          const base64 = dataUrl.split(',')[1] || '';
          resolve({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name || `screenshot.${outMime.split('/')[1]}`,
            mimeType: outMime,
            data: base64,
            dataUrl,
            width: targetW,
            height: targetH,
            kb: Math.max(1, Math.round((base64.length * 0.75) / 1024))
          });
        };
        imgEl.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function addAttachedImages(fileList) {
    const files = Array.from(fileList || []).filter((f) => f && f.type && f.type.startsWith('image/'));
    if (!files.length) return;
    for (const file of files) {
      if (state.attachedImages.length >= 3) {
        showToast('Up to 3 screenshots can be attached per query.');
        break;
      }
      try {
        const processed = await processScreenshotFile(file);
        state.attachedImages.push(processed);
      } catch (err) {
        showToast(err.message);
      }
    }
    renderAttachmentTray();
  }

  if (els.attachScreenshotBtn && els.screenshotFileInput) {
    els.attachScreenshotBtn.addEventListener('click', () => els.screenshotFileInput.click());
    els.screenshotFileInput.addEventListener('change', () => {
      addAttachedImages(els.screenshotFileInput.files);
      els.screenshotFileInput.value = '';
    });
  }

  if (els.composerAttachments) {
    els.composerAttachments.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove-img]');
      if (!btn) return;
      state.attachedImages = state.attachedImages.filter((i) => i.id !== btn.dataset.removeImg);
      renderAttachmentTray();
    });
  }

  document.addEventListener('paste', (e) => {
    if (state.activeSurface !== 'workspace') return;
    const items = e.clipboardData && e.clipboardData.items ? Array.from(e.clipboardData.items) : [];
    const imageItems = items.filter((it) => it.kind === 'file' && it.type.startsWith('image/'));
    if (!imageItems.length) return;
    e.preventDefault();
    const files = imageItems.map((it) => it.getAsFile()).filter(Boolean);
    addAttachedImages(files);
    showToast('Code screenshot pasted into editor.');
  });

  if (els.unifiedEditorWrap) {
    els.unifiedEditorWrap.addEventListener('dragover', (e) => {
      e.preventDefault();
      els.unifiedEditorWrap.classList.add('is-dragover');
    });
    els.unifiedEditorWrap.addEventListener('dragleave', () => {
      els.unifiedEditorWrap.classList.remove('is-dragover');
    });
    els.unifiedEditorWrap.addEventListener('drop', (e) => {
      e.preventDefault();
      els.unifiedEditorWrap.classList.remove('is-dragover');
      if (e.dataTransfer && e.dataTransfer.files) {
        addAttachedImages(e.dataTransfer.files);
      }
    });
  }

  if (els.scopeSelector) {
    els.scopeSelector.addEventListener('click', (e) => {
      const btn = e.target.closest('.scope-btn');
      if (!btn) return;
      state.scopeMode = btn.dataset.scope || 'all';
      els.scopeSelector.querySelectorAll('.scope-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      if (els.customLangDrawer) {
        els.customLangDrawer.classList.toggle('hidden', state.scopeMode !== 'custom');
      }
    });
  }

  if (els.clearTargetsBtn) {
    els.clearTargetsBtn.addEventListener('click', () => {
      state.selectedTargets = [];
      state.scopeMode = 'all';
      if (els.scopeSelector) {
        els.scopeSelector.querySelectorAll('.scope-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.scope === 'all');
        });
      }
      if (els.customLangDrawer) els.customLangDrawer.classList.add('hidden');
      renderCompareChips();
    });
  }

  els.primaryLangSelect.addEventListener('change', renderCompareChips);

  els.compareChips.addEventListener('click', (e) => {
    const chip = e.target.closest('.lang-chip');
    if (!chip || chip.disabled) return;
    const lang = chip.dataset.lang;
    if (state.selectedTargets.includes(lang)) {
      state.selectedTargets = state.selectedTargets.filter((l) => l !== lang);
    } else {
      state.selectedTargets.push(lang);
    }
    renderCompareChips();
  });

  document.getElementById('quick-prompts').addEventListener('click', (e) => {
    const pill = e.target.closest('.prompt-pill');
    if (!pill) return;
    els.questionInput.value = pill.dataset.prompt || '';
    if (pill.dataset.lang) {
      els.primaryLangSelect.value = pill.dataset.lang;
      renderCompareChips();
    }
    updateTokenEstimate();
    updateDetectedBadges();
    els.questionInput.focus();
  });

  if (els.focusSelector) {
    els.focusSelector.addEventListener('click', (e) => {
      const btn = e.target.closest('.focus-pill');
      if (!btn) return;
      state.preferredLens = btn.dataset.lens || 'overview';
      els.focusSelector.querySelectorAll('.focus-pill').forEach((p) => {
        p.classList.toggle('active', p === btn);
      });
    });
  }

  if (els.resultLensBar) {
    els.resultLensBar.addEventListener('click', (e) => {
      const tab = e.target.closest('.lens-tab');
      if (tab) switchResultLens(tab.dataset.lens);
    });
  }

  document.addEventListener('click', (e) => {
    const jump = e.target.closest('.jump-lens-btn');
    if (jump) switchResultLens(jump.dataset.jumpLens);
  });

  if (els.metricFilterRow) {
    els.metricFilterRow.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-metric]');
      if (!btn) return;
      state.metricFilter = btn.dataset.metric || 'all';
      renderPillarCards();
    });
  }

  if (els.matrixTableWrap) {
    els.matrixTableWrap.addEventListener('click', (e) => {
      const row = e.target.closest('tr[data-open-lang]');
      if (!row) return;
      state.splitView = false;
      state.activeCodeLang = row.dataset.openLang;
      renderCodeWorkbench();
      switchResultLens('code');
    });
  }

  els.analyzeForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const raw = els.questionInput.value.trim();
    const hasImages = state.attachedImages.length > 0;
    if (raw.length < 5 && !hasImages) {
      els.analyzeError.textContent = 'Enter a question, paste code, or attach a screenshot of your code.';
      els.analyzeError.classList.remove('hidden');
      return;
    }
    const detected = detectLanguageClient(raw);
    const isCode = Boolean(detected);
    let targetLanguages = 'ALL';
    if (state.scopeMode === 'top5') {
      targetLanguages = ['Python', 'Go', 'Rust', 'TypeScript', 'Java'];
    } else if (state.scopeMode === 'custom' && state.selectedTargets.length > 0) {
      targetLanguages = state.selectedTargets;
    }
    await runAnalysis({
      question:
        raw.length >= 5
          ? isCode
            ? `Analyze this ${detected} code and show how each language writes the same logic more succinctly and idiomatically.`
            : raw
          : 'Transcribe the code in the attached screenshot(s), identify its language, and show how each requested language expresses the exact same logic more succinctly and efficiently.',
      codeSnippet: isCode ? raw : '',
      primaryLanguage: els.primaryLangSelect.value === 'auto' && detected ? detected : els.primaryLangSelect.value,
      targetLanguages,
      images: state.attachedImages.map(({ mimeType, data }) => ({ mimeType, data }))
    });
  });

  if (els.followupRow) {
    els.followupRow.addEventListener('click', (e) => {
      const btn = e.target.closest('.followup-btn');
      if (!btn || !state.currentAnalysis) return;
      const base = state.currentAnalysis.question;
      const refine = btn.dataset.refine;
      const nextQ = `${base} — ${refine}`.slice(0, 1200);
      els.questionInput.value = nextQ;
      updateTokenEstimate();
      runAnalysis({
        question: nextQ,
        codeSnippet: state.currentAnalysis.codeSnippet || '',
        primaryLanguage: state.currentAnalysis.primaryLanguage,
        targetLanguages: (state.currentAnalysis.comparedLanguages || []).slice(1)
      });
    });
  }

  els.resRegenBtn.addEventListener('click', async () => {
    if (!state.currentAnalysis) return;
    await runAnalysis({
      question: state.currentAnalysis.question,
      codeSnippet: state.currentAnalysis.codeSnippet || '',
      primaryLanguage: state.currentAnalysis.primaryLanguage,
      targetLanguages: (state.currentAnalysis.comparedLanguages || []).slice(1),
      forceRefresh: true
    });
  });

  els.codeTabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.code-tab');
    if (!tab) return;
    state.splitView = false;
    state.activeCodeLang = tab.dataset.lang;
    renderCodeWorkbench();
  });

  els.splitViewBtn.addEventListener('click', () => {
    state.splitView = !state.splitView;
    renderCodeWorkbench();
  });

  els.copyCodeBtn.addEventListener('click', async () => {
    if (!state.currentAnalysis) return;
    const obj = state.currentAnalysis.result.languages.find(
      (l) => l.language === state.activeCodeLang
    );
    if (!obj) return;
    await navigator.clipboard.writeText(obj.code);
    flashButtonCopied(els.copyCodeBtn, 'Copy Code');
    showToast(`Copied ${obj.language} code.`);
  });

  els.exportMdBtn.addEventListener('click', async () => {
    if (!state.currentAnalysis) return;
    await navigator.clipboard.writeText(buildMarkdownReport(state.currentAnalysis));
    flashButtonCopied(els.exportMdBtn, 'Copy MD', 'Copied');
    showToast('Markdown comparison copied to clipboard.');
  });

  if (els.downloadMdBtn) {
    els.downloadMdBtn.addEventListener('click', () => {
      if (!state.currentAnalysis) return;
      const md = buildMarkdownReport(state.currentAnalysis);
      const slug = (state.currentAnalysis.result.title || 'wowcody-benchmark')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug || 'benchmark'}.md`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Downloaded Markdown report.');
    });
  }

  els.resFavBtn.addEventListener('click', async () => {
    if (!state.currentAnalysis) return;
    const data = await api(`/api/history/${state.currentAnalysis.id}/favorite`, {
      method: 'POST'
    });
    state.currentAnalysis.isFavorite = data.item.isFavorite;
    els.resFavBtn.textContent = data.item.isFavorite ? 'Starred ★' : 'Star';
    els.resFavBtn.classList.toggle('active', Boolean(data.item.isFavorite));
    loadHistory();
  });

  els.historySearch.addEventListener('input', loadHistory);

  els.favFilterBtn.addEventListener('click', () => {
    state.favoritesOnly = !state.favoritesOnly;
    els.favFilterBtn.classList.toggle('active', state.favoritesOnly);
    loadHistory();
  });

  els.historyList.addEventListener('click', async (e) => {
    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn) {
      e.stopPropagation();
      const id = actionBtn.dataset.id;
      if (actionBtn.dataset.action === 'fav') {
        const data = await api(`/api/history/${id}/favorite`, { method: 'POST' });
        if (state.currentAnalysis && state.currentAnalysis.id === id) {
          state.currentAnalysis.isFavorite = data.item.isFavorite;
          els.resFavBtn.textContent = data.item.isFavorite ? 'Starred ★' : 'Star';
          els.resFavBtn.classList.toggle('active', Boolean(data.item.isFavorite));
        }
        loadHistory();
      } else if (actionBtn.dataset.action === 'delete') {
        await api(`/api/history/${id}`, { method: 'DELETE' });
        if (state.currentAnalysis && state.currentAnalysis.id === id) {
          state.currentAnalysis = null;
          els.resultsArena.classList.add('hidden');
        }
        loadHistory();
        showToast('Analysis deleted.');
      }
      return;
    }

    const row = e.target.closest('.history-item');
    if (!row) return;
    const found = state.history.find((h) => h.id === row.dataset.id);
    if (found) renderAnalysis(found);
  });

  els.accountBtn.addEventListener('click', () => {
    updateAccountModalStats();
    els.accountModal.classList.remove('hidden');
  });

  els.closeAccountModal.addEventListener('click', () => {
    els.accountModal.classList.add('hidden');
  });

  els.accountModal.addEventListener('click', (e) => {
    if (e.target === els.accountModal) els.accountModal.classList.add('hidden');
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (els.cmdModal.classList.contains('hidden')) openCmdModal();
      else closeCmdModal();
      return;
    }
    if (e.key === 'Escape') {
      if (!els.cmdModal.classList.contains('hidden')) closeCmdModal();
      if (!els.accountModal.classList.contains('hidden')) els.accountModal.classList.add('hidden');
      if (!els.authModal.classList.contains('hidden')) closeAuthModal();
    }
  });

  els.savePrefBtn.addEventListener('click', async () => {
    try {
      const data = await api('/api/auth/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ preferredLanguage: els.modalPrefLang.value })
      });
      state.user = data.user;
      renderCompareChips();
      showToast(`Default language saved: ${state.user.preferredLanguage}`);
    } catch (err) {
      showToast(err.message);
    }
  });

  (async function init() {
    renderWipeShowcase();
    populateLanguageSelects();
    updateTokenEstimate();
    await loadHealth();
    await checkSession();
  })();
})();
