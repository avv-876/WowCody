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
    pendingSignupConsents: null,
    pendingGoogleIdToken: '',
    business: null,
    thirdPartySdks: [],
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
    modalConsentMeta: document.getElementById('modal-consent-meta'),
    statQueries: document.getElementById('stat-queries'),
    statCacheHits: document.getElementById('stat-cache-hits'),
    statDailyTokens: document.getElementById('stat-daily-tokens'),
    statTotalTokens: document.getElementById('stat-total-tokens'),
    budgetPctLabel: document.getElementById('budget-pct-label'),
    budgetBarFill: document.getElementById('budget-bar-fill'),
    modalPrefLang: document.getElementById('modal-pref-lang'),
    savePrefBtn: document.getElementById('save-pref-btn'),
    exportUserDataBtn: document.getElementById('export-user-data-btn'),
    clearHistoryBtn: document.getElementById('clear-history-btn'),
    clearHistoryConfirm: document.getElementById('clear-history-confirm'),
    confirmClearHistoryBtn: document.getElementById('confirm-clear-history-btn'),
    cancelClearHistoryBtn: document.getElementById('cancel-clear-history-btn'),
    openDeleteAccountBtn: document.getElementById('open-delete-account-btn'),

    firebaseSetupHint: document.getElementById('firebase-setup-hint'),
    signupAgeBracket: document.getElementById('signup-age-bracket'),
    underageNotice: document.getElementById('underage-notice'),
    signupAgeConsent: document.getElementById('signup-age-consent'),
    signupLegalConsent: document.getElementById('signup-legal-consent'),
    signupSubmit: document.getElementById('signup-submit'),
    googleConsentForm: document.getElementById('google-consent-form'),
    googleConsentEmail: document.getElementById('google-consent-email'),
    googleAgeBracket: document.getElementById('google-age-bracket'),
    googleAgeConsent: document.getElementById('google-age-consent'),
    googleLegalConsent: document.getElementById('google-legal-consent'),
    googleConsentCancel: document.getElementById('google-consent-cancel'),

    deleteAccountModal: document.getElementById('delete-account-modal'),
    closeDeleteModal: document.getElementById('close-delete-modal'),
    deleteAccountAlert: document.getElementById('delete-account-alert'),
    deleteAccountForm: document.getElementById('delete-account-form'),
    deletePasswordField: document.getElementById('delete-password-field'),
    deleteAccountPassword: document.getElementById('delete-account-password'),
    deleteConfirmInput: document.getElementById('delete-confirm-input'),
    cancelDeleteAccountBtn: document.getElementById('cancel-delete-account-btn'),

    cookieBanner: document.getElementById('cookie-banner'),
    cookieRejectBtn: document.getElementById('cookie-reject-btn'),
    cookieCustomizeBtn: document.getElementById('cookie-customize-btn'),
    cookieAcceptBtn: document.getElementById('cookie-accept-btn'),
    cookieModal: document.getElementById('cookie-modal'),
    closeCookieModal: document.getElementById('close-cookie-modal'),
    cookiePrefFunctional: document.getElementById('cookie-pref-functional'),
    cookiePrefFonts: document.getElementById('cookie-pref-fonts'),
    cookieSaveRejectBtn: document.getElementById('cookie-save-reject-btn'),
    cookieSavePrefsBtn: document.getElementById('cookie-save-prefs-btn'),

    legalModal: document.getElementById('legal-modal'),
    closeLegalModal: document.getElementById('close-legal-modal'),
    legalTabs: document.getElementById('legal-tabs'),
    legalModalBody: document.getElementById('legal-modal-body'),
    footerBizLabel: document.getElementById('footer-biz-label'),
    footerCookieSettingsBtn: document.getElementById('footer-cookie-settings-btn'),
    footerDeleteDataBtn: document.getElementById('footer-delete-data-btn'),
    skipToMain: document.getElementById('skip-to-main'),
    mobileTryBtn: document.getElementById('mobile-try-btn'),
    mobileSignupBtn: document.getElementById('mobile-signup-btn'),

    toast: document.getElementById('toast')
  };

  function trackEvent(eventName) {
    try {
      if (navigator.doNotTrack === '1' || window.doNotTrack === '1') return;
      const body = JSON.stringify({ event: eventName, page: window.location.pathname || '/' });
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/api/analytics/event', new Blob([body], { type: 'application/json' }));
      } else {
        fetch('/api/analytics/event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          keepalive: true
        }).catch(() => {});
      }
    } catch (_) {}
  }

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
      cache: 'no-store',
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

  function getFocusableElements(container) {
    if (!container) return [];
    return Array.from(
      container.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => el.offsetParent !== null);
  }

  const modalReturnFocus = new WeakMap();

  function openModalElement(modalEl, initialFocusEl = null) {
    if (!modalEl) return;
    if (!modalReturnFocus.has(modalEl) && document.activeElement instanceof HTMLElement) {
      modalReturnFocus.set(modalEl, document.activeElement);
    }
    modalEl.classList.remove('hidden');
    requestAnimationFrame(() => {
      const target = initialFocusEl || getFocusableElements(modalEl)[0];
      if (target && typeof target.focus === 'function') target.focus();
    });
  }

  function closeModalElement(modalEl) {
    if (!modalEl || modalEl.classList.contains('hidden')) return;
    modalEl.classList.add('hidden');
    const prev = modalReturnFocus.get(modalEl);
    modalReturnFocus.delete(modalEl);
    if (prev && typeof prev.focus === 'function' && prev.isConnected) {
      prev.focus();
    }
  }

  function getTopmostOpenModal() {
    const order = [
      els.legalModal,
      els.cookieModal,
      els.deleteAccountModal,
      els.cmdModal,
      els.accountModal,
      els.authModal
    ];
    return order.find((m) => m && !m.classList.contains('hidden')) || null;
  }

  function closeCmdModal() {
    closeModalElement(els.cmdModal);
  }

  function openCmdModal() {
    els.cmdInput.value = '';
    renderCmdList('');
    openModalElement(els.cmdModal, els.cmdInput);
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
    const prevLabel = els.homeAnalyzeBtn.textContent;
    els.homeAnalyzeBtn.disabled = true;
    els.homeAnalyzeBtn.textContent = 'Analyzing...';
    trackEvent('home_preview_run');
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
      els.homeAnalyzeBtn.textContent = prevLabel;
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
    const focusTarget = mode === 'login' ? els.loginEmail : els.signupEmail;
    openModalElement(els.authModal, focusTarget);
  }

  function closeAuthModal() {
    stopFirebaseVerificationPoll();
    closeModalElement(els.authModal);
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

  function showAuthAlert(msg, type = 'error', extraLink = null) {
    els.authAlert.textContent = msg;
    if (extraLink && extraLink.url && extraLink.label) {
      els.authAlert.appendChild(document.createTextNode(' '));
      const a = document.createElement('a');
      a.href = extraLink.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = extraLink.label;
      a.style.color = '#fbf5ec';
      a.style.textDecoration = 'underline';
      a.style.fontWeight = '600';
      els.authAlert.appendChild(a);
    }
    els.authAlert.className = `alert ${type}`;
    els.authAlert.classList.remove('hidden');
  }

  function displayAuthError(err) {
    const formatted = formatFirebaseAuthError(err);
    if (formatted && typeof formatted === 'object') {
      showAuthAlert(formatted.message, 'error', formatted.link);
    } else {
      showAuthAlert(formatted, 'error');
    }

    const code = String((err && err.code) || '');
    const msg = String((err && err.message) || '').toLowerCase();
    if (code === 'auth/invalid-api-key' || msg.includes('api-key-not-valid')) {
      firebaseSdkPromise = null;
      api('/api/auth/firebase-check')
        .then((diag) => {
          loadHealth();
          if (diag && diag.ok) {
            showAuthAlert(
              `Server updated to key (${diag.maskedKey}) and Firebase accepted it — please click Sign In or Continue with Google again.`,
              'success'
            );
          } else if (diag && diag.reason) {
            showAuthAlert(
              `Firebase rejected server key (${diag.maskedKey}): ${diag.reason}. Check .env and restart WowCody via start-wowcody.bat.`,
              'error'
            );
          }
        })
        .catch(() => {});
    }
  }

  function clearAuthAlert() {
    els.authAlert.classList.add('hidden');
    els.authAlert.textContent = '';
  }

  let firebaseSdkPromise = null;
  let firebaseVerifyPollTimer = null;

  function stopFirebaseVerificationPoll() {
    if (firebaseVerifyPollTimer) {
      clearInterval(firebaseVerifyPollTimer);
      firebaseVerifyPollTimer = null;
    }
  }

  async function sendFirebaseVerificationEmail(authMod, user) {
    try {
      await authMod.sendEmailVerification(user, {
        url: window.location.origin,
        handleCodeInApp: false
      });
    } catch (err) {
      const code = (err && err.code) || '';
      if (code === 'auth/unauthorized-continue-uri' || code === 'auth/invalid-continue-uri') {
        await authMod.sendEmailVerification(user);
      } else {
        throw err;
      }
    }
  }

  function startFirebaseVerificationPoll() {
    stopFirebaseVerificationPoll();
    firebaseVerifyPollTimer = setInterval(async () => {
      if (!els.authModal || els.authModal.classList.contains('hidden')) {
        stopFirebaseVerificationPoll();
        return;
      }
      if (!els.firebaseVerifySection || els.firebaseVerifySection.classList.contains('hidden')) {
        stopFirebaseVerificationPoll();
        return;
      }
      try {
        const sdk = await ensureFirebaseAuth();
        if (!sdk || !sdk.fbAuth.currentUser) return;
        await sdk.fbAuth.currentUser.reload();
        if (sdk.fbAuth.currentUser.emailVerified) {
          stopFirebaseVerificationPoll();
          await finalizeFirebaseVerifiedUser(sdk);
        }
      } catch (_) {}
    }, 3000);
  }

  async function ensureFirebaseAuth() {
    await loadHealth();
    const fbCfg = state.health && state.health.firebase;
    if (!fbCfg || !fbCfg.enabled) return null;
    if (!firebaseSdkPromise) {
      firebaseSdkPromise = (async () => {
        try {
          const [{ initializeApp, getApps }, authMod] = await Promise.all([
            import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),
            import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js')
          ]);
          const existingMatching = getApps().find(
            (a) => a && a.options && a.options.apiKey === fbCfg.apiKey && a.options.projectId === fbCfg.projectId
          );
          const appName = getApps().length ? `wowcody-${String(fbCfg.apiKey).slice(-6)}` : undefined;
          const app =
            existingMatching ||
            initializeApp(
              {
                apiKey: fbCfg.apiKey,
                authDomain: fbCfg.authDomain,
                projectId: fbCfg.projectId,
                ...(fbCfg.appId ? { appId: fbCfg.appId } : {})
              },
              appName
            );
          return { fbAuth: authMod.getAuth(app), authMod };
        } catch (err) {
          firebaseSdkPromise = null;
          throw err;
        }
      })();
    }
    return firebaseSdkPromise;
  }

  function formatFirebaseAuthError(err) {
    const code = (err && err.code) || '';
    switch (code) {
      case 'auth/email-already-in-use':
        return 'An account with this email already exists in Firebase. Switch to Sign In (if unverified, signing in will let you resend the verification link).';
      case 'auth/weak-password':
        return 'Password is too weak. Use at least 8 characters with uppercase, lowercase, and a number.';
      case 'auth/invalid-email':
        return 'Please enter a valid Gmail or email address.';
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return 'Invalid email or password.';
      case 'auth/user-disabled':
        return 'This Firebase account has been disabled.';
      case 'auth/too-many-requests':
        return 'Too many verification attempts. Wait a few minutes before requesting another email.';
      case 'auth/configuration-not-found': {
        const pid = state.health && state.health.firebase && state.health.firebase.projectId;
        const url = pid
          ? `https://console.firebase.google.com/project/${encodeURIComponent(pid)}/authentication`
          : 'https://console.firebase.google.com/project/_/authentication';
        return {
          message:
            'Firebase Authentication has not been initialized yet for this project. Open Firebase Console → Authentication → click "Get started", enable Email/Password & Google, then retry:',
          link: { url, label: 'Initialize Firebase Auth' }
        };
      }
      case 'auth/operation-not-allowed': {
        const pid = state.health && state.health.firebase && state.health.firebase.projectId;
        const url = pid
          ? `https://console.firebase.google.com/project/${encodeURIComponent(pid)}/authentication/providers`
          : 'https://console.firebase.google.com/project/_/authentication/providers';
        return {
          message:
            'Email/Password or Google sign-in is disabled on your Firebase project. Enable both providers in Firebase Console and try again:',
          link: { url, label: 'Open Firebase Sign-in Method' }
        };
      }
      case 'auth/invalid-api-key':
      case 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
        return 'Firebase rejected FIREBASE_API_KEY in .env. Please verify your Web API Key in Firebase Console.';
      case 'auth/network-request-failed':
        return 'Network error reaching Google Firebase. Check your internet connection.';
      case 'auth/popup-closed-by-user':
        return 'Google sign-in popup was closed before completing.';
      case 'auth/unauthorized-domain':
        return 'This domain is not yet authorized in Firebase Console (Authentication → Settings → Authorized domains).';
      default: {
        const msg = String((err && err.message) || '');
        if (msg.toLowerCase().includes('api-key-not-valid')) {
          return 'Firebase rejected FIREBASE_API_KEY in .env. Check for an O vs 0 typo and copy the Web API Key directly from Firebase Console.';
        }
        return msg || 'Authentication failed.';
      }
    }
  }

  function switchAuthMode(mode) {
    clearAuthAlert();
    const isVerify = mode === 'verify';
    if (!isVerify) stopFirebaseVerificationPoll();
    const isGoogleConsent = mode === 'google-consent';
    els.authTabs.classList.toggle('hidden', isVerify || isGoogleConsent);
    if (els.googleAuthWrap) {
      const fbEnabled = Boolean(state.health && state.health.firebase && state.health.firebase.enabled);
      els.googleAuthWrap.classList.toggle('hidden', isVerify || isGoogleConsent || !fbEnabled);
    }
    if (els.firebaseSetupHint) {
      const fbEnabled = Boolean(state.health && state.health.firebase && state.health.firebase.enabled);
      els.firebaseSetupHint.classList.toggle('hidden', isVerify || isGoogleConsent || fbEnabled);
    }

    if (els.authTabIndicator && !isVerify && !isGoogleConsent) {
      els.authTabIndicator.style.transform = mode === 'signup' ? 'translateX(100%)' : 'translateX(0%)';
    }

    const forms = [
      { el: els.loginForm, active: mode === 'login' },
      { el: els.signupForm, active: mode === 'signup' },
      { el: els.verifyForm, active: mode === 'verify' },
      { el: els.googleConsentForm, active: isGoogleConsent }
    ];
    forms.forEach(({ el, active }) => {
      if (!el) return;
      el.classList.toggle('hidden', !active);
      el.classList.remove('is-active');
      if (active) {
        void el.offsetWidth;
        el.classList.add('is-active');
      }
    });

    els.authTabs.querySelectorAll('.auth-tab').forEach((btn) => {
      const isActive = btn.dataset.tab === mode;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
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
    if (isFirebaseLink) {
      startFirebaseVerificationPoll();
    } else {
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
    const colors = ['#d96b6b', '#d96b6b', '#e06d82', '#d6c5bc', '#8cd4a0', '#8cd4a0'];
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
      els.heroSigninBtn.textContent = loggedIn ? 'Open Studio' : 'Sign Up — Free';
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
    if (els.modalConsentMeta) {
      const c = state.user.consents;
      els.modalConsentMeta.textContent = c && c.legalConsentAt
        ? `Verified (${state.user.authProvider === 'firebase' ? 'Firebase' : 'Email'}) · Consent v${c.policyVersion || '2026-12'}`
        : `Verified (${state.user.authProvider === 'firebase' ? 'Firebase' : 'Email'})`;
    }
    els.statQueries.textContent = (state.user.totalQueries || 0).toLocaleString();
    els.statCacheHits.textContent = (state.user.cacheHits || 0).toLocaleString();
    els.statDailyTokens.textContent = dailyUsed.toLocaleString();
    els.statTotalTokens.textContent = (state.user.totalTokensUsed || 0).toLocaleString();
    els.budgetPctLabel.textContent = `${dailyUsed.toLocaleString()} / ${dailyLimit.toLocaleString()} (${pct}%)`;
    els.budgetBarFill.style.width = `${pct}%`;
    els.budgetBarFill.style.background = pct > 85 ? '#ef6c6c' : '#e06d82';
    els.modalPrefLang.value = state.user.preferredLanguage || 'Python';
  }

  async function loadHealth() {
    try {
      const [health, legalRes] = await Promise.all([
        api('/api/health'),
        api('/api/legal').catch(() => null)
      ]);
      state.health = health;
      if (health.business) state.business = health.business;
      if (legalRes && legalRes.ok) {
        if (legalRes.business) state.business = legalRes.business;
        if (Array.isArray(legalRes.thirdPartySdks)) state.thirdPartySdks = legalRes.thirdPartySdks;
      }
      if (els.footerBizLabel && state.business) {
        els.footerBizLabel.textContent = `${state.business.legalEntity} · Free · No Hidden Fees`;
      }
      if (Array.isArray(health.supportedLanguages) && health.supportedLanguages.length) {
        state.supportedLanguages = health.supportedLanguages;
      }
      populateLanguageSelects();
      renderCompareChips();

      const fbEnabled = Boolean(health.firebase && health.firebase.enabled);
      if (els.googleAuthWrap) {
        els.googleAuthWrap.classList.toggle('hidden', !fbEnabled);
      }
      if (els.firebaseSetupHint) {
        els.firebaseSetupHint.classList.toggle('hidden', fbEnabled);
      }

      if (health.hasApiKey) {
        els.llmStatusPill.classList.remove('offline');
        els.llmStatusText.textContent =
          health.provider === 'auto-race'
            ? 'Gemini + OpenAI · Fastest'
            : `${health.provider} · ${health.model}`;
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
            <button type="button" class="history-item-select" data-select-id="${escapeHtml(item.id)}">
              <div class="history-item-title">${escapeHtml(title)}</div>
            </button>
            <div class="history-item-meta">
              <span>${escapeHtml((item.comparedLanguages || []).join(' vs '))} · ${escapeHtml(tokenLabel)}</span>
              <span class="history-item-actions">
                <button type="button" class="tiny-icon-btn ${item.isFavorite ? 'fav' : ''}" data-action="fav" data-id="${escapeHtml(item.id)}" aria-label="${item.isFavorite ? 'Remove star from analysis' : 'Star analysis'}" title="Toggle Star">${item.isFavorite ? '★' : '☆'}</button>
                <button type="button" class="tiny-icon-btn" data-action="delete" data-id="${escapeHtml(item.id)}" aria-label="Delete saved analysis" title="Delete">✕</button>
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
        const active = btn.dataset.lens === clean;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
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
                <div class="score-bar-track"><div class="score-bar-fill" data-target-width="${lang.syntaxScore}" style="width:0%;background:#e06d82"></div></div>
                <p class="score-note">${escapeHtml(lang.syntaxNote)}</p>
              </div>` : ''}

            ${showApproach ? `
              <div class="score-row">
                <div class="score-head"><span>Approach &amp; Idioms</span><span>${lang.approachScore}/100</span></div>
                <div class="score-bar-track"><div class="score-bar-fill" data-target-width="${lang.approachScore}" style="width:0%;background:#f7efe3"></div></div>
                <p class="score-note">${escapeHtml(lang.approachNote)}</p>
              </div>` : ''}

            ${showSpeed ? `
              <div class="score-row">
                <div class="score-head"><span>Time Efficiency</span><span>${lang.timeEfficiencyScore}/100</span></div>
                <div class="score-bar-track"><div class="score-bar-fill" data-target-width="${lang.timeEfficiencyScore}" style="width:0%;background:#8cd4a0"></div></div>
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
                  <td><button type="button" class="matrix-lang-btn" data-open-lang="${escapeHtml(l.language)}">${escapeHtml(l.language)}</button>${isWinner ? ' <span class="winner-tag">Best</span>' : ''}</td>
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
      const msPart = entry.latencyMs ? ` · ${(entry.latencyMs / 1000).toFixed(2)}s` : '';
      els.resTokenBadge.textContent = `${tot} tokens · ${entry.model}${msPart}`;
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
      const items = Array.from(els.cmdList.querySelectorAll('.cmd-item'));
      if (e.key === 'ArrowDown' && items.length) {
        e.preventDefault();
        items[0].focus();
      } else if (e.key === 'Enter') {
        const first = els.cmdList._filtered && els.cmdList._filtered[0];
        if (first) {
          closeCmdModal();
          first.action();
        }
      }
    });
  }
  if (els.cmdList) {
    els.cmdList.addEventListener('keydown', (e) => {
      const items = Array.from(els.cmdList.querySelectorAll('.cmd-item'));
      const idx = items.indexOf(document.activeElement);
      if (idx === -1) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        items[(idx + 1) % items.length].focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (idx === 0) els.cmdInput.focus();
        else items[idx - 1].focus();
      }
    });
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
      btn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
    });
  });

  if (els.signupAgeBracket) {
    els.signupAgeBracket.addEventListener('change', () => {
      const isUnder13 = els.signupAgeBracket.value === 'under13';
      if (els.underageNotice) els.underageNotice.classList.toggle('hidden', !isUnder13);
      if (els.signupSubmit) els.signupSubmit.disabled = isUnder13;
    });
  }

  els.authTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.auth-tab');
    if (btn) switchAuthMode(btn.dataset.tab);
  });

  els.authTabs.addEventListener('keydown', (e) => {
    const tabs = Array.from(els.authTabs.querySelectorAll('.auth-tab'));
    const idx = tabs.indexOf(document.activeElement);
    if (idx === -1) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = tabs[(idx + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      switchAuthMode(next.dataset.tab);
      next.focus();
    }
  });

  els.signupPassword.addEventListener('input', () => {
    evaluatePasswordStrength(els.signupPassword.value);
  });

  async function completeFirebaseServerLogin(idToken, consentPayload = null) {
    const data = await api('/api/auth/firebase', {
      method: 'POST',
      body: JSON.stringify({
        idToken,
        preferredLanguage: els.signupLanguage ? els.signupLanguage.value : 'Python',
        ...(consentPayload || {})
      })
    });
    state.user = data.user;
    state.pendingGoogleIdToken = '';
    state.pendingSignupConsents = null;
    state.activeSurface = 'workspace';
    closeAuthModal();
    applyAuthUI();
    showToast(`Signed in via Google as ${state.user.name}`);
  }

  if (els.googleSigninBtn) {
    els.googleSigninBtn.addEventListener('click', async () => {
      clearAuthAlert();
      const isOnSignupTab = !els.signupForm.classList.contains('hidden');
      let consentPayload = null;
      if (isOnSignupTab) {
        const ageBracket = els.signupAgeBracket ? els.signupAgeBracket.value : '';
        if (ageBracket === 'under13') {
          showAuthAlert(
            'Accounts for children under 13 (or 16 in the EEA/UK) require a parent or legal guardian to review our Privacy Policy and create the account.',
            'error'
          );
          return;
        }
        if (!ageBracket || !els.signupAgeConsent.checked || !els.signupLegalConsent.checked) {
          showAuthAlert(
            'Please select your age group and check both consent boxes before creating an account with Google.',
            'error'
          );
          return;
        }
        consentPayload = { ageBracket, ageConsent: true, legalConsent: true };
      }

      const prevGoogleHtml = els.googleSigninBtn.innerHTML;
      els.googleSigninBtn.disabled = true;
      els.googleSigninBtn.textContent = 'Connecting to Google...';
      trackEvent('google_signin_click');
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
        try {
          await completeFirebaseServerLogin(idToken, consentPayload);
          trackEvent('google_signin_success');
        } catch (serverErr) {
          if (serverErr.data && serverErr.data.code === 'CONSENT_REQUIRED') {
            state.pendingGoogleIdToken = idToken;
            if (els.googleConsentEmail) els.googleConsentEmail.textContent = serverErr.data.email || cred.user.email || '';
            switchAuthMode('google-consent');
            showAuthAlert('One quick step: confirm your age group and policy agreement to create your account.', 'success');
          } else {
            throw serverErr;
          }
        }
      } catch (err) {
        displayAuthError(err);
      } finally {
        els.googleSigninBtn.disabled = false;
        els.googleSigninBtn.innerHTML = prevGoogleHtml;
      }
    });
  }

  if (els.googleConsentForm) {
    els.googleConsentForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAuthAlert();
      const ageBracket = els.googleAgeBracket ? els.googleAgeBracket.value : '';
      if (ageBracket === 'under13') {
        showAuthAlert(
          'Accounts for children under 13 (or 16 in the EEA/UK) require verified parent/legal guardian consent.',
          'error'
        );
        return;
      }
      if (!ageBracket || !els.googleAgeConsent.checked || !els.googleLegalConsent.checked) {
        showAuthAlert('Please select your age group and check both required consent boxes.', 'error');
        return;
      }
      if (!state.pendingGoogleIdToken) {
        switchAuthMode('login');
        showAuthAlert('Google sign-in session expired. Please try Continue with Google again.', 'error');
        return;
      }
      try {
        await completeFirebaseServerLogin(state.pendingGoogleIdToken, {
          ageBracket,
          ageConsent: true,
          legalConsent: true
        });
      } catch (err) {
        showAuthAlert(err.message || 'Could not complete Google registration.', 'error');
      }
    });
  }

  if (els.googleConsentCancel) {
    els.googleConsentCancel.addEventListener('click', () => {
      state.pendingGoogleIdToken = '';
      switchAuthMode('login');
    });
  }

  async function finalizeFirebaseVerifiedUser(sdk) {
    const idToken = await sdk.fbAuth.currentUser.getIdToken(true);
    const consents = state.pendingSignupConsents || {
      preferredLanguage: els.signupLanguage ? els.signupLanguage.value : 'Python'
    };
    try {
      const data = await api('/api/auth/firebase', {
        method: 'POST',
        body: JSON.stringify({
          idToken,
          ...consents
        })
      });
      state.user = data.user;
      state.pendingSignupConsents = null;
      state.activeSurface = 'workspace';
      closeAuthModal();
      applyAuthUI();
      showToast('Gmail verified & signed in.');
    } catch (err) {
      if (err.data && err.data.code === 'CONSENT_REQUIRED') {
        state.pendingGoogleIdToken = idToken;
        if (els.googleConsentEmail) els.googleConsentEmail.textContent = err.data.email || state.pendingVerifyEmail;
        switchAuthMode('google-consent');
        showAuthAlert('One quick step: confirm your age group and policy agreement to create your account.', 'success');
      } else {
        throw err;
      }
    }
  }

  els.loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAuthAlert();
    const email = els.loginEmail.value.trim();
    const password = els.loginPassword.value;
    const submitBtn = document.getElementById('login-submit');
    const prevLoginHtml = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Signing In...';
    }
    try {
      const fbEnabled = Boolean(state.health && state.health.firebase && state.health.firebase.enabled);
      const smtpEnabled = Boolean(state.health && state.health.smtpConfigured);

      if (fbEnabled && !smtpEnabled) {
        try {
          const sdk = await ensureFirebaseAuth();
          const { fbAuth, authMod } = sdk;
          const cred = await authMod.signInWithEmailAndPassword(fbAuth, email, password);
          await cred.user.reload();
          if (!cred.user.emailVerified) {
            openVerifyStep(email, 'firebase', `Please verify ${email} via the link in your Gmail inbox first.`);
            return;
          }
          const idToken = await cred.user.getIdToken(true);
          try {
            const data = await api('/api/auth/firebase', {
              method: 'POST',
              body: JSON.stringify({ idToken })
            });
            state.user = data.user;
            state.activeSurface = 'workspace';
            closeAuthModal();
            applyAuthUI();
            showToast(`Signed in as ${state.user.name}`);
          } catch (serverErr) {
            if (serverErr.data && serverErr.data.code === 'CONSENT_REQUIRED') {
              state.pendingGoogleIdToken = idToken;
              if (els.googleConsentEmail) els.googleConsentEmail.textContent = serverErr.data.email || email;
              switchAuthMode('google-consent');
              showAuthAlert('One quick step: confirm your age group and policy agreement to finish creating your account.', 'success');
            } else {
              throw serverErr;
            }
          }
          return;
        } catch (fbErr) {
          // Allow existing verified local accounts (e.g. created before Firebase setup) to sign in cleanly
          const fbCode = String((fbErr && fbErr.code) || '');
          const canTryLocal =
            fbCode === 'auth/invalid-credential' ||
            fbCode === 'auth/user-not-found' ||
            fbCode === 'auth/wrong-password' ||
            fbCode === 'auth/operation-not-allowed' ||
            fbCode === 'auth/configuration-not-found' ||
            fbCode === 'auth/invalid-api-key' ||
            String((fbErr && fbErr.message) || '').toLowerCase().includes('api-key-not-valid');
          if (!canTryLocal) throw fbErr;

          try {
            const localData = await api('/api/auth/login', {
              method: 'POST',
              body: JSON.stringify({ email, password })
            });
            state.user = localData.user;
            state.activeSurface = 'workspace';
            closeAuthModal();
            applyAuthUI();
            showToast(`Signed in as ${state.user.name}`);
            return;
          } catch (localErr) {
            if (localErr && localErr.data && localErr.data.code === 'NEEDS_VERIFICATION') {
              throw localErr;
            }
            throw fbErr;
          }
        }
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
        displayAuthError(err);
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = prevLoginHtml;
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
    const ageBracket = els.signupAgeBracket ? els.signupAgeBracket.value : '';
    const ageConsent = Boolean(els.signupAgeConsent && els.signupAgeConsent.checked);
    const legalConsent = Boolean(els.signupLegalConsent && els.signupLegalConsent.checked);

    if (password.length < 8 || password.length > 128 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
      showAuthAlert('Password must be 8+ characters with at least 1 uppercase letter, 1 lowercase letter, and 1 number.', 'error');
      return;
    }
    if (ageBracket === 'under13') {
      showAuthAlert(
        'Accounts for children under 13 (or 16 in the EEA/UK) cannot be created directly without verified parent/legal guardian consent.',
        'error'
      );
      return;
    }
    if (!ageBracket || !ageConsent || !legalConsent) {
      showAuthAlert(
        'Please confirm your age group and check both consent boxes (Age Eligibility and Terms/Privacy/Cookies).',
        'error'
      );
      return;
    }

    const prevSignupHtml = els.signupSubmit ? els.signupSubmit.innerHTML : '';
    if (els.signupSubmit) {
      els.signupSubmit.disabled = true;
      els.signupSubmit.textContent = 'Creating Account...';
    }
    try {
      const fbEnabled = Boolean(state.health && state.health.firebase && state.health.firebase.enabled);
      const smtpEnabled = Boolean(state.health && state.health.smtpConfigured);

      // Prefer Firebase real email verification when Firebase is configured and custom SMTP is off
      if (fbEnabled && !smtpEnabled) {
        // Pre-validate real mail domain/MX/disposable rules & duplicate check BEFORE creating a Firebase user
        await api('/api/auth/check-email', {
          method: 'POST',
          body: JSON.stringify({
            name,
            email,
            preferredLanguage,
            password,
            ageBracket,
            ageConsent,
            legalConsent
          })
        });

        const sdk = await ensureFirebaseAuth();
        const { fbAuth, authMod } = sdk;
        const cred = await authMod.createUserWithEmailAndPassword(fbAuth, email, password);
        if (name) await authMod.updateProfile(cred.user, { displayName: name });
        await sendFirebaseVerificationEmail(authMod, cred.user);
        state.pendingSignupConsents = { ageBracket, ageConsent: true, legalConsent: true, preferredLanguage };
        openVerifyStep(
          email,
          'firebase',
          `Verification link sent to ${email}. Open the link in your real Gmail inbox to continue.`
        );
        return;
      }

      const data = await api('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          preferredLanguage,
          password,
          ageBracket,
          ageConsent,
          legalConsent
        })
      });
      openVerifyStep(data.email, 'otp', data.message);
    } catch (err) {
      displayAuthError(err);
    } finally {
      if (els.signupSubmit && (!els.signupAgeBracket || els.signupAgeBracket.value !== 'under13')) {
        els.signupSubmit.disabled = false;
        els.signupSubmit.innerHTML = prevSignupHtml;
      }
    }
  });

  if (els.firebaseCheckVerifiedBtn) {
    els.firebaseCheckVerifiedBtn.addEventListener('click', async () => {
      clearAuthAlert();
      els.firebaseCheckVerifiedBtn.disabled = true;
      try {
        const sdk = await ensureFirebaseAuth();
        if (!sdk || !sdk.fbAuth.currentUser) {
          showAuthAlert('Session expired — please sign in again.', 'error');
          switchAuthMode('login');
          return;
        }
        await sdk.fbAuth.currentUser.reload();
        if (!sdk.fbAuth.currentUser.emailVerified) {
          showAuthAlert('Your Gmail is not verified yet. Open the confirmation link sent to your inbox first (check Spam/Promotions if missing).', 'error');
          return;
        }
        stopFirebaseVerificationPoll();
        await finalizeFirebaseVerifiedUser(sdk);
      } catch (err) {
        displayAuthError(err);
      } finally {
        els.firebaseCheckVerifiedBtn.disabled = false;
      }
    });
  }

  if (els.firebaseResendLinkBtn) {
    els.firebaseResendLinkBtn.addEventListener('click', async () => {
      clearAuthAlert();
      els.firebaseResendLinkBtn.disabled = true;
      try {
        const sdk = await ensureFirebaseAuth();
        if (!sdk || !sdk.fbAuth.currentUser) {
          showAuthAlert('Please sign in first to resend the verification email.', 'error');
          return;
        }
        await sendFirebaseVerificationEmail(sdk.authMod, sdk.fbAuth.currentUser);
        showAuthAlert(`Sent a fresh verification link to ${state.pendingVerifyEmail}.`, 'success');
      } catch (err) {
        displayAuthError(err);
      } finally {
        els.firebaseResendLinkBtn.disabled = false;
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
    if (firebaseSdkPromise) {
      const sdk = await firebaseSdkPromise.catch(() => null);
      if (sdk && sdk.fbAuth) await sdk.authMod.signOut(sdk.fbAuth).catch(() => {});
    }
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
            <img src="${img.dataUrl}" alt="Uploaded code screenshot: ${escapeHtml(img.name)}" class="attachment-thumb" />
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
        const active = p === btn;
        p.classList.toggle('active', active);
        p.setAttribute('aria-checked', active ? 'true' : 'false');
      });
    });
    els.focusSelector.addEventListener('keydown', (e) => {
      const pills = Array.from(els.focusSelector.querySelectorAll('.focus-pill'));
      const idx = pills.indexOf(document.activeElement);
      if (idx === -1) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const next = pills[(idx + (e.key === 'ArrowRight' ? 1 : pills.length - 1)) % pills.length];
        next.click();
        next.focus();
      }
    });
  }

  if (els.resultLensBar) {
    els.resultLensBar.addEventListener('click', (e) => {
      const tab = e.target.closest('.lens-tab');
      if (tab) switchResultLens(tab.dataset.lens);
    });
    els.resultLensBar.addEventListener('keydown', (e) => {
      const tabs = Array.from(els.resultLensBar.querySelectorAll('.lens-tab'));
      const idx = tabs.indexOf(document.activeElement);
      if (idx === -1) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const next = tabs[(idx + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
        switchResultLens(next.dataset.lens);
        next.focus();
      }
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
    els.favFilterBtn.setAttribute('aria-pressed', state.favoritesOnly ? 'true' : 'false');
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

    const selectBtn = e.target.closest('[data-select-id]');
    const row = selectBtn || e.target.closest('.history-item');
    if (!row) return;
    const targetId = row.dataset.selectId || row.dataset.id;
    const found = state.history.find((h) => h.id === targetId);
    if (found) renderAnalysis(found);
  });

  els.accountBtn.addEventListener('click', () => {
    updateAccountModalStats();
    if (els.clearHistoryConfirm) els.clearHistoryConfirm.classList.add('hidden');
    openModalElement(els.accountModal, els.closeAccountModal);
  });

  els.closeAccountModal.addEventListener('click', () => {
    closeModalElement(els.accountModal);
  });

  els.accountModal.addEventListener('click', (e) => {
    if (e.target === els.accountModal) closeModalElement(els.accountModal);
  });

  // --- Data Export, History Clear & Account Deletion ---

  if (els.exportUserDataBtn) {
    els.exportUserDataBtn.addEventListener('click', async () => {
      try {
        const data = await api('/api/auth/export');
        const blob = new Blob([JSON.stringify(data.export, null, 2)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'wowcody-my-data.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast('Downloaded your personal data archive (JSON).');
      } catch (err) {
        showToast(err.message);
      }
    });
  }

  if (els.clearHistoryBtn && els.clearHistoryConfirm) {
    els.clearHistoryBtn.addEventListener('click', () => {
      els.clearHistoryConfirm.classList.remove('hidden');
    });
  }

  if (els.cancelClearHistoryBtn && els.clearHistoryConfirm) {
    els.cancelClearHistoryBtn.addEventListener('click', () => {
      els.clearHistoryConfirm.classList.add('hidden');
    });
  }

  if (els.confirmClearHistoryBtn) {
    els.confirmClearHistoryBtn.addEventListener('click', async () => {
      try {
        await api('/api/history', { method: 'DELETE' });
        state.history = [];
        state.currentAnalysis = null;
        els.resultsArena.classList.add('hidden');
        els.clearHistoryConfirm.classList.add('hidden');
        renderHistoryList();
        showToast('All saved analyses cleared.');
      } catch (err) {
        showToast(err.message);
      }
    });
  }

  function openDeleteAccountModal() {
    if (!state.user) return;
    closeModalElement(els.accountModal);
    if (els.deleteAccountAlert) {
      els.deleteAccountAlert.classList.add('hidden');
      els.deleteAccountAlert.textContent = '';
    }
    if (els.deleteAccountPassword) els.deleteAccountPassword.value = '';
    if (els.deleteConfirmInput) els.deleteConfirmInput.value = '';
    const isFirebase = state.user.authProvider === 'firebase';
    if (els.deletePasswordField) els.deletePasswordField.classList.toggle('hidden', isFirebase);
    if (els.deleteAccountPassword) els.deleteAccountPassword.required = !isFirebase;
    openModalElement(
      els.deleteAccountModal,
      isFirebase ? els.deleteConfirmInput : els.deleteAccountPassword
    );
  }

  if (els.openDeleteAccountBtn) {
    els.openDeleteAccountBtn.addEventListener('click', openDeleteAccountModal);
  }
  if (els.closeDeleteModal) {
    els.closeDeleteModal.addEventListener('click', () => closeModalElement(els.deleteAccountModal));
  }
  if (els.cancelDeleteAccountBtn) {
    els.cancelDeleteAccountBtn.addEventListener('click', () => closeModalElement(els.deleteAccountModal));
  }
  if (els.deleteAccountModal) {
    els.deleteAccountModal.addEventListener('click', (e) => {
      if (e.target === els.deleteAccountModal) closeModalElement(els.deleteAccountModal);
    });
  }

  if (els.deleteAccountForm) {
    els.deleteAccountForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (els.deleteAccountAlert) els.deleteAccountAlert.classList.add('hidden');
      const confirmText = els.deleteConfirmInput.value.trim();
      const password = els.deleteAccountPassword ? els.deleteAccountPassword.value : '';
      const delBtn = els.deleteAccountForm.querySelector('button[type="submit"]');
      const prevDelText = delBtn ? delBtn.textContent : '';
      if (delBtn) {
        delBtn.disabled = true;
        delBtn.textContent = 'Deleting...';
      }
      try {
        await api('/api/auth/account', {
          method: 'DELETE',
          body: JSON.stringify({ confirmText, password })
        });
        if (firebaseSdkPromise) {
          const sdk = await firebaseSdkPromise.catch(() => null);
          if (sdk && sdk.fbAuth && sdk.fbAuth.currentUser) {
            await sdk.fbAuth.currentUser.delete().catch(() => sdk.authMod.signOut(sdk.fbAuth));
          }
        }
        trackEvent('account_deleted');
        state.user = null;
        state.activeSurface = 'home';
        state.history = [];
        state.currentAnalysis = null;
        els.resultsArena.classList.add('hidden');
        closeModalElement(els.deleteAccountModal);
        applyAuthUI();
        window.location.href = '/thank-you?event=deleted';
      } catch (err) {
        if (els.deleteAccountAlert) {
          els.deleteAccountAlert.textContent = err.message;
          els.deleteAccountAlert.className = 'alert error';
          els.deleteAccountAlert.classList.remove('hidden');
        }
      } finally {
        if (delBtn) {
          delBtn.disabled = false;
          delBtn.textContent = prevDelText;
        }
      }
    });
  }

  // --- Cookie Consent Manager ---
  const COOKIE_STORAGE_KEY = 'wowcody_cookie_consent_v1';
  let fontsInjected = false;

  function applyCookieConsent(prefs) {
    if (prefs && prefs.externalFonts && !fontsInjected) {
      fontsInjected = true;
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href =
        'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;1,6..72,400;1,6..72,500&display=swap';
      document.head.appendChild(link);
    }
    if (els.cookiePrefFunctional) els.cookiePrefFunctional.checked = Boolean(prefs && prefs.preferences);
    if (els.cookiePrefFonts) els.cookiePrefFonts.checked = Boolean(prefs && prefs.externalFonts);
  }

  function saveCookieConsent(prefs) {
    const clean = {
      necessary: true,
      preferences: Boolean(prefs.preferences),
      externalFonts: Boolean(prefs.externalFonts),
      updatedAt: new Date().toISOString()
    };
    try {
      localStorage.setItem(COOKIE_STORAGE_KEY, JSON.stringify(clean));
    } catch (_) {}
    applyCookieConsent(clean);
    if (els.cookieBanner) els.cookieBanner.classList.add('hidden');
    closeModalElement(els.cookieModal);
  }

  function initCookieConsent() {
    let saved = null;
    try {
      const raw = localStorage.getItem(COOKIE_STORAGE_KEY);
      if (raw) saved = JSON.parse(raw);
    } catch (_) {}
    if (!saved) {
      if (els.cookieBanner) els.cookieBanner.classList.remove('hidden');
      applyCookieConsent({ necessary: true, preferences: false, externalFonts: false });
    } else {
      applyCookieConsent(saved);
    }
  }

  if (els.cookieRejectBtn) {
    els.cookieRejectBtn.addEventListener('click', () => {
      saveCookieConsent({ preferences: false, externalFonts: false });
      showToast('Saved: strictly necessary cookies only.');
    });
  }
  if (els.cookieAcceptBtn) {
    els.cookieAcceptBtn.addEventListener('click', () => {
      saveCookieConsent({ preferences: true, externalFonts: true });
      showToast('Cookie preferences saved.');
    });
  }
  if (els.cookieCustomizeBtn) {
    els.cookieCustomizeBtn.addEventListener('click', () => {
      openModalElement(els.cookieModal, els.closeCookieModal);
    });
  }
  if (els.footerCookieSettingsBtn) {
    els.footerCookieSettingsBtn.addEventListener('click', () => {
      openModalElement(els.cookieModal, els.closeCookieModal);
    });
  }
  if (els.closeCookieModal) {
    els.closeCookieModal.addEventListener('click', () => closeModalElement(els.cookieModal));
  }
  if (els.cookieModal) {
    els.cookieModal.addEventListener('click', (e) => {
      if (e.target === els.cookieModal) closeModalElement(els.cookieModal);
    });
  }
  if (els.cookieSaveRejectBtn) {
    els.cookieSaveRejectBtn.addEventListener('click', () => {
      saveCookieConsent({ preferences: false, externalFonts: false });
      showToast('Saved: strictly necessary cookies only.');
    });
  }
  if (els.cookieSavePrefsBtn) {
    els.cookieSavePrefsBtn.addEventListener('click', () => {
      saveCookieConsent({
        preferences: Boolean(els.cookiePrefFunctional && els.cookiePrefFunctional.checked),
        externalFonts: Boolean(els.cookiePrefFonts && els.cookiePrefFonts.checked)
      });
      showToast('Cookie preferences saved.');
    });
  }

  // --- Legal, Business Details & SDK Audit Modal ---
  function renderLegalTabContent(tabName) {
    const biz = state.business || {
      brandName: 'WowCody Studio',
      legalEntity: 'WowCody Independent Software Studio',
      businessType: 'Independent Software & Developer Tooling Studio',
      supportEmail: 'support@wowcody.app',
      privacyEmail: 'privacy@wowcody.app',
      location: 'United States (Remote Software Studio)',
      supportHours: 'Monday – Friday, 09:00 – 17:00 UTC',
      policyVersion: '2026-12-16'
    };
    const sdks = state.thirdPartySdks || [];

    if (els.legalTabs) {
      els.legalTabs.querySelectorAll('.legal-tab').forEach((btn) => {
        const active = btn.dataset.legalTab === tabName;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    }

    if (!els.legalModalBody) return;

    if (tabName === 'privacy') {
      els.legalModalBody.innerHTML = `
        <h4>Privacy Policy (Effective ${escapeHtml(biz.policyVersion)})</h4>
        <p><strong>Data Minimization:</strong> We collect only what is needed to operate WowCody: your email address (for verification/login), optional display name, preferred language, salted password hash (or Firebase UID), age-group &amp; legal consent timestamps, and analyses you choose to save while signed in. We do not collect phone numbers, addresses, ad identifiers, or User-Agent strings.</p>
        <h4>Children's Privacy &amp; Age Consent</h4>
        <p>WowCody is not directed to children under 13 (or under 16 in the EEA/UK without verifiable parent or legal guardian consent). Direct sign-up for under-13 users is blocked.</p>
        <h4>Your Rights: Export &amp; Permanent Deletion</h4>
        <p>Signed-in users can export all account data as JSON or permanently delete their account, sessions, and saved history in one step from <strong>Account &amp; Privacy Controls</strong>, or email <a href="mailto:${escapeHtml(biz.privacyEmail)}">${escapeHtml(biz.privacyEmail)}</a>.</p>
      `;
    } else if (tabName === 'terms') {
      els.legalModalBody.innerHTML = `
        <h4>Terms of Service (Effective ${escapeHtml(biz.policyVersion)})</h4>
        <p>By creating an account, you confirm you meet the minimum age requirement (13+ globally / 16+ in the EEA/UK, or verified parent/guardian consent) and agree to use WowCody lawfully without bypassing rate limits or daily token guardrails.</p>
        <h4>Your Code &amp; AI Output Disclaimer</h4>
        <p>You retain 100% ownership of all code and screenshots you submit. Multi-language scores (1–100) and complexity tags are heuristic/AI comparisons—not live hardware execution benchmarks—and should be tested before production use.</p>
        <h4>No Hidden Fees</h4>
        <p>WowCody Studio is free to use with Local Mode and transparent daily token guardrails. No credit card is required.</p>
      `;
    } else if (tabName === 'refund') {
      els.legalModalBody.innerHTML = `
        <h4>Refund Policy &amp; Pricing Transparency</h4>
        <p><strong>100% Free Today — Zero Hidden Fees:</strong> WowCody Studio does not charge subscription fees, setup fees, or hidden charges. Public preview and Local Mode use 0 API tokens, and signed-in accounts display live daily token usage transparently.</p>
        <h4>14-Day Refund Policy (If Paid Plans Are Offered)</h4>
        <p>If any hosted paid tier is ever offered, total pricing and renewal terms are disclosed upfront before checkout, self-serve cancellation is available in two clicks with no dark patterns, and full refunds are honored within 14 calendar days via <a href="mailto:${escapeHtml(biz.supportEmail)}">${escapeHtml(biz.supportEmail)}</a>.</p>
      `;
    } else if (tabName === 'cookies') {
      els.legalModalBody.innerHTML = `
        <h4>Cookie Policy</h4>
        <p>WowCody uses only one strictly necessary cookie (<code>wowcody_session</code>, <code>HttpOnly</code>, <code>SameSite=Lax</code>) when you sign in, plus <code>localStorage</code> to save your cookie consent choice. Zero ad trackers or analytics cookies are used.</p>
        <h4>Audited Third-Party SDKs &amp; External Origins</h4>
        <div class="legal-sdk-list">
          ${sdks
            .map(
              (s) => `
              <div class="legal-sdk-row">
                <strong>${escapeHtml(s.name)} (<code>${escapeHtml(s.origin)}</code>)</strong>
                <p>${escapeHtml(s.category)} — ${escapeHtml(s.purpose)}. Data: ${escapeHtml(s.dataShared)}. Loaded: ${escapeHtml(s.loadedWhen)}.</p>
              </div>
            `
            )
            .join('')}
        </div>
      `;
    } else {
      els.legalModalBody.innerHTML = `
        <h4>Business &amp; Operator Details</h4>
        <ul>
          <li><strong>Brand Name:</strong> ${escapeHtml(biz.brandName)}</li>
          <li><strong>Legal Entity / Operator:</strong> ${escapeHtml(biz.legalEntity)}</li>
          <li><strong>Business Type:</strong> ${escapeHtml(biz.businessType)}</li>
          <li><strong>Support Email:</strong> <a href="mailto:${escapeHtml(biz.supportEmail)}">${escapeHtml(biz.supportEmail)}</a></li>
          <li><strong>Privacy / Data Deletion Email:</strong> <a href="mailto:${escapeHtml(biz.privacyEmail)}">${escapeHtml(biz.privacyEmail)}</a></li>
          <li><strong>Operating Location:</strong> ${escapeHtml(biz.location)}</li>
          <li><strong>Support Hours:</strong> ${escapeHtml(biz.supportHours)}</li>
        </ul>
      `;
    }
  }

  function openLegalModal(tabName = 'privacy') {
    renderLegalTabContent(tabName);
    openModalElement(els.legalModal, els.closeLegalModal);
  }

  if (els.legalTabs) {
    els.legalTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('.legal-tab');
      if (btn) renderLegalTabContent(btn.dataset.legalTab);
    });
    els.legalTabs.addEventListener('keydown', (e) => {
      const tabs = Array.from(els.legalTabs.querySelectorAll('.legal-tab'));
      const idx = tabs.indexOf(document.activeElement);
      if (idx === -1) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const next = tabs[(idx + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
        renderLegalTabContent(next.dataset.legalTab);
        next.focus();
      }
    });
  }

  if (els.closeLegalModal) {
    els.closeLegalModal.addEventListener('click', () => closeModalElement(els.legalModal));
  }
  if (els.legalModal) {
    els.legalModal.addEventListener('click', (e) => {
      if (e.target === els.legalModal) closeModalElement(els.legalModal);
    });
  }

  document.addEventListener('click', (e) => {
    const legalBtn = e.target.closest('[data-open-legal]');
    if (legalBtn) {
      e.preventDefault();
      openLegalModal(legalBtn.dataset.openLegal || 'privacy');
    }
  });

  if (els.footerDeleteDataBtn) {
    els.footerDeleteDataBtn.addEventListener('click', () => {
      if (state.user) {
        openDeleteAccountModal();
      } else {
        openLegalModal('privacy');
        showToast('Sign in to self-delete your account in one step, or contact privacy@wowcody.app.');
      }
    });
  }

  if (els.skipToMain) {
    els.skipToMain.addEventListener('click', (e) => {
      e.preventDefault();
      const target =
        state.user && state.activeSurface === 'workspace' ? els.workspaceView : els.homeView;
      if (target) target.focus({ preventScroll: false });
    });
  }

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (els.cmdModal.classList.contains('hidden')) openCmdModal();
      else closeCmdModal();
      return;
    }
    if (e.key === 'Tab') {
      const activeModal = getTopmostOpenModal();
      if (activeModal) {
        const focusables = getFocusableElements(activeModal);
        if (focusables.length) {
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }
      return;
    }
    if (e.key === 'Escape') {
      const topModal = getTopmostOpenModal();
      if (topModal) closeModalElement(topModal);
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

  if (els.mobileTryBtn) {
    els.mobileTryBtn.addEventListener('click', () => {
      trackEvent('mobile_cta_try');
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      window.scrollTo({ top: maxScroll * 0.94, behavior: 'smooth' });
    });
  }
  if (els.mobileSignupBtn) {
    els.mobileSignupBtn.addEventListener('click', () => {
      trackEvent('mobile_cta_signup');
      openAuthModal('signup');
    });
  }

  (async function init() {
    initCookieConsent();
    renderWipeShowcase();
    populateLanguageSelects();
    updateTokenEstimate();
    trackEvent('page_view');
    await loadHealth();
    await checkSession();
  })();
})();
