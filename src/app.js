(function () {
  'use strict';

  const fmtNum = new Intl.NumberFormat('en-US');
  const fmtCurrency = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2
  });
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  const supportsAccentColor =
    typeof CSS !== 'undefined' && CSS.supports && CSS.supports('accent-color', '#1d4ed8');

  // =========================================================================
  // 1. ADAPTIVE DARK / LIGHT MODE TOGGLE (dark-mode & dark-mode-toggle)
  // =========================================================================
  function initThemeToggle() {
    const meta = document.querySelector('meta[name="color-scheme"]');
    const btn = document.getElementById('theme-toggle-btn');
    if (!meta || !btn) return;

    const mql = window.matchMedia('(prefers-color-scheme: dark)');

    function getSystemScheme() {
      return mql.matches ? 'dark' : 'light';
    }

    function getRenderedScheme() {
      const content = meta.getAttribute('content') || 'light dark';
      if (content === 'dark' || content === 'light') return content;
      return getSystemScheme();
    }

    function updateButtonLabel() {
      const current = getRenderedScheme();
      btn.textContent = current === 'dark' ? '☀ Light' : '☾ Dark';
      btn.setAttribute(
        'aria-label',
        current === 'dark' ? 'Switch to light color scheme' : 'Switch to dark color scheme'
      );
    }

    btn.addEventListener('click', () => {
      const sys = getSystemScheme();
      const current = getRenderedScheme();
      const target = current === 'dark' ? 'light' : 'dark';

      try {
        if (target !== sys) {
          localStorage.setItem('color-scheme', target);
          meta.setAttribute('content', target);
        } else {
          // Target matches system preference: remove stored override so OS remains source of truth
          localStorage.removeItem('color-scheme');
          meta.setAttribute('content', 'light dark');
        }
      } catch (e) {
        meta.setAttribute('content', target !== sys ? target : 'light dark');
      }
      updateButtonLabel();
    });

    mql.addEventListener('change', updateButtonLabel);
    window.addEventListener('storage', (e) => {
      if (e.key === 'color-scheme') {
        meta.setAttribute('content', e.newValue ?? 'light dark');
        updateButtonLabel();
      }
    });

    updateButtonLabel();
  }

  // =========================================================================
  // 2. GLOBAL FUZZY QUICK-JUMP VEHICLE FINDER (Lazy JSON Hydration)
  // =========================================================================
  function initQuickJumpSearch() {
    const input = document.getElementById('global-vehicle-jump');
    const datalist = document.getElementById('global-vehicle-datalist');
    if (!input || !datalist) return;

    const slugMap = new Map();
    let hydrationPromise = null;

    function registerOptions() {
      for (const opt of datalist.options) {
        if (opt.dataset.slug) {
          slugMap.set(opt.value.toLowerCase(), opt.dataset.slug);
        }
      }
    }
    registerOptions();

    function ensureHydrated() {
      if (hydrationPromise || slugMap.size > 0) return hydrationPromise || Promise.resolve();
      hydrationPromise = fetch('/assets/vehicles-jump.json')
        .then((res) => (res.ok ? res.json() : []))
        .then((list) => {
          if (!Array.isArray(list)) return;
          const frag = document.createDocumentFragment();
          for (let i = 0; i < list.length; i++) {
            const item = list[i];
            if (!item || !item.label || !item.slug) continue;
            const opt = document.createElement('option');
            opt.value = item.label;
            opt.dataset.slug = item.slug;
            frag.appendChild(opt);
            slugMap.set(item.label.toLowerCase(), item.slug);
          }
          datalist.appendChild(frag);
        })
        .catch(() => {});
      return hydrationPromise;
    }

    function tryJump() {
      const val = input.value.trim().toLowerCase();
      if (slugMap.has(val)) {
        window.location.href = '/towing/' + slugMap.get(val) + '/';
      }
    }

    input.addEventListener('focus', ensureHydrated, { once: true });
    input.addEventListener('pointerdown', ensureHydrated, { once: true });
    input.addEventListener('input', () => {
      ensureHydrated().then(tryJump);
    });
    input.addEventListener('change', tryJump);
    input.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.key === 'Enter') {
        const val = input.value.trim().toLowerCase();
        if (slugMap.has(val)) {
          e.preventDefault();
          window.location.href = '/towing/' + slugMap.get(val) + '/';
        }
      }
    });
  }

  // =========================================================================
  // 3. REAL-TIME TOWING, PAYLOAD, DOOR-STICKER OVERRIDE & LIVE SVG SCHEMATIC
  // =========================================================================
  function initRigCalculator() {
    const calcRoot = document.getElementById('rig-calculator');
    if (!calcRoot) return;

    const maxTow = Number(calcRoot.dataset.maxTow || 10000);
    const factoryMaxPayload = Number(calcRoot.dataset.maxPayload || 1800);
    let activeMaxPayload = factoryMaxPayload;
    const gcwr = Number(calcRoot.dataset.gcwr || 16500);
    const curbWeight = Number(calcRoot.dataset.curbWeight || 5200);
    const vehicleName = calcRoot.dataset.vehicleName || 'Selected Vehicle';

    const isCompare = calcRoot.dataset.mode === 'compare';
    const maxTowB = Number(calcRoot.dataset.maxTowB || 0);
    const maxPayloadB = Number(calcRoot.dataset.maxPayloadB || 0);
    const gcwrB = Number(calcRoot.dataset.gcwrB || 0);
    const curbWeightB = Number(calcRoot.dataset.curbWeightB || 0);
    const vehicleNameB = calcRoot.dataset.vehicleNameB || 'Vehicle B';

    const inputTrailer = document.getElementById('input-trailer-lbs');
    const inputTonguePct = document.getElementById('input-tongue-pct');
    const inputPassengers = document.getElementById('input-passengers-lbs');
    const inputCargo = document.getElementById('input-cargo-lbs');
    const inputHitch = document.getElementById('input-hitch-lbs');
    const inputCustomPayload = document.getElementById('input-custom-payload');
    const btnResetPayload = document.getElementById('btn-reset-payload');
    const payloadErr = document.getElementById('door-payload-error');

    if (!inputTrailer || !inputTonguePct || !inputPassengers || !inputCargo || !inputHitch) return;

    const dom = {
      rTrailer: document.getElementById('readout-trailer'),
      rTongue: document.getElementById('readout-tongue'),
      rPax: document.getElementById('readout-passengers'),
      rCargo: document.getElementById('readout-cargo'),
      rHitch: document.getElementById('readout-hitch'),
      barTow: document.getElementById('gauge-bar-tow'),
      txtTow: document.getElementById('gauge-txt-tow'),
      barPayload: document.getElementById('gauge-bar-payload'),
      txtPayload: document.getElementById('gauge-txt-payload'),
      barGcwr: document.getElementById('gauge-bar-gcwr'),
      txtGcwr: document.getElementById('gauge-txt-gcwr'),
      barTowB: document.getElementById('gauge-bar-tow-b'),
      txtTowB: document.getElementById('gauge-txt-tow-b'),
      barPayloadB: document.getElementById('gauge-bar-payload-b'),
      txtPayloadB: document.getElementById('gauge-txt-payload-b'),
      barGcwrB: document.getElementById('gauge-bar-gcwr-b'),
      txtGcwrB: document.getElementById('gauge-txt-gcwr-b'),
      outTongue: document.getElementById('out-tongue-lbs'),
      outPayloadRem: document.getElementById('out-payload-margin'),
      outTowRem: document.getElementById('out-tow-margin'),
      outMaxSafeTrailer: document.getElementById('out-max-real-trailer'),
      verdictBanner: document.getElementById('verdict-banner'),
      verdictTitle: document.getElementById('verdict-title-text'),
      verdictBadge: document.getElementById('verdict-badge'),
      verdictDesc: document.getElementById('verdict-desc'),
      cmpWinner: document.getElementById('compare-live-winner'),
      // Live SVG Blueprint Nodes
      svgCabTxt: document.getElementById('svg-cab-cargo-txt'),
      svgTongueTxt: document.getElementById('svg-tongue-txt'),
      svgTrailerTxt: document.getElementById('svg-trailer-txt'),
      svgSquatBadge: document.getElementById('svg-squat-badge'),
      svgHitchGroup: document.getElementById('svg-hitch-group'),
      svgTongueRect: document.getElementById('svg-tongue-pill')
    };

    const rawQuery = window.location.search ? window.location.search.slice(1) : window.location.hash.slice(1);
    const params = new URLSearchParams(rawQuery);
    if (params.has('trailer')) inputTrailer.value = params.get('trailer');
    if (params.has('tongue')) inputTonguePct.value = params.get('tongue');
    if (params.has('pax')) inputPassengers.value = params.get('pax');
    if (params.has('cargo')) inputCargo.value = params.get('cargo');
    if (params.has('hitch')) inputHitch.value = params.get('hitch');
    if (params.has('door') && inputCustomPayload) {
      const customVal = Number(params.get('door'));
      if (customVal >= 400 && customVal <= 9000) {
        inputCustomPayload.value = String(customVal);
        activeMaxPayload = customVal;
      }
    }

    function updateRangeProgressFallback(slider) {
      if (supportsAccentColor || !slider || slider.type !== 'range') return;
      const min = Number(slider.min || 0);
      const max = Number(slider.max || 100);
      const val = Number(slider.value || 0);
      const pct = Math.round(((val - min) / Math.max(1, max - min)) * 100);
      slider.style.setProperty('--progress', pct + '%');
    }

    function setGauge(bar, txt, pct, usedText) {
      if (bar) {
        const clamped = Math.min(100, Math.max(0, pct));
        bar.style.inlineSize = clamped + '%';
        bar.dataset.level = pct > 100 ? 'danger' : pct >= 85 ? 'warn' : 'safe';
      }
      if (txt) {
        txt.textContent = usedText;
      }
    }

    function computeRig() {
      const trailerLbs = Number(inputTrailer.value);
      const tonguePct = Number(inputTonguePct.value);
      const passengersLbs = Number(inputPassengers.value);
      const cargoLbs = Number(inputCargo.value);
      const hitchLbs = Number(inputHitch.value);

      const tongueLbs = Math.round(trailerLbs * (tonguePct / 100));
      if (dom.rTrailer) dom.rTrailer.textContent = fmtNum.format(trailerLbs) + ' lbs';
      if (dom.rTongue) dom.rTongue.textContent = tonguePct + '% (' + fmtNum.format(tongueLbs) + ' lbs)';
      if (dom.rPax) dom.rPax.textContent = fmtNum.format(passengersLbs) + ' lbs';
      if (dom.rCargo) dom.rCargo.textContent = fmtNum.format(cargoLbs) + ' lbs';
      if (dom.rHitch) dom.rHitch.textContent = fmtNum.format(hitchLbs) + ' lbs';

      const payloadUsed = passengersLbs + cargoLbs + hitchLbs + tongueLbs;
      const combinedWeight = curbWeight + passengersLbs + cargoLbs + hitchLbs + trailerLbs;

      const towPct = Math.round((trailerLbs / maxTow) * 100);
      const payloadPct = Math.round((payloadUsed / activeMaxPayload) * 100);
      const gcwrPct = Math.round((combinedWeight / gcwr) * 100);

      const payloadMargin = activeMaxPayload - payloadUsed;
      const towMargin = maxTow - trailerLbs;

      setGauge(
        dom.barTow,
        dom.txtTow,
        towPct,
        fmtNum.format(trailerLbs) + ' / ' + fmtNum.format(maxTow) + ' lbs (' + towPct + '%)'
      );
      setGauge(
        dom.barPayload,
        dom.txtPayload,
        payloadPct,
        fmtNum.format(payloadUsed) + ' / ' + fmtNum.format(activeMaxPayload) + ' lbs (' + payloadPct + '%)'
      );
      setGauge(
        dom.barGcwr,
        dom.txtGcwr,
        gcwrPct,
        fmtNum.format(combinedWeight) + ' / ' + fmtNum.format(gcwr) + ' lbs (' + gcwrPct + '%)'
      );

      // Update Live SVG Rig Blueprint
      if (dom.svgCabTxt) {
        dom.svgCabTxt.textContent =
          'Cab+Bed: ' + fmtNum.format(passengersLbs + cargoLbs) + ' lbs';
      }
      if (dom.svgTongueTxt) {
        dom.svgTongueTxt.textContent =
          'Tongue: ' + fmtNum.format(tongueLbs) + ' lbs (' + tonguePct + '%)';
      }
      if (dom.svgTrailerTxt) {
        dom.svgTrailerTxt.textContent =
          'Trailer GTW: ' + fmtNum.format(trailerLbs) + ' lbs';
      }
      if (dom.svgHitchGroup) {
        // Visual rear axle squat deflection (0px at <=50%, up to +7px dip when overloaded)
        const squatPx = Math.max(0, Math.min(8, Math.round(((payloadPct - 45) / 65) * 7)));
        dom.svgHitchGroup.setAttribute('transform', 'translate(0, ' + squatPx + ')');
      }
      if (dom.svgSquatBadge && dom.svgTongueRect) {
        if (payloadPct > 100) {
          dom.svgSquatBadge.textContent = 'REAR AXLE OVERLOADED (' + payloadPct + '% PAYLOAD)';
          dom.svgTongueRect.setAttribute('fill', '#dc2626');
        } else if (payloadPct >= 85) {
          dom.svgSquatBadge.textContent = 'HEAVY SQUAT — WDH + SWAY BAR MANDATORY (' + payloadPct + '%)';
          dom.svgTongueRect.setAttribute('fill', '#ca8a04');
        } else {
          dom.svgSquatBadge.textContent = 'LEVEL STANCE — ' + fmtNum.format(payloadMargin) + ' LBS PAYLOAD RESERVE';
          dom.svgTongueRect.setAttribute('fill', '#16a34a');
        }
      }

      if (dom.outTongue) dom.outTongue.textContent = fmtNum.format(tongueLbs) + ' lbs';
      if (dom.outPayloadRem) {
        dom.outPayloadRem.textContent =
          (payloadMargin >= 0 ? '+' : '') + fmtNum.format(payloadMargin) + ' lbs';
      }
      if (dom.outTowRem) {
        dom.outTowRem.textContent = (towMargin >= 0 ? '+' : '') + fmtNum.format(towMargin) + ' lbs';
      }

      const availablePayloadForTongue = Math.max(0, activeMaxPayload - (passengersLbs + cargoLbs + hitchLbs));
      const payloadLimitedTrailer = Math.floor(availablePayloadForTongue / (tonguePct / 100));
      const trueSafeMaxTrailer = Math.min(maxTow, payloadLimitedTrailer);
      if (dom.outMaxSafeTrailer) {
        dom.outMaxSafeTrailer.textContent = fmtNum.format(trueSafeMaxTrailer) + ' lbs';
      }

      if (dom.verdictBanner && dom.verdictTitle && dom.verdictDesc) {
        const worstPct = Math.max(towPct, payloadPct, gcwrPct);
        if (worstPct > 100) {
          dom.verdictBanner.dataset.status = 'danger';
          if (dom.verdictBadge) dom.verdictBadge.textContent = 'OVERLOADED / EXCEEDS GVWR OR TOW RATING';
          if (payloadPct > 100 && towPct <= 100) {
            dom.verdictTitle.textContent =
              'PAYLOAD BOTTLENECK: Overloaded by ' + fmtNum.format(Math.abs(payloadMargin)) + ' lbs!';
            dom.verdictDesc.textContent =
              'Classic Half-Ton Trap: Even though the ' +
              fmtNum.format(trailerLbs) +
              ' lb trailer is under the ' +
              fmtNum.format(maxTow) +
              ' lb tow rating, the ' +
              fmtNum.format(tongueLbs) +
              ' lb tongue weight + ' +
              fmtNum.format(passengersLbs + cargoLbs + hitchLbs) +
              ' lbs of cab/bed load exceeds your ' +
              fmtNum.format(activeMaxPayload) +
              ' lb payload limit. With your current cargo, your real-world max trailer weight is ' +
              fmtNum.format(trueSafeMaxTrailer) +
              ' lbs.';
          } else {
            dom.verdictTitle.textContent =
              'UNSAFE RIG: Exceeds Factory Rated Capacity (' + worstPct + '% Peak Load)';
            dom.verdictDesc.textContent =
              'This configuration exceeds factory limits for the ' +
              vehicleName +
              '. Reduce trailer weight below ' +
              fmtNum.format(trueSafeMaxTrailer) +
              ' lbs or upgrade to a higher payload trim.';
          }
        } else if (worstPct >= 85) {
          dom.verdictBanner.dataset.status = 'warning';
          if (dom.verdictBadge) dom.verdictBadge.textContent = 'NEAR LIMIT (85% - 100% UTILIZATION)';
          dom.verdictTitle.textContent = 'CAUTION: High Load Utilization (' + worstPct + '% of Rated Ceiling)';
          dom.verdictDesc.textContent =
            'Legally within factory ratings (' +
            fmtNum.format(payloadMargin) +
            ' lbs payload remaining), but exceeds the recommended 80% mountain-grade safety buffer. A Weight Distribution Hitch with active sway control is mandatory.';
        } else {
          dom.verdictBanner.dataset.status = 'safe';
          if (dom.verdictBadge) dom.verdictBadge.textContent = 'SAFE & COMPLIANT (' + worstPct + '% PEAK)';
          dom.verdictTitle.textContent =
            'GREEN LIGHT: Safe Towing & Payload Margin (' + fmtNum.format(payloadMargin) + ' lbs Payload Headroom)';
          dom.verdictDesc.textContent =
            'The ' +
            vehicleName +
            ' handles this ' +
            fmtNum.format(trailerLbs) +
            ' lb rig comfortably with ' +
            (100 - worstPct) +
            '% reserve margin across Tow, Payload, and GCWR limits.';
        }
      }

      if (isCompare && maxTowB > 0) {
        const combinedWeightB = curbWeightB + passengersLbs + cargoLbs + hitchLbs + trailerLbs;
        const towPctB = Math.round((trailerLbs / maxTowB) * 100);
        const payloadPctB = Math.round((payloadUsed / maxPayloadB) * 100);
        const gcwrPctB = Math.round((combinedWeightB / gcwrB) * 100);

        setGauge(
          dom.barTowB,
          dom.txtTowB,
          towPctB,
          fmtNum.format(trailerLbs) + ' / ' + fmtNum.format(maxTowB) + ' lbs (' + towPctB + '%)'
        );
        setGauge(
          dom.barPayloadB,
          dom.txtPayloadB,
          payloadPctB,
          fmtNum.format(payloadUsed) + ' / ' + fmtNum.format(maxPayloadB) + ' lbs (' + payloadPctB + '%)'
        );
        setGauge(
          dom.barGcwrB,
          dom.txtGcwrB,
          gcwrPctB,
          fmtNum.format(combinedWeightB) + ' / ' + fmtNum.format(gcwrB) + ' lbs (' + gcwrPctB + '%)'
        );

        if (dom.cmpWinner) {
          const marginA = Math.min(activeMaxPayload - payloadUsed, maxTow - trailerLbs);
          const marginB = Math.min(maxPayloadB - payloadUsed, maxTowB - trailerLbs);
          if (marginA > marginB) {
            dom.cmpWinner.textContent =
              vehicleName +
              ' wins for this load (+' +
              fmtNum.format(activeMaxPayload - payloadUsed) +
              ' lbs payload margin vs ' +
              fmtNum.format(maxPayloadB - payloadUsed) +
              ' lbs)';
          } else if (marginB > marginA) {
            dom.cmpWinner.textContent =
              vehicleNameB +
              ' wins for this load (+' +
              fmtNum.format(maxPayloadB - payloadUsed) +
              ' lbs payload margin vs ' +
              fmtNum.format(activeMaxPayload - payloadUsed) +
              ' lbs)';
          } else {
            dom.cmpWinner.textContent = 'Tie for this exact load configuration';
          }
        }
      }
    }

    [inputTrailer, inputTonguePct, inputPassengers, inputCargo, inputHitch].forEach((el) => {
      updateRangeProgressFallback(el);
      el.addEventListener('input', () => {
        updateRangeProgressFallback(el);
        computeRig();
      });
    });

    // Door-Jamb Sticker Custom Payload Validation (Validate on blur, clear error on input per forms guide)
    if (inputCustomPayload) {
      let edited = false;

      inputCustomPayload.addEventListener('input', () => {
        edited = true;
        inputCustomPayload.setCustomValidity('');
        inputCustomPayload.removeAttribute('aria-invalid');
        if (payloadErr) payloadErr.textContent = '';

        const raw = inputCustomPayload.value.trim();
        if (!raw) {
          activeMaxPayload = factoryMaxPayload;
          computeRig();
          return;
        }
        const num = Number(raw);
        if (!Number.isNaN(num) && num >= 400 && num <= 9000) {
          activeMaxPayload = num;
          computeRig();
        }
      });

      inputCustomPayload.addEventListener('blur', () => {
        if (!edited) return;
        const raw = inputCustomPayload.value.trim();
        if (!raw) return;
        const num = Number(raw);
        if (Number.isNaN(num) || num < 400 || num > 9000) {
          const msg = 'Enter a door-jamb payload between 400 and 9,000 lbs.';
          inputCustomPayload.setCustomValidity(msg);
          inputCustomPayload.setAttribute('aria-invalid', 'true');
          if (payloadErr) payloadErr.textContent = msg;
        }
      });

      if (btnResetPayload) {
        btnResetPayload.addEventListener('click', () => {
          inputCustomPayload.value = '';
          inputCustomPayload.setCustomValidity('');
          inputCustomPayload.removeAttribute('aria-invalid');
          if (payloadErr) payloadErr.textContent = '';
          activeMaxPayload = factoryMaxPayload;
          computeRig();
        });
      }
    }

    document.querySelectorAll('[data-preset-trailer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        inputTrailer.value = btn.dataset.presetTrailer;
        if (btn.dataset.presetTongue) {
          inputTonguePct.value = btn.dataset.presetTongue;
        }
        updateRangeProgressFallback(inputTrailer);
        updateRangeProgressFallback(inputTonguePct);
        computeRig();
      });
    });

    const shareBtn = document.getElementById('btn-copy-rig-link');
    if (shareBtn) {
      shareBtn.addEventListener('click', () => {
        const url = new URL(window.location.href);
        url.search = '';
        const hashParams = new URLSearchParams();
        hashParams.set('trailer', inputTrailer.value);
        hashParams.set('tongue', inputTonguePct.value);
        hashParams.set('pax', inputPassengers.value);
        hashParams.set('cargo', inputCargo.value);
        hashParams.set('hitch', inputHitch.value);
        if (inputCustomPayload && inputCustomPayload.value.trim()) {
          hashParams.set('door', inputCustomPayload.value.trim());
        }
        url.hash = hashParams.toString();
        window.history.replaceState({}, '', url.toString());
        if (navigator.clipboard) {
          navigator.clipboard.writeText(url.toString());
        }
        shareBtn.textContent = '✓ Rig URL Copied!';
        setTimeout(() => {
          shareBtn.textContent = 'Copy Shareable Rig Link';
        }, 2200);
      });
    }

    const printBtn = document.getElementById('btn-print-worksheet');
    if (printBtn) {
      printBtn.addEventListener('click', () => {
        window.print();
      });
    }

    computeRig();
  }

  // =========================================================================
  // 4. MODERN ACCESSIBLE SORTABLE DATA TABLES (sortable-table & dynamic-sort)
  // =========================================================================
  function reorderRows(tbody, orderedRows) {
    const move = Object.hasOwn(Element.prototype, 'moveBefore')
      ? (node) => tbody.moveBefore(node, null)
      : (node) => tbody.append(node);

    for (const row of orderedRows) {
      move(row);
    }
  }

  function reorderWithTransition(table, tbody, orderedRows) {
    const update = () => reorderRows(tbody, orderedRows);
    if (orderedRows.length > 200) {
      update();
      return;
    }
    if (table.startViewTransition) {
      table.startViewTransition(update);
    } else if (document.startViewTransition) {
      document.startViewTransition(update);
    } else {
      update();
    }
  }

  function sortRows(rows, index, type, direction) {
    const factor = direction === 'ascending' ? 1 : -1;
    const mapped = rows.map((row) => {
      const cell = row.cells[index];
      const raw = cell ? (cell.dataset.value ?? cell.textContent.trim()) : '';
      return {
        row,
        val: type === 'number' ? Number(raw) : raw
      };
    });

    mapped.sort((a, b) =>
      factor * (type === 'number' ? a.val - b.val : collator.compare(String(a.val), String(b.val)))
    );

    return mapped.map((item) => item.row);
  }

  function handleTableSort(table, button) {
    const th = button.closest('th');
    const tbody = table.tBodies[0];
    if (!th || !tbody) return;

    const direction = th.getAttribute('aria-sort') === 'ascending' ? 'descending' : 'ascending';

    for (const header of table.tHead.rows[0].cells) {
      header.removeAttribute('aria-sort');
    }
    th.setAttribute('aria-sort', direction);

    const rows = sortRows([...tbody.rows], th.cellIndex, th.dataset.type || 'text', direction);
    reorderWithTransition(table, tbody, rows);

    const status = document.getElementById('table-sort-status');
    if (status) {
      const colLabel = button.textContent.replace(/[▲▼⇅]/g, '').trim();
      status.textContent = `Sorted by ${colLabel}, ${direction}, ${rows.length} rows`;
    }
  }

  function initSortableTables() {
    document.querySelectorAll('table.sortable-spec-table').forEach((table) => {
      let handledByCommand = false;

      table.addEventListener('command', (event) => {
        if (event.command !== '--sort') return;
        handledByCommand = true;
        handleTableSort(table, event.source);
      });

      table.querySelectorAll('thead th > button').forEach((btn) => {
        btn.addEventListener('click', () => {
          setTimeout(() => {
            if (!handledByCommand) {
              handleTableSort(table, btn);
            }
            handledByCommand = false;
          }, 0);
        });
      });
    });
  }

  // =========================================================================
  // 5. HOMEPAGE INSTANT DIRECTORY FILTER (Pre-Indexed Row Cache for <1ms INP)
  // =========================================================================
  function initDirectoryFilter() {
    const searchInput = document.getElementById('filter-search');
    const yearSelect = document.getElementById('filter-year');
    const brandSelect = document.getElementById('filter-brand');
    const minTowSelect = document.getElementById('filter-min-tow');
    const minPayloadSelect = document.getElementById('filter-min-payload');
    const countLabel = document.getElementById('filter-match-count');
    const table = document.getElementById('master-vehicle-table');

    if (!table || (!searchInput && !brandSelect && !minTowSelect)) return;
    const tbody = table.tBodies[0];
    if (!tbody) return;

    let indexedRows = [...tbody.rows].map((row) => ({
      row,
      year: row.dataset.year || '',
      brand: row.dataset.brand || '',
      tow: Number(row.dataset.tow || 0),
      payload: Number(row.dataset.payload || 0),
      searchText: row.textContent.toLowerCase()
    }));

    const loadAllBtn = document.getElementById('btn-load-all-vehicles');
    let fullTableLoaded = table.dataset.partial !== 'true';
    let fullTablePromise = null;

    function hydrateFullTable() {
      if (fullTableLoaded) return Promise.resolve();
      if (fullTablePromise) return fullTablePromise;
      if (loadAllBtn) loadAllBtn.textContent = 'Loading all 521 vehicles...';
      fullTablePromise = fetch('/assets/vehicles-table.json')
        .then((res) => (res.ok ? res.json() : null))
        .then((rows) => {
          if (!Array.isArray(rows) || !rows.length) return;
          const frag = document.createDocumentFragment();
          for (let i = 0; i < rows.length; i++) {
            const r = rows[i];
            const tr = document.createElement('tr');
            tr.dataset.year = String(r.y);
            tr.dataset.brand = r.b;
            tr.dataset.tow = String(r.tw);
            tr.dataset.payload = String(r.p);
            tr.innerHTML =
              `<th scope="row"><a href="/towing/${r.s}/">${r.y} ${r.b} ${r.m} — ${r.t}</a></th>` +
              `<td>${r.c}</td>` +
              `<td data-value="${r.tw}"><strong>${fmtNum.format(r.tw)} lbs</strong></td>` +
              `<td data-value="${r.p}">${fmtNum.format(r.p)} lbs</td>` +
              `<td data-value="${r.r}"><strong>${fmtNum.format(r.r)} lbs</strong></td>` +
              `<td data-value="${r.g}">${fmtNum.format(r.g)} lbs</td>` +
              `<td data-value="${r.q}">${fmtNum.format(r.q)} lb-ft</td>`;
            frag.appendChild(tr);
          }
          tbody.innerHTML = '';
          tbody.appendChild(frag);
          table.dataset.partial = 'false';
          fullTableLoaded = true;
          if (loadAllBtn) loadAllBtn.remove();
          indexedRows = [...tbody.rows].map((row) => ({
            row,
            year: row.dataset.year || '',
            brand: row.dataset.brand || '',
            tow: Number(row.dataset.tow || 0),
            payload: Number(row.dataset.payload || 0),
            searchText: row.textContent.toLowerCase()
          }));
        })
        .catch(() => {
          fullTablePromise = null;
          if (loadAllBtn) loadAllBtn.textContent = 'Show All 521 Vehicles (2015–2026) ↓';
        });
      return fullTablePromise;
    }

    function applyFilter() {
      const q = (searchInput ? searchInput.value : '').toLowerCase().trim();
      const year = yearSelect ? yearSelect.value : '';
      const brand = brandSelect ? brandSelect.value : '';
      const minTow = minTowSelect ? Number(minTowSelect.value) : 0;
      const minPayload = minPayloadSelect ? Number(minPayloadSelect.value) : 0;

      if (!fullTableLoaded && (q || year || brand || minTow > 0 || minPayload > 0)) {
        hydrateFullTable().then(applyFilter);
        return;
      }

      let visibleCount = 0;
      for (let i = 0; i < indexedRows.length; i++) {
        const item = indexedRows[i];
        const show =
          (!q || item.searchText.includes(q)) &&
          (!year || item.year === year) &&
          (!brand || item.brand === brand) &&
          item.tow >= minTow &&
          item.payload >= minPayload;

        if (item.row.hidden === show) {
          item.row.hidden = !show;
        }
        if (show) visibleCount++;
      }

      if (countLabel) {
        countLabel.textContent = fullTableLoaded
          ? visibleCount + ' Vehicles Matched'
          : 'Showing Top ' + visibleCount + ' of 521 Flagship Vehicles (Type or click below to load all)';
      }
    }

    if (loadAllBtn) {
      loadAllBtn.addEventListener('click', () => {
        hydrateFullTable().then(applyFilter);
      });
    }

    [searchInput, yearSelect, brandSelect, minTowSelect, minPayloadSelect].forEach((el) => {
      if (el) el.addEventListener('input', applyFilter);
      if (el && el.tagName === 'SELECT') el.addEventListener('change', applyFilter);
    });
  }

  // =========================================================================
  // 6. DISPLAY AD SLOT HOOK (Silent until live ad network script attaches)
  // =========================================================================
  function initAdOpsEngine() {
    // Clean, silent ad containers — no synthetic mock creatives
  }

  // =========================================================================
  // 7. MY GARAGE SHORTLIST BINDER + 4 DEDICATED COMPANION TOOL PAGES
  // =========================================================================
  function initTownRetentionAndTools() {
    const GARAGE_KEY = 'townmatrix-garage-v1';
    const getGarage = () => { try { return JSON.parse(localStorage.getItem(GARAGE_KEY) || '[]'); } catch (_) { return []; } };
    const setGarage = (arr) => { try { localStorage.setItem(GARAGE_KEY, JSON.stringify(arr)); } catch (_) {} };

    const drawer = document.getElementById('garage-drawer');
    const backdrop = document.getElementById('garage-backdrop');
    const countEl = document.getElementById('garage-count');
    const listEl = document.getElementById('garage-items-list');

    const renderGarageDrawer = () => {
      const items = getGarage();
      if (countEl) countEl.textContent = String(items.length);
      if (listEl) {
        if (!items.length) {
          listEl.innerHTML = '<p style="font-size:0.82rem;color:var(--text-muted);">No trucks saved yet. Open any truck page and click <strong>📌 Save to My Garage</strong> to compare rigs on the dealership lot.</p>';
        } else {
          listEl.innerHTML = items.map((it, idx) => `
            <div class="binder-item">
              <strong>${it.name}</strong>
              <div style="font-family:var(--font-mono);margin-block-start:0.25rem;">Tow: ${fmtNum.format(it.maxTow)} lbs • Payload: ${fmtNum.format(it.maxPayload)} lbs</div>
              <div style="font-size:0.75rem;color:var(--text-muted);">Trailer Tested: ${fmtNum.format(it.trailer)} lbs • Saved ${it.date}</div>
              <div style="display:flex;gap:0.4rem;margin-block-start:0.45rem;">
                <a href="${it.url}" class="preset-btn" style="text-decoration:none;">Open Rig →</a>
                <button type="button" class="preset-btn" data-del-garage="${idx}">Remove</button>
              </div>
            </div>`).join('');
        }
      }
      // Also populate /tools/garage-compare/ if open
      const cmpEl = document.getElementById('tool-garage-compare');
      if (cmpEl) {
        if (!items.length) {
          cmpEl.innerHTML = `<div class="verdict-banner" data-status="warn"><div class="verdict-title"><span>Your Garage Shortlist Is Empty</span></div><p style="margin:0;font-size:0.86rem;">Browse any truck on <a href="/">TownMatrix</a> and click <strong>📌 Save to My Garage</strong> to compare them side by side here.</p></div>`;
        } else {
          cmpEl.innerHTML = `<div class="table-wrapper"><table>
            <thead><tr><th>Saved Vehicle</th><th>Max Tow</th><th>Payload</th><th>GVWR / GCWR</th><th>Tested Trailer</th><th>Actions</th></tr></thead>
            <tbody>${items.map((it, i) => `<tr>
              <th scope="row"><a href="${it.url}">${it.name}</a></th>
              <td><strong>${fmtNum.format(it.maxTow)} lbs</strong></td>
              <td><strong>${fmtNum.format(it.maxPayload)} lbs</strong></td>
              <td>${fmtNum.format(it.gvwr)} / ${fmtNum.format(it.gcwr)} lbs</td>
              <td>${fmtNum.format(it.trailer)} lbs</td>
              <td><button type="button" class="preset-btn" data-del-garage="${i}">Remove</button></td>
            </tr>`).join('')}</tbody></table></div>`;
        }
      }
    };

    const openDrawer = () => { drawer?.classList.add('open'); backdrop?.classList.add('open'); renderGarageDrawer(); };
    const closeDrawer = () => { drawer?.classList.remove('open'); backdrop?.classList.remove('open'); };
    document.getElementById('btn-open-garage')?.addEventListener('click', openDrawer);
    document.getElementById('btn-close-garage')?.addEventListener('click', closeDrawer);
    backdrop?.addEventListener('click', closeDrawer);

    document.getElementById('btn-save-garage')?.addEventListener('click', () => {
      const calc = document.getElementById('rig-calculator');
      if (!calc) return;
      const name = calc.dataset.vehicleName || document.querySelector('h1')?.textContent || 'Saved Truck';
      const customP = Number(document.getElementById('input-custom-payload')?.value || 0);
      const maxPayload = customP >= 400 ? customP : Number(calc.dataset.maxPayload || 0);
      const maxTow = Number(calc.dataset.maxTow || 0);
      const gvwr = Number(calc.dataset.gvwr || 0);
      const gcwr = Number(calc.dataset.gcwr || 0);
      const trailer = Number(document.getElementById('input-trailer-lbs')?.value || 7000);
      const items = getGarage().filter((x) => x.url !== window.location.pathname);
      items.unshift({ name, maxTow, maxPayload, gvwr, gcwr, trailer, url: window.location.pathname, date: new Date().toLocaleDateString() });
      setGarage(items.slice(0, 15));
      renderGarageDrawer();
      openDrawer();
    });

    document.addEventListener('click', (e) => {
      const del = e.target.closest('button[data-del-garage]');
      if (!del) return;
      const items = getGarage();
      items.splice(Number(del.dataset.delGarage), 1);
      setGarage(items);
      renderGarageDrawer();
    });
    renderGarageDrawer();

    // TOOL 1: CAT Scale Calculator (/tools/cat-scale-calculator/)
    const csRoot = document.getElementById('tool-cat-scale');
    if (csRoot) {
      const p = new URLSearchParams(window.location.search ? window.location.search.slice(1) : window.location.hash.slice(1));
      if (p.get('gvwr')) document.getElementById('cs-gvwr').value = p.get('gvwr');
      if (p.get('gcwr')) document.getElementById('cs-gcwr').value = p.get('gcwr');
      if (p.get('name')) {
        const b = document.getElementById('cat-scale-rig-badge');
        if (b) b.textContent = `Pre-loaded Vehicle Spec: ${p.get('name')}`;
      }
      const syncCat = () => {
        const steer = Number(document.getElementById('cs-steer')?.value || 0);
        const drive = Number(document.getElementById('cs-drive')?.value || 0);
        const trl = Number(document.getElementById('cs-trailer')?.value || 0);
        const truckOnly = Number(document.getElementById('cs-truck-only')?.value || 0);
        const gvwr = Number(document.getElementById('cs-gvwr')?.value || 7050);
        const rawr = Number(document.getElementById('cs-rawr')?.value || 3800);
        const gcwr = Number(document.getElementById('cs-gcwr')?.value || 16200);
        const steerUnloaded = Number(document.getElementById('cs-steer-unloaded')?.value || 0);

        const loadedTruck = steer + drive;
        const tongue = Math.max(0, loadedTruck - truckOnly);
        const totalTrailer = trl + tongue;
        const tonguePct = totalTrailer > 0 ? ((tongue / totalTrailer) * 100).toFixed(1) : '0.0';
        const gvwrMargin = gvwr - loadedTruck;
        const rawrMargin = rawr - drive;
        const combined = loadedTruck + trl;
        const gcwrMargin = gcwr - combined;
        const steerDiff = steerUnloaded > 0 ? steer - steerUnloaded : 0;

        document.getElementById('cs-out-tongue').textContent = `${fmtNum.format(tongue)} lbs`;
        document.getElementById('cs-out-tongue-pct').textContent = `${tonguePct}% of trailer (Ideal 10%–15%)`;
        document.getElementById('cs-out-gtw').textContent = `${fmtNum.format(totalTrailer)} lbs`;
        document.getElementById('cs-out-gvwr').textContent = `${gvwrMargin >= 0 ? '+' : ''}${fmtNum.format(gvwrMargin)} lbs`;
        document.getElementById('cs-out-rawr').textContent = `${rawrMargin >= 0 ? '+' : ''}${fmtNum.format(rawrMargin)} lbs`;
        document.getElementById('cs-out-wdh').textContent = steerUnloaded > 0
          ? (steerDiff < -120 ? `Steer light by ${Math.abs(steerDiff)} lbs (Tighten WDH)` : `Steer within ${Math.abs(steerDiff)} lbs (Good WDH)`)
          : 'Enter unloaded steer for WDH check';

        const vb = document.getElementById('cs-verdict');
        const vt = document.getElementById('cs-verdict-title');
        const vbg = document.getElementById('cs-verdict-badge');
        const vd = document.getElementById('cs-verdict-desc');
        const over = gvwrMargin < 0 || rawrMargin < 0 || gcwrMargin < 0;
        const swayRisk = Number(tonguePct) < 10 && totalTrailer > 0;
        if (over) {
          vb.dataset.status = 'danger'; vbg.className = 'badge badge-danger'; vbg.textContent = 'OVERWEIGHT';
          vt.textContent = 'AXLE OR GVWR LIMIT EXCEEDED ON CAT SCALE';
          vd.textContent = `Loaded truck (${fmtNum.format(loadedTruck)} lbs) or rear axle (${fmtNum.format(drive)} lbs) exceeds legal sticker ratings. Shift cargo behind trailer axles or tighten WDH bars.`;
        } else if (swayRisk) {
          vb.dataset.status = 'warn'; vbg.className = 'badge badge-warn'; vbg.textContent = 'SWAY RISK';
          vt.textContent = `LOW TONGUE WEIGHT (${tonguePct}%) — HIGH TRAILER SWAY RISK`;
          vd.textContent = 'Tongue weight under 10% causes dangerous highway trailer whip. Move heavy gear forward of the trailer axles to reach 12%–13%.';
        } else {
          vb.dataset.status = 'safe'; vbg.className = 'badge badge-safe'; vbg.textContent = 'LEGAL & BALANCED';
          vt.textContent = `ALL AXLES LEGAL — ${fmtNum.format(combined)} lbs Combined (GCWR Headroom: +${fmtNum.format(gcwrMargin)} lbs)`;
          vd.textContent = `Steer (${fmtNum.format(steer)} lbs), Drive (${fmtNum.format(drive)} lbs), and Tongue (${tonguePct}%) all sit safely inside legal ratings.`;
        }
      };
      csRoot.querySelectorAll('input').forEach((el) => el.addEventListener('input', syncCat));
      syncCat();

      const TICKET_KEY = 'townmatrix-cat-tickets-v1';
      const renderTickets = () => {
        const wrap = document.getElementById('cat-ticket-history');
        if (!wrap) return;
        let tix = [];
        try { tix = JSON.parse(localStorage.getItem(TICKET_KEY) || '[]'); } catch (_) {}
        if (!tix.length) { wrap.innerHTML = ''; return; }
        wrap.innerHTML = `<h3 style="margin:0 0 0.4rem;font-size:0.88rem;">Saved CAT Scale Weigh History</h3>` +
          tix.map((t) => `<div class="binder-item"><strong>${t.label}</strong> (${t.date}) — Steer ${t.steer} | Drive ${t.drive} | Trailer ${t.trl} | Tongue ${t.tongue}</div>`).join('');
      };
      document.getElementById('btn-save-cat-ticket')?.addEventListener('click', () => {
        const label = window.prompt('Label this CAT Scale weigh-in (e.g., Full Water + WDH 4 Links):', 'Loaded Trip Weigh-In');
        if (!label) return;
        let tix = [];
        try { tix = JSON.parse(localStorage.getItem(TICKET_KEY) || '[]'); } catch (_) {}
        tix.unshift({
          label,
          date: new Date().toLocaleDateString(),
          steer: document.getElementById('cs-steer')?.value,
          drive: document.getElementById('cs-drive')?.value,
          trl: document.getElementById('cs-trailer')?.value,
          tongue: document.getElementById('cs-out-tongue')?.textContent
        });
        try { localStorage.setItem(TICKET_KEY, JSON.stringify(tix.slice(0, 10))); } catch (_) {}
        renderTickets();
      });
      renderTickets();
    }

    // TOOL 2: Altitude & Mountain Grade Derating (/tools/altitude-mountain-towing/)
    const altRoot = document.getElementById('tool-altitude');
    if (altRoot) {
      const p = new URLSearchParams(window.location.search ? window.location.search.slice(1) : window.location.hash.slice(1));
      if (p.get('tow')) document.getElementById('alt-tow').value = p.get('tow');
      if (p.get('engine')) {
        const eng = p.get('engine').toLowerCase();
        const sel = document.getElementById('alt-engine-type');
        if (eng.includes('diesel') || eng.includes('duramax') || eng.includes('cummins') || eng.includes('power stroke')) sel.value = 'diesel';
        else if (eng.includes('turbo') || eng.includes('ecoboost') || eng.includes('i-force')) sel.value = 'turbo';
      }
      if (p.get('name')) {
        const b = document.getElementById('alt-rig-badge');
        if (b) b.textContent = `Pre-loaded Rig: ${p.get('name')} (${p.get('engine') || ''})`;
      }
      const syncAlt = () => {
        const baseTow = Number(document.getElementById('alt-tow')?.value || 10000);
        const trailer = Number(document.getElementById('alt-trailer')?.value || 7500);
        const type = document.getElementById('alt-engine-type')?.value || 'na';
        const elev = Number(document.getElementById('alt-elev')?.value || 7000);
        const grade = Number(document.getElementById('alt-grade')?.value || 6);
        const temp = Number(document.getElementById('alt-temp')?.value || 90);

        document.getElementById('alt-elev-val').textContent = `${fmtNum.format(elev)} ft`;
        document.getElementById('alt-grade-val').textContent = `${grade}%`;

        const lossPer1k = type === 'diesel' ? 0.008 : type === 'turbo' ? 0.01 : 0.03;
        const heatPenalty = temp > 85 ? (temp - 85) * 0.0025 : 0;
        const retained = Math.max(0.55, 1 - (elev / 1000) * lossPer1k - heatPenalty);
        const adjLimit = Math.round((baseTow * retained) / 50) * 50;
        const dragForce = Math.round(trailer * (grade / 100));
        const speed = grade >= 7 ? '40–45 MPH (Tow/Haul)' : grade >= 5 ? '48–55 MPH (3rd/4th Gear)' : '60–65 MPH';

        document.getElementById('alt-out-limit').textContent = `${fmtNum.format(adjLimit)} lbs`;
        document.getElementById('alt-out-pwr').textContent = `${Math.round(retained * 100)}%`;
        document.getElementById('alt-out-drag').textContent = `+${fmtNum.format(dragForce)} lbs`;
        document.getElementById('alt-out-speed').textContent = speed;

        const vb = document.getElementById('alt-verdict');
        const vt = document.getElementById('alt-verdict-title');
        const vbg = document.getElementById('alt-verdict-badge');
        const vd = document.getElementById('alt-verdict-desc');
        if (trailer > adjLimit) {
          vb.dataset.status = 'danger'; vbg.className = 'badge badge-danger'; vbg.textContent = 'ALTITUDE OVERLOAD';
          vt.textContent = `TRAILER EXCEEDS ELEVATION-DERATED CAPACITY BY ${fmtNum.format(trailer - adjLimit)} LBS`;
          vd.textContent = `At ${fmtNum.format(elev)} ft and ${temp}°F, your effective cooling & pulling capacity drops to ${fmtNum.format(adjLimit)} lbs. Lock out overdrive gears and watch transmission/coolant temps closely.`;
        } else {
          vb.dataset.status = 'safe'; vbg.className = 'badge badge-safe'; vbg.textContent = 'PASS READY';
          vt.textContent = `SAFE FOR ${grade}% GRADE AT ${fmtNum.format(elev)} FT (+${fmtNum.format(adjLimit - trailer)} LBS RESERVE)`;
          vd.textContent = `Engine retains ${Math.round(retained * 100)}% power. Engage Tow/Haul mode before ascending and use engine braking on the descent.`;
        }
      };
      altRoot.querySelectorAll('input, select').forEach((el) => { el.addEventListener('input', syncAlt); el.addEventListener('change', syncAlt); });
      syncAlt();
    }

    // TOOL 3: Auto-Saved Pre-Trip Hitch Checklist (/tools/tow-checklist/)
    const chkRoot = document.getElementById('tool-tow-checklist');
    if (chkRoot) {
      const CHK_KEY = 'townmatrix-pretrip-v1';
      const rows = Array.from(chkRoot.querySelectorAll('.checklist-row'));
      let saved = {};
      try { saved = JSON.parse(localStorage.getItem(CHK_KEY) || '{}'); } catch (_) {}
      const syncChk = () => {
        let done = 0;
        const next = {};
        rows.forEach((r) => {
          const id = r.dataset.chkId;
          const box = r.querySelector('input[type="checkbox"]');
          if (box?.checked) { done++; r.classList.add('done'); } else r.classList.remove('done');
          next[id] = !!box?.checked;
        });
        const banner = document.getElementById('tow-check-banner');
        const st = document.getElementById('tow-check-status');
        const bg = document.getElementById('tow-check-badge');
        if (st) st.textContent = `${done} / ${rows.length} Pre-Trip Safety Checks Complete`;
        if (banner && bg) {
          if (done === rows.length) {
            banner.dataset.status = 'safe'; bg.className = 'badge badge-safe'; bg.textContent = 'CLEARED TO TOW';
          } else {
            banner.dataset.status = 'warn'; bg.className = 'badge badge-warn'; bg.textContent = 'IN PROGRESS';
          }
        }
        try { localStorage.setItem(CHK_KEY, JSON.stringify(next)); } catch (_) {}
      };
      rows.forEach((r) => {
        const box = r.querySelector('input[type="checkbox"]');
        if (saved[r.dataset.chkId] && box) box.checked = true;
        box?.addEventListener('change', syncChk);
      });
      document.getElementById('btn-reset-tow-check')?.addEventListener('click', () => {
        rows.forEach((r) => { const b = r.querySelector('input[type="checkbox"]'); if (b) b.checked = false; });
        syncChk();
      });
      syncChk();
    }
  }

  // =========================================================================
  // 8. INTERACTIVE BRAND TRAILER & PAYLOAD MATCHER (/brands/*/)
  // =========================================================================
  function initBrandMatcher() {
    const root = document.getElementById('brand-matcher');
    const table = document.getElementById('brand-spec-table');
    if (!root || !table || !table.tBodies[0]) return;

    const brandName = root.dataset.brand || 'Brand';
    const slTrailer = document.getElementById('bm-trailer');
    const slCab = document.getElementById('bm-cab');
    const selModel = document.getElementById('bm-model');
    const selYear = document.getElementById('bm-year');
    const outTrailer = document.getElementById('bm-trailer-val');
    const outCab = document.getElementById('bm-cab-val');
    const summaryEl = document.getElementById('bm-summary');

    const rows = [...table.tBodies[0].rows].map((row) => ({
      row,
      model: row.dataset.model || '',
      year: row.dataset.year || '',
      tow: Number(row.dataset.tow || 0),
      payload: Number(row.dataset.payload || 0),
      statusCell: row.querySelector('.bm-status-cell')
    }));

    function updateMatcher() {
      const trailer = Number(slTrailer ? slTrailer.value : 7000);
      const cab = Number(slCab ? slCab.value : 500);
      const modelFilter = selModel ? selModel.value : '';
      const yearFilter = selYear ? selYear.value : '';
      const tongue = Math.round(trailer * 0.13);
      const reqPayload = cab + 85 + tongue;

      if (outTrailer) outTrailer.textContent = fmtNum.format(trailer) + ' lbs (' + fmtNum.format(tongue) + ' lb tongue)';
      if (outCab) outCab.textContent = fmtNum.format(cab) + ' lbs (+85 lb WDH)';

      let visible = 0;
      let passing = 0;
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const show = (!modelFilter || r.model === modelFilter) && (!yearFilter || r.year === yearFilter);
        r.row.hidden = !show;
        if (!show) continue;
        visible++;

        const payloadMargin = r.payload - reqPayload;
        const towMargin = r.tow - trailer;
        const pass = payloadMargin >= 0 && towMargin >= 0;
        if (pass) passing++;

        if (r.statusCell) {
          if (!pass) {
            const reason = payloadMargin < 0 ? 'OVER PAYLOAD' : 'OVER TOW';
            r.statusCell.innerHTML = '<span class="badge badge-danger">' + reason + '</span>';
          } else if (payloadMargin < 250 || towMargin < 500) {
            r.statusCell.innerHTML = '<span class="badge badge-warn">TIGHT (+' + fmtNum.format(payloadMargin) + ' lb)</span>';
          } else {
            r.statusCell.innerHTML = '<span class="badge badge-safe">SAFE (+' + fmtNum.format(payloadMargin) + ' lb)</span>';
          }
        }
      }

      if (summaryEl) {
        summaryEl.innerHTML =
          '<strong>' + passing + ' of ' + visible + '</strong> ' + brandName +
          ' trims safely pass both towing and payload for a <strong>' + fmtNum.format(trailer) +
          ' lb camper</strong> (' + fmtNum.format(reqPayload) + ' lbs total payload needed).';
      }
    }

    [slTrailer, slCab, selModel, selYear].forEach((el) => {
      if (el) el.addEventListener('input', updateMatcher);
      if (el) el.addEventListener('change', updateMatcher);
    });
    updateMatcher();
  }

  document.addEventListener('DOMContentLoaded', () => {
    initThemeToggle();
    initQuickJumpSearch();
    initRigCalculator();
    initSortableTables();
    initDirectoryFilter();
    initBrandMatcher();
    initAdOpsEngine();
    initTownRetentionAndTools();
  });
})();
