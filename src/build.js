const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const SRC_DIR = path.join(ROOT_DIR, 'src');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const { getMountedSubfolders, LEAN_INDEX_SHIELD } = require('./subfolders-config');
const { buildStudiesPages } = require('./build-studies');
const { buildEmbedPages } = require('./build-embeds');

const SITE_URL = 'https://townmatrix.com';
const SITE_NAME = 'TownMatrix';
const BUILD_DATE = '2027-01-02';
const BUILD_DATE_LABEL = 'Updated Jan 2027';
const mountedTools = getMountedSubfolders();

const vehicles = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'vehicles.json'), 'utf8'));
const trailers = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'trailers.json'), 'utf8'));
const legacyRedirectsPath = path.join(DATA_DIR, 'legacy-slug-redirects.json');
const legacySlugRedirects = fs.existsSync(legacyRedirectsPath)
  ? JSON.parse(fs.readFileSync(legacyRedirectsPath, 'utf8'))
  : [];
const rawCss = fs.readFileSync(path.join(SRC_DIR, 'styles.css'), 'utf8');
const rawJs = fs.readFileSync(path.join(SRC_DIR, 'app.js'), 'utf8');

function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{}:;,>~])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
}

function minifyJs(js) {
  return js
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('//'))
    .join('\n');
}

const criticalCss = minifyCss(rawCss);
const cssHash = crypto.createHash('sha256').update(criticalCss).digest('hex').slice(0, 8);
const hashedCssFilename = `styles.${cssHash}.css`;
const minifiedJs = minifyJs(rawJs);
const jsHash = crypto.createHash('sha256').update(minifiedJs).digest('hex').slice(0, 8);
const hashedJsFilename = `app.${jsHash}.js`;

const fmt = new Intl.NumberFormat('en-US');

// Pre-build JSON payload for lazy-hydrated header Quick-Jump <search> bar (zero inline HTML bloat)
const quickJumpJson = JSON.stringify(
  vehicles.map((v) => ({
    label: `${v.year} ${v.brand} ${v.model} (${v.trim})`,
    slug: v.slug
  }))
);

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function writePage(relUrlPath, htmlContent, sitemapUrls, { noindex = false } = {}) {
  const cleanRel = relUrlPath.replace(/^\/+|\/+$/g, '');
  const outDir = cleanRel ? path.join(DIST_DIR, cleanRel) : DIST_DIR;
  ensureDir(outDir);
  fs.writeFileSync(path.join(outDir, 'index.html'), htmlContent, 'utf8');
  if (!noindex) {
    const canonicalUrl = cleanRel ? `${SITE_URL}/${cleanRel}/` : `${SITE_URL}/`;
    sitemapUrls.push(canonicalUrl);
  }
}

function slugify(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function calcRealWorldMaxTrailer(v, assumedCabinAndHitchLbs = 550, tongueRatio = 0.13) {
  const availForTongue = Math.max(0, v.maxPayloadLbs - assumedCabinAndHitchLbs);
  const payloadCapped = Math.floor(availForTongue / tongueRatio);
  return Math.min(v.maxTowLbs, payloadCapped);
}

// Live SVG Truck + Trailer Rig Blueprint Visualizer
function renderRigBlueprintSvg(v, defaultTrailer, defaultTongueLbs) {
  return `
  <div class="rig-schematic-box" aria-label="Live Rig Weight & Squat Visualizer">
    <svg class="rig-svg" viewBox="0 0 760 130" role="img" aria-labelledby="rig-svg-title">
      <title id="rig-svg-title">Dynamic Tow Vehicle, Tongue Downforce, and Trailer Axle Load Schematic</title>
      <!-- Ground Line -->
      <line x1="15" y1="114" x2="745" y2="114" stroke="#64748b" stroke-width="2" stroke-dasharray="6 4"/>
      
      <!-- TOW VEHICLE SILHOUETTE -->
      <g>
        <path d="M40 88 L40 58 L95 56 L128 32 L215 32 L215 58 L285 58 L285 88 Z" fill="#1e3a8a" stroke="#38bdf8" stroke-width="2"/>
        <rect x="134" y="37" width="35" height="18" fill="#93c5fd" opacity="0.8"/>
        <rect x="175" y="37" width="32" height="18" fill="#93c5fd" opacity="0.8"/>
        <!-- Cab + Bed Load Label -->
        <rect x="108" y="64" width="166" height="20" rx="3" fill="#0f172a"/>
        <text id="svg-cab-cargo-txt" x="191" y="78" fill="#f8fafc" font-family="monospace" font-size="11" font-weight="bold" text-anchor="middle">Cab+Bed: 500 lbs</text>
        <!-- Wheels -->
        <circle cx="88" cy="96" r="17" fill="#1e293b" stroke="#94a3b8" stroke-width="4"/>
        <circle cx="242" cy="96" r="17" fill="#1e293b" stroke="#94a3b8" stroke-width="4"/>
      </g>

      <!-- DYNAMIC HITCH & TONGUE DOWNFORCE GROUP (Dips with Payload %) -->
      <g id="svg-hitch-group" transform="translate(0, 2)">
        <line x1="285" y1="84" x2="365" y2="84" stroke="#f59e0b" stroke-width="5"/>
        <circle cx="322" cy="84" r="6" fill="#ef4444" stroke="#fff" stroke-width="1.5"/>
        <!-- Downforce Vector Arrow -->
        <line x1="322" y1="36" x2="322" y2="74" stroke="#ef4444" stroke-width="3"/>
        <polygon points="315,71 329,71 322,80" fill="#ef4444"/>
        <rect id="svg-tongue-pill" x="255" y="12" width="142" height="22" rx="3" fill="#16a34a"/>
        <text id="svg-tongue-txt" x="326" y="27" fill="#ffffff" font-family="monospace" font-size="11" font-weight="bold" text-anchor="middle">Tongue: ${fmt.format(defaultTongueLbs)} lbs</text>
      </g>

      <!-- TRAVEL TRAILER SILHOUETTE -->
      <g>
        <rect x="365" y="24" width="245" height="66" rx="8" fill="#334155" stroke="#94a3b8" stroke-width="2"/>
        <rect x="385" y="36" width="44" height="22" rx="2" fill="#bae6fd" opacity="0.75"/>
        <rect x="530" y="36" width="52" height="22" rx="2" fill="#bae6fd" opacity="0.75"/>
        <rect x="415" y="64" width="155" height="20" rx="3" fill="#0f172a"/>
        <text id="svg-trailer-txt" x="492" y="78" fill="#38bdf8" font-family="monospace" font-size="11" font-weight="bold" text-anchor="middle">Trailer GTW: ${fmt.format(defaultTrailer)} lbs</text>
        <!-- Tandem Trailer Axles -->
        <circle cx="478" cy="96" r="16" fill="#1e293b" stroke="#94a3b8" stroke-width="4"/>
        <circle cx="518" cy="96" r="16" fill="#1e293b" stroke="#94a3b8" stroke-width="4"/>
      </g>

      <!-- Live Stance Status Banner inside SVG -->
      <rect x="622" y="34" width="128" height="52" rx="4" fill="#0f172a" stroke="#38bdf8" stroke-width="1.5"/>
      <text x="686" y="52" fill="#94a3b8" font-family="monospace" font-size="9.5" text-anchor="middle">GVWR RATING</text>
      <text x="686" y="72" fill="#f8fafc" font-family="monospace" font-size="13" font-weight="bold" text-anchor="middle">${fmt.format(v.gvwrLbs)} LBS</text>
    </svg>
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;font-family:var(--font-mono);font-size:0.75rem;margin-block-start:0.35rem;color:var(--text-muted);">
      <span>STANCE TELEMETRY: <strong id="svg-squat-badge" style="color:var(--text);">LEVEL STANCE</strong></span>
      <span>Curb: ${fmt.format(v.curbWeightLbs)} lbs • Factory Max Payload: ${fmt.format(v.maxPayloadLbs)} lbs</span>
    </div>
  </div>`;
}

function renderAdUnit(slotType, slotId) {
  if (slotType === 'anchor') {
    return '';
  }

  const sizeClass =
    slotType === 'leaderboard'
      ? 'ad-slot-leaderboard'
      : slotType === 'skyscraper'
      ? 'ad-slot-skyscraper'
      : 'ad-slot-midtool';

  return `<div class="ad-slot ${sizeClass}" data-ad-slot="${slotId}" aria-hidden="true"></div>`;
}

function escapeAttr(str) {
  return String(str || '').replace(/"/g, '&quot;');
}

function renderLayout({
  title,
  description,
  canonicalPath,
  breadcrumbs,
  schemaJson,
  mainContent,
  sidebarLinks = [],
  totalPagesCount = 2000,
  noindex = false,
  ogImage = `${SITE_URL}/assets/og-home.png`,
  ogImageWidth = 1200,
  ogImageHeight = 630,
  verifyBadge = 'SAE J2807 &amp; OEM Guide Verified',
  headerBadge = '2015–2026 SAE J2807',
  headerMode = 'towing',
  activeSuiteTab = 'towing',
  customSidebarHtml = null,
  customRelatedHtml = null,
  footerTitle = null,
  footerDesc = null
}) {
  const canonicalUrl = canonicalPath ? `${SITE_URL}/${canonicalPath.replace(/^\/+|\/+$/g, '')}/` : `${SITE_URL}/`;
  const resolvedFooterTitle =
    footerTitle || `${SITE_NAME} — 2015–2026 SAE J2807 Towing Capacity, Payload &amp; GVWR Engineering Database`;
  const resolvedFooterDesc =
    footerDesc ||
    `Independent towing, payload, tongue-weight, and CAT Scale axle reference across ${vehicles.length} truck and SUV configurations. Always verify your vehicle's physical yellow door-jamb Tire and Loading Information sticker before towing.`;
  const renderedMain = verifyBadge
    ? mainContent.replace(
        '</h1>',
        `</h1>\n        <div class="verify-stamp"><span>✓ <strong>${verifyBadge}</strong></span><span>•</span><time datetime="${BUILD_DATE}">${BUILD_DATE_LABEL}</time><span>•</span><a href="/about/">Engineering Methodology →</a></div>`
      )
    : mainContent;

  const breadcrumbHtml = breadcrumbs && breadcrumbs.length
    ? `<nav class="breadcrumbs" aria-label="Breadcrumb">
        <ol>
          ${breadcrumbs
            .map((b, i) =>
              i === breadcrumbs.length - 1
                ? `<li aria-current="page"><strong>${b.label}</strong></li>`
                : `<li><a href="${b.url}">${b.label}</a></li>`
            )
            .join('')}
        </ol>
      </nav>`
    : '';

  const breadcrumbSchema = breadcrumbs && breadcrumbs.length
    ? {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbs.map((b, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: b.label,
          item: b.url.startsWith('http') ? b.url : `${SITE_URL}${b.url}`
        }))
      }
    : null;

  const schemas = [breadcrumbSchema, ...(Array.isArray(schemaJson) ? schemaJson : schemaJson ? [schemaJson] : [])].filter(Boolean);

  const speculationRulesJson = JSON.stringify({
    prefetch: [
      {
        tag: 'matrix-prefetch',
        where: {
          and: [
            { href_matches: '/*' },
            { not: { href_matches: '/sitemap*' } },
            { not: { href_matches: '/robots.txt' } }
          ]
        },
        eagerness: 'moderate'
      }
    ],
    prerender: [
      {
        tag: 'matrix-prerender',
        where: {
          and: [
            { href_matches: '/*' },
            { not: { href_matches: '/sitemap*' } },
            { not: { href_matches: '/robots.txt' } }
          ]
        },
        eagerness: 'conservative'
      }
    ]
  });

  const sisterCardsHtml = mountedTools.length
    ? mountedTools
        .map(
          (t) =>
            `<a class="sister-card" href="/${t.slug}/"><strong>${t.icon} ${t.name}</strong>${t.summary} →</a>`
        )
        .join('')
    : `
          <a class="sister-card" href="/tools/cat-scale-calculator/"><strong>⚖️ CAT Scale Ticket Calculator</strong>Verify loaded Steer, Drive &amp; Trailer axles against GVWR, RAWR &amp; WDH targets →</a>
          <a class="sister-card" href="/tools/altitude-mountain-towing/"><strong>🏔️ Mountain Grade &amp; Altitude Derating</strong>Calculate naturally aspirated vs. turbo towing power loss across high-elevation passes →</a>
          <a class="sister-card" href="/tools/tow-checklist/"><strong>✅ 12-Point Pre-Trip Hitch Checklist</strong>Auto-saved glovebox departure inspection for WDH bars, breakaway switch &amp; lugs →</a>
          <a class="sister-card" href="/tools/garage-compare/"><strong>📌 My Garage Side-by-Side Shortlist</strong>Compare your saved trucks &amp; payload limits side by side on the dealership lot →</a>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <script>try{document.querySelector('meta[name="color-scheme"]').content=localStorage.getItem("color-scheme")??"light dark"}catch(e){}</script>
  <title>${title}</title>
  <meta name="description" content="${escapeAttr(description)}">
  <meta name="application-name" content="${SITE_NAME}">
  <meta property="og:site_name" content="${SITE_NAME}">
  <meta property="og:title" content="${escapeAttr(title)}">
  <meta property="og:description" content="${escapeAttr(description)}">
  <meta property="og:url" content="${canonicalUrl}">
  <meta property="og:type" content="website">
  <meta property="og:image" content="${ogImage}">
  <meta property="og:image:width" content="${ogImageWidth}">
  <meta property="og:image:height" content="${ogImageHeight}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeAttr(title)}">
  <meta name="twitter:description" content="${escapeAttr(description)}">
  <meta name="twitter:image" content="${ogImage}">
  <meta property="article:modified_time" content="${BUILD_DATE}">${noindex ? '\n  <meta name="robots" content="noindex, follow">' : ''}
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <link rel="manifest" href="/manifest.json">
  <link rel="canonical" href="${canonicalUrl}">
  <link rel="stylesheet" href="/assets/${hashedCssFilename}">
  ${schemas.map((s) => `<script type="application/ld+json">${JSON.stringify(s)}</script>`).join('\n  ')}
  <script type="speculationrules">${speculationRulesJson}</script>
</head>
<body>
  ${
    mountedTools.length
      ? `<nav class="suite-ribbon" aria-label="TownMatrix Engineering Suite">
    <div class="suite-ribbon-inner">
      <span class="suite-ribbon-label">SUITE:</span>
      <a href="/"${activeSuiteTab === 'towing' ? ' class="active"' : ''}>🚛 Towing &amp; Payload</a>
      <a href="/studies/"${activeSuiteTab === 'studies' ? ' class="active"' : ''}>📊 Research Studies</a>
      <a href="/embed/"${activeSuiteTab === 'embed' ? ' class="active"' : ''}>&lt;/&gt; Free Embeds</a>
      ${mountedTools.map((t) => `<a href="/${t.slug}/">${t.icon} ${t.name.replace('Matrix', '')}</a>`).join('\n      ')}
    </div>
  </nav>`
      : ''
  }
  <header class="site-header">
    <div class="header-inner">
      <a href="/" class="brand-logo">
        <span>TOWNMATRIX</span>
        <span class="brand-badge">${headerBadge}</span>
      </a>
      <div class="header-tools">
        ${
          headerMode === 'research'
            ? `<nav class="site-nav" aria-label="Research &amp; Tools Navigation">
          <a href="/studies/">All Studies</a>
          <a href="/studies/half-ton-payload-gap/">Payload Study</a>
          <a href="/studies/50-state-tankless-winter-trap/">Tankless Study</a>
          <a href="/studies/power-station-surge-survival/">Surge Study</a>
          <a href="/tankless/">Tankless Sizer</a>
          <a href="/wattsurge/">WattSurge</a>
          <a href="/wiresize/">WireSize</a>
          <a href="/embed/">Free Embeds</a>
          <a href="/contact/">Press Desk</a>
          <button type="button" id="theme-toggle-btn" class="theme-btn" aria-label="Switch color scheme">☾ Dark</button>
        </nav>`
            : `<search class="quick-search-box" aria-label="Quick Jump to Any Vehicle">
          <label for="global-vehicle-jump" class="visually-hidden">Quick jump to truck or SUV</label>
          <input type="search" id="global-vehicle-jump" list="global-vehicle-datalist" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="go" placeholder="⚡ Quick Jump: Type truck/SUV...">
          <datalist id="global-vehicle-datalist"></datalist>
        </search>
        <nav class="site-nav" aria-label="Primary Navigation">
          <a href="/">All (${vehicles.length})</a>
          <a href="/years/2025/">2025</a>
          <a href="/years/2024/">2024</a>
          <a href="/years/2021/">2021</a>
          <a href="/years/2018/">2018</a>
          <a href="/trailers/8000-lb-full-size-travel-trailers/">8K Campers</a>
          <a href="/brands/ford/">Ford</a>
          <a href="/brands/chevrolet/">Chevy</a>
          <a href="/brands/toyota/">Toyota</a>
          <a href="/tools/cat-scale-calculator/">CAT Scale</a>
          <a href="/tools/altitude-mountain-towing/">Mountain Grade</a>
          <a href="/tools/tow-checklist/">Tow Checklist</a>
          <button type="button" id="btn-open-garage" class="garage-btn" aria-label="Open My Garage shortlist">📌 My Garage (<span id="garage-count">0</span>)</button>
          <button type="button" id="theme-toggle-btn" class="theme-btn" aria-label="Switch color scheme">☾ Dark</button>
        </nav>`
        }
      </div>
    </div>
  </header>

  ${breadcrumbHtml}

  <div style="padding: 0 1rem;">
    ${renderAdUnit('leaderboard', 'top-leaderboard', 0)}
  </div>

  <div class="layout-shell">
    <main id="main-content">
      ${renderedMain}
      ${
        customRelatedHtml ||
        `<section class="sister-widget deferred-section" aria-label="TownMatrix Engineering Calculator Suite">
        <h3 style="margin:0;font-size:0.95rem;">🔗 Complete Your RV, Garage, Home &amp; Off-Grid Engineering Setup</h3>
        <div class="sister-grid">
          ${sisterCardsHtml}
        </div>
      </section>`
      }
    </main>

    <aside class="ad-rail-sticky" aria-label="Directory Navigation">
      ${renderAdUnit('skyscraper', 'sidebar-skyscraper')}
      ${
        customSidebarHtml ||
        `<div class="panel" style="margin:0;">
        <h3 style="margin-block-start:0;">Browse by Model Year</h3>
        <div style="display:flex;flex-wrap:wrap;gap:0.3rem;margin-block-end:0.85rem;">
          ${[2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015]
            .map((y) => `<a href="/years/${y}/" class="year-pill">${y}</a>`)
            .join('')}
        </div>
        <h3 style="margin-block-start:0;">Popular Trailer Weight Classes</h3>
        <ul style="padding-inline-start:1.1rem;margin:0;font-size:0.82rem;display:grid;gap:0.35rem;">
          ${trailers
            .map(
              (t) =>
                `<li><a href="/trailers/${t.slug}/">${t.title}</a> <span style="color:var(--text-muted);font-family:var(--font-mono);">(${fmt.format(t.tongueWeightLbs)} lb tongue)</span></li>`
            )
            .join('')}
        </ul>
        ${
          sidebarLinks.length
            ? `<h3 style="margin-block-start:1rem;">Direct Rival Matchups</h3>
               <ul style="padding-inline-start:1.1rem;margin:0;font-size:0.8rem;display:grid;gap:0.35rem;">
                 ${sidebarLinks.map((l) => `<li><a href="${l.url}">${l.label}</a></li>`).join('')}
               </ul>`
            : ''
        }
      </div>`
      }
    </aside>
  </div>

  <footer class="site-footer">
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:1rem;">
      <div>
        <strong>${resolvedFooterTitle}</strong>
        <p style="margin:0.35rem 0 0;">${resolvedFooterDesc}</p>
      </div>
      <div style="font-family:var(--font-mono);font-size:0.76rem;">
        <div>Press &amp; Data Desk: <a href="mailto:press@townmatrix.com"><strong>press@townmatrix.com</strong></a> • <strong>10-Suite Open Reference</strong></div>
        <div><a href="/about/">Methodology &amp; Standards</a> • <a href="/studies/">Research Studies</a> • <a href="/embed/">Free Embeds</a> • <a href="/privacy-policy/">Privacy Policy</a> • <a href="/terms/">Terms &amp; Safety Disclaimer</a> • <a href="/contact/">Contact</a> • <a href="/sitemap.xml">XML Sitemap</a></div>
      </div>
    </div>
  </footer>

  ${renderAdUnit('anchor', 'bottom-sticky-anchor', 2)}

  <div class="binder-backdrop" id="garage-backdrop"></div>
  <aside class="binder-drawer" id="garage-drawer" aria-label="My Garage and Trailer Shortlist">
    <div style="display:flex;justify-content:space-between;align-items:center;border-block-end:2px solid var(--text);padding-block-end:0.6rem;margin-block-end:0.75rem;">
      <strong style="font-family:var(--font-mono);font-size:0.95rem;">📌 My Garage Shortlist</strong>
      <button type="button" id="btn-close-garage" class="theme-btn">✕ Close</button>
    </div>
    <p style="font-size:0.8rem;color:var(--text-muted);margin-block-start:0;">Saved locally in your browser so you can compare your shortlisted trucks &amp; trailers right on the dealership lot.</p>
    <div style="margin-block-end:0.75rem;">
      <a href="/tools/garage-compare/" class="garage-btn" style="text-decoration:none;inline-size:100%;justify-content:center;">Compare Saved Trucks Side-by-Side →</a>
    </div>
    <div id="garage-items-list"></div>
  </aside>

  <script defer src="/assets/${hashedJsFilename}"></script>
</body>
</html>`;
}

// Generate 1,500+ Head-to-Head Comparison Pairs (Same-year category rivals + cross-year evolution)
function generateComparisonPairs() {
  const pairs = [];
  const seen = new Set();

  for (const v of vehicles) {
    // 1. Top 3 closest same-year, same-category rivals from competing brands
    const sameYearRivals = vehicles
      .filter(
        (other) =>
          other.slug !== v.slug &&
          other.year === v.year &&
          other.category === v.category &&
          other.brand !== v.brand
      )
      .sort((a, b) => Math.abs(a.maxTowLbs - v.maxTowLbs) - Math.abs(b.maxTowLbs - v.maxTowLbs))
      .slice(0, 3);

    // 2. Same-year sibling engine comparison (e.g. F-150 3.5L EcoBoost vs F-150 5.0L V8)
    const sameBrandSibling = vehicles
      .filter(
        (other) =>
          other.slug !== v.slug &&
          other.year === v.year &&
          other.brand === v.brand &&
          other.model === v.model
      )
      .slice(0, 1);

    for (const r of [...sameYearRivals, ...sameBrandSibling]) {
      const sortedSlugs = [v.slug, r.slug].sort();
      const key = sortedSlugs.join('__');
      if (!seen.has(key)) {
        seen.add(key);
        pairs.push({
          slug: `${v.slug}-vs-${r.slug}`,
          a: v,
          b: r
        });
      }
    }
  }
  return pairs;
}

function buildVehiclePages(comparisonPairs, sitemapUrls, totalPagesCount) {
  for (const v of vehicles) {
    const fullTitle = `${v.year} ${v.brand} ${v.model} (${v.trim})`;
    const realMaxTrailer = calcRealWorldMaxTrailer(v, 550, 0.13);
    const defaultTrailer = Math.round(Math.min(v.maxTowLbs * 0.75, 7500) / 100) * 100;
    const defaultTongueLbs = Math.round(defaultTrailer * 0.13);

    // Find all model years (2015-2026) of this exact vehicle trim for the Year Switcher Bar
    const modelYearHistory = vehicles
      .filter((other) => other.brand === v.brand && other.model === v.model && other.trim === v.trim)
      .sort((a, b) => b.year - a.year);

    const myComparisons = comparisonPairs
      .filter((p) => p.a.slug === v.slug || p.b.slug === v.slug)
      .slice(0, 8);

    const brandSiblings = vehicles
      .filter((other) => other.brand === v.brand && other.year === v.year && other.slug !== v.slug)
      .slice(0, 6);

    const categoryPeers = vehicles
      .filter((other) => other.category === v.category && other.year === v.year && other.slug !== v.slug)
      .slice(0, 8);

    const faqSchema = {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: `What is the towing capacity and payload of the ${fullTitle}?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `The ${fullTitle} powered by the ${v.engine} (${v.horsepower} hp / ${v.torqueLbFt} lb-ft) has a maximum SAE J2807 towing capacity of ${fmt.format(v.maxTowLbs)} lbs, a maximum payload capacity of ${fmt.format(v.maxPayloadLbs)} lbs, a GVWR of ${fmt.format(v.gvwrLbs)} lbs, and a GCWR of ${fmt.format(v.gcwrLbs)} lbs.`
          }
        },
        {
          '@type': 'Question',
          name: `What is the real-world camper weight the ${v.year} ${v.brand} ${v.model} can safely tow without exceeding payload?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `With 550 lbs of passengers, bed cargo, and a weight-distribution hitch, the ${fullTitle} has ${fmt.format(Math.max(0, v.maxPayloadLbs - 550))} lbs of remaining payload for trailer tongue weight. At a standard 13% travel trailer tongue ratio, its payload-limited maximum loaded trailer weight is ${fmt.format(realMaxTrailer)} lbs.`
          }
        }
      ]
    };

    const mainContent = `
      <article id="hero-panel" class="panel isolated-widget">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;margin-block-end:0.35rem;">
          <span class="brand-badge">${v.year} MODEL YEAR • ${v.category} • ${v.drivetrain} • ${v.axleRatio} Axle</span>
          <span style="font-family:var(--font-mono);font-size:0.78rem;color:var(--text-muted);">Engine: ${v.engine} (${v.horsepower} HP / ${v.torqueLbFt} lb-ft)</span>
        </div>
        <h1>${fullTitle} Towing Capacity &amp; Real Payload Limit [Chart]</h1>
        <p class="subtitle">Brochure max tow is <strong>${fmt.format(v.maxTowLbs)} lbs</strong>, but your <strong>${fmt.format(v.maxPayloadLbs)} lb payload ceiling</strong> caps real-world camper weight at <strong>${fmt.format(realMaxTrailer)} lbs</strong> (with 550 lbs of family/gear &amp; 13% tongue weight). Test your exact trailer below:</p>

        <div class="snippet-box">
          <h2>What Is the Real Camper Limit for a ${fullTitle}?</h2>
          <p class="snippet-answer">The <strong>${fullTitle}</strong> has an advertised SAE J2807 max towing capacity of <strong>${fmt.format(v.maxTowLbs)} lbs</strong> and a factory payload limit of <strong>${fmt.format(v.maxPayloadLbs)} lbs</strong> (${fmt.format(v.gvwrLbs)} lb GVWR). With 550 lbs of passengers and hitch hardware at 13% tongue weight, its real-world safe camper limit is <strong>${fmt.format(realMaxTrailer)} lbs</strong>.</p>
        </div>

        <nav class="year-pill-bar" aria-label="On-Page Jump Sections" style="margin-block-end:0.45rem;">
          <strong style="font-family:var(--font-mono);font-size:0.74rem;margin-inline-end:0.25rem;">JUMP TO:</strong>
          <a href="#rig-calculator" class="year-pill">⚡ Payload &amp; Tongue Sim</a>
          <a href="#camper-fitment-chart" class="year-pill">🚐 8-Camper Fitment Table</a>
          <a href="#rival-comparisons" class="year-pill">⚔️ Rival Matchups</a>
          <a href="#payload-math" class="year-pill">📐 SAE J2807 Payload Math</a>
        </nav>

        ${
          modelYearHistory.length > 1
            ? `<div class="year-pill-bar" role="navigation" aria-label="Switch Model Year for ${v.brand} ${v.model}">
                 <strong style="font-family:var(--font-mono);font-size:0.74rem;margin-inline-end:0.25rem;">MODEL YEARS:</strong>
                 ${modelYearHistory
                   .map(
                     (ym) =>
                       `<a href="/towing/${ym.slug}/" class="year-pill ${ym.year === v.year ? 'active' : ''}" ${
                         ym.year === v.year ? 'aria-current="page"' : ''
                       }>${ym.year}</a>`
                   )
                   .join('')}
               </div>`
            : ''
        }

        <div class="spec-kpi-grid">
          <div class="kpi-box highlight">
            <span class="kpi-label">Max Tow Rating</span>
            <span class="kpi-value">${fmt.format(v.maxTowLbs)} lbs</span>
            <span class="kpi-sub">${v.hitchClass}</span>
          </div>
          <div class="kpi-box highlight">
            <span class="kpi-label">Max Payload Limit</span>
            <span class="kpi-value">${fmt.format(v.maxPayloadLbs)} lbs</span>
            <span class="kpi-sub">GVWR: ${fmt.format(v.gvwrLbs)} lbs</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-label">Payload-Capped Trailer</span>
            <span class="kpi-value">${fmt.format(realMaxTrailer)} lbs</span>
            <span class="kpi-sub">w/ 550 lb Cabin + 13% Tongue</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-label">GCWR / Curb Weight</span>
            <span class="kpi-value">${fmt.format(v.gcwrLbs)} lbs</span>
            <span class="kpi-sub">Curb: ${fmt.format(v.curbWeightLbs)} lbs</span>
          </div>
        </div>
      </article>

      <section class="panel isolated-widget" id="rig-calculator"
        data-max-tow="${v.maxTowLbs}"
        data-max-payload="${v.maxPayloadLbs}"
        data-gvwr="${v.gvwrLbs}"
        data-gcwr="${v.gcwrLbs}"
        data-curb-weight="${v.curbWeightLbs}"
        data-vehicle-name="${fullTitle}">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;margin-block-end:0.5rem;">
          <h2 style="border:none;margin:0;padding:0;">Interactive Rig, Tongue Weight & Payload Simulator</h2>
          <div style="display:flex;flex-wrap:wrap;gap:0.4rem;">
            <button type="button" id="btn-save-garage" class="garage-btn">📌 Save to My Garage</button>
            <button type="button" id="btn-copy-rig-link" class="preset-btn">Copy Shareable Rig Link</button>
            <button type="button" id="btn-print-worksheet" class="preset-btn">⎙ Print Rig Worksheet</button>
          </div>
        </div>

        <!-- Custom Yellow Door-Jamb Payload Sticker Override Bar -->
        <div class="door-sticker-bar">
          <div>
            <strong>YELLOW DOOR-JAMB STICKER OVERRIDE:</strong> Have your truck's driver-door payload sticker? Enter your exact VIN payload (lbs):
            <div id="door-payload-error" role="status" style="color:var(--danger-text);font-weight:700;font-size:0.76rem;"></div>
          </div>
          <div class="door-sticker-controls">
            <label for="input-custom-payload" class="visually-hidden">Custom door-jamb payload in lbs</label>
            <input type="text" id="input-custom-payload" name="door_payload" inputmode="numeric" pattern="[0-9]*" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="done" placeholder="${v.maxPayloadLbs}">
            <button type="button" id="btn-reset-payload" class="preset-btn">Reset (${fmt.format(v.maxPayloadLbs)} lbs)</button>
          </div>
        </div>

        <!-- Live Interactive SVG Truck + Trailer Blueprint -->
        ${renderRigBlueprintSvg(v, defaultTrailer, defaultTongueLbs)}

        <div class="preset-pills" role="group" aria-label="Quick Trailer Weight Presets">
          <button type="button" class="preset-btn" data-preset-trailer="3500" data-preset-tongue="12">3,500 lb Pop-Up (12%)</button>
          <button type="button" class="preset-btn" data-preset-trailer="5000" data-preset-tongue="13">5,000 lb Single-Axle (13%)</button>
          <button type="button" class="preset-btn" data-preset-trailer="6500" data-preset-tongue="13">6,500 lb Bunkhouse (13%)</button>
          <button type="button" class="preset-btn" data-preset-trailer="8000" data-preset-tongue="13">8,000 lb Slide-Out (13%)</button>
          <button type="button" class="preset-btn" data-preset-trailer="10000" data-preset-tongue="14">10,000 lb Toy Hauler (14%)</button>
          <button type="button" class="preset-btn" data-preset-trailer="13000" data-preset-tongue="18">13,000 lb 5th-Wheel (18%)</button>
        </div>

        <div class="calc-grid">
          <div class="control-group">
            <div class="control-header">
              <label for="input-trailer-lbs">1. Loaded Trailer Weight (GTW)</label>
              <span id="readout-trailer" class="control-readout">${fmt.format(defaultTrailer)} lbs</span>
            </div>
            <input type="range" id="input-trailer-lbs" min="1000" max="${Math.max(25000, v.maxTowLbs + 4000)}" step="100" value="${defaultTrailer}">
          </div>

          <div class="control-group">
            <div class="control-header">
              <label for="input-tongue-pct">2. Tongue / Pin Weight Ratio (%)</label>
              <span id="readout-tongue" class="control-readout">13%</span>
            </div>
            <input type="range" id="input-tongue-pct" min="10" max="22" step="1" value="13">
          </div>

          <div class="control-group">
            <div class="control-header">
              <label for="input-passengers-lbs">3. Driver, Passengers & Pets in Cab</label>
              <span id="readout-passengers" class="control-readout">350 lbs</span>
            </div>
            <input type="range" id="input-passengers-lbs" min="150" max="1200" step="25" value="350">
          </div>

          <div class="control-group">
            <div class="control-header">
              <label for="input-cargo-lbs">4. Truck Bed Cargo, Tools & Coolers</label>
              <span id="readout-cargo" class="control-readout">150 lbs</span>
            </div>
            <input type="range" id="input-cargo-lbs" min="0" max="2000" step="25" value="150">
          </div>

          <div class="control-group" style="grid-column: 1 / -1;">
            <div class="control-header">
              <label for="input-hitch-lbs">5. Weight Distribution / 5th-Wheel Hitch Hardware Weight</label>
              <span id="readout-hitch" class="control-readout">85 lbs</span>
            </div>
            <input type="range" id="input-hitch-lbs" min="0" max="300" step="5" value="85">
          </div>
        </div>

        ${renderAdUnit('midtool', 'mid-calculator-action', 3)}

        <div class="verdict-banner" id="verdict-banner" data-status="safe" role="status" aria-live="polite">
          <div class="verdict-title">
            <span id="verdict-title-text">Evaluating Rig Configuration...</span>
            <span class="badge badge-safe" id="verdict-badge">CALCULATING</span>
          </div>
          <p id="verdict-desc" style="margin:0;font-size:0.88rem;"></p>
        </div>

        <div class="gauge-list">
          <div class="gauge-row">
            <div class="gauge-top">
              <span>1. PAYLOAD CAPACITY UTILIZATION (Cab + Bed + Hitch + Tongue vs GVWR)</span>
              <span id="gauge-txt-payload">0 / ${fmt.format(v.maxPayloadLbs)} lbs</span>
            </div>
            <div class="gauge-track"><div class="gauge-fill" id="gauge-bar-payload" style="inline-size:50%;"></div></div>
          </div>

          <div class="gauge-row">
            <div class="gauge-top">
              <span>2. MAX TOWING CAPACITY UTILIZATION (Loaded Trailer vs SAE J2807 Rating)</span>
              <span id="gauge-txt-tow">0 / ${fmt.format(v.maxTowLbs)} lbs</span>
            </div>
            <div class="gauge-track"><div class="gauge-fill" id="gauge-bar-tow" style="inline-size:50%;"></div></div>
          </div>

          <div class="gauge-row">
            <div class="gauge-top">
              <span>3. GROSS COMBINED WEIGHT (GCWR) UTILIZATION (Curb + Cargo + Trailer)</span>
              <span id="gauge-txt-gcwr">0 / ${fmt.format(v.gcwrLbs)} lbs</span>
            </div>
            <div class="gauge-track"><div class="gauge-fill" id="gauge-bar-gcwr" style="inline-size:50%;"></div></div>
          </div>
        </div>

        <div class="spec-kpi-grid" style="margin-block-end:0;">
          <div class="kpi-box">
            <span class="kpi-label">Calculated Tongue Load</span>
            <span class="kpi-value" id="out-tongue-lbs">--</span>
            <span class="kpi-sub">Counts against Payload</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-label">Remaining Payload Margin</span>
            <span class="kpi-value" id="out-payload-margin">--</span>
            <span class="kpi-sub">GVWR Headroom</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-label">Remaining Tow Margin</span>
            <span class="kpi-value" id="out-tow-margin">--</span>
            <span class="kpi-sub">Pulling Headroom</span>
          </div>
          <div class="kpi-box highlight">
            <span class="kpi-label">True Max Safe Trailer</span>
            <span class="kpi-value" id="out-max-real-trailer">--</span>
            <span class="kpi-sub">With Current Cab/Bed Load</span>
          </div>
        </div>

        <div class="next-tools-bar">
          <strong style="font-size:0.82rem;font-family:var(--font-mono);">NEXT-STEP TOWING VERIFICATION TOOLS FOR THIS RIG:</strong>
          <div class="next-tools-grid">
            <a class="next-tool-link" href="/tools/cat-scale-calculator/#gvwr=${v.gvwrLbs}&amp;gcwr=${v.gcwrLbs}&amp;tow=${v.maxTowLbs}&amp;name=${encodeURIComponent(fullTitle)}"><strong>⚖️ Verify CAT Scale Ticket →</strong>Check actual Steer, Drive &amp; Trailer axle weights + WDH transfer</a>
            <a class="next-tool-link" href="/tools/altitude-mountain-towing/#tow=${v.maxTowLbs}&amp;hp=${v.horsepower}&amp;engine=${encodeURIComponent(v.engine)}&amp;name=${encodeURIComponent(fullTitle)}"><strong>🏔️ Mountain Grade &amp; Elevation →</strong>Calculate high-altitude SAE J2807 power loss (6%–8% grades)</a>
            <a class="next-tool-link" href="/tools/tow-checklist/"><strong>✅ Pre-Trip Hitch Checklist →</strong>Auto-saved 12-point RV departure &amp; brake controller check</a>
            <a class="next-tool-link" href="/tools/garage-compare/"><strong>📌 Compare Saved Shortlist →</strong>View all your bookmarked trucks side-by-side in My Garage</a>
          </div>
        </div>
      </section>

      <section class="panel deferred-section" id="camper-fitment-chart">
        <h2>Camper & Trailer Weight-Class Fitment Matrix for ${v.year} ${v.brand} ${v.model}</h2>
        <p class="subtitle">Assumes 500 lbs of passengers/cargo + 85 lb Weight Distribution Hitch. Click any column header to sort:</p>
        <p id="table-sort-status" role="status" class="visually-hidden"></p>
        <div tabindex="0" role="region" aria-labelledby="fitment-caption" class="table-wrapper">
          <table id="vehicle-fitment-table" class="sortable-spec-table" style="--label-2:'Trailer Wt';--label-3:'Tongue Load';--label-4:'Total Payload';--label-5:'Payload Margin';--label-6:'Status';">
            <caption id="fitment-caption">${fullTitle} Compatibility Across 8 Common RV & Trailer Weight Brackets</caption>
            <thead>
              <tr>
                <th scope="col">Trailer / Camper Class</th>
                <th scope="col" data-type="number">
                  <button type="button" commandfor="vehicle-fitment-table" command="--sort">Loaded Wt <span class="sort-icon" aria-hidden="true"></span></button>
                </th>
                <th scope="col" data-type="number">
                  <button type="button" commandfor="vehicle-fitment-table" command="--sort">Tongue / Pin <span class="sort-icon" aria-hidden="true"></span></button>
                </th>
                <th scope="col" data-type="number">
                  <button type="button" commandfor="vehicle-fitment-table" command="--sort">Payload Used <span class="sort-icon" aria-hidden="true"></span></button>
                </th>
                <th scope="col" data-type="number">
                  <button type="button" commandfor="vehicle-fitment-table" command="--sort">Payload Margin <span class="sort-icon" aria-hidden="true"></span></button>
                </th>
                <th scope="col">Safety Verdict</th>
              </tr>
            </thead>
            <tbody>
              ${trailers
                .map((t) => {
                  const totalPayload = 585 + t.tongueWeightLbs;
                  const payloadMargin = v.maxPayloadLbs - totalPayload;
                  const worstPct = Math.max(
                    Math.round((totalPayload / v.maxPayloadLbs) * 100),
                    Math.round((t.weightLbs / v.maxTowLbs) * 100)
                  );
                  let badge = `<span class="badge badge-safe">SAFE (${worstPct}%)</span>`;
                  if (worstPct > 100) {
                    const reason = payloadMargin < 0 ? 'OVER PAYLOAD' : 'OVER TOW LIMIT';
                    badge = `<span class="badge badge-danger">${reason} (${worstPct}%)</span>`;
                  } else if (worstPct >= 85) {
                    badge = `<span class="badge badge-warn">NEAR LIMIT (${worstPct}%)</span>`;
                  }
                  return `<tr>
                    <th scope="row"><a href="/trailers/${t.slug}/">${t.title}</a></th>
                    <td data-value="${t.weightLbs}">${fmt.format(t.weightLbs)} lbs</td>
                    <td data-value="${t.tongueWeightLbs}">${fmt.format(t.tongueWeightLbs)} lbs (${Math.round(t.tongueRatio * 100)}%)</td>
                    <td data-value="${totalPayload}">${fmt.format(totalPayload)} lbs</td>
                    <td data-value="${payloadMargin}">${payloadMargin >= 0 ? '+' : ''}${fmt.format(payloadMargin)} lbs</td>
                    <td>${badge}</td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel deferred-section" id="rival-comparisons">
        <h2>Head-to-Head Towing Comparisons: ${v.year} ${v.brand} ${v.model} vs. Rivals</h2>
        <p class="subtitle">Compare real-world payload bottlenecks, axle ratios, and torque curves side-by-side:</p>
        <div class="link-cluster-grid">
          ${myComparisons
            .map((p) => {
              const rival = p.a.slug === v.slug ? p.b : p.a;
              return `<a href="/compare/${p.slug}/" class="cluster-card">
                <span class="cluster-card-title">${v.year} ${v.brand} ${v.model} vs. ${rival.year} ${rival.brand} ${rival.model}</span>
                <span class="cluster-card-meta">${fmt.format(v.maxTowLbs)} vs ${fmt.format(rival.maxTowLbs)} lbs Tow • ${fmt.format(v.maxPayloadLbs)} vs ${fmt.format(rival.maxPayloadLbs)} lbs Payload</span>
              </a>`;
            })
            .join('')}
        </div>

        ${
          brandSiblings.length
            ? `<h3>More ${v.year} ${v.brand} Towing & Payload Specs</h3>
               <div class="link-cluster-grid">
                 ${brandSiblings
                   .map(
                     (s) => `<a href="/towing/${s.slug}/" class="cluster-card">
                       <span class="cluster-card-title">${s.year} ${s.brand} ${s.model} (${s.trim})</span>
                       <span class="cluster-card-meta">Tow: ${fmt.format(s.maxTowLbs)} lbs • Payload: ${fmt.format(s.maxPayloadLbs)} lbs</span>
                     </a>`
                   )
                   .join('')}
               </div>`
            : ''
        }

        <h3>Alternative ${v.year} ${v.category}s to Compare</h3>
        <div class="link-cluster-grid">
          ${categoryPeers
            .map(
              (c) => `<a href="/towing/${c.slug}/" class="cluster-card">
                <span class="cluster-card-title">${c.year} ${c.brand} ${c.model} — ${c.trim}</span>
                <span class="cluster-card-meta">Tow: ${fmt.format(c.maxTowLbs)} lbs • Payload: ${fmt.format(c.maxPayloadLbs)} lbs</span>
              </a>`
            )
            .join('')}
        </div>
      </section>

      <section class="panel deferred-section" id="payload-math">
        <h2>Engineering Breakdown: How ${fullTitle} Towing & Payload Math Works</h2>
        <p>When evaluating the <strong>${fullTitle}</strong> with the <strong>${v.engine}</strong> (${v.horsepower} HP / ${v.torqueLbFt} lb-ft torque, ${v.axleRatio} axle ratio), buyers frequently look only at the advertised <strong>${fmt.format(v.maxTowLbs)} lb maximum towing capacity</strong>. However, under SAE J2807 testing standards, factory tow ratings assume a base-trim vehicle with only a 150-lb driver and zero additional cargo or options.</p>
        <h3>1. The Payload Capacity Formula (GVWR minus Curb Weight)</h3>
        <p>Your legal vertical load ceiling is governed by the <strong>Gross Vehicle Weight Rating (GVWR) of ${fmt.format(v.gvwrLbs)} lbs</strong> minus the <strong>Curb Weight of ${fmt.format(v.curbWeightLbs)} lbs</strong>, yielding a maximum payload of <strong>${fmt.format(v.maxPayloadLbs)} lbs</strong>. Every pound of trailer tongue weight (typically 12% to 15% of total trailer weight for bumper-pull campers, or 18% to 20% pin weight for fifth-wheels) presses directly down on the rear axle and subtracts from your available payload:</p>
        <pre style="background:var(--surface-alt);border:1px solid var(--border-strong);padding:0.75rem;overflow-x:auto;font-family:var(--font-mono);font-size:0.82rem;">Available Payload for Tongue Weight = ${fmt.format(v.maxPayloadLbs)} lbs (Max Payload) - [Passengers + Truck Bed Cargo + Hitch Weight]
Payload-Limited Max Trailer Weight  = Available Payload for Tongue Weight ÷ 0.13 (Standard 13% Travel Trailer Tongue Ratio)</pre>
        <h3>2. Why Payload Runs Out Before Max Tow Rating</h3>
        <p>If you load 550 lbs of family members, firewood, coolers, and a weight-distribution hitch into the ${v.year} ${v.brand} ${v.model}, you have <strong>${fmt.format(Math.max(0, v.maxPayloadLbs - 550))} lbs</strong> of remaining payload capacity. Dividing that remaining payload by a 13% tongue weight ratio limits your maximum loaded travel trailer weight to <strong>${fmt.format(realMaxTrailer)} lbs</strong>—which is <strong>${fmt.format(Math.max(0, v.maxTowLbs - realMaxTrailer))} lbs lower</strong> than the brochure tow number.</p>
      </section>

      <section class="panel deferred-section" aria-label="Frequently Asked Questions">
        <h2>Frequently Asked Questions — ${fullTitle} Towing &amp; Payload</h2>
        <div class="faq-list">
          ${faqSchema.mainEntity
            .map(
              (q) =>
                `<details open style="margin-block-end:0.65rem;padding:0.65rem 0.8rem;border:1px solid var(--border-strong);background:var(--surface-alt);"><summary style="font-weight:700;cursor:pointer;">${q.name}</summary><p style="margin:0.45rem 0 0;font-size:0.88rem;">${q.acceptedAnswer.text}</p></details>`
            )
            .join('')}
        </div>
      </section>
    `;

    const isShielded = LEAN_INDEX_SHIELD && v.year < 2020;
    const html = renderLayout({
      title: `${fullTitle} Towing Capacity & Real Payload Limit [Chart]`,
      description: `${fullTitle}: Brochure max tow is ${fmt.format(v.maxTowLbs)} lbs, but ${fmt.format(v.maxPayloadLbs)} lb payload caps safe camper weight at ${fmt.format(realMaxTrailer)} lbs. Test tongue weight & door-jamb limits →`,
      canonicalPath: `towing/${v.slug}`,
      breadcrumbs: [
        { label: 'Home', url: '/' },
        { label: `${v.year} Models`, url: `/years/${v.year}/` },
        { label: v.brand, url: `/brands/${slugify(v.brand)}/` },
        { label: `${v.year} ${v.model} (${v.trim})`, url: `/towing/${v.slug}/` }
      ],
      schemaJson: faqSchema,
      mainContent,
      sidebarLinks: myComparisons.map((p) => {
        const rival = p.a.slug === v.slug ? p.b : p.a;
        return {
          url: `/compare/${p.slug}/`,
          label: `${v.year} ${v.model} (${v.trim}) vs ${rival.year !== v.year ? rival.year + ' ' : ''}${rival.brand} ${rival.model} (${rival.trim})`
        };
      }),
      totalPagesCount,
      noindex: isShielded
    });

    writePage(`towing/${v.slug}`, html, sitemapUrls, { noindex: isShielded });
  }
}

function buildComparisonPages(comparisonPairs, sitemapUrls, totalPagesCount) {
  for (const pair of comparisonPairs) {
    const { a, b, slug } = pair;
    const titleA = `${a.year} ${a.brand} ${a.model}`;
    const titleB = `${b.year} ${b.brand} ${b.model}`;
    const fullA = `${titleA} (${a.trim})`;
    const fullB = `${titleB} (${b.trim})`;
    const sameModelYear = a.year === b.year && a.brand === b.brand && a.model === b.model;
    const shortB = sameModelYear ? `${b.model} (${b.trim})` : fullB;
    const realMaxA = calcRealWorldMaxTrailer(a, 550, 0.13);
    const realMaxB = calcRealWorldMaxTrailer(b, 550, 0.13);
    const towDiff = Math.abs(a.maxTowLbs - b.maxTowLbs);
    const payloadDiff = Math.abs(a.maxPayloadLbs - b.maxPayloadLbs);
    const towWinner = a.maxTowLbs >= b.maxTowLbs ? fullA : fullB;
    const payloadWinner = a.maxPayloadLbs >= b.maxPayloadLbs ? fullA : fullB;

    const mainContent = `
      <article id="hero-panel" class="panel isolated-widget">
        <span class="brand-badge">HEAD-TO-HEAD SAE J2807 TOWING &amp; PAYLOAD SHOWDOWN</span>
        <h1>${fullA} vs. ${fullB}: Towing Capacity &amp; Payload Comparison</h1>
        <p class="subtitle">Side-by-side engineering comparison between the <strong>${fullA}</strong> and the <strong>${fullB}</strong>. Compare real-world camper tongue weight limits, GVWR, GCWR, and torque.</p>

        <div class="snippet-box">
          <h2>Which Tows More: ${fullA} or ${shortB}?</h2>
          <p class="snippet-answer">Comparing the <strong>${fullA}</strong> vs. <strong>${fullB}</strong>, the <strong>${towWinner}</strong> leads max towing by +${fmt.format(towDiff)} lbs (${fmt.format(a.maxTowLbs)} vs. ${fmt.format(b.maxTowLbs)} lbs), while the <strong>${payloadWinner}</strong> leads payload by +${fmt.format(payloadDiff)} lbs, supporting ${fmt.format(realMaxA)} lbs vs. ${fmt.format(realMaxB)} lbs of real camper weight.</p>
        </div>

        <div class="spec-kpi-grid">
          <div class="kpi-box highlight">
            <span class="kpi-label">Max Tow Winner</span>
            <span class="kpi-value">${towWinner}</span>
            <span class="kpi-sub">+${fmt.format(towDiff)} lbs advantage</span>
          </div>
          <div class="kpi-box highlight">
            <span class="kpi-label">Payload Winner</span>
            <span class="kpi-value">${payloadWinner}</span>
            <span class="kpi-sub">+${fmt.format(payloadDiff)} lbs payload headroom</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-label">${a.model} (${a.trim}) Max Camper</span>
            <span class="kpi-value">${fmt.format(realMaxA)} lbs</span>
            <span class="kpi-sub">Payload-capped @ 13% tongue</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-label">${b.model} (${b.trim}) Max Camper</span>
            <span class="kpi-value">${fmt.format(realMaxB)} lbs</span>
            <span class="kpi-sub">Payload-capped @ 13% tongue</span>
          </div>
        </div>
      </article>

      <section class="panel isolated-widget" id="rig-calculator"
        data-mode="compare"
        data-max-tow="${a.maxTowLbs}"
        data-max-payload="${a.maxPayloadLbs}"
        data-gvwr="${a.gvwrLbs}"
        data-gcwr="${a.gcwrLbs}"
        data-curb-weight="${a.curbWeightLbs}"
        data-vehicle-name="${fullA}"
        data-max-tow-b="${b.maxTowLbs}"
        data-max-payload-b="${b.maxPayloadLbs}"
        data-gcwr-b="${b.gcwrLbs}"
        data-curb-weight-b="${b.curbWeightLbs}"
        data-vehicle-name-b="${fullB}">
        <h2>Dual-Rig Stress Test: Hook the Same Trailer to Both Trucks</h2>
        <p class="subtitle">Adjust the trailer and cargo sliders below to see how both vehicles handle the exact same load simultaneously:</p>

        <div class="calc-grid">
          <div class="control-group">
            <div class="control-header">
              <label for="input-trailer-lbs">Loaded Trailer Weight (GTW)</label>
              <span id="readout-trailer" class="control-readout">7,000 lbs</span>
            </div>
            <input type="range" id="input-trailer-lbs" min="1500" max="${Math.max(a.maxTowLbs, b.maxTowLbs) + 2000}" step="100" value="7000">
          </div>
          <div class="control-group">
            <div class="control-header">
              <label for="input-tongue-pct">Tongue / Pin Ratio (%)</label>
              <span id="readout-tongue" class="control-readout">13%</span>
            </div>
            <input type="range" id="input-tongue-pct" min="10" max="20" step="1" value="13">
          </div>
          <div class="control-group">
            <div class="control-header">
              <label for="input-passengers-lbs">Cab Passengers & Pets</label>
              <span id="readout-passengers" class="control-readout">350 lbs</span>
            </div>
            <input type="range" id="input-passengers-lbs" min="150" max="1000" step="25" value="350">
          </div>
          <div class="control-group">
            <div class="control-header">
              <label for="input-cargo-lbs">Truck Bed Cargo</label>
              <span id="readout-cargo" class="control-readout">150 lbs</span>
            </div>
            <input type="range" id="input-cargo-lbs" min="0" max="1500" step="25" value="150">
          </div>
          <input type="hidden" id="input-hitch-lbs" value="85">
        </div>

        ${renderAdUnit('midtool', 'compare-mid-action', 0)}

        <div class="verdict-banner" id="verdict-banner" data-status="safe" role="status" aria-live="polite">
          <div class="verdict-title">
            <span id="compare-live-winner">Comparing Live Load Margins...</span>
            <span class="badge badge-safe" id="verdict-badge">LIVE COMPARISON</span>
          </div>
          <p id="verdict-title-text" style="font-weight:700;margin:0.25rem 0;"></p>
          <p id="verdict-desc" style="margin:0;font-size:0.86rem;"></p>
        </div>

        <div class="calc-grid">
          <div class="gauge-list" style="margin:0;">
            <h3 style="margin:0;"><a href="/towing/${a.slug}/">${titleA} (${a.trim})</a></h3>
            <div class="gauge-row">
              <div class="gauge-top"><span>Payload Used</span><span id="gauge-txt-payload">--</span></div>
              <div class="gauge-track"><div class="gauge-fill" id="gauge-bar-payload"></div></div>
            </div>
            <div class="gauge-row">
              <div class="gauge-top"><span>Tow Rating Used</span><span id="gauge-txt-tow">--</span></div>
              <div class="gauge-track"><div class="gauge-fill" id="gauge-bar-tow"></div></div>
            </div>
            <div class="gauge-row">
              <div class="gauge-top"><span>GCWR Used</span><span id="gauge-txt-gcwr">--</span></div>
              <div class="gauge-track"><div class="gauge-fill" id="gauge-bar-gcwr"></div></div>
            </div>
          </div>

          <div class="gauge-list" style="margin:0;">
            <h3 style="margin:0;"><a href="/towing/${b.slug}/">${titleB} (${b.trim})</a></h3>
            <div class="gauge-row">
              <div class="gauge-top"><span>Payload Used</span><span id="gauge-txt-payload-b">--</span></div>
              <div class="gauge-track"><div class="gauge-fill" id="gauge-bar-payload-b"></div></div>
            </div>
            <div class="gauge-row">
              <div class="gauge-top"><span>Tow Rating Used</span><span id="gauge-txt-tow-b">--</span></div>
              <div class="gauge-track"><div class="gauge-fill" id="gauge-bar-tow-b"></div></div>
            </div>
            <div class="gauge-row">
              <div class="gauge-top"><span>GCWR Used</span><span id="gauge-txt-gcwr-b">--</span></div>
              <div class="gauge-track"><div class="gauge-fill" id="gauge-bar-gcwr-b"></div></div>
            </div>
          </div>
        </div>
      </section>

      <section class="panel deferred-section">
        <h2>Full Specification Breakdown: ${fullA} vs. ${fullB}</h2>
        <div tabindex="0" role="region" aria-labelledby="cmp-table-caption" class="table-wrapper">
          <table style="--label-2:'${a.brand} ${a.model}';--label-3:'${b.brand} ${b.model}';--label-4:'Advantage';">
            <caption id="cmp-table-caption">Factory Towing, Payload &amp; Powertrain Specifications</caption>
            <thead>
              <tr>
                <th scope="col">Specification Metric</th>
                <th scope="col"><a href="/towing/${a.slug}/">${fullA}</a></th>
                <th scope="col"><a href="/towing/${b.slug}/">${fullB}</a></th>
                <th scope="col">Category Winner</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Max Towing Capacity</th>
                <td><strong>${fmt.format(a.maxTowLbs)} lbs</strong></td>
                <td><strong>${fmt.format(b.maxTowLbs)} lbs</strong></td>
                <td><span class="badge badge-safe">${towWinner} (+${fmt.format(towDiff)} lbs)</span></td>
              </tr>
              <tr>
                <th scope="row">Max Payload Capacity</th>
                <td><strong>${fmt.format(a.maxPayloadLbs)} lbs</strong></td>
                <td><strong>${fmt.format(b.maxPayloadLbs)} lbs</strong></td>
                <td><span class="badge badge-safe">${payloadWinner} (+${fmt.format(payloadDiff)} lbs)</span></td>
              </tr>
              <tr>
                <th scope="row">Payload-Capped Real Camper Limit</th>
                <td>${fmt.format(realMaxA)} lbs</td>
                <td>${fmt.format(realMaxB)} lbs</td>
                <td>${realMaxA >= realMaxB ? fullA : fullB}</td>
              </tr>
              <tr>
                <th scope="row">Gross Vehicle Weight Rating (GVWR)</th>
                <td>${fmt.format(a.gvwrLbs)} lbs</td>
                <td>${fmt.format(b.gvwrLbs)} lbs</td>
                <td>${a.gvwrLbs >= b.gvwrLbs ? fullA : fullB}</td>
              </tr>
              <tr>
                <th scope="row">Gross Combined Weight Rating (GCWR)</th>
                <td>${fmt.format(a.gcwrLbs)} lbs</td>
                <td>${fmt.format(b.gcwrLbs)} lbs</td>
                <td>${a.gcwrLbs >= b.gcwrLbs ? fullA : fullB}</td>
              </tr>
              <tr>
                <th scope="row">Base Curb Weight</th>
                <td>${fmt.format(a.curbWeightLbs)} lbs</td>
                <td>${fmt.format(b.curbWeightLbs)} lbs</td>
                <td>${a.curbWeightLbs <= b.curbWeightLbs ? fullA + ' (Lighter)' : fullB + ' (Lighter)'}</td>
              </tr>
              <tr>
                <th scope="row">Engine &amp; Powertrain</th>
                <td>${a.engine}</td>
                <td>${b.engine}</td>
                <td>--</td>
              </tr>
              <tr>
                <th scope="row">Peak Torque (lb-ft)</th>
                <td>${fmt.format(a.torqueLbFt)} lb-ft</td>
                <td>${fmt.format(b.torqueLbFt)} lb-ft</td>
                <td>${a.torqueLbFt >= b.torqueLbFt ? fullA : fullB} (+${Math.abs(a.torqueLbFt - b.torqueLbFt)} lb-ft)</td>
              </tr>
              <tr>
                <th scope="row">Peak Horsepower</th>
                <td>${a.horsepower} HP</td>
                <td>${b.horsepower} HP</td>
                <td>${a.horsepower >= b.horsepower ? fullA : fullB}</td>
              </tr>
              <tr>
                <th scope="row">Rear Axle Ratio</th>
                <td>${a.axleRatio}</td>
                <td>${b.axleRatio}</td>
                <td>--</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel deferred-section">
        <h2>Engineering Verdict: ${titleA} (${a.trim}) vs. ${titleB} (${b.trim}) for RV &amp; Camper Towing</h2>
        <p>When choosing between the <strong>${titleA}</strong> (${a.engine}, ${a.horsepower} HP / ${fmt.format(a.torqueLbFt)} lb-ft, ${a.axleRatio} axle) and the <strong>${titleB}</strong> (${b.engine}, ${b.horsepower} HP / ${fmt.format(b.torqueLbFt)} lb-ft, ${b.axleRatio} axle), buyers must compare both <strong>SAE J2807 pulling capacity</strong> and <strong>GVWR payload headroom</strong>:</p>
        <ul>
          <li><strong>Max Tow Rating Advantage (${towWinner}):</strong> The ${towWinner} leads advertised pulling capacity by <strong>+${fmt.format(towDiff)} lbs</strong> (${fmt.format(a.maxTowLbs)} lbs vs. ${fmt.format(b.maxTowLbs)} lbs).</li>
          <li><strong>Door-Jamb Payload &amp; Tongue Weight Advantage (${payloadWinner}):</strong> The ${payloadWinner} provides <strong>+${fmt.format(payloadDiff)} lbs more payload capacity</strong> (${fmt.format(a.maxPayloadLbs)} lbs vs. ${fmt.format(b.maxPayloadLbs)} lbs). With 550 lbs of passengers, cargo, and a weight-distribution hitch, the ${titleA} safely supports a <strong>${fmt.format(realMaxA)} lb travel trailer</strong> (at 13% tongue weight), whereas the ${titleB} supports up to a <strong>${fmt.format(realMaxB)} lb travel trailer</strong>.</li>
          <li><strong>Curb Weight &amp; GCWR Balance:</strong> The ${titleA} weighs ${fmt.format(a.curbWeightLbs)} lbs empty (${fmt.format(a.gcwrLbs)} lbs GCWR) compared to ${fmt.format(b.curbWeightLbs)} lbs (${fmt.format(b.gcwrLbs)} lbs GCWR) for the ${titleB}.</li>
        </ul>
      </section>
    `;

    const cmpFaqSchema = {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: `Which tows more: ${titleA} (${a.trim}) or ${titleB} (${b.trim})?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `The ${towWinner} has a higher maximum SAE J2807 towing capacity by ${fmt.format(towDiff)} lbs (${titleA}: ${fmt.format(a.maxTowLbs)} lbs vs ${titleB}: ${fmt.format(b.maxTowLbs)} lbs).`
          }
        },
        {
          '@type': 'Question',
          name: `Which has higher payload capacity for travel trailer tongue weight: ${titleA} or ${titleB}?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `The ${payloadWinner} offers ${fmt.format(payloadDiff)} lbs more payload capacity (${titleA}: ${fmt.format(a.maxPayloadLbs)} lbs vs ${titleB}: ${fmt.format(b.maxPayloadLbs)} lbs). With 550 lbs of passengers and hitch hardware at a 13% tongue ratio, the real-world camper limit is ${fmt.format(realMaxA)} lbs for the ${titleA} vs ${fmt.format(realMaxB)} lbs for the ${titleB}.`
          }
        }
      ]
    };

    const mainContentWithFaq = `${mainContent}
      <section class="panel deferred-section" aria-label="Frequently Asked Questions">
        <h2>Frequently Asked Questions — ${fullA} vs. ${shortB}</h2>
        <div class="faq-list">
          ${cmpFaqSchema.mainEntity
            .map(
              (q) =>
                `<details open style="margin-block-end:0.65rem;padding:0.65rem 0.8rem;border:1px solid var(--border-strong);background:var(--surface-alt);"><summary style="font-weight:700;cursor:pointer;">${q.name}</summary><p style="margin:0.45rem 0 0;font-size:0.88rem;">${q.acceptedAnswer.text}</p></details>`
            )
            .join('')}
        </div>
      </section>`;

    const isCmpShielded = LEAN_INDEX_SHIELD && (a.year < 2025 || b.year < 2025);
    const html = renderLayout({
      title: `${fullA} vs ${sameModelYear ? b.trim : fullB}: Towing & Payload [Chart]`,
      description: `${fullA} vs ${fullB}: ${towWinner} wins max tow (+${fmt.format(towDiff)} lbs), while ${payloadWinner} wins payload (+${fmt.format(payloadDiff)} lbs). See real camper limits →`,
      canonicalPath: `compare/${slug}`,
      breadcrumbs: [
        { label: 'Home', url: '/' },
        { label: `${a.year} Comparisons`, url: `/years/${a.year}/` },
        { label: `${fullA} vs ${shortB}`, url: `/compare/${slug}/` }
      ],
      schemaJson: cmpFaqSchema,
      mainContent: mainContentWithFaq,
      totalPagesCount,
      noindex: isCmpShielded
    });

    writePage(`compare/${slug}`, html, sitemapUrls, { noindex: isCmpShielded });
  }
}

function buildTrailerClassPages(sitemapUrls, totalPagesCount) {
  for (const t of trailers) {
    const assumedCabAndHitch = 585;
    const totalRequiredPayload = assumedCabAndHitch + t.tongueWeightLbs;

    const rankedVehicles = vehicles
      .filter((v) => v.year >= 2020)
      .map((v) => {
        const payloadMargin = v.maxPayloadLbs - totalRequiredPayload;
        const towMargin = v.maxTowLbs - t.weightLbs;
        const worstPct = Math.max(
          Math.round((totalRequiredPayload / v.maxPayloadLbs) * 100),
          Math.round((t.weightLbs / v.maxTowLbs) * 100)
        );
        return {
          ...v,
          payloadMargin,
          towMargin,
          worstPct,
          canTowSafely: payloadMargin >= 0 && towMargin >= 0
        };
      })
      .sort((a, b) => a.worstPct - b.worstPct);

    const safeCount = rankedVehicles.filter((v) => v.canTowSafely).length;

    const mainContent = `
      <article id="hero-panel" class="panel isolated-widget">
        <span class="brand-badge">TRAILER WEIGHT-CLASS FITMENT DIRECTORY</span>
        <h1>Best Trucks & SUVs to Tow ${t.title} (${fmt.format(t.weightLbs)} lbs GTW)</h1>
        <p class="subtitle">${t.description} Real-world examples include: <strong>${t.examples}</strong>.</p>

        <div class="snippet-box">
          <h2>What Size Truck Do You Need to Tow ${t.title}?</h2>
          <p class="snippet-answer">Towing <strong>${t.title} (${fmt.format(t.weightLbs)} lbs loaded)</strong> places <strong>${fmt.format(t.tongueWeightLbs)} lbs of tongue weight</strong> (${Math.round(t.tongueRatio * 100)}%) onto your hitch, requiring at least <strong>${fmt.format(totalRequiredPayload)} lbs of truck payload capacity</strong> once 585 lbs of passengers and weight-distribution hitch gear are included. Currently, <strong>${safeCount} tested trims</strong> pass safely.</p>
        </div>

        <div class="spec-kpi-grid">
          <div class="kpi-box highlight">
            <span class="kpi-label">Loaded Trailer Weight</span>
            <span class="kpi-value">${fmt.format(t.weightLbs)} lbs</span>
            <span class="kpi-sub">Length: ${t.lengthFt}</span>
          </div>
          <div class="kpi-box highlight">
            <span class="kpi-label">Loaded Tongue / Pin Weight</span>
            <span class="kpi-value">${fmt.format(t.tongueWeightLbs)} lbs</span>
            <span class="kpi-sub">${Math.round(t.tongueRatio * 100)}% Ratio (${t.hitchType})</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-label">Min Truck Payload Needed</span>
            <span class="kpi-value">${fmt.format(totalRequiredPayload)} lbs</span>
            <span class="kpi-sub">w/ 500 lb Family + 85 lb Hitch</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-label">Compatible Vehicles</span>
            <span class="kpi-value">${safeCount} / ${rankedVehicles.length}</span>
            <span class="kpi-sub">Pass Both Tow & Payload</span>
          </div>
        </div>
      </article>

      ${renderAdUnit('midtool', 'trailer-hub-mid-ad', 1)}

      <section class="panel">
        <h2>Trucks & SUVs Ranked for Towing a ${fmt.format(t.weightLbs)} lb Trailer</h2>
        <p class="subtitle">Click any column header to sort vehicles by remaining payload headroom, max tow capacity, or utilization percentage:</p>
        <p id="table-sort-status" role="status" class="visually-hidden"></p>
        <div tabindex="0" role="region" aria-labelledby="trailer-rank-caption" class="table-wrapper">
          <table id="trailer-rank-table" class="sortable-spec-table" style="--label-2:'Max Tow';--label-3:'Max Payload';--label-4:'Payload Left';--label-5:'Peak Load %';--label-6:'Verdict';">
            <caption id="trailer-rank-caption">Vehicles Ranked by Real-World Safety Margin for ${fmt.format(t.weightLbs)} lb Trailer (${fmt.format(t.tongueWeightLbs)} lb Tongue Load)</caption>
            <thead>
              <tr>
                <th scope="col">Vehicle & Powertrain</th>
                <th scope="col" data-type="number">
                  <button type="button" commandfor="trailer-rank-table" command="--sort">Max Tow <span class="sort-icon" aria-hidden="true"></span></button>
                </th>
                <th scope="col" data-type="number">
                  <button type="button" commandfor="trailer-rank-table" command="--sort">Max Payload <span class="sort-icon" aria-hidden="true"></span></button>
                </th>
                <th scope="col" data-type="number">
                  <button type="button" commandfor="trailer-rank-table" command="--sort">Payload Margin <span class="sort-icon" aria-hidden="true"></span></button>
                </th>
                <th scope="col" data-type="number" aria-sort="ascending">
                  <button type="button" commandfor="trailer-rank-table" command="--sort">Peak Load % <span class="sort-icon" aria-hidden="true"></span></button>
                </th>
                <th scope="col">Fitment Verdict</th>
              </tr>
            </thead>
            <tbody>
              ${rankedVehicles
                .map((v) => {
                  let badge = `<span class="badge badge-safe">SAFE (${v.worstPct}%)</span>`;
                  if (v.worstPct > 100) {
                    const bottleneck = v.payloadMargin < 0 ? 'OVER PAYLOAD' : 'OVER TOW';
                    badge = `<span class="badge badge-danger">${bottleneck} (${v.worstPct}%)</span>`;
                  } else if (v.worstPct >= 85) {
                    badge = `<span class="badge badge-warn">MARGINAL (${v.worstPct}%)</span>`;
                  }
                  return `<tr>
                    <th scope="row"><a href="/towing/${v.slug}/#trailer=${t.weightLbs}&amp;tongue=${Math.round(t.tongueRatio * 100)}">${v.year} ${v.brand} ${v.model} (${v.trim})</a></th>
                    <td data-value="${v.maxTowLbs}">${fmt.format(v.maxTowLbs)} lbs</td>
                    <td data-value="${v.maxPayloadLbs}">${fmt.format(v.maxPayloadLbs)} lbs</td>
                    <td data-value="${v.payloadMargin}">${v.payloadMargin >= 0 ? '+' : ''}${fmt.format(v.payloadMargin)} lbs</td>
                    <td data-value="${v.worstPct}">${v.worstPct}%</td>
                    <td>${badge}</td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel deferred-section">
        <h2>Hitch Hardware, Tongue Load &amp; Payload Sizing for ${fmt.format(t.weightLbs)} lb Trailers</h2>
        <p>Safely towing <strong>${t.title} (${fmt.format(t.weightLbs)} lbs loaded GTW, ${t.lengthFt})</strong> requires sizing your tow vehicle around <strong>vertical payload capacity</strong> rather than advertised brochure pulling limits:</p>
        <ul>
          <li><strong>Minimum Door-Jamb Payload Target (${fmt.format(totalRequiredPayload)} lbs):</strong> At a realistic ${Math.round(t.tongueRatio * 100)}% loaded tongue/pin ratio (${t.hitchType}), the coupler transfers <strong>${fmt.format(t.tongueWeightLbs)} lbs</strong> directly onto your vehicle's rear suspension. Adding 500 lbs of passengers/gear and 85 lbs of hitch hardware consumes <strong>${fmt.format(totalRequiredPayload)} lbs of truck payload</strong> before any firewood, coolers, or generator cargo is loaded into the bed.</li>
          <li><strong>Hitch &amp; Sway Control Requirement (${t.hitchType}):</strong> ${
            t.weightLbs >= 11000
              ? `At ${fmt.format(t.weightLbs)} lbs, bumper-pull receivers are frequently exceeded or unstable in crosswinds; heavy-duty 3/4-ton (2500) and 1-ton (3500) trucks with factory ${t.hitchType} prep and LT Load Range E tires provide mandatory rear-axle (RAWR) and braking margin.`
              : t.weightLbs >= 5500
              ? `Most half-ton and midsize receivers cap dead-weight hitch loads at 500 lbs. Because this trailer exerts ${fmt.format(t.tongueWeightLbs)} lbs on the ball, a 4-point Weight Distribution Hitch (WDH) with integrated active sway control and an integrated trailer brake controller are essential to restore front steer-axle weight.`
              : `Even under 5,500 lbs, trailers with ${fmt.format(t.tongueWeightLbs)} lbs of tongue weight require a Class III/IV 2-inch receiver, properly adjusted electric trailer brakes, and careful attention to SUV or midsize-truck yellow door-jamb payload stickers.`
          }</li>
          <li><strong>Top-Ranked Safe Rigs:</strong> Out of ${rankedVehicles.length} late-model (2020–2026) configurations evaluated above, <strong>${safeCount} vehicles</strong> pass both SAE J2807 max tow and ${fmt.format(totalRequiredPayload)}-lb payload thresholds simultaneously${
            rankedVehicles[0]
              ? `, led by the <a href="/towing/${rankedVehicles[0].slug}/">${rankedVehicles[0].year} ${rankedVehicles[0].brand} ${rankedVehicles[0].model} (${rankedVehicles[0].trim})</a> (+${fmt.format(rankedVehicles[0].payloadMargin)} lbs payload headroom)`
              : ''
          }.</li>
        </ul>
      </section>
      <section class="panel deferred-section">
        <h2>Frequently Asked Questions: Towing a ${fmt.format(t.weightLbs)} lb Trailer</h2>
        <div style="display:grid;gap:0.75rem;">
          <div>
            <h3 style="margin:0 0 0.25rem;font-size:0.95rem;">How much truck payload is needed to tow ${t.title} (${fmt.format(t.weightLbs)} lbs)?</h3>
            <p style="margin:0;font-size:0.88rem;">Towing a loaded ${fmt.format(t.weightLbs)} lb trailer (${t.title}) places <strong>${fmt.format(t.tongueWeightLbs)} lbs</strong> of vertical load (${Math.round(t.tongueRatio * 100)}% ratio via ${t.hitchType}) onto the tow vehicle. With 500 lbs of passengers and 85 lbs of hitch hardware, your truck or SUV needs at least <strong>${fmt.format(totalRequiredPayload)} lbs</strong> on its yellow door-jamb payload sticker. ${safeCount} out of ${rankedVehicles.length} tested 2020–2026 vehicles meet both tow and payload requirements.</p>
          </div>
          <div>
            <h3 style="margin:0 0 0.25rem;font-size:0.95rem;">Do I need a Weight Distribution Hitch or heavy-duty truck for a ${fmt.format(t.weightLbs)} lb camper?</h3>
            <p style="margin:0;font-size:0.88rem;">${
              t.weightLbs >= 11000
                ? `Yes—at ${fmt.format(t.weightLbs)} lbs with ${fmt.format(t.tongueWeightLbs)} lbs of tongue/pin weight, a 3/4-ton (2500) or 1-ton (3500) heavy-duty pickup equipped with ${t.hitchType} hardware is strongly recommended to stay within GVWR and Rear Axle Weight Ratings (RAWR).`
                : t.weightLbs >= 5500
                ? `Yes—because ${fmt.format(t.tongueWeightLbs)} lbs of tongue weight exceeds the 500-lb dead-weight receiver limit on most half-ton pickups and SUVs, a Weight Distribution Hitch (WDH) with sway control is required to restore front steering axle load.`
                : `Check your receiver hitch rating: while ${fmt.format(t.tongueWeightLbs)} lbs of tongue weight fits within many Class III/IV receivers, adding a light Weight Distribution Hitch improves highway stability on shorter-wheelbase SUVs and midsize pickups.`
            }</p>
          </div>
        </div>
      </section>
    `;

    const trailerSchemas = [
      {
        '@context': 'https://schema.org',
        '@type': 'Dataset',
        name: `Best Trucks & SUVs to Tow ${t.title} (${fmt.format(t.weightLbs)} lbs) — Payload & SAE J2807 Compatibility Matrix`,
        description: `Engineering compatibility ranking of ${rankedVehicles.length} trucks and SUVs tested against a ${fmt.format(t.weightLbs)} lb ${t.title} with ${fmt.format(t.tongueWeightLbs)} lbs of tongue/pin weight.`,
        url: `${SITE_URL}/trailers/${t.slug}/`,
        dateModified: '2026-12-17',
        isAccessibleForFree: true,
        license: 'https://creativecommons.org/licenses/by/4.0/',
        creator: { '@type': 'Organization', name: SITE_NAME, url: `${SITE_URL}/` }
      },
      {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: `How much truck payload is needed to tow ${t.title} (${fmt.format(t.weightLbs)} lbs)?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: `Towing a loaded ${fmt.format(t.weightLbs)} lb trailer (${t.title}) places ${fmt.format(t.tongueWeightLbs)} lbs of vertical load (${Math.round(t.tongueRatio * 100)}% ratio via ${t.hitchType}) onto the tow vehicle. With 500 lbs of passengers and 85 lbs of hitch hardware, your truck or SUV needs at least ${fmt.format(totalRequiredPayload)} lbs on its yellow door-jamb payload sticker. ${safeCount} out of ${rankedVehicles.length} tested 2020–2026 vehicles meet both tow and payload requirements.`
            }
          },
          {
            '@type': 'Question',
            name: `Do I need a Weight Distribution Hitch or heavy-duty truck for a ${fmt.format(t.weightLbs)} lb camper?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: t.weightLbs >= 11000
                ? `Yes—at ${fmt.format(t.weightLbs)} lbs with ${fmt.format(t.tongueWeightLbs)} lbs of tongue/pin weight, a 3/4-ton (2500) or 1-ton (3500) heavy-duty pickup equipped with ${t.hitchType} hardware is strongly recommended to stay within GVWR and Rear Axle Weight Ratings (RAWR).`
                : t.weightLbs >= 5500
                ? `Yes—because ${fmt.format(t.tongueWeightLbs)} lbs of tongue weight exceeds the 500-lb dead-weight receiver limit on most half-ton pickups and SUVs, a Weight Distribution Hitch (WDH) with sway control is required to restore front steering axle load.`
                : `Check your receiver hitch rating: while ${fmt.format(t.tongueWeightLbs)} lbs of tongue weight fits within many Class III/IV receivers, adding a light Weight Distribution Hitch improves highway stability on shorter-wheelbase SUVs and midsize pickups.`
            }
          }
        ]
      }
    ];

    const html = renderLayout({
      title: `Best Trucks & SUVs to Tow ${t.title} [Payload Ranked]`,
      description: `Towing a ${fmt.format(t.weightLbs)} lb camper adds ${fmt.format(t.tongueWeightLbs)} lbs of tongue weight (${fmt.format(totalRequiredPayload)} lbs total truck payload needed). See the ${safeCount} vehicles that pass safely →`,
      canonicalPath: `trailers/${t.slug}`,
      breadcrumbs: [
        { label: 'Home', url: '/' },
        { label: t.title, url: `/trailers/${t.slug}/` }
      ],
      schemaJson: trailerSchemas,
      mainContent,
      totalPagesCount
    });

    writePage(`trailers/${t.slug}`, html, sitemapUrls);
  }
}

const BRAND_ENGINEERING_GUIDES = {
  Chevrolet: {
    heading: 'Chevrolet OEM Trailering Packages, RPO Codes & Powertrain Notes',
    intro:
      'Chevrolet towing ratings vary sharply depending on factory RPO option codes printed on the driver-side B-pillar QR sticker and glovebox Service Parts Identification label. Two visually identical Silverado 1500 Crew Cabs can differ by over 3,500 lbs in legal towing capacity.',
    bullets: [
      '<strong>Max Trailering Package (RPO NHT):</strong> Required on Silverado 1500 to unlock the 13,300-lb ceiling (3.0L LZ0 Duramax / 6.2L L87 V8) or 11,300-lb ceiling (5.3L L84 V8). NHT upgrades the rear axle to a 9.76-inch ring gear, stiffer rear leaf springs, enhanced cooling radiator, 220-amp alternator, and 3.42/3.73 gearing.',
      '<strong>Z71 Off-Road &amp; Trail Boss Payload Penalty:</strong> Factory 2-inch lifts, Rancho monotube shocks, skid plates, and Goodyear Wrangler Territory MT tires on Trail Boss and ZR2 trims reduce yellow door-jamb payload by 200–450 lbs and lower max towing ratings compared to equivalent LT/RST street trims.',
      '<strong>Silverado 2500HD 6.6L Gas (L8T) vs. 6.6L Duramax Diesel (L5P):</strong> The iron-block 6.6L gas V8 typically delivers 300–550 lbs MORE front-axle and door-jamb payload than the heavier Duramax turbo-diesel + Allison 10-speed powertrain, making gas HD trims attractive for heavy slide-in truck campers, while the L5P Duramax dominates 15,000–22,070 lb fifth-wheel pulling.',
      '<strong>Tahoe &amp; Suburban Independent Rear Suspension (2021–2026):</strong> Switching to IRS improved ride quality and third-row space, but loaded full-size Chevy SUVs frequently carry 1,450–1,750 lbs on their door-jamb sticker—leaving ~750–950 lbs for camper tongue weight once a family of five is seated.'
    ]
  },
  Ford: {
    heading: 'Ford OEM Towing Packages (53A / 53C), HDPP & Powertrain Engineering Notes',
    intro:
      'Ford F-Series and Expedition towing capacities depend heavily on factory tow packages, rear axle gearing, and cab/bed configuration. Checking the axle code on the driver-door Federal Certification Label is mandatory before hooking up a heavy camper.',
    bullets: [
      '<strong>Max Trailer Tow Package (53C) vs. Standard Tow (53A):</strong> On F-150 models, 53C adds an upgraded rear bumper, 36-gallon tank, 3.55/3.73 electronic locking rear axle, and heavier-duty rear springs required to hit 13,500–14,000 lbs.',
      '<strong>PowerBoost Hybrid Payload Trade-Off:</strong> The 3.5L PowerBoost Full Hybrid F-150 adds ~550 lbs of battery and electric motor hardware, often bringing Platinum/Limited Crew Cab door-jamb payload down to 1,350–1,550 lbs despite a 11,200–12,700 lb brochure tow rating.',
      '<strong>Super Duty F-250 10,000-lb GVWR Package:</strong> Many F-250 6.7L Power Stroke Diesels are derated to a 10,000-lb GVWR for registration classes, capping legal payload around ~2,100–2,400 lbs; upgrading to the High-Capacity Axle Upgrade or an F-350 unlocks 3,500+ lbs for fifth-wheel pin weight.'
    ]
  },
  GMC: {
    heading: 'GMC ProGrade Trailering, Max Trailering (NHT) & Denali Payload Notes',
    intro:
      'GMC shares GM frame and powertrain architecture with Chevrolet, but luxury Denali, Denali Ultimate, and off-road AT4/AT4X trims carry higher base curb weights that directly compress yellow door-jamb payload margins.',
    bullets: [
      '<strong>Denali &amp; Denali Ultimate Curb Weight:</strong> Power-retractable assist steps, 22-inch wheels, adaptive Magnetic Ride Control, and Super Cruise hardware typically trim 250–450 lbs off Sierra 1500 and Yukon payload compared to SLE/Elevation trims.',
      '<strong>Sierra 1500 AT4 / AT4X Off-Road Limits:</strong> Factory 2-inch suspension lifts and Multimatic DSSV dampers cap Sierra AT4X towing at 8,700–8,900 lbs—well below the 13,200-lb Max Trailering (NHT) ceiling on standard 4WD trims.',
      '<strong>Sierra 2500HD 6.6L Duramax &amp; MultiPro Tailgate:</strong> Always verify hitch clearance when opening the inner MultiPro tailgate with a ball mount installed, and check the RPO NHT / gooseneck prep code (Z6A) for fifth-wheel duty.'
    ]
  },
  Ram: {
    heading: 'Ram Coil-Spring Rear Suspension, Air Suspension & Powertrain Notes',
    intro:
      'Ram 1500 pickups stand out for their multi-link rear coil springs and optional 4-corner air suspension—delivering unmatched unladen ride comfort, but often carrying lower GVWR and rear-axle payload margins than leaf-sprung rivals.',
    bullets: [
      '<strong>3.92 vs. 3.21 Rear Axle Ratio:</strong> On Ram 1500 5.7L HEMI and 3.0L Hurricane models, choosing the 3.21 axle cuts maximum towing capacity by 2,500–3,000 lbs compared to the 3.92 axle.',
      '<strong>Coil-Spring Squat &amp; WDH Tuning:</strong> Because Ram 1500 rear coils are softer than leaf springs, properly dialing in a Weight Distribution Hitch (or Timbren/Air Lift helpers) is critical above 600 lbs of tongue weight.',
      '<strong>Ram 2500 6.7L Cummins Payload Caveat:</strong> Due to the heavy iron Cummins inline-6 engine and coil-spring rear axle (10,000-lb GVWR class), loaded Ram 2500 Laramie/Limited diesel trims often show only 1,950–2,300 lbs of door-jamb payload—check pin weight carefully before buying a heavy fifth-wheel.'
    ]
  },
  Toyota: {
    heading: 'Toyota Tow-Tech Packages, i-FORCE MAX Hybrid & Payload Notes',
    intro:
      'Toyota was the first automaker to adopt SAE J2807 across its entire truck and SUV lineup, meaning brochure tow numbers are conservatively tested—but loaded TRD Pro, Capstone, and Hybrid trims frequently hit payload limits early.',
    bullets: [
      '<strong>Tundra i-FORCE MAX Hybrid Battery Weight:</strong> The NiMH hybrid battery under the rear seat adds ~400 lbs of curb weight, reducing CrewMax 4WD Limited/Platinum/TRD Pro door-jamb payloads to ~1,350–1,550 lbs.',
      '<strong>Tacoma &amp; 4Runner Midsize Tongue Limits:</strong> While properly equipped Tacomas pull 6,000–6,500 lbs, their 1,100–1,400 lb real-world payload caps most family camping trailers around 4,200–5,200 lbs loaded.',
      '<strong>Sequoia (2023–2026) Standard Hybrid Architecture:</strong> Every third-generation Sequoia uses the i-FORCE MAX powertrain; verify rear cargo weight carefully alongside its 9,000+ lb brochure tow rating.'
    ]
  },
  Jeep: {
    heading: 'Jeep Gladiator Max Tow, Wrangler Wheelbase & Grand Cherokee Towing Notes',
    intro:
      'Jeep vehicles balance extreme off-road geometry against highway towing stability. Short wheelbases and soft articulation suspension make tongue-weight percentage and sway control critical.',
    bullets: [
      '<strong>Gladiator Max Tow Package (4.10 Axles):</strong> Required on Sport/Sport S trims to unlock the 7,650–7,700 lb rating via wider Dana 44 axles, heavy-duty cooling, and 4.10 gears—whereas Rubicon and Mojave trims sit lower due to off-road tires and softer springs.',
      '<strong>Wrangler Unlimited 4-Door vs. 2-Door:</strong> The 2-door Wrangler is capped at 2,000 lbs due to its short wheelbase; 4-door Unlimited models rate 3,500 lbs (up to 5,000 lbs on 2024+ Rubicon full-float Dana 44 rear axle).',
      '<strong>Grand Cherokee V6 vs. HEMI V8 &amp; 4xe:</strong> Factory Class IV Tow Prep (heavy-duty cooling + rear load-leveling shocks) is required to move from 3,500 lbs up to 6,200–7,200 lbs.'
    ]
  },
  Nissan: {
    heading: 'Nissan Titan XD Heavy-Half Architecture, Frontier & Armada Towing Notes',
    intro:
      'Nissan trucks and body-on-frame SUVs pair naturally aspirated V6/V8 powertrains with strong standard tow ratings, though high-elevation mountain grades require factoring ~3% atmospheric power loss per 1,000 ft.',
    bullets: [
      '<strong>Titan XD Commercial-Grade Frame:</strong> Bridging half-ton and 3/4-ton segments, the Titan XD offers an 8,800-lb GVWR and integrated gooseneck hitch prep for heavier tongue/pin loads.',
      '<strong>Frontier 3.8L V6 (2022–2026):</strong> Naturally aspirated 310 HP V6 delivers reliable towing up to 6,720–7,150 lbs on 2WD King Cab configs, while loaded PRO-4X Crew Cab 4WD trims trade ~500 lbs of tow/payload for off-road hardware.',
      '<strong>Armada Body-on-Frame Stability:</strong> Built on the global Patrol ladder frame with standard rear auto-leveling suspension, the Armada handles up to 8,500 lbs with strong highway composure.'
    ]
  },
  Honda: {
    heading: 'Honda Unibody AWD Cooling, Ridgeline & Pilot TrailSport Towing Notes',
    intro:
      'Honda Ridgeline, Pilot, and Passport models use a reinforced unibody chassis with i-VTM4 torque-vectoring AWD and a 3.5L V6—requiring factory ATF cooler hardware to achieve full 5,000-lb ratings.',
    bullets: [
      '<strong>5,000-lb AWD Ceiling &amp; 600-lb Tongue Limit:</strong> Always verify the factory transmission cooler and 7-pin wiring harness are installed; FWD trims without AWD cooling drop to 3,500 lbs.',
      '<strong>No Weight Distribution Hitch (WDH) on Unibody:</strong> Honda generally advises against heavy tensioned WDH bars on unibody frames unless explicitly cleared in the owner manual—keep trailer weights under 4,200 lbs loaded for comfortable safety margins.'
    ]
  },
  Dodge: {
    heading: 'Dodge Durango Tow N Go, HEMI V8 & Unibody Axle Load Notes',
    intro:
      'The Dodge Durango is one of the highest-rated midsize unibody SUVs on the market when equipped with the 5.7L or 6.4L HEMI V8 and factory Trailer Tow Group IV.',
    bullets: [
      '<strong>Tow N Go &amp; Trailer Tow Group IV:</strong> Adds heavy-duty engine cooling, rear load-leveling Nivomat shocks, 220-amp alternator, integrated trailer brake controller, and Class IV receiver to reach 8,700 lbs on V8 trims.',
      '<strong>3.6L Pentastar V6 vs. V8:</strong> V6 Durango trims cap at 6,200 lbs and lose noticeable climb speed on 6%+ mountain grades above 7,000 ft elevation.'
    ]
  },
  Hyundai: {
    heading: 'Hyundai Palisade, Santa Cruz & Unibody Trailer Brake Requirements',
    intro:
      'Hyundai crossovers and the Santa Cruz sport adventure vehicle rely on self-leveling rear suspension and factory 7-pin trailer pre-wiring to reach their 5,000-lb ratings.',
    bullets: [
      '<strong>Trailer Brakes Mandatory Above 1,650 lbs:</strong> Hyundai owner manuals strictly cap unbraked trailers at 1,650 lbs; a proportional brake controller and 7-pin harness are required for 3,500–5,000 lb campers.',
      '<strong>Santa Cruz Turbo (2.5T) vs. Naturally Aspirated:</strong> Only the 2.5L Turbocharged AWD trims achieve the 5,000-lb tow rating; non-turbo trims cap at 3,500 lbs.'
    ]
  },
  Kia: {
    heading: 'Kia Telluride X-Pro, Sorento & Self-Leveling Rear Suspension Notes',
    intro:
      'Kia Telluride and Sorento SUVs share Hyundai unibody engineering and require factory tow mode + self-leveling rear shocks to safely pull pop-up campers, teardrops, and lightweight single-axle trailers.',
    bullets: [
      '<strong>Telluride X-Pro 5,500-lb Upgrade:</strong> Heavy-duty cooling and 18-inch all-terrain wheels boost the X-Pro to 5,500 lbs (vs. 5,000 lbs on standard Telluride trims), but watch third-row passenger weight against the ~1,350–1,480 lb payload ceiling.',
      '<strong>Frontal Wind Area Limit:</strong> Unibody midsize SUVs struggle with tall 8-ft-wide box trailers above 60 MPH; choose low-profile or narrow-body campers under 20 feet.'
    ]
  },
  Subaru: {
    heading: 'Subaru Ascent, Outback Wilderness & CVT Transmission Cooling Notes',
    intro:
      'Subaru Symmetrical AWD vehicles use Lineartronic CVT transmissions that demand conservative tongue-weight ratios (10%–12%) and electric trailer brakes for mountain towing.',
    bullets: [
      '<strong>Ascent 5,000-lb vs. Base 2,000-lb Rating:</strong> Base Ascent trims lack the upgraded CVT fluid cooler and cap at 2,000 lbs; Premium, Onyx, Limited, and Touring trims unlock 5,000 lbs with a 500-lb max tongue weight.',
      '<strong>Outback Wilderness &amp; 2.4L Turbo (XT):</strong> The turbocharged boxer engine maintains strong power at high Rockies elevations, unlocking 3,500 lbs vs. 2,700 lbs on naturally aspirated 2.5L trims.'
    ]
  },
  Rivian: {
    heading: 'Rivian R1T & R1S Electric Towing, Battery Range Loss & Air Suspension Notes',
    intro:
      'Rivian quad-motor and dual-motor electric trucks offer instant torque and automatic self-leveling air suspension, making towing effortless—while aerodynamics dictate real-world highway range.',
    bullets: [
      '<strong>50%–60% Aerodynamic Range Reduction:</strong> Pulling a box-shaped travel trailer at 65 MPH typically drops highway range from 300+ miles down to 115–155 miles; plan DC fast-charging stops with pull-through stalls.',
      '<strong>Instant Regenerative Braking Control:</strong> Rivian built-in trailer brake controller pairs with regen braking on steep mountain descents, reducing brake fade compared to gas trucks.'
    ]
  },
  Tesla: {
    heading: 'Tesla Cybertruck, Model X Electric Towing & Aerodynamic Efficiency Notes',
    intro:
      'Tesla Cybertruck and Model X deliver massive instant torque and air-suspension leveling, with towing endurance governed primarily by trailer frontal drag rather than trailer weight.',
    bullets: [
      '<strong>Cybertruck 11,000-lb Class IV Receiver:</strong> Features integrated trailer brake control, blind-spot camera overlays, and rear-wheel steering for tight campsite backing.',
      '<strong>Model X 5,000-lb Rim &amp; Tire Rule:</strong> Achieving the full 5,000-lb rating on Model X requires factory 20-inch wheels (22-inch wheels lower the official rating to 3,500 lbs).'
    ]
  }
};

function buildBrandPages(comparisonPairs, sitemapUrls, totalPagesCount) {
  const brands = [...new Set(vehicles.map((v) => v.brand))];

  for (const brand of brands) {
    const bSlug = slugify(brand);
    const brandVehicles = vehicles
      .filter((v) => v.brand === brand)
      .sort((a, b) => b.year - a.year || b.maxTowLbs - a.maxTowLbs);

    const highestTow = [...brandVehicles].sort((a, b) => b.maxTowLbs - a.maxTowLbs)[0];
    const highestPayload = [...brandVehicles].sort((a, b) => b.maxPayloadLbs - a.maxPayloadLbs)[0];
    const lowestPayload = [...brandVehicles].sort((a, b) => a.maxPayloadLbs - b.maxPayloadLbs)[0];

    const uniqueModels = [...new Set(brandVehicles.map((v) => v.model))];
    const uniqueYears = [...new Set(brandVehicles.map((v) => v.year))].sort((a, b) => b - a);
    const uniqueCategories = [...new Set(brandVehicles.map((v) => v.category))];
    const avgTow = Math.round(brandVehicles.reduce((acc, v) => acc + v.maxTowLbs, 0) / brandVehicles.length);
    const avgPayload = Math.round(brandVehicles.reduce((acc, v) => acc + v.maxPayloadLbs, 0) / brandVehicles.length);
    const avgRealCamper = Math.round(
      brandVehicles.reduce((acc, v) => acc + calcRealWorldMaxTrailer(v, 550, 0.13), 0) / brandVehicles.length
    );
    const payloadGapLbs = Math.max(0, avgTow - avgRealCamper);
    const highestTowRealCamper = calcRealWorldMaxTrailer(highestTow, 550, 0.13);
    const brandGuide = BRAND_ENGINEERING_GUIDES[brand] || {
      heading: `${brand} OEM Towing Packages & Payload Engineering Notes`,
      intro: `Factory ${brand} towing capacities depend on axle ratio, cooling packages, and curb weight.`,
      bullets: [
        `Always check the yellow driver-side door-jamb Tire and Loading Information sticker on your exact ${brand} VIN before towing.`
      ]
    };

    // Group distinct model families for editorial engineering breakdown
    const modelSummaries = uniqueModels.map((m) => {
      const mList = brandVehicles.filter((v) => v.model === m);
      const topM = [...mList].sort((a, b) => b.maxTowLbs - a.maxTowLbs)[0];
      const topMPayload = [...mList].sort((a, b) => b.maxPayloadLbs - a.maxPayloadLbs)[0];
      const latestM = [...mList].sort((a, b) => b.year - a.year || b.maxTowLbs - a.maxTowLbs)[0];
      return {
        model: m,
        category: topM.category,
        count: mList.length,
        maxTow: topM.maxTowLbs,
        maxPayload: topMPayload.maxPayloadLbs,
        realCamper: calcRealWorldMaxTrailer(latestM, 550, 0.13),
        latestSlug: latestM.slug,
        latestLabel: `${latestM.year} ${brand} ${latestM.model} (${latestM.trim})`
      };
    });

    const brandComparisons = comparisonPairs
      .filter((p) => p.a.brand === brand || p.b.brand === brand)
      .slice(0, 12);

    const brandFaqs = [
      {
        q: `What is the highest towing capacity for a ${brand} truck or SUV?`,
        a: `The highest SAE J2807 towing capacity in our 2015–2026 ${brand} database is ${fmt.format(highestTow.maxTowLbs)} lbs on the ${highestTow.year} ${brand} ${highestTow.model} (${highestTow.trim}), which carries a ${fmt.format(highestTow.maxPayloadLbs)} lb payload rating (${fmt.format(highestTowRealCamper)} lbs payload-capped camper capacity at 13% tongue weight with 550 lbs of passengers and hitch hardware).`
      },
      {
        q: `Which ${brand} model has the highest payload capacity for camper tongue weight?`,
        a: `The ${highestPayload.year} ${brand} ${highestPayload.model} (${highestPayload.trim}) leads ${brand} payload capacity at ${fmt.format(highestPayload.maxPayloadLbs)} lbs (GVWR: ${fmt.format(highestPayload.gvwrLbs)} lbs). Across all ${brandVehicles.length} tested ${brand} trims (${uniqueModels.join(', ')}), payload averages ${fmt.format(avgPayload)} lbs, ranging from ${fmt.format(lowestPayload.maxPayloadLbs)} lbs to ${fmt.format(highestPayload.maxPayloadLbs)} lbs.`
      },
      {
        q: `Why is my ${brand} door-jamb payload lower than the brochure chart?`,
        a: `Factory ${brand} payload charts list base-curb-weight configurations. Optional 4WD transfer cases, crew cabs, luxury packages, sunroofs, running boards, and off-road skid plates increase curb weight against the fixed GVWR, lowering the yellow driver-door-jamb Tire and Loading Information sticker by 250 to 650 lbs.`
      }
    ];

    const defaultMatcherTrailer = Math.min(Math.max(3500, Math.round(avgRealCamper / 500) * 500), highestTow.maxTowLbs);

    const mainContent = `
      <article id="hero-panel" class="panel isolated-widget">
        <span class="brand-badge">MANUFACTURER TOWING &amp; PAYLOAD DIRECTORY (2015–2026)</span>
        <h1>${brand} Towing Capacity, Payload &amp; GVWR Chart (${brandVehicles.length} Model-Year Trims)</h1>
        <p class="subtitle">Compare verified SAE J2807 towing ratings, yellow door-jamb payload capacities, GVWR/GCWR ceilings, and real-world travel trailer limits across all ${uniqueModels.length} ${brand} model lines (${uniqueModels.join(', ')}) from 2015 to 2026.</p>

        <div class="snippet-box">
          <h2>What Is the Highest Towing &amp; Payload Capacity for ${brand} Trucks &amp; SUVs?</h2>
          <p class="snippet-answer">Across ${brandVehicles.length} tested 2015–2026 ${brand} configurations, maximum towing capacity reaches <strong>${fmt.format(highestTow.maxTowLbs)} lbs</strong> on the <strong>${highestTow.year} ${brand} ${highestTow.model} (${highestTow.trim})</strong>, while peak payload reaches <strong>${fmt.format(highestPayload.maxPayloadLbs)} lbs</strong> on the <strong>${highestPayload.year} ${brand} ${highestPayload.model} (${highestPayload.trim})</strong>. Across the ${brand} lineup, real payload-capped camper capacity averages <strong>${fmt.format(avgRealCamper)} lbs</strong> (${fmt.format(avgPayload)} lbs average payload at 13% tongue weight).</p>
        </div>

        <div class="spec-kpi-grid">
          <div class="kpi-box highlight">
            <span class="kpi-label">Highest ${brand} Tow Rating</span>
            <span class="kpi-value">${fmt.format(highestTow.maxTowLbs)} lbs</span>
            <span class="kpi-sub">${highestTow.year} ${highestTow.model} (${highestTow.trim})</span>
          </div>
          <div class="kpi-box highlight">
            <span class="kpi-label">Highest ${brand} Payload</span>
            <span class="kpi-value">${fmt.format(highestPayload.maxPayloadLbs)} lbs</span>
            <span class="kpi-sub">${highestPayload.year} ${highestPayload.model} (${highestPayload.trim})</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-label">${brand} Lineup Avg Payload</span>
            <span class="kpi-value">${fmt.format(avgPayload)} lbs</span>
            <span class="kpi-sub">Range: ${fmt.format(lowestPayload.maxPayloadLbs)}–${fmt.format(highestPayload.maxPayloadLbs)} lbs</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-label">Avg Brochure vs Real Gap</span>
            <span class="kpi-value">${payloadGapLbs > 0 ? '-' + fmt.format(payloadGapLbs) : '0'} lbs</span>
            <span class="kpi-sub">${fmt.format(avgRealCamper)} lb avg safe camper</span>
          </div>
        </div>
      </article>

      <section class="panel isolated-widget" id="brand-matcher" data-brand="${brand}">
        <h2>Interactive ${brand} Trailer &amp; Payload Matcher</h2>
        <p class="subtitle">Dial in your loaded camper weight and cab passengers below to instantly test which ${brand} trucks and SUVs pass both towing AND payload limits:</p>
        <div class="calc-grid">
          <div class="control-group">
            <div class="control-header">
              <label for="bm-trailer">Target Loaded Trailer (13% Tongue)</label>
              <span id="bm-trailer-val" class="control-readout">${fmt.format(defaultMatcherTrailer)} lbs</span>
            </div>
            <input type="range" id="bm-trailer" min="2000" max="${Math.max(10000, Math.min(25000, highestTow.maxTowLbs))}" step="250" value="${defaultMatcherTrailer}">
          </div>
          <div class="control-group">
            <div class="control-header">
              <label for="bm-cab">Cab Passengers &amp; Cargo</label>
              <span id="bm-cab-val" class="control-readout">500 lbs (+85 lb WDH)</span>
            </div>
            <input type="range" id="bm-cab" min="150" max="1200" step="50" value="500">
          </div>
          <div class="control-group">
            <label for="bm-model" style="font-weight:700;font-size:0.84rem;display:block;margin-block-end:0.35rem;">Filter ${brand} Model Line</label>
            <select id="bm-model" style="inline-size:100%;min-block-size:38px;padding:0.35rem 0.5rem;border:1px solid var(--border-strong);background:var(--surface-alt);color:var(--text);">
              <option value="">All ${brand} Models (${uniqueModels.length})</option>
              ${uniqueModels.map((m) => `<option value="${m}">${brand} ${m}</option>`).join('')}
            </select>
          </div>
          <div class="control-group">
            <label for="bm-year" style="font-weight:700;font-size:0.84rem;display:block;margin-block-end:0.35rem;">Filter Model Year</label>
            <select id="bm-year" style="inline-size:100%;min-block-size:38px;padding:0.35rem 0.5rem;border:1px solid var(--border-strong);background:var(--surface-alt);color:var(--text);">
              <option value="">All Years (2015–2026)</option>
              ${uniqueYears.map((y) => `<option value="${y}">${y}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="verdict-banner" data-status="safe" role="status" aria-live="polite" style="margin-block-start:0.85rem;margin-block-end:0;">
          <p id="bm-summary" style="margin:0;font-size:0.88rem;">Adjust sliders above to test all ${brandVehicles.length} ${brand} configurations live.</p>
        </div>
      </section>

      ${renderAdUnit('midtool', 'brand-mid-ad')}

      <section class="panel">
        <h2>${brandGuide.heading}</h2>
        <p>${brandGuide.intro}</p>
        <ul>
          ${brandGuide.bullets.map((b) => `<li>${b}</li>`).join('\n          ')}
        </ul>
      </section>

      <section class="panel">
        <h2>${brand} Model-Line Breakdown: Brochure Tow vs. Door-Jamb Payload Limits</h2>
        <p>Buyers cross-shopping ${brand} ${uniqueCategories.join(', ').toLowerCase()} models frequently encounter the <strong>13% tongue-weight payload bottleneck</strong>: factory brochure tow numbers assume an empty base truck with only a 150-lb driver, whereas real-world RV camping adds ~550 lbs of family passengers, bed cargo, and weight-distribution hitch hardware directly against GVWR.</p>
        <ul>
          ${modelSummaries
            .map(
              (ms) =>
                `<li><strong>${brand} ${ms.model} (${ms.category} — ${ms.count} Trims Tested):</strong> Rated up to <strong>${fmt.format(ms.maxTow)} lbs</strong> max tow and <strong>${fmt.format(ms.maxPayload)} lbs</strong> peak payload. Latest benchmark: <a href="/towing/${ms.latestSlug}/">${ms.latestLabel}</a> (real payload-capped camper ceiling: <strong>${fmt.format(ms.realCamper)} lbs</strong> with 550 lbs cab/hitch load).</li>`
            )
            .join('\n          ')}
        </ul>
      </section>

      <section class="panel">
        <h2>Sortable ${brand} Towing &amp; Payload Specification Table (2015–2026)</h2>
        <p id="table-sort-status" role="status" class="visually-hidden"></p>
        <div tabindex="0" role="region" aria-labelledby="brand-table-caption" class="table-wrapper">
          <table id="brand-spec-table" class="sortable-spec-table" style="--label-2:'Year';--label-3:'Max Tow';--label-4:'Max Payload';--label-5:'Real Camper Max';--label-6:'GVWR';--label-7:'Live Verdict';">
            <caption id="brand-table-caption">${brand} Lineup Sorted by Model Year &amp; Towing Capacity</caption>
            <thead>
              <tr>
                <th scope="col">${brand} Model &amp; Trim</th>
                <th scope="col" data-type="number" aria-sort="descending">
                  <button type="button" commandfor="brand-spec-table" command="--sort">Year <span class="sort-icon" aria-hidden="true"></span></button>
                </th>
                <th scope="col" data-type="number">
                  <button type="button" commandfor="brand-spec-table" command="--sort">Max Tow <span class="sort-icon" aria-hidden="true"></span></button>
                </th>
                <th scope="col" data-type="number">
                  <button type="button" commandfor="brand-spec-table" command="--sort">Payload <span class="sort-icon" aria-hidden="true"></span></button>
                </th>
                <th scope="col" data-type="number">
                  <button type="button" commandfor="brand-spec-table" command="--sort">Real Max Camper <span class="sort-icon" aria-hidden="true"></span></button>
                </th>
                <th scope="col" data-type="number">
                  <button type="button" commandfor="brand-spec-table" command="--sort">GVWR <span class="sort-icon" aria-hidden="true"></span></button>
                </th>
                <th scope="col">Live Verdict</th>
              </tr>
            </thead>
            <tbody>
              ${brandVehicles
                .map((v) => {
                  const realMax = calcRealWorldMaxTrailer(v, 550, 0.13);
                  const initPass = v.maxTowLbs >= defaultMatcherTrailer && v.maxPayloadLbs >= 585 + Math.round(defaultMatcherTrailer * 0.13);
                  return `<tr data-model="${v.model}" data-year="${v.year}" data-tow="${v.maxTowLbs}" data-payload="${v.maxPayloadLbs}">
                    <th scope="row"><a href="/towing/${v.slug}/">${v.year} ${v.brand} ${v.model} — ${v.trim}</a></th>
                    <td data-value="${v.year}">${v.year}</td>
                    <td data-value="${v.maxTowLbs}"><strong>${fmt.format(v.maxTowLbs)} lbs</strong></td>
                    <td data-value="${v.maxPayloadLbs}">${fmt.format(v.maxPayloadLbs)} lbs</td>
                    <td data-value="${realMax}">${fmt.format(realMax)} lbs</td>
                    <td data-value="${v.gvwrLbs}">${fmt.format(v.gvwrLbs)} lbs</td>
                    <td class="bm-status-cell"><span class="badge ${initPass ? 'badge-safe' : 'badge-danger'}">${initPass ? 'SAFE' : 'OVER LIMIT'}</span></td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </section>

      ${
        brandComparisons.length
          ? `<section class="panel deferred-section">
        <h2>Popular ${brand} vs. Rival Head-to-Head Towing Matchups</h2>
        <p class="subtitle">Compare ${brand} trucks and SUVs directly against competing models on our dual-rig payload simulator:</p>
        <div class="link-cluster-grid">
          ${brandComparisons
            .map(
              (p) => `<a href="/compare/${p.slug}/" class="cluster-card">
                <span class="cluster-card-title">${p.a.year} ${p.a.brand} ${p.a.model} (${p.a.trim}) vs ${p.b.brand} ${p.b.model} (${p.b.trim})</span>
                <span class="cluster-card-meta">${fmt.format(p.a.maxTowLbs)} vs ${fmt.format(p.b.maxTowLbs)} lbs Tow • ${fmt.format(p.a.maxPayloadLbs)} vs ${fmt.format(p.b.maxPayloadLbs)} lbs Payload</span>
              </a>`
            )
            .join('')}
        </div>
      </section>`
          : ''
      }

      <section class="panel deferred-section">
        <h2>Frequently Asked Questions: ${brand} Towing &amp; Payload</h2>
        <div style="display:grid;gap:0.75rem;">
          ${brandFaqs
            .map(
              (faq) => `<div>
            <h3 style="margin:0 0 0.25rem;font-size:0.95rem;">${faq.q}</h3>
            <p style="margin:0;font-size:0.88rem;">${faq.a}</p>
          </div>`
            )
            .join('\n          ')}
        </div>
      </section>
    `;

    const brandSchemas = [
      {
        '@context': 'https://schema.org',
        '@type': 'Dataset',
        name: `${brand} Towing Capacity, Payload & GVWR Chart (2015–2026 SAE J2807 Specifications)`,
        description: `Complete 2015–2026 ${brand} towing capacity, payload limit, GVWR, GCWR, and real-world travel trailer tongue-weight compatibility dataset across ${brandVehicles.length} configurations (${uniqueModels.join(', ')}).`,
        url: `${SITE_URL}/brands/${bSlug}/`,
        dateModified: '2026-12-17',
        isAccessibleForFree: true,
        license: 'https://creativecommons.org/licenses/by/4.0/',
        creator: { '@type': 'Organization', name: SITE_NAME, url: `${SITE_URL}/` }
      },
      {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: brandFaqs.map((faq) => ({
          '@type': 'Question',
          name: faq.q,
          acceptedAnswer: { '@type': 'Answer', text: faq.a }
        }))
      }
    ];

    const html = renderLayout({
      title: `${brand} Towing Capacity & Real Payload Limit Chart [2015–2026]`,
      description: `Brochure tow ratings vs real payload-capped camper limits across all ${brandVehicles.length} ${brand} trucks & SUVs (${uniqueModels.slice(0, 4).join(', ')}). Max tow up to ${fmt.format(highestTow.maxTowLbs)} lbs →`,
      canonicalPath: `brands/${bSlug}`,
      breadcrumbs: [
        { label: 'Home', url: '/' },
        { label: `${brand} Towing Specs`, url: `/brands/${bSlug}/` }
      ],
      schemaJson: brandSchemas,
      mainContent,
      totalPagesCount
    });

    writePage(`brands/${bSlug}`, html, sitemapUrls);
  }
}

// Build 12 Model-Year Hub Pages (/years/2015/ through /years/2026/)
function buildYearPages(comparisonPairs, sitemapUrls, totalPagesCount) {
  const years = [...new Set(vehicles.map((v) => v.year))].sort((a, b) => b - a);

  for (const year of years) {
    const yearVehicles = vehicles
      .filter((v) => v.year === year)
      .sort((a, b) => b.maxTowLbs - a.maxTowLbs);
    const yearComparisons = comparisonPairs.filter((p) => p.a.year === year || p.b.year === year);

    const topTow = yearVehicles[0];
    const topPayload = [...yearVehicles].sort((a, b) => b.maxPayloadLbs - a.maxPayloadLbs)[0];
    const halfTons = yearVehicles.filter((v) => /half-ton|full-size pickup/i.test(v.category) && !/heavy/i.test(v.category));
    const topHalfTon = halfTons.length ? halfTons[0] : topTow;
    const suvs = yearVehicles.filter((v) => /suv/i.test(v.category));
    const topSuv = suvs.length ? suvs[0] : null;
    const yearAvgPayload = Math.round(yearVehicles.reduce((s, v) => s + v.maxPayloadLbs, 0) / yearVehicles.length);
    const yearAvgCamper = Math.round(
      yearVehicles.reduce((s, v) => s + calcRealWorldMaxTrailer(v, 550, 0.13), 0) / yearVehicles.length
    );

    const mainContent = `
      <article id="hero-panel" class="panel isolated-widget">
        <span class="brand-badge">${year} MODEL YEAR TOWING &amp; PAYLOAD MATRIX</span>
        <h1>${year} Truck &amp; SUV Towing Capacity &amp; Payload Comparison Chart (${yearVehicles.length} Trims)</h1>
        <p class="subtitle">Shopping for a ${year} pickup truck or SUV? Compare verified SAE J2807 towing capacities, door-jamb payload ratings, GVWR, and real-world travel trailer limits for every ${year} model.</p>

        <div class="snippet-box">
          <h2>Which ${year} Truck or SUV Has the Highest Towing &amp; Payload Capacity?</h2>
          <p class="snippet-answer">For the <strong>${year} model year</strong> (${yearVehicles.length} configurations tested), the <strong>${topTow.year} ${topTow.brand} ${topTow.model} (${topTow.trim})</strong> leads overall towing at <strong>${fmt.format(topTow.maxTowLbs)} lbs</strong>, while the <strong>${topPayload.brand} ${topPayload.model} (${topPayload.trim})</strong> leads payload at <strong>${fmt.format(topPayload.maxPayloadLbs)} lbs</strong>. Across all ${year} rigs, average payload is <strong>${fmt.format(yearAvgPayload)} lbs</strong> (${fmt.format(yearAvgCamper)} lbs average payload-capped camper limit).</p>
        </div>

        <div class="year-pill-bar" role="navigation" aria-label="Browse Other Model Years">
          <strong style="font-family:var(--font-mono);font-size:0.74rem;margin-inline-end:0.25rem;">ALL YEARS:</strong>
          ${years
            .map(
              (y) =>
                `<a href="/years/${y}/" class="year-pill ${y === year ? 'active' : ''}" ${
                  y === year ? 'aria-current="page"' : ''
                }>${y}</a>`
            )
            .join('')}
        </div>

        <div class="spec-kpi-grid">
          <div class="kpi-box highlight">
            <span class="kpi-label">${year} Max Tow Leader</span>
            <span class="kpi-value">${fmt.format(topTow.maxTowLbs)} lbs</span>
            <span class="kpi-sub">${topTow.brand} ${topTow.model} (${topTow.trim})</span>
          </div>
          <div class="kpi-box highlight">
            <span class="kpi-label">${year} Payload Leader</span>
            <span class="kpi-value">${fmt.format(topPayload.maxPayloadLbs)} lbs</span>
            <span class="kpi-sub">${topPayload.brand} ${topPayload.model} (${topPayload.trim})</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-label">${year} Avg Payload</span>
            <span class="kpi-value">${fmt.format(yearAvgPayload)} lbs</span>
            <span class="kpi-sub">Across ${yearVehicles.length} trims</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-label">${year} Avg Real Camper</span>
            <span class="kpi-value">${fmt.format(yearAvgCamper)} lbs</span>
            <span class="kpi-sub">@ 13% tongue + 550 lb cab</span>
          </div>
        </div>
      </article>

      ${renderAdUnit('midtool', 'year-mid-ad')}

      <section class="panel">
        <h2>${year} Model-Year Class Leaders &amp; Payload Inspection Guide</h2>
        <p>When comparing ${year} trucks and SUVs for travel trailer, boat, or equipment towing, separating heavy-duty, half-ton, and SUV classes prevents costly GVWR overload mistakes:</p>
        <ul>
          <li><strong>${year} Overall Heavy-Duty / Max-Tow Leader:</strong> <a href="/towing/${topTow.slug}/">${topTow.year} ${topTow.brand} ${topTow.model} (${topTow.trim})</a> — rated for <strong>${fmt.format(topTow.maxTowLbs)} lbs</strong> max tow, <strong>${fmt.format(topTow.maxPayloadLbs)} lbs</strong> payload, and ${fmt.format(topTow.torqueLbFt)} lb-ft of torque.</li>
          ${
            topHalfTon && topHalfTon.slug !== topTow.slug
              ? `<li><strong>${year} Half-Ton (1500) Benchmark:</strong> <a href="/towing/${topHalfTon.slug}/">${topHalfTon.year} ${topHalfTon.brand} ${topHalfTon.model} (${topHalfTon.trim})</a> — <strong>${fmt.format(topHalfTon.maxTowLbs)} lbs</strong> brochure tow vs. <strong>${fmt.format(calcRealWorldMaxTrailer(topHalfTon, 550, 0.13))} lbs</strong> payload-capped camper capacity (${fmt.format(topHalfTon.maxPayloadLbs)} lb payload).</li>`
              : ''
          }
          ${
            topSuv
              ? `<li><strong>${year} SUV Towing Leader:</strong> <a href="/towing/${topSuv.slug}/">${topSuv.year} ${topSuv.brand} ${topSuv.model} (${topSuv.trim})</a> — <strong>${fmt.format(topSuv.maxTowLbs)} lbs</strong> brochure tow and <strong>${fmt.format(topSuv.maxPayloadLbs)} lbs</strong> payload (${fmt.format(calcRealWorldMaxTrailer(topSuv, 550, 0.13))} lbs real camper limit with family cargo).</li>`
              : ''
          }
          <li><strong>${year < 2024 ? 'Used-Truck Buyer Checklist' : 'New-Truck Ordering Note'}:</strong> Always verify the axle ratio code and physical yellow driver-door-jamb payload sticker on any ${year} vehicle—aftermarket lift kits, oversized LT tires, bed liners, and tonneau covers subtract directly from available tongue-weight capacity.</li>
        </ul>
      </section>

      <section class="panel">
        <h2>All ${yearVehicles.length} ${year} Trucks &amp; SUVs Ranked by Towing &amp; Payload</h2>
        <p id="table-sort-status" role="status" class="visually-hidden"></p>
        <div tabindex="0" role="region" aria-labelledby="year-table-caption" class="table-wrapper">
          <table id="year-spec-table" class="sortable-spec-table" style="--label-2:'Class';--label-3:'Max Tow';--label-4:'Payload';--label-5:'Real Max Camper';--label-6:'Torque';">
            <caption id="year-table-caption">${year} Model Year Vehicles Sorted by Maximum Towing Capacity</caption>
            <thead>
              <tr>
                <th scope="col">${year} Vehicle &amp; Powertrain</th>
                <th scope="col">Class</th>
                <th scope="col" data-type="number" aria-sort="descending">
                  <button type="button" commandfor="year-spec-table" command="--sort">Max Tow <span class="sort-icon" aria-hidden="true"></span></button>
                </th>
                <th scope="col" data-type="number">
                  <button type="button" commandfor="year-spec-table" command="--sort">Payload <span class="sort-icon" aria-hidden="true"></span></button>
                </th>
                <th scope="col" data-type="number">
                  <button type="button" commandfor="year-spec-table" command="--sort">Payload-Capped Camper <span class="sort-icon" aria-hidden="true"></span></button>
                </th>
                <th scope="col" data-type="number">
                  <button type="button" commandfor="year-spec-table" command="--sort">Torque <span class="sort-icon" aria-hidden="true"></span></button>
                </th>
              </tr>
            </thead>
            <tbody>
              ${yearVehicles
                .map((v) => {
                  const realMax = calcRealWorldMaxTrailer(v, 550, 0.13);
                  return `<tr>
                    <th scope="row"><a href="/towing/${v.slug}/">${v.year} ${v.brand} ${v.model} — ${v.trim}</a></th>
                    <td>${v.category}</td>
                    <td data-value="${v.maxTowLbs}"><strong>${fmt.format(v.maxTowLbs)} lbs</strong></td>
                    <td data-value="${v.maxPayloadLbs}">${fmt.format(v.maxPayloadLbs)} lbs</td>
                    <td data-value="${realMax}"><strong>${fmt.format(realMax)} lbs</strong></td>
                    <td data-value="${v.torqueLbFt}">${fmt.format(v.torqueLbFt)} lb-ft</td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel deferred-section">
        <h2>All ${year} Head-to-Head Truck &amp; SUV Towing Matchups (${yearComparisons.length} Comparisons)</h2>
        <p class="subtitle">Direct 2-click index of every ${year} head-to-head towing and payload comparison:</p>
        <div class="link-cluster-grid">
          ${yearComparisons
            .map(
              (p) => `<a href="/compare/${p.slug}/" class="cluster-card">
                <span class="cluster-card-title">${p.a.year} ${p.a.brand} ${p.a.model} (${p.a.trim}) vs ${p.b.brand} ${p.b.model} (${p.b.trim})</span>
                <span class="cluster-card-meta">${fmt.format(p.a.maxTowLbs)} vs ${fmt.format(p.b.maxTowLbs)} lbs Tow • ${fmt.format(p.a.maxPayloadLbs)} vs ${fmt.format(p.b.maxPayloadLbs)} lbs Payload</span>
              </a>`
            )
            .join('')}
        </div>
      </section>
      <section class="panel deferred-section">
        <h2>Frequently Asked Questions: ${year} Truck &amp; SUV Towing</h2>
        <div style="display:grid;gap:0.75rem;">
          <div>
            <h3 style="margin:0 0 0.25rem;font-size:0.95rem;">Which ${year} pickup truck has the highest towing capacity?</h3>
            <p style="margin:0;font-size:0.88rem;">Among ${yearVehicles.length} tested ${year} configurations, the <strong>${topTow.year} ${topTow.brand} ${topTow.model} (${topTow.trim})</strong> leads maximum SAE J2807 towing capacity at <strong>${fmt.format(topTow.maxTowLbs)} lbs</strong> (${fmt.format(topTow.torqueLbFt)} lb-ft torque, ${fmt.format(topTow.gvwrLbs)} lbs GVWR).</p>
          </div>
          <div>
            <h3 style="margin:0 0 0.25rem;font-size:0.95rem;">Which ${year} truck or SUV has the highest payload rating?</h3>
            <p style="margin:0;font-size:0.88rem;">The <strong>${topPayload.year} ${topPayload.brand} ${topPayload.model} (${topPayload.trim})</strong> leads ${year} payload capacity at <strong>${fmt.format(topPayload.maxPayloadLbs)} lbs</strong>. Across all ${yearVehicles.length} ${year} models, average payload is ${fmt.format(yearAvgPayload)} lbs, supporting an average real-world camper weight of ${fmt.format(yearAvgCamper)} lbs.</p>
          </div>
        </div>
      </section>
    `;

    const yearSchemas = [
      {
        '@context': 'https://schema.org',
        '@type': 'Dataset',
        name: `${year} Truck & SUV Towing Capacity, Payload & GVWR Chart (${yearVehicles.length} Trims)`,
        description: `Complete ${year} model-year SAE J2807 towing capacity, payload limit, GVWR, torque, and real-world travel trailer compatibility chart across ${yearVehicles.length} pickups and SUVs.`,
        url: `${SITE_URL}/years/${year}/`,
        dateModified: '2026-12-17',
        isAccessibleForFree: true,
        license: 'https://creativecommons.org/licenses/by/4.0/',
        creator: { '@type': 'Organization', name: SITE_NAME, url: `${SITE_URL}/` }
      },
      {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: `Which ${year} pickup truck has the highest towing capacity?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: `Among ${yearVehicles.length} tested ${year} configurations, the ${topTow.year} ${topTow.brand} ${topTow.model} (${topTow.trim}) leads maximum SAE J2807 towing capacity at ${fmt.format(topTow.maxTowLbs)} lbs (${fmt.format(topTow.torqueLbFt)} lb-ft torque, ${fmt.format(topTow.gvwrLbs)} lbs GVWR).`
            }
          },
          {
            '@type': 'Question',
            name: `Which ${year} truck or SUV has the highest payload rating?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: `The ${topPayload.year} ${topPayload.brand} ${topPayload.model} (${topPayload.trim}) leads ${year} payload capacity at ${fmt.format(topPayload.maxPayloadLbs)} lbs. Across all ${yearVehicles.length} ${year} models, average payload is ${fmt.format(yearAvgPayload)} lbs, supporting an average real-world camper weight of ${fmt.format(yearAvgCamper)} lbs.`
            }
          }
        ]
      }
    ];

    const html = renderLayout({
      title: `${year} Truck & SUV Towing Capacity vs Payload Chart [${yearVehicles.length} Trims]`,
      description: `Compare ${year} truck and SUV brochure towing capacities vs real payload-capped camper limits across ${yearVehicles.length} tested configurations (up to ${fmt.format(topTow.maxTowLbs)} lbs) →`,
      canonicalPath: `years/${year}`,
      breadcrumbs: [
        { label: 'Home', url: '/' },
        { label: `${year} Towing & Payload Directory`, url: `/years/${year}/` }
      ],
      schemaJson: yearSchemas,
      mainContent,
      totalPagesCount
    });

    writePage(`years/${year}`, html, sitemapUrls);
  }
}

function buildHomepage(comparisonPairs, sitemapUrls, totalPagesCount, studyHighlights = null) {
  const brands = [...new Set(vehicles.map((v) => v.brand))].sort();
  const years = [...new Set(vehicles.map((v) => v.year))].sort((a, b) => b - a);
  const sortedVehicles = [...vehicles].sort((a, b) => b.year - a.year || b.maxTowLbs - a.maxTowLbs);
  const featuredVehicles = sortedVehicles.slice(0, 45);

  const studiesSection = studyHighlights
    ? `<section class="panel" id="research-studies" aria-label="Original 2026 Engineering Data Studies">
      <span class="brand-badge">FIRST-PARTY ENGINEERING BENCHMARKS • CC BY 4.0 OPEN DATA</span>
      <h2>Original 2026 Engineering Research &amp; Data Studies</h2>
      <p class="subtitle">Reproducible quantitative reports compiled directly from SAE J2807 OEM charts, USGS 50-state groundwater temps, and locked-rotor motor surge physics:</p>
      <div class="link-cluster-grid">
        <a href="/studies/half-ton-payload-gap/" class="cluster-card">
          <span class="cluster-card-title">📊 2026 Half-Ton Payload Lie Study</span>
          <span class="cluster-card-meta">Avg -${fmt.format(studyHighlights.avgHalfTonGap)} lb unusable gap between brochure Max Tow &amp; real camper limits →</span>
        </a>
        <a href="/studies/50-state-tankless-winter-trap/" class="cluster-card">
          <span class="cluster-card-title">❄️ 50-State Tankless Winter Trap Report</span>
          <span class="cluster-card-meta">${studyHighlights.sub2ShowerElec36Count} of 50 states fail the 2-shower 36kW (160A) electric tankless test in January →</span>
        </a>
        <a href="/studies/power-station-surge-survival/" class="cluster-card">
          <span class="cluster-card-title">⚡ 80-Unit Power Station Surge Audit</span>
          <span class="cluster-card-meta">${studyHighlights.battFailSumpPct}% of batteries fail a 1/2 HP sump pump; Soft-Start jumps RV AC survival ${studyHighlights.rvNoSoftPct}% → ${studyHighlights.rvWithSoftPct}% →</span>
        </a>
        <a href="/studies/" class="cluster-card">
          <span class="cluster-card-title">🔬 All TownMatrix Research Studies</span>
          <span class="cluster-card-meta">Full open datasets, SVG comparison charts &amp; journalist citation policy →</span>
        </a>
      </div>
    </section>`
    : '';

  const hubPortalSection = mountedTools.length
    ? `<section class="panel" id="engineering-hub" aria-label="TownMatrix Home, Garage & Off-Grid Engineering Calculators">
      <span class="brand-badge">UNIFIED ENGINEERING &amp; DIY SIZING SUITE (${mountedTools.length + 1} LIVE MATRIX TOOLS)</span>
      <h2>TownMatrix Engineering &amp; DIY Sizing Calculators</h2>
      <p class="subtitle">Built on verified code tables (SAE J2807, NEC 2023, ACI 318, IRC R507, ACCA Manual J &amp; TRA). Launch any specialized calculator below:</p>
      <div class="link-cluster-grid">
        ${mountedTools
          .map(
            (t) => `<a href="/${t.slug}/" class="cluster-card">
              <span class="cluster-card-title">${t.icon} ${t.shortTitle} (${t.name})</span>
              <span class="cluster-card-meta">${t.badge} — ${t.summary}</span>
            </a>`
          )
          .join('')}
      </div>
    </section>`
    : '';

  const mainContent = `
    <section id="hero-panel" class="panel isolated-widget">
      <span class="brand-badge">SAE J2807 TOWING, PAYLOAD & GVWR DATABASE (${vehicles.length} TRIMS • ${fmt.format(totalPagesCount)} PAGES)</span>
      <h1>2015–2026 Truck & SUV Towing Capacity vs. Real-World Payload Matrix</h1>
      <p class="subtitle">90% of overloaded RVers exceed their truck's <strong>Payload Capacity (GVWR)</strong> long before hitting their brochure <strong>Max Tow Rating</strong>. Filter all ${vehicles.length} new and used tow vehicles (2015–2026) below or click any trim to launch the live SVG tongue-weight & squat simulator.</p>

      <search aria-label="Filter Master Vehicle Database">
        <div class="calc-grid" style="margin-block-end:1rem;">
          <div class="control-group">
            <label for="filter-search" style="font-weight:700;font-size:0.8rem;display:block;margin-block-end:0.25rem;">Search Model, Year, Engine, or Trim</label>
            <input type="search" id="filter-search" autocorrect="off" autocapitalize="none" spellcheck="false" placeholder="e.g. 2018 F-150, Duramax, Tacoma, 3.5L...">
          </div>
          <div class="control-group">
            <label for="filter-year" style="font-weight:700;font-size:0.8rem;display:block;margin-block-end:0.25rem;">Filter by Model Year (2015–2026)</label>
            <select id="filter-year">
              <option value="">All Model Years (${years.length} Years)</option>
              ${years.map((y) => `<option value="${y}">${y} Model Year</option>`).join('')}
            </select>
          </div>
          <div class="control-group">
            <label for="filter-brand" style="font-weight:700;font-size:0.8rem;display:block;margin-block-end:0.25rem;">Filter by Brand</label>
            <select id="filter-brand">
              <option value="">All Manufacturers (${brands.length} Brands)</option>
              ${brands.map((b) => `<option value="${b}">${b}</option>`).join('')}
            </select>
          </div>
          <div class="control-group">
            <label for="filter-min-tow" style="font-weight:700;font-size:0.8rem;display:block;margin-block-end:0.25rem;">Minimum Tow Capacity</label>
            <select id="filter-min-tow">
              <option value="0">Any Tow Rating</option>
              <option value="5000">5,000+ lbs (Compact Campers & Boats)</option>
              <option value="7500">7,500+ lbs (Midsize Bunkhouse Trailers)</option>
              <option value="10000">10,000+ lbs (Heavy Half-Ton / Toy Haulers)</option>
              <option value="15000">15,000+ lbs (Fifth-Wheels & Heavy Duty)</option>
            </select>
          </div>
        </div>
      </search>

      <div style="display:flex;justify-content:space-between;align-items:center;margin-block-end:0.5rem;font-family:var(--font-mono);font-size:0.82rem;">
        <strong id="filter-match-count">Showing Top ${featuredVehicles.length} of ${vehicles.length} Flagship Vehicles (Type or click below to load all)</strong>
        <span>Click any column header to sort ▲▼</span>
      </div>

      <p id="table-sort-status" role="status" class="visually-hidden"></p>
      <div tabindex="0" role="region" aria-labelledby="master-table-caption" class="table-wrapper">
        <table id="master-vehicle-table" data-partial="true" class="sortable-spec-table" style="--label-2:'Class';--label-3:'Max Tow';--label-4:'Payload';--label-5:'Real Max Camper';--label-6:'GVWR';--label-7:'Torque';">
          <caption id="master-table-caption">Master 2015–2026 SAE J2807 Towing, Payload & Real-World Camper Limit Database</caption>
          <thead>
            <tr>
              <th scope="col">Vehicle Year, Model & Trim</th>
              <th scope="col">Class</th>
              <th scope="col" data-type="number" aria-sort="descending">
                <button type="button" commandfor="master-vehicle-table" command="--sort">Max Tow <span class="sort-icon" aria-hidden="true"></span></button>
              </th>
              <th scope="col" data-type="number">
                <button type="button" commandfor="master-vehicle-table" command="--sort">Payload <span class="sort-icon" aria-hidden="true"></span></button>
              </th>
              <th scope="col" data-type="number">
                <button type="button" commandfor="master-vehicle-table" command="--sort">Payload-Capped Camper <span class="sort-icon" aria-hidden="true"></span></button>
              </th>
              <th scope="col" data-type="number">
                <button type="button" commandfor="master-vehicle-table" command="--sort">GVWR <span class="sort-icon" aria-hidden="true"></span></button>
              </th>
              <th scope="col" data-type="number">
                <button type="button" commandfor="master-vehicle-table" command="--sort">Torque <span class="sort-icon" aria-hidden="true"></span></button>
              </th>
            </tr>
          </thead>
          <tbody>
            ${featuredVehicles
              .map((v) => {
                const realMax = calcRealWorldMaxTrailer(v, 550, 0.13);
                return `<tr data-year="${v.year}" data-brand="${v.brand}" data-tow="${v.maxTowLbs}" data-payload="${v.maxPayloadLbs}">
                  <th scope="row"><a href="/towing/${v.slug}/">${v.year} ${v.brand} ${v.model} — ${v.trim}</a></th>
                  <td>${v.category}</td>
                  <td data-value="${v.maxTowLbs}"><strong>${fmt.format(v.maxTowLbs)} lbs</strong></td>
                  <td data-value="${v.maxPayloadLbs}">${fmt.format(v.maxPayloadLbs)} lbs</td>
                  <td data-value="${realMax}"><strong>${fmt.format(realMax)} lbs</strong></td>
                  <td data-value="${v.gvwrLbs}">${fmt.format(v.gvwrLbs)} lbs</td>
                  <td data-value="${v.torqueLbFt}">${fmt.format(v.torqueLbFt)} lb-ft</td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>
      <div style="margin-block-start:0.75rem;text-align:center;">
        <button type="button" id="btn-load-all-vehicles" class="garage-btn">Show All ${vehicles.length} Vehicles (2015–2026) ↓</button>
      </div>
    </section>

    ${hubPortalSection}
    ${studiesSection}

    ${renderAdUnit('midtool', 'home-mid-ad', 3)}

    <section class="panel deferred-section">
      <h2>Browse Used & New Tow Vehicles by Model Year (2015–2026)</h2>
      <p class="subtitle">75% of RV and boat towers pull with a used truck. Select a model year below to view all factory tow and payload ratings for that year:</p>
      <div class="link-cluster-grid">
        ${years
          .map((y) => {
            const count = vehicles.filter((v) => v.year === y).length;
            return `<a href="/years/${y}/" class="cluster-card">
              <span class="cluster-card-title">${y} Model Year Towing & Payload Chart</span>
              <span class="cluster-card-meta">${count} Trucks & SUVs Tested</span>
            </a>`;
          })
          .join('')}
      </div>
    </section>

    <section class="panel deferred-section">
      <h2>Browse Tow Vehicles by Camper & Trailer Weight Class</h2>
      <p class="subtitle">Select your target loaded trailer weight to see which trucks and SUVs pass both the towing AND payload capacity test:</p>
      <div class="link-cluster-grid">
        ${trailers
          .map(
            (t) => `<a href="/trailers/${t.slug}/" class="cluster-card">
              <span class="cluster-card-title">${t.title}</span>
              <span class="cluster-card-meta">${fmt.format(t.weightLbs)} lbs GTW • ${fmt.format(t.tongueWeightLbs)} lb Tongue (${Math.round(t.tongueRatio * 100)}%)</span>
            </a>`
          )
          .join('')}
      </div>
    </section>

    <section class="panel deferred-section">
      <h2>Popular Head-to-Head Truck & SUV Towing Showdowns</h2>
      <p class="subtitle">Click any matchup to test both vehicles side-by-side on the same dual-rig payload simulator:</p>
      <div class="link-cluster-grid">
        ${comparisonPairs
          .slice(0, 24)
          .map(
            (p) => `<a href="/compare/${p.slug}/" class="cluster-card">
              <span class="cluster-card-title">${p.a.year} ${p.a.brand} ${p.a.model} (${p.a.trim}) vs. ${p.b.year} ${p.b.brand} ${p.b.model} (${p.b.trim})</span>
              <span class="cluster-card-meta">${fmt.format(p.a.maxTowLbs)} vs ${fmt.format(p.b.maxTowLbs)} lbs Tow • ${fmt.format(p.a.maxPayloadLbs)} vs ${fmt.format(p.b.maxPayloadLbs)} lbs Payload</span>
            </a>`
          )
          .join('')}
      </div>
    </section>

    <section class="panel deferred-section">
      <h2>Browse Towing & Payload Charts by Manufacturer</h2>
      <div class="link-cluster-grid">
        ${brands
          .map((b) => {
            const count = vehicles.filter((v) => v.brand === b).length;
            return `<a href="/brands/${slugify(b)}/" class="cluster-card">
              <span class="cluster-card-title">${b} Towing & Payload Directory</span>
              <span class="cluster-card-meta">${count} Model-Year Trims (2015–2026)</span>
            </a>`;
          })
          .join('')}
      </div>
    </section>
  `;

  const html = renderLayout({
    title: `${SITE_NAME} — Truck Towing & Payload + 10 Engineering Sizing Calculators`,
    description: `Compare SAE J2807 towing capacity & yellow door-jamb payload limits across ${vehicles.length} trucks/SUVs (2015–2026), plus interactive calculators for power stations, NEC wire gauge, concrete slabs, mini-splits, tankless GPM, deck spans, roof pitch, solar Voc & tire ratios.`,
    canonicalPath: '',
    breadcrumbs: [],
    schemaJson: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: SITE_NAME,
        alternateName: 'TownMatrix Engineering Calculators',
        url: `${SITE_URL}/`,
        description: 'Interactive SAE J2807 towing/payload, electrical, concrete, HVAC, plumbing, structural lumber, solar, tire, and backup power calculators.',
        hasPart: mountedTools.map((t) => ({
          '@type': 'WebApplication',
          name: t.name,
          url: `${SITE_URL}/${t.slug}/`,
          applicationCategory: 'UtilitiesApplication',
          description: t.summary
        }))
      },
      {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: SITE_NAME,
        url: `${SITE_URL}/`,
        logo: `${SITE_URL}/assets/og-home.png`,
        founder: {
          '@type': 'Person',
          name: 'Prabhnoor Singh',
          alternateName: 'prabhnoor12',
          jobTitle: 'Founder & Lead Developer',
          email: 'mailto:prabhnoorsingh@townmatrix.com',
          url: 'https://github.com/prabhnoor12',
          sameAs: ['https://github.com/prabhnoor12']
        },
        email: 'mailto:prabhnoorsingh@townmatrix.com',
        sameAs: [
          'https://github.com/prabhnoor12/towspec-matrix',
          'https://github.com/prabhnoor12'
        ]
      },
      {
        '@context': 'https://schema.org',
        '@type': 'Dataset',
        name: '2015-2026 SAE J2807 Truck & SUV Towing Capacity and Payload Matrix',
        description: 'Comprehensive specification dataset of towing capacity, payload limits, GVWR, GCWR, and real-world trailer tongue weight compatibility.',
        url: `${SITE_URL}/`,
        license: 'https://creativecommons.org/licenses/by/4.0/',
        isAccessibleForFree: true,
        creator: {
          '@type': 'Organization',
          name: SITE_NAME,
          url: `${SITE_URL}/`
        }
      }
    ],
    mainContent,
    totalPagesCount
  });

  writePage('', html, sitemapUrls);
}

function buildCloudflareEdgeFiles(sitemapUrls, totalPagesCount, studySitemapUrls = []) {
  const subfolderHeaders = mountedTools
    .map(
      (t) => `/${t.slug}/assets/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable

/sitemap-${t.slug}.xml
  ! Cache-Control
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400
  Content-Type: application/xml; charset=utf-8`
    )
    .join('\n\n');

  const headersTxt = `# Cloudflare Workers Static Assets Edge Caching & Security Headers
/*
  Cache-Control: public, max-age=0, must-revalidate
  X-Content-Type-Options: nosniff
  X-Frame-Options: SAMEORIGIN
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()

/assets/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable

/studies/assets/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable

/studies/data/*
  ! Cache-Control
  Cache-Control: public, max-age=86400
  Content-Type: text/csv; charset=utf-8

/sitemap.xml
  ! Cache-Control
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400
  Content-Type: application/xml; charset=utf-8

/sitemap-towing.xml
  ! Cache-Control
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400
  Content-Type: application/xml; charset=utf-8

/sitemap-studies.xml
  ! Cache-Control
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400
  Content-Type: application/xml; charset=utf-8
${subfolderHeaders ? '\n' + subfolderHeaders + '\n' : ''}
/robots.txt
  ! Cache-Control
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400
  Content-Type: text/plain; charset=utf-8

/embed/*
  ! X-Frame-Options
  Content-Security-Policy: frame-ancestors *
`;
  fs.writeFileSync(path.join(DIST_DIR, '_headers'), headersTxt, 'utf8');

  const legacyLines = legacySlugRedirects
    .map((r) => `${r.from} ${r.to} 301\n${r.from.replace(/\/$/, '')} ${r.to} 301`)
    .join('\n');
  const redirectsTxt = `# Redirect legacy or short paths to canonical trailing-slash matrix directories
/index.html / 301
/vehicles/* /towing/:splat/ 301
/trucks/* /towing/:splat/ 301
/campers/* /trailers/:splat/ 301
${legacyLines ? '\n# Historically accurate model-year engine slug redirects\n' + legacyLines + '\n' : ''}`;
  fs.writeFileSync(path.join(DIST_DIR, '_redirects'), redirectsTxt, 'utf8');

  const notFoundHtml = renderLayout({
    title: `404 Page Not Found — ${SITE_NAME}`,
    description: 'Find your truck or SUV towing and payload specifications in our master directory.',
    canonicalPath: '404',
    breadcrumbs: [{ label: 'Home', url: '/' }, { label: '404 Not Found', url: '/404/' }],
    schemaJson: null,
    totalPagesCount,
    noindex: true,
    verifyBadge: false,
    headerBadge: '10-SUITE ENGINEERING',
    activeSuiteTab: '',
    mainContent: `
      <section id="hero-panel" class="panel isolated-widget">
        <span class="brand-badge">404 • SPECIFICATION ENDPOINT NOT FOUND</span>
        <h1>Vehicle or Trailer Page Not Found</h1>
        <p class="subtitle">Use the Quick-Jump search bar at the top or return to the master SAE J2807 towing & payload matrix below:</p>
        <div class="link-cluster-grid">
          <a href="/" class="cluster-card">
            <span class="cluster-card-title">→ Open Master Vehicle Directory (${vehicles.length} Trims)</span>
            <span class="cluster-card-meta">Filter by model year (2015–2026), brand, max tow rating, and payload</span>
          </a>
          <a href="/trailers/5000-lb-single-axle-travel-trailers/" class="cluster-card">
            <span class="cluster-card-title">→ 5,000 lb Compact Travel Trailers</span>
            <span class="cluster-card-meta">Ranked compatibility across all trucks & SUVs</span>
          </a>
          <a href="/trailers/8000-lb-full-size-travel-trailers/" class="cluster-card">
            <span class="cluster-card-title">→ 8,000 lb Full-Size Slide-Out Campers</span>
            <span class="cluster-card-meta">Half-ton payload bottleneck breakdown</span>
          </a>
        </div>
      </section>
    `
  });
  fs.writeFileSync(path.join(DIST_DIR, '404.html'), notFoundHtml, 'utf8');

  const uniqueSitemapUrls = [...new Set(sitemapUrls)];
  const towingSitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${uniqueSitemapUrls.map((u) => `  <url><loc>${u}</loc><lastmod>${BUILD_DATE}</lastmod></url>`).join('\n')}
</urlset>`;
  fs.writeFileSync(path.join(DIST_DIR, 'sitemap-towing.xml'), towingSitemapXml, 'utf8');

  const uniqueStudyUrls = [...new Set(studySitemapUrls)];
  const studiesSitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${uniqueStudyUrls.map((u) => `  <url><loc>${u}</loc><lastmod>${BUILD_DATE}</lastmod></url>`).join('\n')}
</urlset>`;
  fs.writeFileSync(path.join(DIST_DIR, 'sitemap-studies.xml'), studiesSitemapXml, 'utf8');

  const childSitemaps = [
    `${SITE_URL}/sitemap-towing.xml`,
    `${SITE_URL}/sitemap-studies.xml`,
    ...mountedTools.map((t) => `${SITE_URL}/sitemap-${t.slug}.xml`)
  ];
  const sitemapIndexXml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${childSitemaps.map((loc) => `  <sitemap><loc>${loc}</loc><lastmod>${BUILD_DATE}</lastmod></sitemap>`).join('\n')}
</sitemapindex>`;
  fs.writeFileSync(path.join(DIST_DIR, 'sitemap.xml'), sitemapIndexXml, 'utf8');

  const robotsTxt = `User-agent: *
Allow: /
Disallow: /*?*
Sitemap: ${SITE_URL}/sitemap.xml
`;
  fs.writeFileSync(path.join(DIST_DIR, 'robots.txt'), robotsTxt, 'utf8');

  // Placeholder ads.txt ready for Google AdSense / Mediavine / Raptive publisher ID
  const adsTxt = `# TownMatrix.com Authorized Digital Sellers (IAB ads.txt)
# Replace pub-0000000000000000 with your live Google AdSense Publisher ID upon approval:
# google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0
`;
  fs.writeFileSync(path.join(DIST_DIR, 'ads.txt'), adsTxt, 'utf8');

  // High-Contrast SERP SVG Favicon + Installable PWA Manifest
  const faviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#0f172a"/><rect x="4" y="4" width="56" height="56" rx="10" fill="none" stroke="#38bdf8" stroke-width="3"/><text x="32" y="41" text-anchor="middle" fill="#fbbf24" font-family="monospace,sans-serif" font-size="26" font-weight="900">TM</text></svg>`;
  fs.writeFileSync(path.join(DIST_DIR, 'favicon.svg'), faviconSvg, 'utf8');

  const manifestJson = JSON.stringify({
    name: 'TownMatrix — Truck & RV Towing Payload Calculator',
    short_name: 'TownMatrix',
    start_url: '/',
    display: 'standalone',
    background_color: '#0f172a',
    theme_color: '#1d4ed8',
    icons: [{ src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' }]
  }, null, 2);
  fs.writeFileSync(path.join(DIST_DIR, 'manifest.json'), manifestJson, 'utf8');

  // 5. Support Cloudflare Workers Static Assets deploy from both root (/) and dist/ working directory
  const distWranglerJson = JSON.stringify(
    {
      name: 'townmatrix',
      compatibility_date: '2026-11-01',
      assets: {
        directory: './',
        html_handling: 'force-trailing-slash',
        not_found_handling: '404-page'
      }
    },
    null,
    2
  );
  fs.writeFileSync(path.join(DIST_DIR, 'wrangler.jsonc'), distWranglerJson, 'utf8');
  fs.writeFileSync(path.join(DIST_DIR, '.assetsignore'), 'wrangler.jsonc\nsrc\n', 'utf8');
  ensureDir(path.join(DIST_DIR, 'src'));
  fs.writeFileSync(
    path.join(DIST_DIR, 'src', 'build.js'),
    'console.log("[TownMatrix] Static files already pre-built in dist/ — proceeding to Cloudflare deploy.");\n',
    'utf8'
  );
}

function buildCompliancePages(sitemapUrls, totalPagesCount) {
  const fleet2026Count = vehicles.filter((v) => v.year === 2026).length;
  const aboutSidebarHtml = `
    <div class="panel" style="margin:0;">
      <h3 style="margin-block-start:0;">Founder &amp; Maintainer</h3>
      <p style="font-size:0.84rem;margin:0 0 0.65rem;"><strong>Prabhnoor Singh</strong><br><span style="color:var(--text-muted);">Founder &amp; Lead Developer</span></p>
      <ul style="padding-inline-start:1.1rem;margin:0 0 1rem;font-size:0.82rem;display:grid;gap:0.35rem;">
        <li><a href="mailto:prabhnoorsingh@townmatrix.com">✉️ prabhnoorsingh@townmatrix.com</a></li>
        <li><a href="https://github.com/prabhnoor12" rel="noopener" target="_blank">💻 GitHub: @prabhnoor12 ↗</a></li>
        <li><a href="https://github.com/prabhnoor12/towspec-matrix" rel="noopener" target="_blank">📦 Open Source Repo ↗</a></li>
        <li><a href="/contact/">📬 Press &amp; Data Desk →</a></li>
      </ul>
      <h3 style="margin-block-start:0;">Open-Data Research (CC BY 4.0)</h3>
      <ul style="padding-inline-start:1.1rem;margin:0 0 1rem;font-size:0.82rem;display:grid;gap:0.35rem;">
        <li><a href="/studies/half-ton-payload-gap/">🚛 2026 Payload Gap Study</a></li>
        <li><a href="/studies/50-state-tankless-winter-trap/">🚿 50-State Tankless Trap (2027)</a></li>
        <li><a href="/studies/power-station-surge-survival/">🔋 80-Unit Power Surge Audit</a></li>
        <li><a href="/embed/">&lt;/&gt; 7 Free Embed Widgets</a></li>
      </ul>
      <h3 style="margin-block-start:0;">All 10 Engineering Suites</h3>
      <ul style="padding-inline-start:1.1rem;margin:0;font-size:0.8rem;display:grid;gap:0.28rem;">
        <li><a href="/">🚛 Towing &amp; Payload (${vehicles.length} Trims)</a></li>
        <li><a href="/wattsurge/">🔋 WattSurgeMatrix</a></li>
        <li><a href="/wiresize/">⚡ WireSizeMatrix</a></li>
        <li><a href="/tankless/">🚿 TanklessGPMMatrix</a></li>
        <li><a href="/solar/">☀️ SolarArrayMatrix</a></li>
        <li><a href="/slabyard/">🧱 SlabYardMatrix</a></li>
        <li><a href="/minisplit/">❄️ MiniSplitBTUMatrix</a></li>
        <li><a href="/deckspan/">🪵 DeckSpanMatrix</a></li>
        <li><a href="/roofpitch/">🏠 RoofPitchMatrix</a></li>
        <li><a href="/tires/">🛞 TireRatioMatrix</a></li>
      </ul>
    </div>`;

  // 1. About & Engineering Methodology Page
  writePage(
    'about',
    renderLayout({
      title: `About ${SITE_NAME} — Founder Prabhnoor Singh, Engineering Methodology & Standards`,
      description: `Founded by Prabhnoor Singh (github.com/prabhnoor12). How ${SITE_NAME} models real-world towing payload, NEC electrical wire sizing, ACI concrete yields, IRC deck spans, solar cold-Voc, tankless GPM, and motor surge physics across 10 open calculators.`,
      canonicalPath: 'about',
      breadcrumbs: [{ label: 'Home', url: '/' }, { label: 'Methodology & About', url: '/about/' }],
      schemaJson: {
        '@context': 'https://schema.org',
        '@type': 'AboutPage',
        name: `About ${SITE_NAME}`,
        url: `${SITE_URL}/about/`,
        mainEntity: {
          '@type': 'Organization',
          name: SITE_NAME,
          url: `${SITE_URL}/`,
          email: 'mailto:prabhnoorsingh@townmatrix.com',
          founder: {
            '@type': 'Person',
            name: 'Prabhnoor Singh',
            alternateName: 'prabhnoor12',
            jobTitle: 'Founder & Lead Developer',
            email: 'mailto:prabhnoorsingh@townmatrix.com',
            url: 'https://github.com/prabhnoor12',
            sameAs: ['https://github.com/prabhnoor12']
          },
          sameAs: [
            'https://github.com/prabhnoor12/towspec-matrix',
            'https://github.com/prabhnoor12'
          ]
        }
      },
      totalPagesCount,
      verifyBadge: '10-Suite Engineering Standards &amp; Codebook Verified',
      headerBadge: '10-SUITE ENGINEERING',
      headerMode: 'research',
      activeSuiteTab: '',
      customSidebarHtml: aboutSidebarHtml,
      footerTitle: `${SITE_NAME} — Independent 10-Suite Engineering Calculators &amp; Open Data Studies`,
      footerDesc: 'Founded and maintained by Prabhnoor Singh. Client-side, zero-paywall sizing calculators and CC BY 4.0 benchmark research compiled directly from SAE J2807, NEC 2023, ACI 318, IRC R507, ACCA Manual J, USGS, and OEM engineering tables.',
      mainContent: `
        <article id="hero-panel" class="panel isolated-widget">
          <span class="brand-badge">ENGINEERING STANDARDS, FOUNDER &amp; METHODOLOGY</span>
          <h1>About ${SITE_NAME}: Open Engineering Calculators &amp; Codebook Standards</h1>
          <p class="subtitle">Why marketing brochure specs routinely hide the real limiting bottleneck—and how ${SITE_NAME} builds transparent, client-side sizing calculators directly from published technical standards.</p>

          <h2>1. Founder &amp; Maintainer</h2>
          <div class="press-desk-box" style="margin:0.5rem 0 0.9rem;">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:0.75rem;">
              <div>
                <div style="font-size:1.05rem;font-weight:800;color:var(--text);">Prabhnoor Singh</div>
                <div style="font-family:var(--font-mono);font-size:0.78rem;color:var(--text-muted);margin-top:0.15rem;">Founder, Lead Developer &amp; Data Maintainer — ${SITE_NAME}</div>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:0.45rem;">
                <a href="mailto:prabhnoorsingh@townmatrix.com" class="garage-btn" style="text-decoration:none;font-size:0.78rem;">✉️ prabhnoorsingh@townmatrix.com</a>
                <a href="https://github.com/prabhnoor12" rel="noopener" target="_blank" class="preset-btn" style="text-decoration:none;font-size:0.78rem;">💻 github.com/prabhnoor12 ↗</a>
              </div>
            </div>
            <p style="margin:0.65rem 0 0;"><strong>${SITE_NAME}</strong> is founded, engineered, and maintained by <strong>Prabhnoor Singh</strong> (<a href="https://github.com/prabhnoor12" rel="noopener" target="_blank">github.com/prabhnoor12</a>), an independent software developer building reproducible, zero-paywall engineering calculators and open benchmark datasets. Every calculator on <strong>${SITE_URL}</strong> runs 100% locally in your browser with visible formulas—so homeowners, RV owners, journalists, and tradespeople can audit every intermediate calculation instead of trusting a black-box result.</p>
          </div>

          <h2>2. Editorial Principles &amp; How We Audit Numbers</h2>
          <ul>
            <li><strong>Zero Sponsored Bias:</strong> Rankings, calculators, and pass/fail verdicts are computed deterministically from published codebooks and OEM specification sheets—manufacturers cannot pay to alter a formula or rating.</li>
            <li><strong>Brochure vs. Real-World Bottleneck Focus:</strong> Every suite models the hidden constraint that marketing brochures omit—such as GVWR door-jamb payload running out before Max Tow, January groundwater ΔT collapsing electric tankless GPM, NEC 690.7 freezing-morning solar Voc spikes, or 3×–5× locked-rotor motor surges tripping portable power stations.</li>
            <li><strong>Auditable Open Code &amp; Datasets:</strong> Every research study publishes its exact formula, high-resolution chart (PNG), and full raw dataset (CSV) under <strong>CC BY 4.0</strong>, with build source hosted publicly on <a href="https://github.com/prabhnoor12/towspec-matrix" rel="noopener" target="_blank">GitHub (prabhnoor12/towspec-matrix)</a>.</li>
          </ul>

          <h2>3. Published Technical Standards &amp; Codebook Reference Table</h2>
          <div class="table-wrapper">
            <table>
              <thead><tr><th>Calculator Suite</th><th>Primary Technical Standards &amp; Reference Sources</th><th>Real-World Bottleneck Modeled</th></tr></thead>
              <tbody>
                <tr><th scope="row"><a href="/">Towing &amp; Payload</a></th><td>SAE J2807, OEM Towing Guides (${vehicles.length} trims, 2015–2026)</td><td>GVWR door-jamb payload running out before brochure Max Tow</td></tr>
                <tr><th scope="row"><a href="/wattsurge/">WattSurge</a></th><td>Locked-Rotor Amperage (LRA) motor physics, 85% AC inverter efficiency</td><td>3×–5× inductive motor surge tripping undersized power stations</td></tr>
                <tr><th scope="row"><a href="/wiresize/">WireSize</a></th><td>NEC 2023 (NFPA 70) Table 310.16, 210.19, 250.122 &amp; Ch. 9 Annex C</td><td>3% voltage drop, 125% continuous load &amp; 40% conduit fill</td></tr>
                <tr><th scope="row"><a href="/tankless/">TanklessGPM</a></th><td>DOE UEF ratings, USGS 50-state January groundwater thermal data &amp; NEC 2023</td><td>Winter ΔT flow collapse &amp; 120A–160A electric panel overload</td></tr>
                <tr><th scope="row"><a href="/solar/">SolarArray</a></th><td>NEC 690.7 cold-weather Voc correction &amp; NEC 690.9 string fusing</td><td>Freezing morning Voc spikes frying 100V–150V MPPT controllers</td></tr>
                <tr><th scope="row"><a href="/slabyard/">SlabYard</a></th><td>ACI 318 concrete yield tables &amp; regional ready-mix short-load pricing</td><td>80 lb bag labor vs. ready-mix truck break-even &amp; rebar grids</td></tr>
                <tr><th scope="row"><a href="/minisplit/">MiniSplitBTU</a></th><td>ACCA Manual J load factors &amp; ASHRAE climate-zone multipliers</td><td>Oversized short-cycling &amp; uninsulated garage ceiling-height loads</td></tr>
                <tr><th scope="row"><a href="/deckspan/">DeckSpan</a></th><td>IRC Table R507.6 / R507.5 &amp; NDS structural wood span tables</td><td>Species/grade joist &amp; beam deflection and cantilever limits</td></tr>
                <tr><th scope="row"><a href="/roofpitch/">RoofPitch</a></th><td>NRCA geometric slope multipliers &amp; shingle/metal waste factors</td><td>Steep-slope area growth &amp; low-slope exposed-fastener leak traps</td></tr>
                <tr><th scope="row"><a href="/tires/">TireRatio</a></th><td>Tire &amp; Rim Association (TRA) sizing &amp; ST Load Range C–H tables</td><td>Effective axle gear ratio loss &amp; trailer tire speed/load caps</td></tr>
              </tbody>
            </table>
          </div>

          <h2>4. Original Open-Data Research Studies (CC BY 4.0)</h2>
          <p>In addition to interactive calculators, ${SITE_NAME} publishes reproducible quantitative audits in our <a href="/studies/">Research Studies Hub →</a>—including our ${fleet2026Count}-vehicle <a href="/studies/half-ton-payload-gap/">2026 Payload Gap Study</a>, <a href="/studies/50-state-tankless-winter-trap/">50-State Tankless Winter Trap Report (2027 Edition)</a>, and <a href="/studies/power-station-surge-survival/">80-Unit Power Station Surge Audit</a>—each complete with 1600×920 downloadable PNG charts and raw CSV datasets licensed openly under CC BY 4.0 for journalists, educators, and trade writers.</p>

          <h2>5. Corrections, Direct Contact &amp; Safety Scope</h2>
          <p>${SITE_NAME} is an independent engineering reference, not a licensed PE stamping service or local building inspector (AHJ). Physical vehicle options, local NEC/IRC amendments, and site conditions vary—always confirm your physical yellow door-jamb sticker, manufacturer installation manual, and local permitting authority before towing, wiring, or building.</p>
          <p>Spot a trim update, formula question, or press request? Reach founder <strong>Prabhnoor Singh</strong> directly at <a href="mailto:prabhnoorsingh@townmatrix.com"><strong>prabhnoorsingh@townmatrix.com</strong></a>, open an issue on <a href="https://github.com/prabhnoor12" rel="noopener" target="_blank">github.com/prabhnoor12</a>, or visit our <a href="/contact/">Contact &amp; Press Desk →</a>.</p>
        </article>
      `
    }),
    sitemapUrls
  );

  // 2. Privacy Policy Page (Mandatory for Google AdSense / Mediavine / Raptive Approval)
  writePage(
    'privacy-policy',
    renderLayout({
      title: `Privacy Policy & Cookie Disclosure — ${SITE_NAME}`,
      description: `Privacy Policy, Google AdSense DART cookie disclosure, and GDPR/CCPA data protection terms for ${SITE_NAME} (${SITE_URL}).`,
      canonicalPath: 'privacy-policy',
      breadcrumbs: [{ label: 'Home', url: '/' }, { label: 'Privacy Policy', url: '/privacy-policy/' }],
      schemaJson: null,
      totalPagesCount,
      verifyBadge: false,
      headerBadge: '10-SUITE ENGINEERING',
      activeSuiteTab: '',
      footerTitle: `${SITE_NAME} — Independent 10-Suite Engineering Calculators &amp; Open Data Studies`,
      footerDesc: 'Client-side, zero-paywall engineering calculators and CC BY 4.0 open research datasets.',
      mainContent: `
        <article id="hero-panel" class="panel isolated-widget">
          <span class="brand-badge">LEGAL &amp; PRIVACY COMPLIANCE</span>
          <h1>Privacy Policy &amp; Cookie Disclosure</h1>
          <p class="subtitle">Last Updated: December 2026 • Applicable to <strong>${SITE_URL}</strong></p>
          <h2>1. Client-Side Calculation Privacy</h2>
          <p>All calculations across ${SITE_NAME}—including towing/payload simulators and all engineering, electrical, concrete, HVAC, solar, deck, roof, plumbing, tire, and power-station calculators under <strong>${SITE_URL}</strong>—execute 100% locally inside your web browser. Inputs and saved local project lists are never transmitted to or stored on a backend server.</p>
          <h2>2. Google AdSense & Third-Party Advertising Cookies</h2>
          <p>Third-party vendors, including Google, use cookies (such as the DoubleClick DART cookie) to serve ads based on a user's prior visits to ${SITE_URL} or other websites on the internet. Google's use of advertising cookies enables it and its partners to serve personalized or non-personalized ads to our visitors.</p>
          <ul>
            <li>Users may opt out of personalized advertising by visiting <a href="https://myadcenter.google.com/" rel="nofollow noopener" target="_blank">Google Ads Settings</a>.</li>
            <li>Alternatively, you can opt out of third-party vendor cookies for personalized advertising by visiting <a href="https://optout.aboutads.info/" rel="nofollow noopener" target="_blank">www.aboutads.info</a>.</li>
          </ul>
          <h2>3. Log Files, LocalStorage & Analytics</h2>
          <p>${SITE_NAME} uses standard edge CDN log files (via Cloudflare) and browser <code>localStorage</code> solely to remember your optional Light/Dark theme override preference.</p>
        </article>
      `
    }),
    sitemapUrls
  );

  // 3. Terms of Use & Towing Safety Disclaimer
  writePage(
    'terms',
    renderLayout({
      title: `Terms of Use & Towing Safety Disclaimer — ${SITE_NAME}`,
      description: `Terms of Use and mandatory VIN door-jamb GVWR/payload verification disclaimer for ${SITE_NAME}.`,
      canonicalPath: 'terms',
      breadcrumbs: [{ label: 'Home', url: '/' }, { label: 'Terms & Safety Disclaimer', url: '/terms/' }],
      schemaJson: null,
      totalPagesCount,
      verifyBadge: false,
      headerBadge: '10-SUITE ENGINEERING',
      activeSuiteTab: '',
      footerTitle: `${SITE_NAME} — Independent 10-Suite Engineering Calculators &amp; Open Data Studies`,
      footerDesc: 'Client-side, zero-paywall engineering calculators and CC BY 4.0 open research datasets.',
      mainContent: `
        <article id="hero-panel" class="panel isolated-widget">
          <span class="brand-badge">SAFETY & LIABILITY DISCLAIMER</span>
          <h1>Terms of Use & Towing Safety Disclaimer</h1>
          <p class="subtitle">Important legal and safety notice regarding factory towing ratings vs. VIN-specific vehicle equipment.</p>
          <h2>1. Engineering Reference &amp; Physical Verification Requirement</h2>
          <p>All specifications, code tables, and calculations provided across ${SITE_NAME} (including towing/GVWR charts, NEC electrical wire sizing, ACI concrete yields, IRC deck spans, HVAC BTU loads, solar cold-Voc limits, tankless GPM sizing, roof takeoffs, tire ratios, and inverter surge ratings) are for informational and educational reference only. Always verify your vehicle's physical yellow door-jamb sticker, local AHJ building/electrical codes, manufacturer installation manuals, and licensed professional engineering sign-off before towing, wiring, or building.</p>
          <h2>2. Limitation of Liability</h2>
          <p>${SITE_NAME} makes no warranties regarding completeness or applicability to site-specific conditions and assumes zero liability for equipment damage, code inspection failures, or incidents.</p>
        </article>
      `
    }),
    sitemapUrls
  );

  // 4. Contact & Data Correction Request Page
  writePage(
    'contact',
    renderLayout({
      title: `Contact & Specification Correction — ${SITE_NAME}`,
      description: `Contact the ${SITE_NAME} editorial and engineering data team to report a trim specification update or advertising inquiry.`,
      canonicalPath: 'contact',
      breadcrumbs: [{ label: 'Home', url: '/' }, { label: 'Contact Us', url: '/contact/' }],
      schemaJson: null,
      totalPagesCount,
      verifyBadge: false,
      headerBadge: 'PRESS &amp; DATA DESK',
      headerMode: 'research',
      activeSuiteTab: '',
      customSidebarHtml: aboutSidebarHtml,
      footerTitle: `${SITE_NAME} — Editorial, Press &amp; Engineering Data Desk`,
      footerDesc: 'Direct press contact for TownMatrix open-data research studies, custom dataset exports, embeddable widgets, and specification updates.',
      mainContent: `
        <article id="hero-panel" class="panel isolated-widget">
          <span class="brand-badge">EDITORIAL, PRESS &amp; DATA DESK</span>
          <h1>Contact ${SITE_NAME}</h1>
          <p class="subtitle">Journalist seeking custom CSV cuts or commentary on our research studies, webmaster requesting a custom widget embed, or submitting an OEM specification update?</p>
          <h2>1. Direct Founder &amp; Editorial Contact</h2>
          <p>Reach founder &amp; lead developer <strong>Prabhnoor Singh</strong> directly at <a href="mailto:prabhnoorsingh@townmatrix.com"><strong>prabhnoorsingh@townmatrix.com</strong></a> or on GitHub at <a href="https://github.com/prabhnoor12" rel="noopener" target="_blank"><strong>github.com/prabhnoor12</strong></a>.</p>
          <h2>2. Press, Journalists &amp; Research Study Inquiries</h2>
          <p>For media commentary, custom regional/brand dataset cuts from our <a href="/studies/">CC BY 4.0 Research Studies</a>, or high-resolution press charts, email <a href="mailto:prabhnoorsingh@townmatrix.com"><strong>prabhnoorsingh@townmatrix.com</strong></a> or our editorial desk at <a href="mailto:press@townmatrix.com"><strong>press@townmatrix.com</strong></a>.</p>
          <h2>3. Specification &amp; Door-Jamb Data Submissions</h2>
          <p>To submit a verified VIN door-jamb payload photo or request an additional vehicle/equipment specification for our next build release, email: <a href="mailto:data@townmatrix.com"><strong>data@townmatrix.com</strong></a></p>
          <h2>4. Partnerships, Embeds &amp; General Inquiries</h2>
          <p>For dealership/contractor calculator embeds (<a href="/embed/">see all 7 free widgets →</a>) or direct sponsorship inquiries on ${SITE_URL}, contact: <a href="mailto:contact@townmatrix.com"><strong>contact@townmatrix.com</strong></a></p>
        </article>
      `
    }),
    sitemapUrls
  );
}

function buildDedicatedToolPages(sitemapUrls, totalPagesCount) {
  const datasetCreator = { '@type': 'Organization', name: SITE_NAME, url: `${SITE_URL}/` };
  const renderToolFaqs = (title, items) => `
        <section class="panel deferred-section" aria-label="Frequently Asked Questions">
          <h2>${title}</h2>
          <div class="faq-list">
            ${items
              .map(
                (q) =>
                  `<details open style="margin-block-end:0.65rem;padding:0.65rem 0.8rem;border:1px solid var(--border-strong);background:var(--surface-alt);"><summary style="font-weight:700;cursor:pointer;">${q.name}</summary><p style="margin:0.45rem 0 0;font-size:0.88rem;">${q.acceptedAnswer.text}</p></details>`
              )
              .join('')}
          </div>
        </section>`;

  // TOOL 1: CAT Scale Weigh-Station Ticket & Axle Weight Calculator (/tools/cat-scale-calculator/)
  const catFaqs = [
    {
      '@type': 'Question',
      name: 'How do you calculate exact trailer tongue weight from a CAT Scale ticket?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Subtract your unhitched Truck Only Total Weight (Steer + Drive with the exact same passengers and cargo aboard) from your hitched Truck Weight (Pad 1 Steer + Pad 2 Drive). The difference equals the true static tongue weight transferred onto your tow vehicle, including the hitch head.'
      }
    },
    {
      '@type': 'Question',
      name: 'What is the ideal Weight Distribution Hitch (WDH) front-axle restoration percentage?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Most truck OEMs (including Ford and GM) target restoring 50% to 100% of the unloaded front steer-axle weight that lifted off the front tires when the trailer was dropped onto the ball. Restoring under 25% leaves steering light and sway-prone; exceeding 100% over-tensions spring bars and risks bending the trailer A-frame.'
      }
    },
    {
      '@type': 'Question',
      name: 'What is the safe tongue weight percentage for a bumper-pull travel trailer?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Bumper-pull travel trailers should carry 12% to 15% of total loaded trailer weight (GTW) on the tongue. Dropping below 10% induces violent highway fishtailing when passing semi-trucks, while exceeding 15% rapidly exhausts your truck rear axle rating (RAWR) and payload limit.'
      }
    }
  ];
  writePage(
    'tools/cat-scale-calculator',
    renderLayout({
      title: `CAT Scale Weight Calculator: Steer, Drive & Trailer Axle + WDH Verification — ${SITE_NAME}`,
      description: `Enter your 3 CAT Scale ticket weights (Steer Axle, Drive Axle, Trailer Axle) to check legal GVWR, GCWR, FAWR, RAWR, tongue weight percentage, and Weight Distribution Hitch restoration.`,
      canonicalPath: 'tools/cat-scale-calculator',
      breadcrumbs: [
        { label: 'Home', url: '/' },
        { label: 'Towing Tools', url: '/tools/cat-scale-calculator/' },
        { label: 'CAT Scale Ticket Calculator', url: '/tools/cat-scale-calculator/' }
      ],
      schemaJson: [
        { '@context': 'https://schema.org', '@type': 'WebApplication', name: 'CAT Scale Weigh-Station Axle Weight Calculator', url: `${SITE_URL}/tools/cat-scale-calculator/`, applicationCategory: 'UtilitiesApplication' },
        { '@context': 'https://schema.org', '@type': 'Dataset', name: 'CAT Scale Axle & WDH Verification Matrix', description: 'Interactive truck and travel trailer CAT Scale weigh-station axle compliance calculator.', url: `${SITE_URL}/tools/cat-scale-calculator/`, isAccessibleForFree: true, license: 'https://creativecommons.org/licenses/by/4.0/', creator: datasetCreator },
        { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: catFaqs }
      ],
      totalPagesCount,
      mainContent: `
        <article id="hero-panel" class="panel isolated-widget">
          <span class="brand-badge">SAE J2807 WEIGH-STATION AUDIT</span>
          <h1>CAT Scale Ticket &amp; Axle Weight Distribution Calculator</h1>
          <p class="subtitle">Weighed your loaded truck &amp; camper at a truck stop? Enter your 3 CAT Scale ticket pads below (plus your unloaded truck weight) to verify <strong>GVWR, GCWR, Rear Axle (RAWR), Tongue Weight %, and WDH front-axle restoration</strong>.</p>
          <div id="cat-scale-rig-badge" style="font-family:var(--font-mono);font-size:0.82rem;font-weight:700;margin-block-end:0.6rem;"></div>

          <section id="tool-cat-scale">
            <div class="tool-input-grid">
              <div class="tool-field"><label for="cs-steer">Pad 1: Steer Axle Loaded (lbs)</label><input id="cs-steer" type="number" min="1500" max="9000" value="3180"></div>
              <div class="tool-field"><label for="cs-drive">Pad 2: Drive / Rear Axle Loaded (lbs)</label><input id="cs-drive" type="number" min="1500" max="11000" value="3640"></div>
              <div class="tool-field"><label for="cs-trailer">Pad 3: Trailer Axles Loaded (lbs)</label><input id="cs-trailer" type="number" min="500" max="25000" value="6420"></div>
              <div class="tool-field"><label for="cs-truck-only">Truck Only Total Weight (No Trailer, lbs)</label><input id="cs-truck-only" type="number" min="3000" max="12000" value="5880"></div>
              <div class="tool-field"><label for="cs-gvwr">Truck Door-Sticker GVWR (lbs)</label><input id="cs-gvwr" type="number" min="4000" max="16000" value="7050"></div>
              <div class="tool-field"><label for="cs-rawr">Truck Rear Axle Rating RAWR (lbs)</label><input id="cs-rawr" type="number" min="2500" max="11000" value="3800"></div>
              <div class="tool-field"><label for="cs-gcwr">Truck Max GCWR (lbs)</label><input id="cs-gcwr" type="number" min="8000" max="40000" value="16200"></div>
              <div class="tool-field"><label for="cs-steer-unloaded">Truck Steer Axle Unloaded (Optional WDH Check)</label><input id="cs-steer-unloaded" type="number" min="1500" max="8000" value="3260"></div>
            </div>

            <div class="verdict-banner" id="cs-verdict" data-status="safe" role="status" aria-live="polite">
              <div class="verdict-title"><span id="cs-verdict-title">Evaluating CAT Scale Compliance...</span><span class="badge badge-safe" id="cs-verdict-badge">READY</span></div>
              <p id="cs-verdict-desc" style="margin:0;font-size:0.88rem;"></p>
            </div>

            <div class="spec-kpi-grid">
              <div class="kpi-box highlight"><span class="kpi-label">Actual Tongue Weight</span><span class="kpi-value" id="cs-out-tongue">--</span><span class="kpi-sub" id="cs-out-tongue-pct">--% of trailer</span></div>
              <div class="kpi-box"><span class="kpi-label">Total Trailer Weight</span><span class="kpi-value" id="cs-out-gtw">--</span><span class="kpi-sub">Trailer Axles + Tongue</span></div>
              <div class="kpi-box"><span class="kpi-label">Truck GVWR Headroom</span><span class="kpi-value" id="cs-out-gvwr">--</span><span class="kpi-sub">Steer + Drive vs GVWR</span></div>
              <div class="kpi-box"><span class="kpi-label">Rear Axle (RAWR) Margin</span><span class="kpi-value" id="cs-out-rawr">--</span><span class="kpi-sub" id="cs-out-wdh">WDH Check</span></div>
            </div>

            <div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-block-top:0.6rem;">
              <button type="button" id="btn-save-cat-ticket" class="garage-btn">📌 Save CAT Scale Ticket</button>
              <button type="button" onclick="window.print()" class="preset-btn">⎙ Print Scale Audit</button>
            </div>
            <div id="cat-ticket-history" style="margin-block-start:1rem;"></div>
          </section>
        </article>

        <section class="panel deferred-section">
          <h2>How to Weigh Your Truck &amp; RV on a 3-Pad CAT Scale (3-Pass Method)</h2>
          <p>Brochure dry weights ignore propane tanks, dual 12V/LiFePO4 batteries, dealer options, fresh water (8.34 lbs/gal), and family gear. A 15-minute, \$14 CAT Scale weigh-in at any Love's, Pilot, or Flying J truck stop gives you indisputable real-world axle loads. Use the <strong>Weigh My Truck</strong> app so you never need to leave the cab:</p>
          <ol style="display:grid;gap:0.45rem;">
            <li><strong>Pass 1 — Hitched With WDH Engaged (Normal Road Trim):</strong> Pull onto the 3 platform pads so your truck front tires sit on <strong>Pad 1 (Steer Axle)</strong>, truck rear tires sit on <strong>Pad 2 (Drive Axle)</strong>, and trailer tires sit on <strong>Pad 3 (Trailer Axles)</strong>. Keep fuel full and all normal passengers/gear inside.</li>
            <li><strong>Pass 2 — Hitched With WDH Bars Dropped (Optional WDH Audit):</strong> Pull off, unhook the spring bars (trailer still resting on the hitch ball), and reweigh (reweighs cost ~\$4). Comparing Pass 1 vs. Pass 2 steer axle weight reveals exactly how many pounds your Weight Distribution Hitch is restoring back onto the front steering tires.</li>
            <li><strong>Pass 3 — Truck Only (Unhitched):</strong> Drop the trailer in the parking lot and weigh the loaded truck alone (same passengers, fuel, and bed cargo, keeping the WDH shank in the receiver). This gives your true <strong>Truck Only Weight</strong> and <strong>Unloaded Steer Axle Weight</strong>.</li>
          </ol>

          <h3>Worked Real-World CAT Scale Example (Half-Ton 4×4 + 28-Foot Bunkhouse)</h3>
          <p>Consider a 2024 half-ton Crew Cab (7,050 lb GVWR / 3,800 lb RAWR / 16,200 lb GCWR) pulling a 7,360 lb loaded travel trailer:</p>
          <pre style="background:var(--surface-alt);border:1px solid var(--border-strong);padding:0.75rem;overflow-x:auto;font-family:var(--font-mono);font-size:0.82rem;">Pass 1 (Hitched w/ WDH):  Steer = 3,180 lbs | Drive = 3,640 lbs | Trailer Axles = 6,420 lbs
Pass 3 (Truck Only):      Steer = 3,260 lbs | Drive = 2,620 lbs | Total Truck = 5,880 lbs

1. Actual Tongue Weight  = (3,180 + 3,640) - 5,880 = 940 lbs
2. True Loaded Trailer   = 6,420 + 940             = 7,360 lbs GTW
3. Tongue Weight Ratio   = 940 ÷ 7,360             = 12.8% (Ideal 12%–15% anti-sway zone)
4. Truck GVWR Margin     = 7,050 - 6,820           = +230 lbs legal headroom
5. Rear Axle (RAWR)      = 3,800 - 3,640           = +160 lbs margin (closest bottleneck!)
6. Steer Axle Deficit    = 3,260 - 3,180           = -80 lbs (WDH restoring ~75% — dial 1 washer tighter if needed)</pre>
          <p>Notice why weighing matters: even though this truck advertises an 11,500+ lb brochure tow rating, its <strong>Rear Axle (RAWR)</strong> has only <strong>160 lbs of margin left</strong> at 7,360 lbs GTW. Adding a 180 lb generator to the tailgate bed would legally overload the rear axle tires and bearings before ever approaching Max Tow.</p>

          <h3>4 Common CAT Scale &amp; WDH Adjustment Mistakes</h3>
          <ul>
            <li><strong>Forgetting Trailer Tire Load Limits:</strong> Compare Pad 3 against the sum of your ST trailer tire sidewall cold-inflation max loads — never just the trailer axle stamp.</li>
            <li><strong>Over-Tensioning Spring Bars Past 100% FALR:</strong> Cranking bars until front fender height drops lower than unloaded unloads the truck rear axle unevenly and puts extreme bending stress on the camper tongue frame.</li>
            <li><strong>Weighing With Empty Holding Tanks:</strong> 40 gallons of fresh water weighs <strong>334 lbs</strong> — if the tank sits ahead of the trailer axles, it adds ~250+ lbs straight to tongue weight.</li>
            <li><strong>Ignoring Tire Sidewall Speed Ratings:</strong> Standard Load Range C/D ST trailer tires are often speed-capped at 65–75 MPH; verify your <a href="/tires/">ST Trailer Tire Load Range on TireRatioMatrix →</a>.</li>
          </ul>
        </section>
        ${renderToolFaqs('Frequently Asked Questions — CAT Scale & WDH Verification', catFaqs)}
      `
    }),
    sitemapUrls
  );

  // TOOL 2: SAE J2807 Altitude & Mountain Grade Towing Derating (/tools/altitude-mountain-towing/)
  const altFaqs = [
    {
      '@type': 'Question',
      name: 'How much towing capacity does a truck lose at high altitude?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Naturally aspirated gas V8 and V6 engines lose roughly 3% of horsepower and torque per 1,000 feet of elevation—equaling a 21% to 33% power loss crossing 7,000 to 11,000 ft Rockies passes. Modern turbocharged gas (EcoBoost, Hurricane, i-FORCE) and turbo-diesel engines compensate with boost, losing roughly 0.8% to 1.0% per 1,000 ft.'
      }
    },
    {
      '@type': 'Question',
      name: 'Why does SAE J2807 test trucks on the Davis Dam 6% grade?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'The SAE J2807 Davis Dam test forces every tow vehicle to pull its full rated load up an 11.4-mile, 6% desert grade in 100°F+ ambient heat with the air conditioning blasting at max cold while maintaining at least 40 MPH (35 MPH for duallys) without overheating coolant, engine oil, or transmission fluid.'
      }
    },
    {
      '@type': 'Question',
      name: 'What is a safe automatic transmission temperature when towing up a mountain pass?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Normal towing transmission fluid temperature (TFT) sits between 185°F and 215°F. Sustained climbs between 220°F and 230°F warrant downshifting one gear manually to lock the torque converter and spin the cooling fan faster; exceeding 240°F risks rapid synthetic ATF oxidation and clutch glazing.'
      }
    }
  ];
  writePage(
    'tools/altitude-mountain-towing',
    renderLayout({
      title: `High-Altitude & Mountain Grade Towing Derating Calculator (SAE J2807) — ${SITE_NAME}`,
      description: `Calculate real horsepower and towing capacity loss at high elevations (Rockies, Eisenhower Tunnel, I-70) for Naturally Aspirated V8/V6 vs Turbocharged EcoBoost & Turbo-Diesel trucks.`,
      canonicalPath: 'tools/altitude-mountain-towing',
      breadcrumbs: [
        { label: 'Home', url: '/' },
        { label: 'Towing Tools', url: '/tools/altitude-mountain-towing/' },
        { label: 'Mountain Grade & Altitude Derating', url: '/tools/altitude-mountain-towing/' }
      ],
      schemaJson: [
        { '@context': 'https://schema.org', '@type': 'WebApplication', name: 'Mountain Grade & Elevation Towing Derating Calculator', url: `${SITE_URL}/tools/altitude-mountain-towing/`, applicationCategory: 'UtilitiesApplication' },
        { '@context': 'https://schema.org', '@type': 'Dataset', name: 'Elevation & Grade Towing Derating Dataset', description: 'Atmospheric air-density power loss and grade gravity drag calculations for towing vehicles.', url: `${SITE_URL}/tools/altitude-mountain-towing/`, isAccessibleForFree: true, license: 'https://creativecommons.org/licenses/by/4.0/', creator: datasetCreator },
        { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: altFaqs }
      ],
      totalPagesCount,
      mainContent: `
        <article id="hero-panel" class="panel isolated-widget">
          <span class="brand-badge">HIGH-ELEVATION &amp; 6%–8% GRADE PHYSICS</span>
          <h1>Mountain Grade &amp; High-Altitude Towing Derating Calculator</h1>
          <p class="subtitle">Crossing the Rockies, I-70 Eisenhower Tunnel (11,158 ft), or Sierra Nevada? Naturally aspirated gas engines lose <strong>~3% power per 1,000 ft of elevation</strong>, while turbo gas &amp; diesel engines compensate via boost (~1% loss per 1,000 ft).</p>
          <div id="alt-rig-badge" style="font-family:var(--font-mono);font-size:0.82rem;font-weight:700;margin-block-end:0.6rem;"></div>

          <section id="tool-altitude">
            <div class="tool-input-grid">
              <div class="tool-field"><label for="alt-tow">Factory Sea-Level Tow Rating (lbs)</label><input id="alt-tow" type="number" min="2000" max="38000" value="10500"></div>
              <div class="tool-field"><label for="alt-trailer">Your Loaded Trailer Weight (lbs)</label><input id="alt-trailer" type="number" min="1000" max="30000" value="7500"></div>
              <div class="tool-field"><label for="alt-engine-type">Engine Aspiration Type</label>
                <select id="alt-engine-type">
                  <option value="na">Naturally Aspirated Gas (V8 / V6 — 3% loss / 1,000 ft)</option>
                  <option value="turbo">Turbocharged Gas (EcoBoost / i-FORCE MAX — 1% loss / 1,000 ft)</option>
                  <option value="diesel">Turbo-Diesel (Power Stroke / Duramax / Cummins — 0.8% loss / 1,000 ft)</option>
                </select>
              </div>
              <div class="tool-field"><label for="alt-elev">Peak Pass Elevation: <strong id="alt-elev-val">7,000 ft</strong></label><input id="alt-elev" type="range" min="0" max="12000" step="500" value="7000"></div>
              <div class="tool-field"><label for="alt-grade">Steepest Highway Grade: <strong id="alt-grade-val">6%</strong></label><input id="alt-grade" type="range" min="0" max="10" step="1" value="6"></div>
              <div class="tool-field"><label for="alt-temp">Ambient Summer Temp (°F)</label><input id="alt-temp" type="number" min="20" max="120" value="90"></div>
            </div>

            <div class="verdict-banner" id="alt-verdict" data-status="safe" role="status" aria-live="polite">
              <div class="verdict-title"><span id="alt-verdict-title">Calculating Mountain Pass Margin...</span><span class="badge badge-safe" id="alt-verdict-badge">READY</span></div>
              <p id="alt-verdict-desc" style="margin:0;font-size:0.88rem;"></p>
            </div>

            <div class="spec-kpi-grid">
              <div class="kpi-box highlight"><span class="kpi-label">Elevation-Adjusted Tow Limit</span><span class="kpi-value" id="alt-out-limit">--</span><span class="kpi-sub">Effective safe pull rating</span></div>
              <div class="kpi-box"><span class="kpi-label">Engine Power Retained</span><span class="kpi-value" id="alt-out-pwr">--</span><span class="kpi-sub">Air-density + heat factor</span></div>
              <div class="kpi-box"><span class="kpi-label">Gravity Pull Resistance</span><span class="kpi-value" id="alt-out-drag">--</span><span class="kpi-sub">Extra grade pulling force</span></div>
              <div class="kpi-box"><span class="kpi-label">Target Climb Speed</span><span class="kpi-value" id="alt-out-speed">--</span><span class="kpi-sub">Keeps trans oil &lt; 225°F</span></div>
            </div>
          </section>
        </article>

        <section class="panel deferred-section">
          <h2>The Physics of High-Altitude Towing (Why a 10,500 lb V8 Feels Like 7,000 lbs on I-70)</h2>
          <p>Barometric air pressure drops from <strong>14.7 PSI at sea level</strong> down to <strong>9.7 PSI at the 11,158 ft Eisenhower Tunnel</strong> on Colorado's I-70 — a 34% loss in oxygen molecules per intake stroke. Worse, thinner mountain air simultaneously reduces radiator heat rejection capacity by 15%–25%, right when a 7% highway grade adds <strong>1,050 lbs of continuous rearward gravity drag</strong> to a 15,000 lb combined rig.</p>

          <h3>Worked Mountain Pass Comparison: 7,500 lb Travel Trailer @ 10,000 ft Elevation (7% Grade)</h3>
          <pre style="background:var(--surface-alt);border:1px solid var(--border-strong);padding:0.75rem;overflow-x:auto;font-family:var(--font-mono);font-size:0.82rem;">Sea-Level Factory Tow Rating: 10,500 lbs | Ambient Temp: 85°F | Grade: 7%

1. Naturally Aspirated 5.3L/5.7L V8 (-3%/1,000 ft):
   Retained Power = ~70%  -> Effective Safe Mountain Tow Limit ≈ 7,350 lbs (SCREAMING AT 4,800 RPM)
2. Twin-Turbo Gas 3.5L EcoBoost (-1%/1,000 ft):
   Retained Power = ~90%  -> Effective Safe Mountain Tow Limit ≈ 9,450 lbs (Watch coolant/intercooler temps)
3. Heavy-Duty Turbo-Diesel 6.7L (-0.8%/1,000 ft):
   Retained Power = ~92%  -> Effective Safe Mountain Tow Limit ≈ 9,660+ lbs + Exhaust Brake for descent!</pre>

          <h3>5 Proven Mountain-Pass Towing Survival Rules</h3>
          <ul>
            <li><strong>Lock Out Overdrive Gears Early:</strong> On 10-speed half-tons, lock out gears 8–10 before the climb starts so the transmission stays locked in 5th or 6th gear (3,200–3,800 RPM) instead of gear-hunting and slipping the torque converter.</li>
            <li><strong>Run Premium 91–93 Octane Fuel on Turbo Gas Trucks:</strong> Ford, GM, and Ram explicitly recommend 91+ octane when towing heavy in summer heat to prevent knock-sensor timing pull (which slashes turbo horsepower 10%–15% right when you need it).</li>
            <li><strong>Respect Oversized Tires on Grades:</strong> Upgrading from 32" to 35" tires effectively lowers a 3.73 axle ratio to 3.41, multiplying torque converter heat on climbs — verify your effective ratio on <a href="/tires/">TireRatioMatrix →</a>.</li>
            <li><strong>Descend One Gear Lower Than You Climbed:</strong> Use Tow/Haul engine braking (and diesel exhaust brake on full) to hold 45–50 MPH downhill. Stab your service brakes firmly for 3 seconds to shed 5 MPH, then release completely to let rotors cool — never ride the brake pedal continuously.</li>
            <li><strong>Watch Coolant + Oil + Trans Simultaneously:</strong> If coolant climbs above 232°F or transmission fluid passes 230°F, drop speed to 45 MPH in the slow truck lane and switch off cab A/C (turning cabin heat on max sheds emergency engine heat if critical).</li>
          </ul>
        </section>
        ${renderToolFaqs('Frequently Asked Questions — High-Altitude & Mountain Towing', altFaqs)}
      `
    }),
    sitemapUrls
  );

  // TOOL 3: Auto-Saved Pre-Trip Hitch & RV Safety Checklist (/tools/tow-checklist/)
  const checkItems = [
    ['ball', 'Coupler fully seated over hitch ball, latch locked & safety pin inserted'],
    ['wdh', 'Weight Distribution Hitch (WDH) spring bars snapped up & sway control engaged'],
    ['chains', 'Safety chains crossed in an "X" pattern under tongue (not dragging asphalt)'],
    ['breakaway', 'Emergency breakaway switch cable clipped to truck frame (NOT safety chain loop)'],
    ['plug', '7-way trailer wiring plug locked in — test left/right turn, brake & running lights'],
    ['brakegain', 'Tug-test trailer brakes manually via in-cab brake controller at 5 MPH'],
    ['tires', 'Cold tire PSI checked on all 4 truck tires AND trailer tires + spare tire'],
    ['lugs', 'Trailer wheel lug nuts torqued to spec (typically 90–120 ft-lbs)'],
    ['jacks', 'Tongue jack, stabilizer jacks, wheel chocks & entry steps fully retracted'],
    ['propane', 'Propane cylinders shut off, awning locked, roof vents closed & TV antenna down'],
    ['mirrors', 'Tow mirrors extended & adjusted for full blind-spot + trailer tire visibility'],
    ['sticker', 'Loaded cargo verified below yellow door-jamb payload sticker & rear axle rating']
  ];
  const chkFaqs = [
    {
      '@type': 'Question',
      name: 'Why must trailer safety chains be crossed in an X pattern under the tongue?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Crossing safety chains underneath the coupler creates a steel cradle that catches the trailer tongue if the coupler ever pops off the hitch ball, preventing the tongue from digging into the asphalt and flipping the trailer. Leave just enough slack for tight turns without letting links scrape sparks on pavement.'
      }
    },
    {
      '@type': 'Question',
      name: 'Where should the trailer emergency breakaway cable attach?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Clip the breakaway lanyard directly to a solid, independent loop on the truck hitch receiver frame—never to the safety chain hook or hitch ball. If the trailer separates, the breakaway pin must pull cleanly before the safety chains hit maximum tension so the trailer onboard 12V battery locks the electric brakes.'
      }
    },
    {
      '@type': 'Question',
      name: 'How do you properly set an electric trailer brake controller gain?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Roll at 20–25 MPH in an empty parking lot and squeeze the manual override slide fully. Increase gain until the trailer tires just begin to chirp/lock, then dial gain back 0.5 to 1.0 units so the trailer applies firm, smooth stopping force without skidding on wet pavement.'
      }
    }
  ];
  writePage(
    'tools/tow-checklist',
    renderLayout({
      title: `Pre-Trip Towing & RV Hitch Safety Checklist (Auto-Saved & Printable) — ${SITE_NAME}`,
      description: `Bookmarkable 12-point pre-departure towing, Weight Distribution Hitch, breakaway cable, and brake controller safety checklist saved automatically in your browser for every camping trip.`,
      canonicalPath: 'tools/tow-checklist',
      breadcrumbs: [
        { label: 'Home', url: '/' },
        { label: 'Towing Tools', url: '/tools/tow-checklist/' },
        { label: 'Pre-Trip Hitch Checklist', url: '/tools/tow-checklist/' }
      ],
      schemaJson: [
        { '@context': 'https://schema.org', '@type': 'WebApplication', name: 'Pre-Trip RV & Trailer Hitch Safety Checklist', url: `${SITE_URL}/tools/tow-checklist/`, applicationCategory: 'UtilitiesApplication' },
        { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: chkFaqs }
      ],
      totalPagesCount,
      mainContent: `
        <article id="hero-panel" class="panel isolated-widget">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;">
            <div>
              <span class="brand-badge">BOOKMARK FOR EVERY TRIP</span>
              <h1 style="margin-block-end:0.25rem;">12-Point Pre-Trip Hitch &amp; RV Departure Checklist</h1>
            </div>
            <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
              <button type="button" id="btn-reset-tow-check" class="preset-btn">↺ Reset for Next Trip</button>
              <button type="button" onclick="window.print()" class="garage-btn">⎙ Print Glovebox Copy</button>
            </div>
          </div>
          <p class="subtitle">Check off each safety step before pulling out of the driveway or campsite. Your progress saves automatically in your phone browser.</p>
          <div class="verdict-banner" id="tow-check-banner" data-status="warn" role="status">
            <div class="verdict-title"><span id="tow-check-status">0 / 12 Safety Checks Complete</span><span class="badge badge-warn" id="tow-check-badge">IN PROGRESS</span></div>
          </div>
          <div id="tool-tow-checklist">
            ${checkItems.map(([id, text], idx) => `
              <div class="checklist-row" data-chk-id="${id}">
                <input type="checkbox" id="tchk-${id}" style="margin-top:0.2rem;transform:scale(1.2);">
                <label for="tchk-${id}"><strong>${idx + 1}.</strong> ${text}</label>
              </div>`).join('')}
          </div>
        </article>

        <section class="panel deferred-section">
          <h2>Why Every Step on This 12-Point Walk-Around Prevents Real Roadside Disasters</h2>
          <p>Most RV towing accidents don't happen because a driver lacks skill — they happen during a distracted campsite pack-up when one step in the hitching sequence gets interrupted by a phone call or conversation. Follow the <strong>"No-Interruptions Hitch Walk"</strong> every single departure:</p>
          <ul>
            <li><strong>The Lift Test (Step 1):</strong> After clamping the coupler latch and pinning it, crank the tongue jack back down 1–2 inches so it lifts the rear bumper of your truck slightly. If the ball stays locked inside the coupler as the truck rises, you eliminated the #1 cause of false-latching drop-offs.</li>
            <li><strong>Cold Tire Inflation &amp; Lug Nut Re-Torque (Steps 7–8):</strong> ST (Special Trailer) tires run at <strong>50, 65, 80, or 110 PSI cold</strong> depending on Load Range C/D/E/G. Under-inflating an ST tire by just 10 PSI builds catastrophic sidewall heat at 65 MPH. Always check lug torque with a calibrated click torque wrench (never an impact gun) before departure and again after the first 25–50 miles on newly mounted wheels.</li>
            <li><strong>The 5 MPH Tug Test (Step 6):</strong> Pulling out of the campground at 5 MPH and pinching the manual brake lever proves two critical things simultaneously: your 7-way plug isn't corroded, and your trailer brakes actually grab smoothly before you merge onto a 65 MPH interstate.</li>
            <li><strong>Campsite Shore-Power &amp; Blackout Backup Prep:</strong> Before dry camping, confirm your portable power station or generator handles your RV roof AC and fridge surge on <a href="/wattsurge/">WattSurgeMatrix →</a>, and check your 30A/50A pedestal wire sizing on <a href="/wiresize/">WireSizeMatrix →</a>.</li>
          </ul>
        </section>
        ${renderToolFaqs('Frequently Asked Questions — Pre-Trip Hitch Safety', chkFaqs)}
      `
    }),
    sitemapUrls
  );

  // TOOL 4: My Garage Side-by-Side Comparison Hub (/tools/garage-compare/)
  const garFaqs = [
    {
      '@type': 'Question',
      name: 'Why do two identical truck trims on a dealer lot have different payload stickers?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Every factory-installed option—panoramic sunroof (~65 lbs), power running boards (~80 lbs), spray-in bedliner (~50 lbs), heavy off-road skid plates and 33-inch tires (~120 lbs), and 4WD transfer cases (~250 lbs)—adds directly to Curb Weight and subtracts pound-for-pound from the yellow door-jamb payload sticker.'
      }
    },
    {
      '@type': 'Question',
      name: 'How much unused payload buffer should I leave when shopping for a tow vehicle?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Aim for at least 15% to 20% unused payload headroom (typically 300 to 500+ lbs remaining) after subtracting your family weight, pets, truck bed gear, 85–100 lb WDH hitch, and 13% loaded trailer tongue weight. Kids grow and camping gear accumulates over ownership.'
      }
    }
  ];
  writePage(
    'tools/garage-compare',
    renderLayout({
      title: `My Garage Shortlist: Compare Your Saved Trucks & Trailers Side-by-Side — ${SITE_NAME}`,
      description: `Compare all the trucks and SUVs you saved to My Garage side by side by Max Tow, Payload Capacity, GVWR, GCWR, and real-world travel trailer headroom.`,
      canonicalPath: 'tools/garage-compare',
      breadcrumbs: [
        { label: 'Home', url: '/' },
        { label: 'My Garage Shortlist', url: '/tools/garage-compare/' }
      ],
      schemaJson: [
        { '@context': 'https://schema.org', '@type': 'WebApplication', name: 'My Garage Saved Trucks Side-by-Side Comparison', url: `${SITE_URL}/tools/garage-compare/`, applicationCategory: 'UtilitiesApplication' },
        { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: garFaqs }
      ],
      totalPagesCount,
      mainContent: `
        <article id="hero-panel" class="panel isolated-widget">
          <span class="brand-badge">DEALERSHIP COMPARISON HUB</span>
          <h1>My Garage — Saved Trucks &amp; Trailer Shortlist</h1>
          <p class="subtitle">Every truck you bookmark with <strong>📌 Save to My Garage</strong> appears below in a clean side-by-side comparison table so you can compare payloads right on the dealership lot.</p>
          <div id="tool-garage-compare"></div>
        </article>

        <section class="panel deferred-section">
          <h2>How to Audit a Truck's Real Payload Sticker on the Dealership Lot</h2>
          <p>Never trust a sales brochure or window-sticker "Max Tow Package" badge alone. Two half-ton pickup trucks parked side by side with the exact same engine can differ by <strong>500+ lbs of legal payload</strong> — which translates to nearly <strong>4,000 lbs of real travel trailer weight difference</strong> at a 13% tongue ratio.</p>
          <ol style="display:grid;gap:0.45rem;">
            <li><strong>Open the Driver Door Jamb:</strong> Locate the yellow-and-white <em>Tire and Loading Information</em> sticker and read the bold line: <code>The combined weight of occupants and cargo should never exceed: X,XXX lbs</code>. That exact VIN-specific number overrides every brochure chart.</li>
            <li><strong>Check the White FMVSS Certification Label Right Next to It:</strong> Record <strong>GVWR</strong>, <strong>Front GAWR</strong>, and <strong>Rear GAWR (RAWR)</strong>. Heavy diesel 3/4-ton trucks frequently have lower payload stickers (2,100–2,400 lbs) than gas 3/4-ton trucks (3,200–3,800 lbs) because the cast-iron diesel engine + transmission weighs ~800 lbs more inside the same 10,000 lb Class 2B GVWR cap.</li>
            <li><strong>Apply the 13% Tongue Rule Before Signing:</strong> Subtract your passengers + bed gear + 100 lb hitch from the door-jamb sticker, then divide what remains by <code>0.13</code> (or <code>0.20</code> for fifth-wheels). Use the <a href="/tools/cat-scale-calculator/">CAT Scale Calculator →</a> after delivery to confirm your real-world axle weights.</li>
          </ol>
        </section>
        ${renderToolFaqs('Frequently Asked Questions — Comparing Tow Vehicles on the Lot', garFaqs)}
      `
    }),
    sitemapUrls
  );
}

function runBuild() {
  const startTime = Date.now();
  const isRemoteCiWithoutSiblings =
    mountedTools.length > 0 &&
    !fs.existsSync(mountedTools[0].repoDir) &&
    fs.existsSync(path.join(DIST_DIR, mountedTools[0].slug, 'index.html'));
  if (isRemoteCiWithoutSiblings) {
    console.log('[TownMatrix] Pre-built unified 10-project dist/ detected in remote CI — preserving committed assets for Cloudflare edge deploy.');
    return;
  }
  if (fs.existsSync(DIST_DIR)) {
    fs.rmSync(DIST_DIR, { recursive: true, force: true });
  }
  ensureDir(DIST_DIR);
  ensureDir(path.join(DIST_DIR, 'assets'));

  fs.writeFileSync(path.join(DIST_DIR, 'assets', hashedJsFilename), minifiedJs, 'utf8');
  fs.writeFileSync(path.join(DIST_DIR, 'assets', hashedCssFilename), criticalCss, 'utf8');
  fs.writeFileSync(path.join(DIST_DIR, 'assets', 'vehicles-jump.json'), quickJumpJson, 'utf8');
  const ogSrcDir = path.join(SRC_DIR, 'og');
  if (fs.existsSync(ogSrcDir)) {
    for (const f of fs.readdirSync(ogSrcDir)) {
      if (f.endsWith('.png')) {
        fs.copyFileSync(path.join(ogSrcDir, f), path.join(DIST_DIR, 'assets', f));
      }
    }
  }
  const fullTableJson = JSON.stringify(
    [...vehicles]
      .sort((a, b) => b.year - a.year || b.maxTowLbs - a.maxTowLbs)
      .map((v) => ({
        s: v.slug,
        y: v.year,
        b: v.brand,
        m: v.model,
        t: v.trim,
        c: v.category,
        tw: v.maxTowLbs,
        p: v.maxPayloadLbs,
        r: calcRealWorldMaxTrailer(v, 550, 0.13),
        g: v.gvwrLbs,
        q: v.torqueLbFt
      }))
  );
  fs.writeFileSync(path.join(DIST_DIR, 'assets', 'vehicles-table.json'), fullTableJson, 'utf8');

  const sitemapUrls = [];
  const comparisonPairs = generateComparisonPairs();
  const brandsCount = new Set(vehicles.map((v) => v.brand)).size;
  const yearsCount = new Set(vehicles.map((v) => v.year)).size;
  const totalPagesCount = 9 + vehicles.length + comparisonPairs.length + trailers.length + brandsCount + yearsCount;

  const { studySitemapUrls, highlights } = buildStudiesPages({
    vehicles,
    calcRealWorldMaxTrailer,
    renderLayout,
    writePage,
    totalPagesCount,
    distDir: DIST_DIR
  });
  buildHomepage(comparisonPairs, sitemapUrls, totalPagesCount, highlights);
  buildVehiclePages(comparisonPairs, sitemapUrls, totalPagesCount);
  buildComparisonPages(comparisonPairs, sitemapUrls, totalPagesCount);
  buildTrailerClassPages(sitemapUrls, totalPagesCount);
  buildBrandPages(comparisonPairs, sitemapUrls, totalPagesCount);
  buildYearPages(comparisonPairs, sitemapUrls, totalPagesCount);
  buildDedicatedToolPages(sitemapUrls, totalPagesCount);
  buildCompliancePages(sitemapUrls, totalPagesCount);
  const { embedSitemapUrls } = buildEmbedPages({
    renderLayout,
    writePage,
    totalPagesCount,
    distDir: DIST_DIR
  });
  sitemapUrls.push(...embedSitemapUrls);
  buildCloudflareEdgeFiles(sitemapUrls, totalPagesCount, studySitemapUrls);

  const elapsedMs = Date.now() - startTime;
  console.log(`[TowSpecMatrix Trajectory B SSG] Built ${sitemapUrls.length} static HTML pages in ${elapsedMs}ms!`);
  console.log(`  - 1 Master Directory & Interactive Matcher Homepage`);
  console.log(`  - ${vehicles.length} Individual Vehicle Towing & Payload Workbench Pages (2015–2026) (/towing/...)`);
  console.log(`  - ${comparisonPairs.length} Head-to-Head Dual-Simulator Comparison Pages (/compare/...)`);
  console.log(`  - ${yearsCount} Model-Year Towing & Payload Directories (/years/2015..2026/)`);
  console.log(`  - ${trailers.length} Trailer Weight-Class Fitment Directories (/trailers/...)`);
  console.log(`  - ${brandsCount} Manufacturer Brand Hub Pages (/brands/...)`);
}

runBuild();
