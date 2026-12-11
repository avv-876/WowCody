(function () {
  // Top Scroll Progress Bar
  const scrollBar = document.getElementById('scroll-progress');
  function updateScrollProgress() {
    if (!scrollBar) return;
    const doc = document.documentElement;
    const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    const pct = Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100));
    scrollBar.style.width = `${pct.toFixed(2)}%`;
  }
  window.addEventListener('scroll', updateScrollProgress, { passive: true });
  updateScrollProgress();

  const isFinePointer =
    window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!isFinePointer || prefersReduced) {
    window.WowCodyCursor = { refresh() {} };
    return;
  }

  const dot = document.getElementById('cursor-dot');
  const ring = document.getElementById('cursor-ring');
  const label = document.getElementById('cursor-label');
  if (!dot || !ring) return;

  document.body.classList.add('has-custom-cursor');

  let mouseX = -100;
  let mouseY = -100;
  let dotX = -100;
  let dotY = -100;
  let ringX = -100;
  let ringY = -100;
  let prevRingX = -100;
  let prevRingY = -100;
  let visible = false;
  let currentMode = 'default';
  let rafId = null;

  const INTERACTIVE_SELECTOR =
    'a, button:not(:disabled), [role="button"], .history-item, .scenario-btn, .auth-tab, .lang-chip:not(:disabled), .code-tab, .prompt-pill, .icon-pill-btn, .account-chip, .chip-toggle, .matrix-pill, .sandbox-row, .sb-tab, .sb-copy-btn, .mini-action-btn';
  const TEXT_SELECTOR = 'input:not([type="hidden"]):not([type="range"]), textarea, select';

  function setMode(mode, text = '') {
    if (currentMode === mode && (!label || label.textContent === text)) return;
    currentMode = mode;
    ring.classList.toggle('is-hover', mode === 'hover');
    ring.classList.toggle('is-code', mode === 'code');
    ring.classList.toggle('is-text', mode === 'text');
    dot.classList.toggle('is-hover', mode === 'hover');
    dot.classList.toggle('is-text', mode === 'text');
    if (label) {
      label.textContent = text;
    }
  }

  function updateSpotlights(clientX, clientY) {
    const surfaces = document.querySelectorAll('.spotlight-surface');
    for (let i = 0; i < surfaces.length; i++) {
      const el = surfaces[i];
      if (el.offsetParent === null) continue;
      const rect = el.getBoundingClientRect();
      if (
        clientX >= rect.left - 140 &&
        clientX <= rect.right + 140 &&
        clientY >= rect.top - 140 &&
        clientY <= rect.bottom + 140
      ) {
        el.style.setProperty('--mx', `${(clientX - rect.left).toFixed(1)}px`);
        el.style.setProperty('--my', `${(clientY - rect.top).toFixed(1)}px`);
        el.style.setProperty('--spot-opacity', '1');
      } else {
        el.style.setProperty('--spot-opacity', '0');
      }
    }
  }

  function spawnRipple(x, y) {
    const ripple = document.createElement('div');
    ripple.className = 'cursor-ripple';
    ripple.style.left = `${x}px`;
    ripple.style.top = `${y}px`;
    document.body.appendChild(ripple);
    ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
  }

  function tick() {
    dotX += (mouseX - dotX) * 0.48;
    dotY += (mouseY - dotY) * 0.48;
    ringX += (mouseX - ringX) * 0.16;
    ringY += (mouseY - ringY) * 0.16;

    const vx = ringX - prevRingX;
    const vy = ringY - prevRingY;
    prevRingX = ringX;
    prevRingY = ringY;

    const speed = Math.min(Math.hypot(vx, vy), 24);
    const angle = Math.atan2(vy, vx) * (180 / Math.PI);

    dot.style.transform = `translate3d(${dotX.toFixed(2)}px, ${dotY.toFixed(2)}px, 0) translate(-50%, -50%)`;

    if (currentMode === 'default' && speed > 0.6) {
      const stretch = 1 + (speed / 24) * 0.34;
      const squash = 1 - (speed / 24) * 0.2;
      ring.style.transform =
        `translate3d(${ringX.toFixed(2)}px, ${ringY.toFixed(2)}px, 0) ` +
        `translate(-50%, -50%) rotate(${angle.toFixed(1)}deg) scale(${stretch.toFixed(3)}, ${squash.toFixed(3)})`;
    } else {
      ring.style.transform = `translate3d(${ringX.toFixed(2)}px, ${ringY.toFixed(2)}px, 0) translate(-50%, -50%)`;
    }

    const settled =
      Math.abs(mouseX - ringX) < 0.05 &&
      Math.abs(mouseY - ringY) < 0.05 &&
      Math.abs(mouseX - dotX) < 0.05 &&
      Math.abs(mouseY - dotY) < 0.05;

    if (visible && !settled) {
      rafId = requestAnimationFrame(tick);
    } else {
      if (settled && visible) {
        ring.style.transform = `translate3d(${mouseX.toFixed(2)}px, ${mouseY.toFixed(2)}px, 0) translate(-50%, -50%)`;
        dot.style.transform = `translate3d(${mouseX.toFixed(2)}px, ${mouseY.toFixed(2)}px, 0) translate(-50%, -50%)`;
      }
      rafId = null;
    }
  }

  window.addEventListener(
    'mousemove',
    (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      if (!visible) {
        visible = true;
        dotX = mouseX;
        dotY = mouseY;
        ringX = mouseX;
        ringY = mouseY;
        prevRingX = mouseX;
        prevRingY = mouseY;
        dot.classList.add('is-visible');
        ring.classList.add('is-visible');
      }
      if (!rafId) rafId = requestAnimationFrame(tick);

      const target = e.target;
      if (target && target.closest) {
        if (target.closest(TEXT_SELECTOR)) {
          setMode('text');
        } else if (target.closest(INTERACTIVE_SELECTOR)) {
          setMode('hover');
        } else if (target.closest('[data-cursor="code"]')) {
          setMode('code', 'CODE');
        } else {
          setMode('default');
        }
      }

      updateSpotlights(e.clientX, e.clientY);
    },
    { passive: true }
  );

  document.addEventListener('mouseleave', () => {
    visible = false;
    dot.classList.remove('is-visible');
    ring.classList.remove('is-visible');
  });

  window.addEventListener('mousedown', (e) => {
    ring.classList.add('is-down');
    dot.classList.add('is-down');
    spawnRipple(e.clientX, e.clientY);
  });

  window.addEventListener('mouseup', () => {
    ring.classList.remove('is-down');
    dot.classList.remove('is-down');
  });

  function bindMagneticElements() {
    document.querySelectorAll('.magnetic').forEach((el) => {
      if (el.dataset.magneticBound) return;
      el.dataset.magneticBound = '1';
      const strength = Number(el.dataset.magnetic) || 0.2;

      el.addEventListener('mousemove', (e) => {
        if (el.disabled) return;
        const rect = el.getBoundingClientRect();
        const relX = e.clientX - (rect.left + rect.width / 2);
        const relY = e.clientY - (rect.top + rect.height / 2);
        const tx = (relX * strength).toFixed(2);
        const ty = (relY * strength).toFixed(2);
        el.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
      });

      el.addEventListener('mouseleave', () => {
        el.style.transform = 'translate3d(0px, 0px, 0)';
      });
    });
  }

  window.WowCodyCursor = {
    refresh: bindMagneticElements
  };

  bindMagneticElements();
})();
