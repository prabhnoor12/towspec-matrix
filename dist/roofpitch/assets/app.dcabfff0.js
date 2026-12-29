/* RoofPitchMatrix — Interactive Roof Pitch Multiplier, Shingle Bundles & Metal Panel Engine */
(() => {
  'use strict';

  // 1. Adaptive Light/Dark Toggle
  const metaScheme = document.querySelector('meta[name="color-scheme"]');
  const themeBtn = document.getElementById('theme-toggle');
  const savedTheme = localStorage.getItem('roofpitch-theme');
  if (savedTheme && metaScheme) metaScheme.setAttribute('content', savedTheme);
  if (themeBtn && metaScheme) {
    const syncLabel = () => {
      const cur = metaScheme.getAttribute('content');
      themeBtn.textContent = cur === 'dark' ? '☀️ Light' : cur === 'light' ? '🌓 Auto' : '🌙 Dark';
    };
    syncLabel();
    themeBtn.addEventListener('click', () => {
      const cur = metaScheme.getAttribute('content');
      const next = cur === 'light dark' ? 'dark' : cur === 'dark' ? 'light' : 'light dark';
      metaScheme.setAttribute('content', next);
      localStorage.setItem('roofpitch-theme', next);
      syncLabel();
    });
  }

  // 2. Lazy-Hydrated Global Quick-Jump Search
  const jumpInput = document.getElementById('quick-jump');
  const jumpList = document.getElementById('roof-pages-list');
  if (jumpInput && jumpList) {
    const urlMap = new Map();
    let loadPromise = null;
    const ensureLoaded = () => {
      if (loadPromise || urlMap.size > 0) return loadPromise || Promise.resolve();
      loadPromise = fetch('/roofpitch/assets/roof-jump.json')
        .then((r) => (r.ok ? r.json() : []))
        .then((items) => {
          const frag = document.createDocumentFragment();
          for (const it of items) {
            if (!it || !it.label || !it.url) continue;
            const opt = document.createElement('option');
            opt.value = it.label;
            opt.dataset.url = it.url;
            frag.appendChild(opt);
            urlMap.set(it.label, it.url);
          }
          jumpList.appendChild(frag);
        })
        .catch(() => {});
      return loadPromise;
    };
    const tryJump = () => {
      const val = jumpInput.value.trim();
      if (urlMap.has(val)) window.location.href = urlMap.get(val);
    };
    jumpInput.addEventListener('focus', ensureLoaded, { once: true });
    jumpInput.addEventListener('pointerdown', ensureLoaded, { once: true });
    jumpInput.addEventListener('input', () => ensureLoaded().then(tryJump));
    jumpInput.addEventListener('change', tryJump);
  }

  // 3. Interactive Roof Pitch, Slope Area, Shingle & Metal Calculator
  const calcEl = document.getElementById('roof-calculator');
  if (calcEl) {
    const inpFp = document.getElementById('inp-fp');
    const inpPitch = document.getElementById('inp-pitch');
    const inpOverhang = document.getElementById('inp-overhang');
    const inpWaste = document.getElementById('inp-waste');
    const inpMat = document.getElementById('inp-material');

    const outSlopeArea = document.getElementById('out-slope-area');
    const outSquares = document.getElementById('out-squares');
    const outBundles = document.getElementById('out-bundles');
    const outCost = document.getElementById('out-cost');
    const outVerdict = document.getElementById('out-verdict');
    const svgSlopeLine = document.getElementById('svg-roof-poly');
    const svgPitchTxt = document.getElementById('svg-pitch-txt');
    const svgSqTxt = document.getElementById('svg-sq-txt');

    if (window.location.hash.length > 1) {
      const hp = new URLSearchParams(window.location.hash.slice(1));
      if (hp.has('fp') && inpFp) inpFp.value = hp.get('fp');
      if (hp.has('p') && inpPitch) inpPitch.value = hp.get('p');
      if (hp.has('w') && inpWaste) inpWaste.value = hp.get('w');
      if (hp.has('m') && inpMat) inpMat.value = hp.get('m');
    }

    const recalc = () => {
      const fp = Math.max(80, parseFloat(inpFp?.value || '2000'));
      const rise = Math.max(1, Math.min(18, parseFloat(inpPitch?.value || '6')));
      const overhangPct = Math.max(0, Math.min(25, parseFloat(inpOverhang?.value || '8')));
      const wastePct = Math.max(0, Math.min(30, parseFloat(inpWaste?.value || '10')));
      const mat = inpMat?.value || 'shingle';

      const mult = Math.sqrt(1 + Math.pow(rise / 12, 2));
      const deg = (Math.atan(rise / 12) * (180 / Math.PI)).toFixed(1);
      const netSlope = Math.round(fp * (1 + overhangPct / 100) * mult);
      const grossSlope = Math.round(netSlope * (1 + wastePct / 100));
      const squares = grossSlope / 100;
      const bundles = Math.ceil(squares * 3);
      const metalLf = Math.ceil(grossSlope / (mat === 'standing' ? 1.333 : 3.0));
      const estDiy =
        mat === 'standing'
          ? Math.round(grossSlope * 6.2 + 450)
          : mat === 'agmetal'
          ? Math.round(grossSlope * 2.85 + 320)
          : Math.round(bundles * 41 + Math.ceil(grossSlope / 950) * 115 + 480);

      if (outSlopeArea) outSlopeArea.textContent = `${grossSlope.toLocaleString()} sq ft`;
      if (outSquares) outSquares.textContent = `${squares.toFixed(1)} Squares`;
      if (outBundles) {
        outBundles.textContent = mat === 'shingle' ? `${bundles} Bundles` : `${metalLf.toLocaleString()} Lin Ft`;
      }
      if (outCost) outCost.textContent = `~$${estDiy.toLocaleString()}`;

      if (svgPitchTxt) svgPitchTxt.textContent = `${rise}/12 Pitch (${deg}°) • ${mult.toFixed(3)}× Multiplier`;
      if (svgSqTxt) svgSqTxt.textContent = `${squares.toFixed(1)} Squares (${grossSlope.toLocaleString()} sq ft gross)`;
      if (svgSlopeLine) {
        const apexY = Math.max(20, Math.round(118 - rise * 6.2));
        svgSlopeLine.setAttribute('points', `50,118 190,${apexY} 330,118`);
      }

      if (outVerdict) {
        if (rise < 2 && mat === 'shingle') {
          outVerdict.className = 'alert-banner danger';
          outVerdict.innerHTML = `<strong>⚠️ IRC R905.2.2 CODE VIOLATION (${rise}/12 PITCH):</strong> Asphalt shingles are NOT permitted below 2/12 slope. Switch to TPO/EPDM membrane or mechanically seamed standing-seam metal.`;
        } else if (rise < 4 && mat === 'shingle') {
          outVerdict.className = 'alert-banner';
          outVerdict.innerHTML = `<strong>⚡ LOW-SLOPE DOUBLE UNDERLAYMENT REQUIRED (${rise}/12):</strong> IRC R905.2.2 requires 2-layer synthetic underlayment or full Ice &amp; Water Shield coverage across all ${squares.toFixed(1)} squares (${bundles} bundles).`;
        } else if (rise >= 8) {
          outVerdict.className = 'alert-banner';
          outVerdict.innerHTML = `<strong>⛰️ STEEP-SLOPE MULTIPLIER (+${Math.round((mult - 1) * 100)}% AREA &amp; ROOF JACKS):</strong> A ${rise}/12 roof expands a ${fp.toLocaleString()} sq ft footprint to <strong>${grossSlope.toLocaleString()} sq ft (${squares.toFixed(1)} squares)</strong> including ${overhangPct}% overhangs and ${wastePct}% cut waste.`;
        } else {
          outVerdict.className = 'alert-banner ok';
          outVerdict.innerHTML = `<strong>✓ STANDARD SLOPE (${rise}/12 = ${deg}°):</strong> True sloped order area is <strong>${grossSlope.toLocaleString()} sq ft (${squares.toFixed(1)} squares)</strong> — ${mat === 'shingle' ? `order <strong>${bundles} architectural shingle bundles</strong> (+ starter &amp; ridge cap)` : `order <strong>${metalLf.toLocaleString()} linear ft of metal panels</strong>`}.`;
        }
      }
    };

    [inpFp, inpPitch, inpOverhang, inpWaste, inpMat].forEach((el) => {
      if (el) el.addEventListener('input', recalc);
      if (el) el.addEventListener('change', recalc);
    });
    recalc();

    const shareBtn = document.getElementById('btn-copy-link');
    if (shareBtn) {
      shareBtn.addEventListener('click', () => {
        const url = new URL(window.location.href);
        url.search = '';
        const hp = new URLSearchParams();
        if (inpFp) hp.set('fp', inpFp.value);
        if (inpPitch) hp.set('p', inpPitch.value);
        if (inpWaste) hp.set('w', inpWaste.value);
        if (inpMat) hp.set('m', inpMat.value);
        url.hash = hp.toString();
        window.history.replaceState({}, '', url.toString());
        if (navigator.clipboard) navigator.clipboard.writeText(url.toString());
        shareBtn.textContent = '✓ Shareable Link Copied!';
        setTimeout(() => { shareBtn.textContent = '🔗 Copy Shareable Link'; }, 2000);
      });
    }
  }

  // 4. Print Button
  document.getElementById('btn-print-sheet')?.addEventListener('click', () => window.print());

  // 5. Auto-Saved Roof BOM Checklist
  const bomEl = document.getElementById('roof-bom-checklist');
  if (bomEl) {
    const key = 'roof-bom-' + window.location.pathname;
    let state = {};
    try { state = JSON.parse(localStorage.getItem(key) || '{}'); } catch (_) {}
    const rows = [...bomEl.querySelectorAll('.bom-row')];
    const syncBom = () => {
      let checked = 0;
      let total = 0;
      const next = {};
      rows.forEach((r) => {
        const id = r.dataset.bomId;
        const cb = r.querySelector('input[type="checkbox"]');
        const pr = r.querySelector('.bom-price-input');
        const cost = Math.max(0, parseFloat(pr?.value || '0') || 0);
        total += cost;
        if (cb?.checked) checked++;
        next[id] = { c: !!cb?.checked, p: cost };
      });
      const pTxt = document.getElementById('bom-progress-txt');
      const gTot = document.getElementById('bom-grand-total');
      if (pTxt) pTxt.textContent = `${checked} / ${rows.length} Items Checked`;
      if (gTot) gTot.textContent = `$${Math.round(total).toLocaleString()}`;
      try { localStorage.setItem(key, JSON.stringify(next)); } catch (_) {}
    };
    rows.forEach((r) => {
      const id = r.dataset.bomId;
      const cb = r.querySelector('input[type="checkbox"]');
      const pr = r.querySelector('.bom-price-input');
      if (state[id]) {
        if (cb) cb.checked = !!state[id].c;
        if (pr && state[id].p !== undefined) pr.value = String(state[id].p);
      }
      cb?.addEventListener('change', syncBom);
      pr?.addEventListener('input', syncBom);
    });
    syncBom();
  }

  // 6. Saved Roof Quotes Binder
  const BINDER_KEY = 'roofpitch-binder-v1';
  const getBinder = () => { try { return JSON.parse(localStorage.getItem(BINDER_KEY) || '[]'); } catch (_) { return []; } };
  const setBinder = (arr) => { try { localStorage.setItem(BINDER_KEY, JSON.stringify(arr)); } catch (_) {} };
  const drawer = document.getElementById('project-binder-drawer');
  const backdrop = document.getElementById('binder-backdrop');
  const countEl = document.getElementById('binder-count');
  const listEl = document.getElementById('binder-items-list');

  const renderBinder = () => {
    const items = getBinder();
    if (countEl) countEl.textContent = String(items.length);
    if (!listEl) return;
    if (!items.length) {
      listEl.innerHTML = '<p style="font-size:0.82rem;color:var(--text-muted)">No roof estimates saved yet. Click <strong>📌 Save Roof Spec</strong> on any calculator page.</p>';
      return;
    }
    listEl.innerHTML = items.map((it, idx) => `
      <div class="binder-item">
        <strong>${it.title}</strong>
        <div style="font-family:var(--font-mono);margin:4px 0">${it.summary}</div>
        <div style="display:flex;gap:8px;margin-top:6px">
          <a href="${it.url}" class="action-pill" style="text-decoration:none">Open →</a>
          <button type="button" class="action-pill" data-del-idx="${idx}">Remove</button>
        </div>
      </div>`).join('');
    listEl.querySelectorAll('[data-del-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        const next = getBinder();
        next.splice(Number(b.dataset.delIdx), 1);
        setBinder(next);
        renderBinder();
      });
    });
  };
  document.getElementById('btn-open-binder')?.addEventListener('click', () => { drawer?.classList.add('open'); backdrop?.classList.add('open'); renderBinder(); });
  const closeBinder = () => { drawer?.classList.remove('open'); backdrop?.classList.remove('open'); };
  document.getElementById('btn-close-binder')?.addEventListener('click', closeBinder);
  backdrop?.addEventListener('click', closeBinder);
  document.getElementById('btn-save-roof')?.addEventListener('click', () => {
    const title = document.querySelector('h1')?.textContent?.trim() || 'Roof Spec';
    const sq = document.getElementById('out-squares')?.textContent || '';
    const bd = document.getElementById('out-bundles')?.textContent || '';
    const items = getBinder().filter((x) => x.url !== window.location.pathname);
    items.unshift({ title, summary: `${sq} • ${bd}`, url: window.location.pathname });
    setBinder(items.slice(0, 15));
    renderBinder();
    drawer?.classList.add('open');
    backdrop?.classList.add('open');
  });
  renderBinder();

  // 7. Sortable Tables
  document.querySelectorAll('table[data-sortable]').forEach((table) => {
    const headers = table.querySelectorAll('thead th');
    headers.forEach((th, idx) => {
      const btn = th.querySelector('.sort-btn');
      if (!btn) return;
      btn.addEventListener('click', () => {
        const tbody = table.tBodies[0];
        if (!tbody) return;
        const asc = th.getAttribute('aria-sort') !== 'ascending';
        headers.forEach((h) => h.setAttribute('aria-sort', 'none'));
        th.setAttribute('aria-sort', asc ? 'ascending' : 'descending');
        const rows = [...tbody.rows];
        rows.sort((a, b) => {
          const av = parseFloat(a.cells[idx]?.dataset.sort ?? a.cells[idx]?.textContent ?? '0');
          const bv = parseFloat(b.cells[idx]?.dataset.sort ?? b.cells[idx]?.textContent ?? '0');
          if (!Number.isNaN(av) && !Number.isNaN(bv)) return asc ? av - bv : bv - av;
          return asc
            ? (a.cells[idx]?.textContent || '').localeCompare(b.cells[idx]?.textContent || '')
            : (b.cells[idx]?.textContent || '').localeCompare(a.cells[idx]?.textContent || '');
        });
        rows.forEach((r) => tbody.appendChild(r));
      });
    });
  });
})();
