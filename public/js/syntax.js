(function () {
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  const TOKEN_RE =
    /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:def|class|return|import|from|if|elif|else|for|while|in|with|as|async|await|try|except|finally|raise|public|private|protected|static|final|void|new|function|const|let|var|func|package|struct|impl|fn|mut|pub|match|use|interface|extends|implements|throw|throws|true|false|null|None|nil|self|this|defer|go|range|type|include|sizeof|printf|malloc|free|do|end|defmodule)\b|\b(?:int|size_t|char|float|double|str|bool|List|Map|Set|HashMap|LinkedHashMap|OrderedDict|ThreadPoolExecutor|CompletableFuture|HttpClient|String|Integer|Object|Promise|Vec|Option|Result|usize|i32|i64|byte|error)\b|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*(?=\s*\())/g;

  const KEYWORDS = new Set([
    'def', 'class', 'return', 'import', 'from', 'if', 'elif', 'else', 'for', 'while', 'in',
    'with', 'as', 'async', 'await', 'try', 'except', 'finally', 'raise', 'public', 'private',
    'protected', 'static', 'final', 'void', 'new', 'function', 'const', 'let', 'var', 'func',
    'package', 'struct', 'impl', 'fn', 'mut', 'pub', 'match', 'use', 'interface', 'extends',
    'implements', 'throw', 'throws', 'true', 'false', 'null', 'None', 'nil', 'self', 'this',
    'defer', 'go', 'range', 'type', 'include', 'sizeof', 'printf', 'malloc', 'free', 'do', 'end', 'defmodule'
  ]);

  const TYPES = new Set([
    'int', 'size_t', 'char', 'float', 'double', 'str', 'bool', 'List', 'Map', 'Set',
    'HashMap', 'LinkedHashMap', 'OrderedDict', 'ThreadPoolExecutor', 'CompletableFuture',
    'HttpClient', 'String', 'Integer', 'Object', 'Promise', 'Vec', 'Option', 'Result',
    'usize', 'i32', 'i64', 'byte', 'error'
  ]);

  function tokenizeToHtml(code) {
    const raw = String(code || '');
    let out = '';
    let lastIndex = 0;

    TOKEN_RE.lastIndex = 0;
    let match;
    while ((match = TOKEN_RE.exec(raw)) !== null) {
      if (match.index > lastIndex) {
        out += escapeHtml(raw.slice(lastIndex, match.index));
      }
      const tok = match[0];
      const escaped = escapeHtml(tok);
      let cls = 'tok-fn';

      if (tok.startsWith('//') || tok.startsWith('#') || tok.startsWith('/*')) {
        cls = 'tok-cmt';
      } else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith('`')) {
        cls = 'tok-str';
      } else if (KEYWORDS.has(tok)) {
        cls = 'tok-kw';
      } else if (TYPES.has(tok)) {
        cls = 'tok-type';
      } else if (/^\d/.test(tok)) {
        cls = 'tok-num';
      }

      if (escaped.includes('\n')) {
        out += escaped
          .split('\n')
          .map((part) => `<span class="${cls}">${part}</span>`)
          .join('\n');
      } else {
        out += `<span class="${cls}">${escaped}</span>`;
      }
      lastIndex = TOKEN_RE.lastIndex;
    }
    if (lastIndex < raw.length) {
      out += escapeHtml(raw.slice(lastIndex));
    }
    return out;
  }

  function highlightCode(code) {
    const highlighted = tokenizeToHtml(code);
    const lines = highlighted.split('\n');
    return lines
      .map(
        (lineHtml) =>
          `<span class="code-line"><span class="line-num" aria-hidden="true"></span><span class="line-body">${lineHtml || ' '}</span></span>`
      )
      .join('');
  }

  const PALETTE = [
    { stroke: '#fbf5ec', fill: 'rgba(251, 245, 236, 0.16)' },
    { stroke: '#e06d82', fill: 'rgba(224, 109, 130, 0.17)' },
    { stroke: '#8cd4a0', fill: 'rgba(140, 212, 160, 0.15)' },
    { stroke: '#f0b88a', fill: 'rgba(240, 184, 138, 0.14)' },
    { stroke: '#d6a2d0', fill: 'rgba(214, 162, 208, 0.14)' }
  ];

  const radarAnimMap = new WeakMap();

  function renderRadarChart(container, legendContainer, allLanguages, tooltipEl) {
    if (!container || !Array.isArray(allLanguages) || !allLanguages.length) return;

    const prevAnim = radarAnimMap.get(container);
    if (prevAnim) {
      cancelAnimationFrame(prevAnim);
      radarAnimMap.delete(container);
    }

    // Plot up to 4 languages at a time so 16-language comparisons never turn into spaghetti;
    // users can click any chip in the legend to toggle which languages are charted.
    const visibleSet = new Set(allLanguages.slice(0, 4).map((l) => l.language));

    const axes = [
      { key: 'syntaxScore', label: 'SYNTAX', anchor: 'middle', dx: 0, dy: -6 },
      { key: 'approachScore', label: 'APPROACH', anchor: 'start', dx: 6, dy: 0 },
      { key: 'timeEfficiencyScore', label: 'SPEED', anchor: 'start', dx: 6, dy: 8 },
      { key: 'devVelocityScore', label: 'DEV EASE', anchor: 'end', dx: -6, dy: 8 },
      { key: 'memoryScore', label: 'MEMORY', anchor: 'end', dx: -6, dy: 0 }
    ];

    const w = 360;
    const h = 290;
    const cx = w / 2;
    const cy = h / 2 + 8;
    const maxR = 82;
    const levels = [25, 50, 75, 100];

    const pointAt = (axisIdx, valuePct) => {
      const angle = (Math.PI * 2 * axisIdx) / axes.length - Math.PI / 2;
      const r = (Math.max(0, Math.min(100, valuePct)) / 100) * maxR;
      return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
    };

    let gridSvg = '';
    for (const lvl of levels) {
      const pts = axes.map((_, i) => pointAt(i, lvl).map((n) => n.toFixed(1)).join(',')).join(' ');
      gridSvg += `<polygon points="${pts}" fill="none" stroke="rgba(255,255,255,0.09)" stroke-width="1" />`;
      const [tx, ty] = pointAt(0, lvl);
      gridSvg += `<text x="${(tx + 5).toFixed(1)}" y="${(ty + 3).toFixed(1)}" fill="rgba(255,255,255,0.36)" font-family="JetBrains Mono, monospace" font-size="8.5">${lvl}</text>`;
    }

    axes.forEach((ax, i) => {
      const [x2, y2] = pointAt(i, 100);
      const [lx, ly] = pointAt(i, 118);
      gridSvg += `<line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="rgba(247, 239, 227, 0.14)" stroke-width="1" stroke-dasharray="2 3" />`;
      gridSvg += `<text x="${(lx + ax.dx).toFixed(1)}" y="${(ly + ax.dy).toFixed(1)}" fill="#e6d7cb" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="500" letter-spacing="0.04em" text-anchor="${ax.anchor}" dominant-baseline="middle">${ax.label}</text>`;
    });

    const getPlotted = () => allLanguages.filter((l) => visibleSet.has(l.language));

    function drawFrame(progress) {
      const plotted = getPlotted();
      let polysSvg = '';
      let nodesSvg = '';

      plotted.forEach((lang, idx) => {
        const color = PALETTE[idx % PALETTE.length];
        const coords = axes.map((ax, i) => {
          const val = (lang[ax.key] || 75) * progress;
          return { pt: pointAt(i, val), raw: lang[ax.key] || 75, axLabel: ax.label };
        });
        const ptsAttr = coords.map((c) => c.pt.map((n) => n.toFixed(1)).join(',')).join(' ');

        polysSvg += `<polygon class="radar-poly" data-lang-idx="${idx}" points="${ptsAttr}" fill="${color.fill}" stroke="${color.stroke}" stroke-width="2" stroke-linejoin="round" />`;

        coords.forEach((c) => {
          nodesSvg += `<circle class="radar-node" tabindex="0" role="button" aria-label="${escapeHtml(lang.language)} ${escapeHtml(c.axLabel)} score ${c.raw} out of 100" data-lang-idx="${idx}" data-lang="${escapeHtml(lang.language)}" data-axis="${escapeHtml(c.axLabel)}" data-score="${c.raw}" cx="${c.pt[0].toFixed(1)}" cy="${c.pt[1].toFixed(1)}" r="3.6" fill="#17060c" stroke="${color.stroke}" stroke-width="2" />`;
        });
      });

      container.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="100%" height="260" role="img" aria-label="5-Axis Language Comparison Radar Chart"><title>5-Axis Language Comparison Radar Chart</title>${gridSvg}${polysSvg}${nodesSvg}</svg>`;
    }

    function renderLegend() {
      if (!legendContainer) return;
      const plotted = getPlotted();
      legendContainer.innerHTML = allLanguages
        .map((lang) => {
          const plottedIdx = plotted.findIndex((p) => p.language === lang.language);
          const isOn = plottedIdx !== -1;
          const color = isOn ? PALETTE[plottedIdx % PALETTE.length].stroke : '#52525b';
          return `<button type="button" class="legend-item ${isOn ? '' : 'is-off'}" data-lang="${escapeHtml(lang.language)}"><span class="legend-swatch" style="background:${color}"></span>${escapeHtml(lang.language)}</button>`;
        })
        .join('');

      legendContainer.querySelectorAll('.legend-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          const name = btn.dataset.lang;
          if (visibleSet.has(name)) {
            if (visibleSet.size > 1) visibleSet.delete(name);
          } else {
            if (visibleSet.size >= 5) {
              const first = visibleSet.values().next().value;
              visibleSet.delete(first);
            }
            visibleSet.add(name);
          }
          drawFrame(1);
          bindNodeEvents();
          renderLegend();
        });
      });
    }

    function bindNodeEvents() {
      const setActiveLang = (activeIdx) => {
        container.querySelectorAll('.radar-poly').forEach((poly) => {
          const idx = Number(poly.dataset.langIdx);
          if (activeIdx === null) {
            poly.style.opacity = '1';
            poly.style.strokeWidth = '2';
          } else {
            poly.style.opacity = idx === activeIdx ? '1' : '0.18';
            poly.style.strokeWidth = idx === activeIdx ? '2.8' : '1.4';
          }
        });
        container.querySelectorAll('.radar-node').forEach((node) => {
          const idx = Number(node.dataset.langIdx);
          node.style.opacity = activeIdx === null || idx === activeIdx ? '1' : '0.2';
        });
      };

      const showNodeTooltip = (node) => {
        const idx = Number(node.dataset.langIdx);
        setActiveLang(idx);
        node.setAttribute('r', '5.5');
        if (tooltipEl) {
          const color = PALETTE[idx % PALETTE.length];
          tooltipEl.innerHTML = `<span class="tt-dot" style="background:${color.stroke}"></span><strong>${escapeHtml(node.dataset.lang)}</strong><span>${escapeHtml(node.dataset.axis)}: <b>${escapeHtml(node.dataset.score)}</b>/100</span>`;
          tooltipEl.classList.remove('hidden');
          const wrapRect = (tooltipEl.offsetParent || container).getBoundingClientRect();
          const nRect = node.getBoundingClientRect();
          tooltipEl.style.left = `${(nRect.left - wrapRect.left + nRect.width / 2).toFixed(1)}px`;
          tooltipEl.style.top = `${(nRect.top - wrapRect.top - 10).toFixed(1)}px`;
        }
      };

      const hideNodeTooltip = (node) => {
        setActiveLang(null);
        node.setAttribute('r', '3.6');
        if (tooltipEl) tooltipEl.classList.add('hidden');
      };

      container.querySelectorAll('.radar-node').forEach((node) => {
        node.addEventListener('mouseenter', () => showNodeTooltip(node));
        node.addEventListener('mouseleave', () => hideNodeTooltip(node));
        node.addEventListener('focus', () => showNodeTooltip(node));
        node.addEventListener('blur', () => hideNodeTooltip(node));
      });
    }

    renderLegend();

    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      drawFrame(1);
      bindNodeEvents();
      return;
    }

    const start = performance.now();
    const duration = 230;
    function step(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      drawFrame(eased);
      if (t < 1) {
        radarAnimMap.set(container, requestAnimationFrame(step));
      } else {
        radarAnimMap.delete(container);
        bindNodeEvents();
      }
    }
    radarAnimMap.set(container, requestAnimationFrame(step));
  }

  window.WowCodyUI = {
    escapeHtml,
    highlightCode,
    renderRadarChart
  };
})();
