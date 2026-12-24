(function () {
  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function hydrateLegalData() {
    try {
      const res = await fetch('/api/legal', { credentials: 'same-origin' });
      const data = await res.json();
      if (!data || !data.ok) return;

      if (data.business) {
        const b = data.business;
        document.querySelectorAll('[data-biz]').forEach((el) => {
          const key = el.dataset.biz;
          if (b[key]) el.textContent = b[key];
        });
        document.querySelectorAll('[data-biz-mail]').forEach((el) => {
          const key = el.dataset.bizMail;
          if (b[key]) {
            el.textContent = b[key];
            el.setAttribute('href', `mailto:${b[key]}`);
          }
        });
      }

      const sdkBody = document.getElementById('sdk-audit-tbody');
      if (sdkBody && Array.isArray(data.thirdPartySdks)) {
        sdkBody.innerHTML = data.thirdPartySdks
          .map(
            (sdk) => `
            <tr>
              <td><strong>${esc(sdk.name)}</strong><br /><code>${esc(sdk.origin)}</code></td>
              <td>${esc(sdk.category)}</td>
              <td>${esc(sdk.dataShared)}</td>
              <td>${esc(sdk.loadedWhen)}</td>
              <td>${esc(sdk.purpose)}</td>
            </tr>
          `
          )
          .join('');
      }
    } catch (_) {}
  }

  const resetCookieBtn = document.getElementById('legal-reset-cookies');
  const cookieStatus = document.getElementById('legal-cookie-status');
  if (resetCookieBtn) {
    resetCookieBtn.addEventListener('click', () => {
      try {
        localStorage.removeItem('wowcody_cookie_consent_v1');
      } catch (_) {}
      if (cookieStatus) {
        cookieStatus.textContent =
          'Cookie preferences cleared. Returning to the home page will show the Cookie Consent Banner again.';
      }
    });
  }

  const acceptEssentialBtn = document.getElementById('legal-essential-cookies');
  if (acceptEssentialBtn) {
    acceptEssentialBtn.addEventListener('click', () => {
      try {
        localStorage.setItem(
          'wowcody_cookie_consent_v1',
          JSON.stringify({
            necessary: true,
            preferences: false,
            externalFonts: false,
            updatedAt: new Date().toISOString()
          })
        );
      } catch (_) {}
      if (cookieStatus) {
        cookieStatus.textContent = 'Saved: Strictly necessary cookies only (non-essential rejected).';
      }
    });
  }

  hydrateLegalData();
})();
