/* DeckSpanMatrix — Interactive IRC 2021 Deck Joist, Beam, Cantilever & Lumber BOM Engine */
(() => {
  // 1. Two-State Adaptive Color-Scheme Toggle (reverts to system default cleanly, syncs across tabs)
  const metaScheme = document.querySelector('meta[name="color-scheme"]');
  const themeBtn = document.getElementById('theme-toggle');
  const SCHEME_KEY = 'deckspan-color-scheme';
  const darkMQ = window.matchMedia('(prefers-color-scheme: dark)');

  const getSystemScheme = () => (darkMQ.matches ? 'dark' : 'light');
  const getStoredScheme = () => {
    try { return localStorage.getItem(SCHEME_KEY); } catch (_) { return null; }
  };
  const applyScheme = (stored) => {
    if (metaScheme) metaScheme.setAttribute('content', stored || 'light dark');
  };

  if (themeBtn && metaScheme) {
    themeBtn.addEventListener('click', () => {
      const stored = getStoredScheme();
      const rendered = stored || getSystemScheme();
      const target = rendered === 'dark' ? 'light' : 'dark';
      if (target === getSystemScheme()) {
        try { localStorage.removeItem(SCHEME_KEY); } catch (_) {}
        applyScheme(null);
      } else {
        try { localStorage.setItem(SCHEME_KEY, target); } catch (_) {}
        applyScheme(target);
      }
    });
    window.addEventListener('storage', (e) => {
      if (e.key === SCHEME_KEY) applyScheme(e.newValue);
    });
  }

  // 2. Global Quick-Jump Search Bar (Lazy JSON Hydration from /assets/deck-jump.json)
  const jumpInput = document.getElementById('quick-jump');
  const jumpList = document.getElementById('deck-pages-list');
  if (jumpInput && jumpList) {
    const urlMap = new Map();
    let loadPromise = null;
    const ensureLoaded = () => {
      if (loadPromise || urlMap.size > 0) return loadPromise || Promise.resolve();
      loadPromise = fetch('/deckspan/assets/deck-jump.json')
        .then((r) => (r.ok ? r.json() : []))
        .then((items) => {
          const frag = document.createDocumentFragment();
          for (const it of items) {
            if (!it || !it.label || !it.url) continue;
            const opt = document.createElement('option');
            opt.value = it.label;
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

  // 3. IRC 2021 / AWC DCA6 Structural Span Engine + Live SVG Cross-Section Blueprint
  // Max joist spans in inches at 40 psf live load (L/360)
  const JOIST_40_IN = {
    syp:       { '2x6': { 12: 119, 16: 108, 24: 91 }, '2x8': { 12: 157, 16: 142, 24: 116 }, '2x10': { 12: 194, 16: 168, 24: 137 }, '2x12': { 12: 216, 16: 198, 24: 162 } },
    dfl:       { '2x6': { 12: 114, 16: 100, 24: 82 }, '2x8': { 12: 150, 16: 133, 24: 109 }, '2x10': { 12: 188, 16: 163, 24: 133 }, '2x12': { 12: 216, 16: 189, 24: 154 } },
    'hem-fir': { '2x6': { 12: 108, 16: 96,  24: 79 }, '2x8': { 12: 142, 16: 126, 24: 103 }, '2x10': { 12: 179, 16: 154, 24: 126 }, '2x12': { 12: 209, 16: 179, 24: 146 } },
    wrc:       { '2x6': { 12: 106, 16: 96,  24: 82 }, '2x8': { 12: 140, 16: 127, 24: 104 }, '2x10': { 12: 179, 16: 156, 24: 127 }, '2x12': { 12: 209, 16: 181, 24: 148 } }
  };
  const LOAD_MULT = { 40: 1.0, 60: 0.87, 70: 0.81, 100: 0.72 };
  const CANT_CAP = { '2x6': 18, '2x8': 28, '2x10': 36, '2x12': 44 };
  const HANGER_MAP = {
    '2x6': 'Simpson LUS26Z',
    '2x8': 'Simpson LUS28Z',
    '2x10': 'Simpson LUS210Z',
    '2x12': 'Simpson LUS212Z'
  };

  const fmtFtIn = (inches) => {
    const r = Math.max(0, Math.round(inches));
    return `${Math.floor(r / 12)}'-${r % 12}"`;
  };

  const calcEl = document.getElementById('deck-calculator');
  if (calcEl) {
    const inpW = document.getElementById('inp-width');
    const inpD = document.getElementById('inp-depth');
    const inpJoist = document.getElementById('inp-joist');
    const inpSpecies = document.getElementById('inp-species');
    const inpOc = document.getElementById('inp-oc');
    const inpLoad = document.getElementById('inp-load');
    const inpCant = document.getElementById('inp-cantilever');

    const outMaxSpan = document.getElementById('out-max-span');
    const outMaxCant = document.getElementById('out-max-cant');
    const outBeamSpec = document.getElementById('out-beam-spec');
    const outJoistCount = document.getElementById('out-joist-count');
    const outDeckBoards = document.getElementById('out-deck-boards');
    const outHangers = document.getElementById('out-hangers');
    const outPtCost = document.getElementById('out-pt-cost');
    const outCompCost = document.getElementById('out-comp-cost');
    const outVerdict = document.getElementById('out-verdict');

    // Live SVG Blueprint nodes
    const svgJoistRect = document.getElementById('svg-joist-bar');
    const svgBeamRect = document.getElementById('svg-beam-box');
    const svgPostRect = document.getElementById('svg-post-box');
    const svgFootingRect = document.getElementById('svg-footing-box');
    const svgSpanLabel = document.getElementById('svg-span-label');
    const svgCantLabel = document.getElementById('svg-cant-label');
    const svgTitleLabel = document.getElementById('svg-title-label');
    const svgStatusLabel = document.getElementById('svg-status-label');

    const recalc = () => {
      const widthFt = Math.max(4, Math.min(80, parseFloat(inpW?.value || '16')));
      const depthFt = Math.max(4, Math.min(40, parseFloat(inpD?.value || '12')));
      const joistSize = inpJoist?.value || '2x8';
      const species = inpSpecies?.value || 'syp';
      const oc = parseInt(inpOc?.value || '16', 10);
      const loadPsf = parseInt(inpLoad?.value || '40', 10);
      const reqCantFt = Math.max(0, Math.min(6, parseFloat(inpCant?.value || '2')));

      const baseIn = (JOIST_40_IN[species]?.[joistSize]?.[oc]) || 142;
      const mult = LOAD_MULT[loadPsf] || 1.0;
      const maxSpanIn = Math.floor(baseIn * mult);
      const maxSpanFt = maxSpanIn / 12;

      const backspanFt = Math.max(2, depthFt - reqCantFt);
      const maxCantIn = Math.min(Math.floor(backspanFt * 12 * 0.25), Math.floor((CANT_CAP[joistSize] || 28) * mult));
      const maxCantFt = maxCantIn / 12;

      const spanOk = backspanFt <= maxSpanFt + 0.02;
      const cantOk = reqCantFt <= maxCantFt + 0.02;
      const overallPass = spanOk && cantOk;

      // Beam & footing sizing
      const beamPlies = (backspanFt >= 11.5 || loadPsf >= 60) ? 3 : 2;
      const beamDepth = (backspanFt >= 11.5 || loadPsf >= 60) ? '2x12' : '2x10';
      const beamLabel = `${beamPlies}-Ply ${beamDepth}`;
      const maxPostSpace = beamPlies === 3 ? 9 : 8;
      const postCount = Math.max(2, Math.ceil(widthFt / maxPostSpace) + 1);
      const footingDia = loadPsf >= 70 ? 18 : backspanFt >= 12 ? 16 : 12;

      // Lumber BOM counts
      const areaSqFt = widthFt * depthFt;
      const joistCount = Math.ceil((widthFt * 12) / oc) + 1;
      const rowsDeep = Math.ceil((depthFt * 12) / 5.625);
      const boardLen = widthFt <= 12 ? 12 : 16;
      const deckBoards = Math.ceil(rowsDeep * Math.ceil(widthFt / boardLen) * 1.10);
      const hangerSpec = HANGER_MAP[joistSize] || 'Simpson LUS28Z';

      const framingCost = Math.round(areaSqFt * (loadPsf >= 60 ? 11.5 : 8.5) + postCount * 85 + joistCount * 4.5);
      const ptCost = Math.round(framingCost + areaSqFt * 4.25 + (widthFt + depthFt * 2) * 20);
      const compCost = Math.round(framingCost + areaSqFt * 12.50 + (widthFt + depthFt * 2) * 52);

      if (outMaxSpan) outMaxSpan.textContent = fmtFtIn(maxSpanIn);
      if (outMaxCant) outMaxCant.textContent = fmtFtIn(maxCantIn);
      if (outBeamSpec) outBeamSpec.textContent = `${beamLabel} (${postCount} Piers)`;
      if (outJoistCount) outJoistCount.textContent = `${joistCount} pcs`;
      if (outDeckBoards) outDeckBoards.textContent = `${deckBoards} × ${boardLen}'`;
      if (outHangers) outHangers.textContent = `${joistCount}× ${hangerSpec.replace('Simpson ', '')}`;
      if (outPtCost) outPtCost.textContent = `$${ptCost.toLocaleString()}`;
      if (outCompCost) outCompCost.textContent = `$${compCost.toLocaleString()}`;

      if (outVerdict) {
        if (overallPass) {
          outVerdict.className = 'alert-banner ok';
          outVerdict.innerHTML = `<strong>✓ IRC 2021 R507 PASS:</strong> ${joistSize} joists @ ${oc}" O.C. (${loadPsf} PSF) allow up to <strong>${fmtFtIn(maxSpanIn)}</strong> backspan (yours: ${backspanFt.toFixed(1)} ft) and <strong>${fmtFtIn(maxCantIn)}</strong> overhang (yours: ${reqCantFt.toFixed(1)} ft). Support with a <strong>${beamLabel} drop girder</strong> on <strong>${postCount}× 6×6 posts</strong> over ${footingDia}" Sonotube footings.`;
        } else {
          const issues = [];
          if (!spanOk) issues.push(`backspan (${backspanFt.toFixed(1)} ft) exceeds max ${fmtFtIn(maxSpanIn)}`);
          if (!cantOk) issues.push(`cantilever (${reqCantFt.toFixed(1)} ft) exceeds IRC 25% cap of ${fmtFtIn(maxCantIn)}`);
          outVerdict.className = 'alert-banner fail';
          outVerdict.innerHTML = `<strong>⚠ IRC SPAN FAILURE:</strong> Your ${issues.join(' and ')}. Upsize joist depth (e.g., to 2x10 or 2x12), tighten spacing to 12" O.C., or add a second intermediate drop beam.`;
        }
      }

      // Update Live SVG Deck Framing Cross-Section Blueprint
      if (svgJoistRect && svgBeamRect && svgPostRect && svgFootingRect) {
        const ledgerX = 76;
        const totalDrawW = 470;
        const backRatio = Math.max(0.55, Math.min(0.95, backspanFt / depthFt));
        const beamCenterX = Math.round(ledgerX + totalDrawW * backRatio);
        const joistHeightPx = joistSize === '2x6' ? 22 : joistSize === '2x8' ? 28 : joistSize === '2x10' ? 34 : 40;
        const joistY = 74;
        const beamY = joistY + joistHeightPx;

        svgJoistRect.setAttribute('height', String(joistHeightPx));
        svgJoistRect.setAttribute('width', String(totalDrawW));
        svgBeamRect.setAttribute('x', String(beamCenterX - 18));
        svgBeamRect.setAttribute('y', String(beamY));
        svgPostRect.setAttribute('x', String(beamCenterX - 11));
        svgPostRect.setAttribute('y', String(beamY + 28));
        svgFootingRect.setAttribute('x', String(beamCenterX - 24));
        svgFootingRect.setAttribute('y', String(beamY + 82));

        if (svgTitleLabel) {
          svgTitleLabel.textContent = `${widthFt}' W × ${depthFt}' D | ${joistSize} @ ${oc}" O.C. (${loadPsf} PSF)`;
        }
        if (svgStatusLabel) {
          svgStatusLabel.textContent = overallPass ? `IRC PASS • ${beamLabel}` : 'FAIL — UPSIZE JOIST OR ADD BEAM';
          svgStatusLabel.setAttribute('fill', overallPass ? '#15803d' : '#b91c1c');
        }
        if (svgSpanLabel) {
          svgSpanLabel.setAttribute('x', String(Math.round((ledgerX + beamCenterX) / 2)));
          svgSpanLabel.textContent = `Backspan: ${backspanFt.toFixed(1)}' (Max ${fmtFtIn(maxSpanIn)})`;
        }
        if (svgCantLabel) {
          svgCantLabel.setAttribute('x', String(Math.min(585, Math.round((beamCenterX + ledgerX + totalDrawW) / 2))));
          svgCantLabel.textContent = `Cantilever: ${reqCantFt.toFixed(1)}'`;
        }
      }
    };

    // Hydrate calculator state from #hash (NEVER query parameters)
    const hydrateFromHash = () => {
      const raw = window.location.hash.replace(/^#/, '');
      if (!raw || !raw.includes('=')) return;
      const map = new Map();
      for (const pair of raw.split('&')) {
        const [k, v] = pair.split('=');
        if (k && v !== undefined) map.set(decodeURIComponent(k), decodeURIComponent(v));
      }
      const fieldMap = { w: inpW, d: inpD, j: inpJoist, sp: inpSpecies, oc: inpOc, ld: inpLoad, c: inpCant };
      Object.entries(fieldMap).forEach(([key, el]) => {
        if (el && map.has(key)) el.value = map.get(key);
      });
      recalc();
    };

    [inpW, inpD, inpJoist, inpSpecies, inpOc, inpLoad, inpCant].forEach((el) => {
      if (!el) return;
      el.addEventListener('input', recalc);
      el.addEventListener('change', recalc);
    });
    window.addEventListener('hashchange', hydrateFromHash);
    hydrateFromHash();
    recalc();

    // #hash Shareable Link Button (strictly fragment-based — zero query strings)
    document.getElementById('btn-copy-link')?.addEventListener('click', (e) => {
      const parts = [
        ['w', inpW?.value],
        ['d', inpD?.value],
        ['j', inpJoist?.value],
        ['sp', inpSpecies?.value],
        ['oc', inpOc?.value],
        ['ld', inpLoad?.value],
        ['c', inpCant?.value]
      ].filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v)}`);
      const hashStr = '#' + parts.join('&');
      history.replaceState(null, '', hashStr);
      const fullUrl = `${window.location.origin}${window.location.pathname}${hashStr}`;
      navigator.clipboard?.writeText(fullUrl).then(() => {
        e.currentTarget.textContent = '✓ #Hash Spec Link Copied!';
        setTimeout(() => { e.currentTarget.textContent = '🔗 Copy Shareable #Link'; }, 2200);
      }).catch(() => {});
    });
  }

  document.getElementById('btn-print-sheet')?.addEventListener('click', () => window.print());

  // 4. Sortable Tables (Invoker Commands + click fallback, Intl.Collator, moveBefore() + status live region)
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  document.querySelectorAll('table[data-sortable]').forEach((table) => {
    const tbody = table.tBodies[0];
    const theadRow = table.tHead?.rows[0];
    if (!tbody || !theadRow) return;

    const status = document.createElement('div');
    status.setAttribute('role', 'status');
    status.className = 'sr-only';
    table.parentElement?.appendChild(status);

    const sortBy = (button) => {
      const th = button.closest('th');
      if (!th) return;
      const direction = th.getAttribute('aria-sort') === 'ascending' ? 'descending' : 'ascending';
      for (const header of theadRow.cells) header.removeAttribute('aria-sort');
      th.setAttribute('aria-sort', direction);

      const colIdx = th.cellIndex;
      const type = th.dataset.type || 'text';
      const factor = direction === 'ascending' ? 1 : -1;
      const rows = Array.from(tbody.rows);
      const getVal = (row) => row.cells[colIdx]?.dataset.value ?? row.cells[colIdx]?.textContent.trim() ?? '';

      rows.sort((a, b) => {
        const av = getVal(a);
        const bv = getVal(b);
        if (type === 'number') {
          const an = parseFloat(String(av).replace(/[^0-9.-]/g, '')) || 0;
          const bn = parseFloat(String(bv).replace(/[^0-9.-]/g, '')) || 0;
          return factor * (an - bn);
        }
        return factor * collator.compare(av, bv);
      });

      const reorder = () => {
        for (const row of rows) {
          if (typeof tbody.moveBefore === 'function') tbody.moveBefore(row, null);
          else tbody.append(row);
        }
      };

      if (typeof table.startViewTransition === 'function') {
        table.startViewTransition(reorder);
      } else {
        reorder();
      }
      status.textContent = `Sorted by ${button.textContent.trim()}, ${direction}, ${rows.length} rows`;
    };

    table.addEventListener('command', (event) => {
      if (event.command === '--sort' && event.source) sortBy(event.source);
    });
    if (!('commandForElement' in HTMLButtonElement.prototype)) {
      for (const btn of theadRow.querySelectorAll('button[command="--sort"]')) {
        btn.addEventListener('click', () => sortBy(btn));
      }
    }
  });

  // 5. Auto-Saved Lumber & Hardware BOM Checklist (localStorage per page)
  const bomRoot = document.getElementById('deck-bom-checklist');
  if (bomRoot) {
    const key = 'deckspan-bom:' + window.location.pathname;
    const rows = Array.from(bomRoot.querySelectorAll('.bom-row'));
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(key) || '{}'); } catch (_) {}

    const syncBom = () => {
      let checked = 0;
      let sum = 0;
      const next = {};
      rows.forEach((r) => {
        const id = r.dataset.bomId;
        const chk = r.querySelector('input[type="checkbox"]');
        const price = Math.max(0, Number(r.querySelector('.bom-price-input')?.value || 0));
        sum += price;
        if (chk?.checked) {
          checked++;
          r.classList.add('checked');
        } else {
          r.classList.remove('checked');
        }
        next[id] = { checked: !!chk?.checked, price };
      });
      const prog = document.getElementById('bom-progress-txt');
      const tot = document.getElementById('bom-grand-total');
      if (prog) prog.textContent = `${checked} / ${rows.length} Checked`;
      if (tot) tot.textContent = `$${sum.toLocaleString()}`;
      try { localStorage.setItem(key, JSON.stringify(next)); } catch (_) {}
    };

    rows.forEach((r) => {
      const id = r.dataset.bomId;
      const chk = r.querySelector('input[type="checkbox"]');
      const inp = r.querySelector('.bom-price-input');
      if (saved[id]) {
        if (chk) chk.checked = !!saved[id].checked;
        if (inp && typeof saved[id].price === 'number') inp.value = String(saved[id].price);
      }
      chk?.addEventListener('change', syncBom);
      inp?.addEventListener('input', syncBom);
    });
    syncBom();
  }

  // 6. Saved Deck Binder Drawer (localStorage site-wide)
  const BINDER_KEY = 'deckspan-binder-v1';
  const drawer = document.getElementById('deck-binder-drawer');
  const backdrop = document.getElementById('binder-backdrop');
  const countEl = document.getElementById('binder-count');
  const listEl = document.getElementById('binder-items-list');

  const getBinder = () => { try { return JSON.parse(localStorage.getItem(BINDER_KEY) || '[]'); } catch (_) { return []; } };
  const setBinder = (arr) => { try { localStorage.setItem(BINDER_KEY, JSON.stringify(arr)); } catch (_) {} };

  const escapeText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const renderBinder = () => {
    const items = getBinder();
    if (countEl) countEl.textContent = String(items.length);
    if (!listEl) return;
    if (!items.length) {
      listEl.innerHTML = '<p style="font-size:0.84rem;color:var(--text-muted)">No saved deck specs yet. Click <strong>📌 Save to Deck Binder</strong> on any joist, beam, deck, or rafter page to keep your IRC lumber cut-list ready at the lumberyard.</p>';
      return;
    }
    listEl.innerHTML = items.map((it, i) => `
      <div class="binder-item">
        <strong>${escapeText(it.label)}</strong>
        <div style="font-family:var(--font-mono);margin:4px 0">${escapeText(it.spec)}</div>
        <div style="font-size:0.74rem;color:var(--text-muted)">${escapeText(it.date)}</div>
        <div style="display:flex;gap:8px;margin-top:8px">
          <a href="${encodeURI(it.url)}" class="action-pill" style="text-decoration:none">Open Spec →</a>
          <button type="button" class="action-pill" data-del-binder="${i}">Delete</button>
        </div>
      </div>`).join('');
  };

  const openDrawer = () => { drawer?.classList.add('open'); backdrop?.classList.add('open'); renderBinder(); };
  const closeDrawer = () => { drawer?.classList.remove('open'); backdrop?.classList.remove('open'); };

  document.getElementById('btn-open-binder')?.addEventListener('click', openDrawer);
  document.getElementById('btn-close-binder')?.addEventListener('click', closeDrawer);
  backdrop?.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });

  document.getElementById('btn-save-deck')?.addEventListener('click', () => {
    const spanTxt = document.getElementById('out-max-span')?.textContent || '';
    const beamTxt = document.getElementById('out-beam-spec')?.textContent || document.getElementById('out-joist-count')?.textContent || '';
    const defaultLabel = document.querySelector('h1')?.textContent.slice(0, 44) || 'Deck Framing Spec';
    const label = window.prompt('Name this saved deck framing spec:', defaultLabel);
    if (!label) return;
    const items = getBinder();
    items.unshift({
      label: label.trim(),
      spec: [spanTxt, beamTxt].filter(Boolean).join(' • ') || 'IRC 2021 Spec',
      url: window.location.pathname + window.location.hash,
      date: new Date().toLocaleDateString()
    });
    setBinder(items.slice(0, 25));
    renderBinder();
    openDrawer();
  });

  listEl?.addEventListener('click', (e) => {
    const del = e.target.closest('button[data-del-binder]');
    if (!del) return;
    const idx = parseInt(del.dataset.delBinder, 10);
    const items = getBinder();
    items.splice(idx, 1);
    setBinder(items);
    renderBinder();
  });

  renderBinder();
})();
