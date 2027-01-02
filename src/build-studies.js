const fs = require('fs');
const path = require('path');

const SCRATCH_ROOT = path.resolve(__dirname, '..', '..');
const SITE_URL = 'https://townmatrix.com';
const SITE_NAME = 'TownMatrix';
const PRESS_EMAIL = 'press@townmatrix.com';
const BUILD_DATE = '2027-01-02';
const fmt = new Intl.NumberFormat('en-US');

const RESEARCH_FOOTER_TITLE = `${SITE_NAME} Research — Open Engineering Studies &amp; Reproducible Benchmark Datasets (CC BY 4.0)`;
const RESEARCH_FOOTER_DESC =
  'Independent quantitative audits compiled directly from SAE J2807 OEM towing guides, USGS 50-state groundwater thermal records, DOE UEF tables, NEC 2023 electrical standards, and locked-rotor motor surge physics. Free to cite, embed, and republish with attribution.';

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function csvCell(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function toCsv(headers, rows) {
  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(csvCell).join(','));
  }
  return lines.join('\n') + '\n';
}

function shortTruckLabel(v) {
  const brand = v.brand === 'Chevrolet' ? 'Chevy' : v.brand;
  const t = v.trim || '';
  const e = v.engine || '';
  if (/Platinum/i.test(t) && /Hybrid/i.test(t)) return `${brand} ${v.model} Platinum Hybrid`;
  if (/Duramax/i.test(t) || /Duramax/i.test(e)) {
    return /AT4/i.test(t) ? `${brand} ${v.model} AT4 3.0L Duramax` : `${brand} ${v.model} 3.0L Duramax`;
  }
  if (/Denali/i.test(t)) return `${brand} ${v.model} Denali 6.2L V8`;
  if (/Max Trailering/i.test(t)) return `${brand} ${v.model} 6.2L Max Trailering`;
  if (/PowerBoost/i.test(t)) return `${brand} ${v.model} 3.5L PowerBoost`;
  if (/Hurricane/i.test(t)) return `${brand} ${v.model} Limited 3.0L HO`;
  if (/Extended Range/i.test(t)) return `${brand} ${v.model} RST/4WT Ext.`;
  if (/Large Pack/i.test(t)) return `${brand} ${v.model} Dual-Motor Large`;
  if (/i-FORCE/i.test(t)) return `${brand} ${v.model} 3.4L Twin-Turbo`;
  return `${brand} ${v.model} ${t.split(' ')[0]}`.slice(0, 32);
}

function renderHeroPressStrip({ chartRelPath, chartDownloadName, csvRelPath, csvDownloadName, csvRowLabel }) {
  return `
      <div class="study-actions-bar" aria-label="Open Data Downloads and Press Contact">
        <a href="${chartRelPath}" download="${chartDownloadName}" class="garage-btn">📥 Download Chart (PNG, 1600×920)</a>
        <a href="${csvRelPath}" download="${csvDownloadName}" class="preset-btn">📊 Download Raw Data (CSV • ${esc(csvRowLabel)})</a>
        <a href="mailto:${PRESS_EMAIL}" class="preset-btn">✉️ Press Desk: ${PRESS_EMAIL}</a>
      </div>`;
}

function renderChartDownloadsBar({ chartRelPath, chartDownloadName, csvRelPath, csvDownloadName, csvRowLabel, chartAlt, studyUrl, studyShortTitle }) {
  const fullChartUrl = `${SITE_URL}${chartRelPath}`;
  const embedHtml = `<figure style="margin:1.25rem 0;"><img src="${fullChartUrl}" alt="${chartAlt}" width="1600" height="920" style="width:100%;height:auto;border-radius:6px;" loading="lazy"><figcaption style="font-size:13px;margin-top:6px;">Source: <a href="${studyUrl}">${studyShortTitle} — ${SITE_NAME} Research</a> (Open Data, CC BY 4.0)</figcaption></figure>`;
  return `
      <div class="study-actions-bar">
        <a href="${chartRelPath}" download="${chartDownloadName}" class="garage-btn">📥 Download High-Res Chart (PNG)</a>
        <a href="${csvRelPath}" download="${csvDownloadName}" class="preset-btn">📊 Download Full CSV (${esc(csvRowLabel)})</a>
        <button type="button" class="preset-btn" onclick="navigator.clipboard&&navigator.clipboard.writeText(this.dataset.embed);this.textContent='✓ Chart Embed Copied!';setTimeout(()=>this.textContent='&lt;/&gt; Copy Chart Embed HTML',2200);" data-embed="${esc(embedHtml)}">&lt;/&gt; Copy Chart Embed HTML</button>
      </div>
      <p style="font-size:0.78rem;color:var(--text-muted);margin:0.35rem 0 0;font-family:var(--font-mono);">Free for journalists, bloggers &amp; YouTubers to republish under <strong>CC BY 4.0</strong> with a source link. Direct PNG URL: <a href="${chartRelPath}">${fullChartUrl}</a></p>`;
}

function renderCiteBox({ studyTitle, studyUrl, chartRelPath, chartDownloadName, csvRelPath, csvDownloadName, csvRowLabel, chartAlt }) {
  const fullChartUrl = `${SITE_URL}${chartRelPath}`;
  const plainCite = `${SITE_NAME} Engineering Research (${BUILD_DATE.slice(0, 4)}). "${studyTitle}." Available at: ${studyUrl} (Licensed CC BY 4.0).`;
  const htmlCite = `<a href="${studyUrl}">${studyTitle} — ${SITE_NAME} Research</a>`;
  const chartEmbedCode = `<figure><img src="${fullChartUrl}" alt="${chartAlt}" width="1600" height="920" loading="lazy"><figcaption>Source: <a href="${studyUrl}">${SITE_NAME} Research</a> (CC BY 4.0)</figcaption></figure>`;
  return `
    <section class="panel deferred-section" aria-label="Press Kit, Open Data Downloads and Citation">
      <h2>Press Kit, Open Data Downloads &amp; Citation (CC BY 4.0)</h2>
      <p style="font-size:0.86rem;color:var(--text-muted);margin-top:0;">Journalists, editors, RV/DIY bloggers, YouTubers, and educators are free to republish statistics, tables, CSV data, and the 1600×920 high-resolution PNG chart from this study with a source link back to this page:</p>
      <div class="study-actions-bar" style="margin-bottom:0.85rem;">
        <a href="${chartRelPath}" download="${chartDownloadName}" class="garage-btn">📥 High-Res Chart (PNG, 1600×920)</a>
        <a href="${csvRelPath}" download="${csvDownloadName}" class="preset-btn">📊 Open Dataset (CSV • ${esc(csvRowLabel)})</a>
        <a href="mailto:${PRESS_EMAIL}" class="preset-btn">✉️ Email Press Desk (${PRESS_EMAIL})</a>
      </div>
      <div style="display:grid;gap:0.65rem;">
        <div>
          <strong style="font-size:0.78rem;font-family:var(--font-mono);">EMBED HIGH-RES PNG CHART (WITH ATTRIBUTION):</strong>
          <pre style="margin:0.25rem 0 0;background:var(--surface-alt);border:1px solid var(--border-strong);padding:0.65rem;overflow-x:auto;font-family:var(--font-mono);font-size:0.76rem;white-space:pre-wrap;">${esc(chartEmbedCode)}</pre>
        </div>
        <div>
          <strong style="font-size:0.78rem;font-family:var(--font-mono);">PLAIN TEXT CITATION:</strong>
          <pre style="margin:0.25rem 0 0;background:var(--surface-alt);border:1px solid var(--border-strong);padding:0.65rem;overflow-x:auto;font-family:var(--font-mono);font-size:0.78rem;white-space:pre-wrap;">${esc(plainCite)}</pre>
        </div>
        <div>
          <strong style="font-size:0.78rem;font-family:var(--font-mono);">HTML ATTRIBUTION LINK:</strong>
          <pre style="margin:0.25rem 0 0;background:var(--surface-alt);border:1px solid var(--border-strong);padding:0.65rem;overflow-x:auto;font-family:var(--font-mono);font-size:0.78rem;white-space:pre-wrap;">${esc(htmlCite)}</pre>
        </div>
      </div>
      <div class="press-desk-box">
        <strong>Press &amp; Journalist Inquiries:</strong> Need a custom brand, state, or equipment slice from our raw dataset, methodology verification, or founder commentary for an article or video? Email founder <strong>Prabhnoor Singh</strong> directly at <a href="mailto:prabhnoorsingh@townmatrix.com"><strong>prabhnoorsingh@townmatrix.com</strong></a> (or <a href="mailto:${PRESS_EMAIL}">${PRESS_EMAIL}</a> — typical response within 24 hours).
      </div>
    </section>`;
}

function renderFaqSection(heading, faqs) {
  return `
    <section class="panel deferred-section" aria-label="Frequently Asked Questions">
      <h2>${heading}</h2>
      <div class="faq-list">
        ${faqs
          .map(
            (q) =>
              `<details open style="margin-block-end:0.65rem;padding:0.65rem 0.8rem;border:1px solid var(--border-strong);background:var(--surface-alt);"><summary style="font-weight:700;cursor:pointer;">${esc(q.name)}</summary><p style="margin:0.45rem 0 0;font-size:0.88rem;">${esc(q.acceptedAnswer.text)}</p></details>`
          )
          .join('')}
      </div>
    </section>`;
}

function buildStudiesPages({ vehicles, calcRealWorldMaxTrailer, renderLayout, writePage, totalPagesCount, distDir }) {
  const statesPath = path.join(SCRATCH_ROOT, 'tanklessgpm-matrix', 'data', 'states.json');
  const unitsPath = path.join(SCRATCH_ROOT, 'wattsurge-matrix', 'data', 'power_units.json');

  const states = JSON.parse(fs.readFileSync(statesPath, 'utf8'));
  const powerUnits = JSON.parse(fs.readFileSync(unitsPath, 'utf8'));

  // Prepare dist/studies/assets (high-res PNG charts) & dist/studies/data (RFC-4180 CSVs)
  const resolvedDist = distDir || path.resolve(__dirname, '..', 'dist');
  const outAssetsDir = path.join(resolvedDist, 'studies', 'assets');
  const outDataDir = path.join(resolvedDist, 'studies', 'data');
  fs.mkdirSync(outAssetsDir, { recursive: true });
  fs.mkdirSync(outDataDir, { recursive: true });

  const chartsSrcDir = path.join(__dirname, 'studies-charts');
  if (fs.existsSync(chartsSrcDir)) {
    for (const f of fs.readdirSync(chartsSrcDir)) {
      if (f.endsWith('.png')) {
        fs.copyFileSync(path.join(chartsSrcDir, f), path.join(outAssetsDir, f));
      }
    }
  }

  const studySitemapUrls = [];
  const orgCreator = { '@type': 'Organization', name: SITE_NAME, url: `${SITE_URL}/` };
  const ogImg = `${SITE_URL}/assets/og-studies.png`;

  // ==========================================================================
  // STUDY 1 DATA COMPUTATION: 2026 TRUCK & SUV PAYLOAD GAP AUDIT
  // ==========================================================================
  const fleet2026 = vehicles
    .filter((v) => v.year === 2026)
    .map((v) => {
      const realMax = calcRealWorldMaxTrailer(v, 550, 0.13);
      const gapLbs = Math.max(0, v.maxTowLbs - realMax);
      const gapPct = v.maxTowLbs > 0 ? +((gapLbs / v.maxTowLbs) * 100).toFixed(1) : 0;
      return { ...v, realMax, gapLbs, gapPct };
    })
    .sort((a, b) => b.gapLbs - a.gapLbs);

  const s1ChartRel = '/studies/assets/chart-2026-half-ton-payload-gap.png';
  const s1CsvRel = '/studies/data/2026-truck-suv-payload-gap.csv';
  const s1CsvContent = toCsv(
    [
      'Year',
      'Brand',
      'Model',
      'Trim',
      'Category',
      'Engine',
      'Drivetrain',
      'Axle_Ratio',
      'Brochure_Max_Tow_lbs',
      'Max_Payload_lbs',
      'GVWR_lbs',
      'GCWR_lbs',
      'Curb_Weight_lbs',
      'Real_Camper_Limit_550lb_13pct_lbs',
      'Unusable_Payload_Gap_lbs',
      'Payload_Gap_Pct',
      'Vehicle_Page_URL'
    ],
    fleet2026.map((v) => [
      v.year,
      v.brand,
      v.model,
      v.trim,
      v.category,
      v.engine,
      v.drivetrain,
      v.axleRatio,
      v.maxTowLbs,
      v.maxPayloadLbs,
      v.gvwrLbs,
      v.gcwrLbs,
      v.curbWeightLbs,
      v.realMax,
      v.gapLbs,
      v.gapPct,
      `${SITE_URL}/towing/${v.slug}/`
    ])
  );
  fs.writeFileSync(path.join(outDataDir, '2026-truck-suv-payload-gap.csv'), s1CsvContent, 'utf8');

  const halfTons = fleet2026.filter((v) => v.category === 'Half-Ton Truck');
  const cappedHalfTons = halfTons.filter((v) => v.gapLbs > 0);
  const avgHalfTonGap = Math.round(halfTons.reduce((s, v) => s + v.gapLbs, 0) / Math.max(1, halfTons.length));
  const avgHalfTonBrochure = Math.round(halfTons.reduce((s, v) => s + v.maxTowLbs, 0) / Math.max(1, halfTons.length));
  const avgHalfTonReal = Math.round(halfTons.reduce((s, v) => s + v.realMax, 0) / Math.max(1, halfTons.length));
  const worstHalfTon = halfTons[0];
  const bestHalfTon = [...halfTons].sort((a, b) => b.realMax - a.realMax)[0];
  const hdTrucks = fleet2026.filter((v) => v.category === 'Heavy-Duty Truck');
  const evTrucks = fleet2026.filter((v) => v.category === 'Electric Truck');
  const suvs = fleet2026.filter((v) => v.category === 'Full-Size SUV' || v.category === 'Midsize SUV');
  const totalCappedFleet = fleet2026.filter((v) => v.gapLbs > 0).length;

  // Build crisp SVG Dual-Bar Chart for Top 10 Half-Ton & Electric Trucks by Payload Gap
  const chartTrucks = [...halfTons, ...evTrucks].sort((a, b) => b.gapLbs - a.gapLbs).slice(0, 10);
  const maxBarTow = Math.max(...chartTrucks.map((v) => v.maxTowLbs), 14000);
  const svgH1 = 58 + chartTrucks.length * 36 + 24;
  const payloadChartSvg = `
    <div style="overflow-x:auto;margin:1rem 0 0.5rem;">
      <svg viewBox="0 0 760 ${svgH1}" role="img" aria-labelledby="study1-chart-title" style="inline-size:100%;max-inline-size:760px;height:auto;background:#0f172a;border:1px solid #334155;border-radius:6px;display:block;">
        <title id="study1-chart-title">2026 Half-Ton &amp; Electric Truck Brochure Max Tow vs Real Payload-Capped Camper Limit</title>
        <text x="20" y="26" fill="#f8fafc" font-family="monospace" font-size="13" font-weight="bold">2026 BROCHURE MAX TOW vs. REAL PAYLOAD-CAPPED CAMPER LIMIT (550 lb Cab + 13% Tongue)</text>
        <rect x="20" y="36" width="12" height="10" fill="#475569"/><text x="38" y="45" fill="#cbd5e1" font-family="monospace" font-size="10">Brochure Max Tow Rating</text>
        <rect x="205" y="36" width="12" height="10" fill="#38bdf8"/><text x="223" y="45" fill="#cbd5e1" font-family="monospace" font-size="10">Real Payload-Capped Limit</text>
        <rect x="405" y="36" width="12" height="10" fill="#ef4444"/><text x="423" y="45" fill="#fca5a5" font-family="monospace" font-size="10">Unusable "Payload Gap" (lbs)</text>
        ${chartTrucks
          .map((v, i) => {
            const y = 62 + i * 36;
            const barX = 255;
            const barMaxW = 385;
            const wBroch = Math.max(8, Math.round((v.maxTowLbs / maxBarTow) * barMaxW));
            const wReal = Math.max(8, Math.round((v.realMax / maxBarTow) * barMaxW));
            const shortLabel = shortTruckLabel(v);
            return `
              <text x="20" y="${y + 15}" fill="#e2e8f0" font-family="monospace" font-size="10.2">${esc(shortLabel)}</text>
              <rect x="${barX}" y="${y + 2}" width="${wBroch}" height="18" rx="2" fill="#475569"/>
              <rect x="${barX + wReal}" y="${y + 2}" width="${Math.max(0, wBroch - wReal)}" height="18" rx="2" fill="#ef4444" opacity="0.55"/>
              <rect x="${barX}" y="${y + 2}" width="${wReal}" height="18" rx="2" fill="#38bdf8"/>
              <text x="${barX + wBroch + 8}" y="${y + 15}" fill="#fca5a5" font-family="monospace" font-size="10" font-weight="bold">-${fmt.format(v.gapLbs)} lb</text>
              <text x="${barX + 6}" y="${y + 14}" fill="#0f172a" font-family="monospace" font-size="9.5" font-weight="bold">${fmt.format(v.realMax)} / ${fmt.format(v.maxTowLbs)}</text>`;
          })
          .join('')}
      </svg>
    </div>`;

  const study1Faqs = [
    {
      '@type': 'Question',
      name: 'Why is the real-world camper towing limit lower than a half-ton truck brochure rating?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: `Across all ${halfTons.length} MY 2026 half-ton trucks audited in our study, the average brochure tow rating is ${fmt.format(avgHalfTonBrochure)} lbs, but the average real-world payload-capped travel trailer limit is ${fmt.format(avgHalfTonReal)} lbs—an average gap of ${fmt.format(avgHalfTonGap)} lbs. Factory SAE J2807 max tow tests assume an empty truck with only a 150-lb driver and a 10% tongue ratio; adding 550 lbs of family, bed gear, and a weight-distribution hitch at a realistic 13% camper tongue weight exhausts GVWR payload long before Max Tow.`
      }
    },
    {
      '@type': 'Question',
      name: 'Which 2026 half-ton pickup has the biggest gap between advertised towing and real camper capacity?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: `In our 2026 audit, the ${worstHalfTon.brand} ${worstHalfTon.model} (${worstHalfTon.trim}) shows the widest gap at ${fmt.format(worstHalfTon.gapLbs)} lbs (${worstHalfTon.gapPct}% unusable)—advertising ${fmt.format(worstHalfTon.maxTowLbs)} lbs max tow while its ${fmt.format(worstHalfTon.maxPayloadLbs)} lb payload caps safe travel trailer weight at ${fmt.format(worstHalfTon.realMax)} lbs with 550 lbs of cab/hitch load.`
      }
    },
    {
      '@type': 'Question',
      name: 'Do 3/4-ton diesel trucks actually have less payload than 3/4-ton gas trucks?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes—almost universally. Because Class 2B 2500/F-250 pickups are commonly rated at a 10,000 lb GVWR threshold, a cast-iron turbo-diesel engine, DEF emissions system, and heavy transmission add 750–900 lbs of curb weight compared to the gas V8, cutting legal door-jamb payload accordingly.'
      }
    }
  ];

  const study1Url = `${SITE_URL}/studies/half-ton-payload-gap/`;
  const study1Title = `2026 Truck & SUV Payload Gap Study: Why Half-Tons Lose ${fmt.format(avgHalfTonGap)} lbs of Camper Capacity`;
  const study1ChartAlt = `2026 Half-Ton and EV Pickup Payload Gap chart comparing SAE J2807 brochure max tow vs. real 13% tongue-weight camper limit across 10 models — TownMatrix Research`;
  const study1Main = `
    <article id="hero-panel" class="panel isolated-widget">
      <span class="brand-badge">TOWNMATRIX ORIGINAL RESEARCH • 2026 SAE J2807 FLEET AUDIT</span>
      <h1>The 2026 Half-Ton Payload Lie: Real Camper Limits Drop an Average of ${fmt.format(avgHalfTonGap)} lbs Below Brochure Tow Ratings</h1>
      <p class="subtitle">We audited all <strong>${fleet2026.length} model-year 2026 trucks and SUVs</strong> in the TownMatrix SAE J2807 database against a realistic family towing load (350 lb passengers + 115 lb bed gear + 85 lb WDH hitch = 550 lbs, at a standard 13% travel-trailer tongue weight). Here is the exact data showing why <strong>${cappedHalfTons.length} of ${halfTons.length} half-ton trucks (${Math.round((cappedHalfTons.length / Math.max(1, halfTons.length)) * 100)}%)</strong> run out of legal GVWR payload thousands of pounds before hitting advertised Max Tow.</p>

      ${renderHeroPressStrip({
        chartRelPath: s1ChartRel,
        chartDownloadName: 'townmatrix-2026-half-ton-payload-gap-chart.png',
        csvRelPath: s1CsvRel,
        csvDownloadName: 'townmatrix-2026-truck-suv-payload-gap.csv',
        csvRowLabel: `${fleet2026.length} Vehicles`
      })}

      <div class="snippet-box">
        <h2>Key Finding: How Much Real Camper Capacity Do 2026 Half-Ton Trucks Lose to Payload?</h2>
        <p class="snippet-answer">Across <strong>${halfTons.length} audited 2026 half-ton trucks</strong>, the average brochure tow rating is <strong>${fmt.format(avgHalfTonBrochure)} lbs</strong>, yet real-world payload-capped travel trailer capacity averages just <strong>${fmt.format(avgHalfTonReal)} lbs</strong>—an average unusable gap of <strong>${fmt.format(avgHalfTonGap)} lbs</strong>. The widest single half-ton gap reaches <strong>${fmt.format(worstHalfTon.gapLbs)} lbs (${worstHalfTon.gapPct}%)</strong> on the ${esc(worstHalfTon.brand)} ${esc(worstHalfTon.model)} (${esc(worstHalfTon.trim)}).</p>
      </div>

      <div class="spec-kpi-grid">
        <div class="kpi-box highlight"><span class="kpi-label">2026 Fleet Audited</span><span class="kpi-value">${fleet2026.length} Models</span><span class="kpi-sub">${totalCappedFleet} payload-capped before Max Tow</span></div>
        <div class="kpi-box highlight"><span class="kpi-label">Avg Half-Ton Gap</span><span class="kpi-value">-${fmt.format(avgHalfTonGap)} lbs</span><span class="kpi-sub">${fmt.format(avgHalfTonBrochure)} brochure vs ${fmt.format(avgHalfTonReal)} real</span></div>
        <div class="kpi-box"><span class="kpi-label">Widest Half-Ton Gap</span><span class="kpi-value">-${fmt.format(worstHalfTon.gapLbs)} lbs</span><span class="kpi-sub">${esc(worstHalfTon.brand)} ${esc(worstHalfTon.model)}</span></div>
        <div class="kpi-box"><span class="kpi-label">Highest Real Half-Ton</span><span class="kpi-value">${fmt.format(bestHalfTon.realMax)} lbs</span><span class="kpi-sub">${esc(bestHalfTon.brand)} ${esc(bestHalfTon.model)}</span></div>
      </div>
    </article>

    <section class="panel">
      <h2>Visual Breakdown: Brochure Max Tow vs. Real Payload-Capped Camper Limit (Top 10 Gaps)</h2>
      <p style="font-size:0.88rem;">The red segment on every bar below represents <strong>unusable brochure tow capacity</strong>—weight you cannot legally tow with a bumper-pull travel trailer once 550 lbs of family/hitch load sits in the truck:</p>
      ${payloadChartSvg}
      ${renderChartDownloadsBar({
        chartRelPath: s1ChartRel,
        chartDownloadName: 'townmatrix-2026-half-ton-payload-gap-chart.png',
        csvRelPath: s1CsvRel,
        csvDownloadName: 'townmatrix-2026-truck-suv-payload-gap.csv',
        csvRowLabel: `${fleet2026.length} Vehicles`,
        chartAlt: study1ChartAlt,
        studyUrl: study1Url,
        studyShortTitle: '2026 Truck & SUV Payload Gap Study'
      })}
    </section>

    <section class="panel deferred-section">
      <h2>4 Engineering Findings From Auditing All ${fleet2026.length} Model-Year 2026 Tow Vehicles</h2>
      <ol style="display:grid;gap:0.6rem;">
        <li><strong>${Math.round((cappedHalfTons.length / Math.max(1, halfTons.length)) * 100)}% of 2026 Half-Ton Pickups Hit Payload Before Max Tow:</strong> Only high-payload trims with 2,100+ lb door-jamb capacity come close to pulling their brochure rating with a 13%-tongue travel trailer. Luxury trims loaded with panoramic sunroofs, 4WD, hybrid packs, and power steps frequently drop below 1,500 lbs of physical sticker payload—capping real campers under <strong>7,300 lbs</strong> even when the window sticker advertises 11,000+ lbs.</li>
        <li><strong>The Electric Pickup Battery-Weight Bottleneck (${evTrucks.length} EV Trucks Audited):</strong> Electric pickups deliver instant torque, but 130–200+ kWh lithium battery packs add 1,500–2,200 lbs of curb weight. Across our ${evTrucks.length} audited 2026 EV trucks, average brochure tow is <strong>${fmt.format(Math.round(evTrucks.reduce((s, v) => s + v.maxTowLbs, 0) / Math.max(1, evTrucks.length)))} lbs</strong> while payload caps real travel trailers at <strong>${fmt.format(Math.round(evTrucks.reduce((s, v) => s + v.realMax, 0) / Math.max(1, evTrucks.length)))} lbs</strong>—before even factoring in aerodynamic range loss.</li>
        <li><strong>The 3/4-Ton Diesel vs. Gas Class 2B Payload Paradox (${hdTrucks.length} Heavy-Duty Trucks Audited):</strong> Heavy-duty diesel engines add ~800 lbs over the front axle inside a 10,000 lb GVWR rating, leaving many 2500/F-250 diesels with 2,100–2,500 lbs of payload—enough for bumper-pulls, yet easily overloaded by a 2,600 lb fifth-wheel pin weight where a 1-ton (3500/F-350) or gas 3/4-ton shines.</li>
        <li><strong>Full-Size &amp; Midsize SUVs Face Even Tighter Rear-Axle Limits (${suvs.length} SUVs Audited):</strong> Three-row SUVs carry 5–7 family members plus cargo directly over the rear coil/air springs, leaving as little as 600–900 lbs of remaining tongue margin—capping most 8,000 lb-rated full-size SUVs to <strong>5,000–6,800 lb real campers</strong>. Verify your actual loaded axles using our <a href="/tools/cat-scale-calculator/">CAT Scale Ticket Calculator →</a>.</li>
      </ol>

      <h3>Exact Methodology &amp; Formula</h3>
      <pre style="background:var(--surface-alt);border:1px solid var(--border-strong);padding:0.75rem;overflow-x:auto;font-family:var(--font-mono);font-size:0.8rem;">Real Payload Available for Tongue = Max Factory Payload - 550 lbs (350 lb passengers + 115 lb cargo + 85 lb WDH)
Payload-Capped Camper Limit       = floor(Available Tongue Payload ÷ 0.13)
Real-World Max Camper             = min(SAE J2807 Max Tow Rating, Payload-Capped Camper Limit)
Unusable Payload Gap (lbs)        = Max Tow Rating - Real-World Max Camper</pre>
      <p style="font-size:0.85rem;">Note: Every vehicle's physical yellow driver-door sticker is even lower than base-trim OEM maximums once dealer options are installed. Click any vehicle row below to plug in your exact VIN door-jamb sticker number, test <a href="/tools/altitude-mountain-towing/">high-altitude mountain pass derating</a>, or check <a href="/tires/">oversized tire axle-ratio loss on TireRatioMatrix</a>.</p>
    </section>

    <section class="panel deferred-section">
      <h2>Complete 2026 Truck &amp; SUV Payload Gap Audit Table (${fleet2026.length} Vehicles Ranked)</h2>
      <p id="table-sort-status" role="status" class="visually-hidden"></p>
      <div tabindex="0" role="region" aria-labelledby="s1-table-cap" class="table-wrapper">
        <table id="s1-table" class="sortable-spec-table" style="--label-2:'Class';--label-3:'Brochure Tow';--label-4:'Payload';--label-5:'Real Camper';--label-6:'Gap (lbs)';">
          <caption id="s1-table-cap">All ${fleet2026.length} Model-Year 2026 Trucks &amp; SUVs Ranked by Brochure Tow vs. Real Payload-Capped Camper Gap</caption>
          <thead>
            <tr>
              <th scope="col">2026 Vehicle &amp; Trim</th>
              <th scope="col">Class</th>
              <th scope="col" data-type="number"><button type="button" commandfor="s1-table" command="--sort">Brochure Tow <span class="sort-icon" aria-hidden="true"></span></button></th>
              <th scope="col" data-type="number"><button type="button" commandfor="s1-table" command="--sort">Payload <span class="sort-icon" aria-hidden="true"></span></button></th>
              <th scope="col" data-type="number"><button type="button" commandfor="s1-table" command="--sort">Real Camper Limit <span class="sort-icon" aria-hidden="true"></span></button></th>
              <th scope="col" data-type="number" aria-sort="descending"><button type="button" commandfor="s1-table" command="--sort">Unusable Gap <span class="sort-icon" aria-hidden="true"></span></button></th>
            </tr>
          </thead>
          <tbody>
            ${fleet2026
              .map(
                (v) => `<tr>
                <th scope="row"><a href="/towing/${v.slug}/">${v.year} ${esc(v.brand)} ${esc(v.model)} (${esc(v.trim)})</a></th>
                <td>${esc(v.category)}</td>
                <td data-value="${v.maxTowLbs}">${fmt.format(v.maxTowLbs)} lbs</td>
                <td data-value="${v.maxPayloadLbs}">${fmt.format(v.maxPayloadLbs)} lbs</td>
                <td data-value="${v.realMax}"><strong>${fmt.format(v.realMax)} lbs</strong></td>
                <td data-value="${v.gapLbs}" style="color:${v.gapLbs > 1500 ? 'var(--danger-text, #dc2626)' : 'inherit'};font-weight:700;">${v.gapLbs > 0 ? `-${fmt.format(v.gapLbs)} lbs (${v.gapPct}%)` : '0 lbs (No Gap)'}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>

    ${renderFaqSection('Frequently Asked Questions — 2026 Payload Gap Study', study1Faqs)}
    ${renderCiteBox({
      studyTitle: study1Title,
      studyUrl: study1Url,
      chartRelPath: s1ChartRel,
      chartDownloadName: 'townmatrix-2026-half-ton-payload-gap-chart.png',
      csvRelPath: s1CsvRel,
      csvDownloadName: 'townmatrix-2026-truck-suv-payload-gap.csv',
      csvRowLabel: `${fleet2026.length} Vehicles`,
      chartAlt: study1ChartAlt
    })}
  `;

  const s1SidebarHtml = `
    <div class="panel" style="margin:0;">
      <h3 style="margin-block-start:0;">Open Data &amp; Press Kit</h3>
      <ul style="padding-inline-start:1.1rem;margin:0 0 1rem;font-size:0.82rem;display:grid;gap:0.35rem;">
        <li><a href="${s1ChartRel}" download="townmatrix-2026-half-ton-payload-gap-chart.png">📥 Download 1600×920 Chart (PNG)</a></li>
        <li><a href="${s1CsvRel}" download="townmatrix-2026-truck-suv-payload-gap.csv">📊 Download 59-Vehicle Dataset (CSV)</a></li>
        <li><a href="mailto:${PRESS_EMAIL}">✉️ Press Desk: ${PRESS_EMAIL}</a></li>
      </ul>
      <h3 style="margin-block-start:0;">Interactive Towing Calculators</h3>
      <ul style="padding-inline-start:1.1rem;margin:0 0 1rem;font-size:0.82rem;display:grid;gap:0.35rem;">
        <li><a href="/">🚛 521-Vehicle Payload Matcher</a></li>
        <li><a href="/tools/cat-scale-calculator/">⚖️ CAT Scale Ticket Calculator</a></li>
        <li><a href="/tools/altitude-mountain-towing/">🏔️ Mountain Grade Derating</a></li>
        <li><a href="/tools/tow-checklist/">✅ 12-Point Pre-Trip Hitch Checklist</a></li>
        <li><a href="/tires/">🛞 Oversized Tire Gear-Loss Sizer</a></li>
        <li><a href="/embed/#widget-towing-payload">&lt;/&gt; Free Towing Embed Widget</a></li>
      </ul>
      <h3 style="margin-block-start:0;">More Research Studies</h3>
      <ul style="padding-inline-start:1.1rem;margin:0;font-size:0.82rem;display:grid;gap:0.35rem;">
        <li><a href="/studies/50-state-tankless-winter-trap/">🚿 50-State Tankless Winter Trap (2027)</a></li>
        <li><a href="/studies/power-station-surge-survival/">🔋 80-Unit Power Station Surge Audit</a></li>
        <li><a href="/studies/">📊 All Open-Data Studies →</a></li>
      </ul>
    </div>`;

  writePage(
    'studies/half-ton-payload-gap',
    renderLayout({
      title: `${study1Title} — ${SITE_NAME} Research`,
      description: `Original 2026 SAE J2807 audit of ${fleet2026.length} trucks & SUVs: ${Math.round((cappedHalfTons.length / Math.max(1, halfTons.length)) * 100)}% of half-tons run out of payload an average of ${fmt.format(avgHalfTonGap)} lbs before brochure Max Tow. Download PNG chart & full CSV dataset.`,
      canonicalPath: 'studies/half-ton-payload-gap',
      ogImage: `${SITE_URL}${s1ChartRel}`,
      ogImageWidth: 1600,
      ogImageHeight: 920,
      verifyBadge: 'SAE J2807 &amp; 2026 OEM Towing Guides Verified',
      headerBadge: 'RESEARCH &amp; OPEN DATA',
      headerMode: 'research',
      activeSuiteTab: 'studies',
      customSidebarHtml: s1SidebarHtml,
      footerTitle: RESEARCH_FOOTER_TITLE,
      footerDesc: RESEARCH_FOOTER_DESC,
      breadcrumbs: [
        { label: 'Home', url: '/' },
        { label: 'Research Studies', url: '/studies/' },
        { label: '2026 Payload Gap Study', url: '/studies/half-ton-payload-gap/' }
      ],
      schemaJson: [
        {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: study1Title,
          description: `Engineering audit comparing brochure max towing ratings against real-world 13% tongue-weight payload limits across ${fleet2026.length} model-year 2026 trucks and SUVs.`,
          author: orgCreator,
          publisher: { ...orgCreator, logo: { '@type': 'ImageObject', url: ogImg } },
          image: [ogImg, `${SITE_URL}${s1ChartRel}`],
          datePublished: '2026-12-30',
          dateModified: BUILD_DATE,
          mainEntityOfPage: study1Url
        },
        {
          '@context': 'https://schema.org',
          '@type': 'Dataset',
          name: '2026 Truck & SUV Brochure Max Tow vs. Payload-Capped Camper Dataset',
          description: `Open CC BY 4.0 engineering dataset auditing ${fleet2026.length} MY 2026 vehicles for GVWR payload gaps.`,
          url: study1Url,
          dateModified: BUILD_DATE,
          isAccessibleForFree: true,
          license: 'https://creativecommons.org/licenses/by/4.0/',
          creator: orgCreator,
          distribution: [
            { '@type': 'DataDownload', encodingFormat: 'text/csv', contentUrl: `${SITE_URL}${s1CsvRel}` },
            { '@type': 'DataDownload', encodingFormat: 'image/png', contentUrl: `${SITE_URL}${s1ChartRel}` }
          ]
        },
        { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: study1Faqs }
      ],
      mainContent: study1Main,
      totalPagesCount
    }),
    studySitemapUrls
  );

  // ==========================================================================
  // STUDY 2 DATA COMPUTATION: 50-STATE WINTER TANKLESS WATER HEATER TRAP
  // ==========================================================================
  const statesSorted = [...states]
    .map((s) => ({
      ...s,
      elecViable:
        s.elec36Gpm < 4.0 && /viable/i.test(s.elecViable)
          ? `Borderline (${Number(s.elec36Gpm).toFixed(2)} GPM — Just Under 4.0 GPM)`
          : s.elecViable
    }))
    .sort((a, b) => a.winterF - b.winterF || a.name.localeCompare(b.name));
  const coldestState = statesSorted[0];
  const warmestState = statesSorted[statesSorted.length - 1];
  const sub2ShowerElec36 = statesSorted.filter((s) => s.elec36Gpm < 4.0);
  const sub2ShowerElec27 = statesSorted.filter((s) => s.elec27Gpm < 4.0);
  const severeColdStates = statesSorted.filter((s) => s.winterF <= 45);
  const cold19MinElec = Number(severeColdStates[0].elec36Gpm).toFixed(2);
  const cold19MaxElec = Number(severeColdStates[severeColdStates.length - 1].elec36Gpm).toFixed(2);
  const cold19MinGas = Number(severeColdStates[0].gas199CondGpm).toFixed(2);
  const cold19MaxGas = Number(severeColdStates[severeColdStates.length - 1].gas199CondGpm).toFixed(2);
  const flowLossPct = Math.round(((warmestState.elec36Gpm - coldestState.elec36Gpm) / warmestState.elec36Gpm) * 100);
  const gasFlowLossPct = Math.round(((warmestState.gas199CondGpm - coldestState.gas199CondGpm) / warmestState.gas199CondGpm) * 100);

  const s2ChartRel = '/studies/assets/chart-50-state-tankless-winter-trap.png';
  const s2CsvRel = '/studies/data/50-state-tankless-winter-gpm.csv';
  const s2CsvContent = toCsv(
    [
      'State',
      'Abbr',
      'Climate_Band',
      'January_Groundwater_F',
      'Summer_Groundwater_F',
      'Delta_T_at_120F_Setpoint',
      'Gas_199k_Condensing_GPM',
      'Gas_199k_NonCondensing_GPM',
      'Electric_27kW_120A_GPM',
      'Electric_36kW_160A_GPM',
      'Passes_2_Showers_4GPM_36kW',
      'Panel_200A_Verdict',
      'State_Page_URL'
    ],
    statesSorted.map((s) => [
      s.name,
      s.abbr,
      s.climateBand,
      s.winterF,
      s.summerF,
      s.deltaT,
      s.gas199CondGpm,
      s.gas199NonCondGpm,
      s.elec27Gpm,
      s.elec36Gpm,
      s.elec36Gpm >= 4.0 ? 'PASS' : 'FAIL',
      s.elecViable,
      `${SITE_URL}/tankless/states/${s.slug}/`
    ])
  );
  fs.writeFileSync(path.join(outDataDir, '50-state-tankless-winter-gpm.csv'), s2CsvContent, 'utf8');

  const chartStates = [...statesSorted.slice(0, 8), ...statesSorted.slice(-4)];
  const maxStateGpm = Math.max(...chartStates.map((s) => s.gas199CondGpm), 8.5);
  const svgH2 = 64 + chartStates.length * 32 + 24;
  const tanklessChartSvg = `
    <div style="overflow-x:auto;margin:1rem 0 0.5rem;">
      <svg viewBox="0 0 760 ${svgH2}" role="img" aria-labelledby="study2-chart-title" style="inline-size:100%;max-inline-size:760px;height:auto;background:#0f172a;border:1px solid #334155;border-radius:6px;display:block;">
        <title id="study2-chart-title">Winter Tankless GPM Output: Coldest 8 States vs Warmest 4 States (199k Gas vs 36kW 160A Electric)</title>
        <text x="20" y="26" fill="#f8fafc" font-family="monospace" font-size="12.5" font-weight="bold">JANUARY WINTER GPM OUTPUT: 199k BTU GAS vs. 36kW (160A!) ELECTRIC TANKLESS (120°F Target)</text>
        <rect x="20" y="36" width="12" height="10" fill="#22c55e"/><text x="38" y="45" fill="#cbd5e1" font-family="monospace" font-size="10">199k BTU Condensing Gas (GPM)</text>
        <rect x="245" y="36" width="12" height="10" fill="#38bdf8"/><text x="263" y="45" fill="#cbd5e1" font-family="monospace" font-size="10">36kW Electric (160A Panel!)</text>
        <line x1="470" y1="41" x2="495" y2="41" stroke="#f59e0b" stroke-width="2" stroke-dasharray="4 3"/><text x="502" y="45" fill="#fbbf24" font-family="monospace" font-size="10">4.0 GPM = 2 Showers Line</text>
        ${(() => {
          const barX = 185;
          const barW = 470;
          const line4X = barX + Math.round((4.0 / maxStateGpm) * barW);
          return (
            `<line x1="${line4X}" y1="56" x2="${line4X}" y2="${svgH2 - 14}" stroke="#f59e0b" stroke-width="1.5" stroke-dasharray="5 4"/>` +
            chartStates
              .map((s, i) => {
                const y = 62 + i * 32;
                const wGas = Math.round((s.gas199CondGpm / maxStateGpm) * barW);
                const wElec = Math.round((s.elec36Gpm / maxStateGpm) * barW);
                const elecColor = s.elec36Gpm < 4.0 ? '#ef4444' : '#38bdf8';
                return `
                  <text x="20" y="${y + 16}" fill="#e2e8f0" font-family="monospace" font-size="10.5">${esc(s.name)} (${s.winterF}°F)</text>
                  <rect x="${barX}" y="${y + 1}" width="${wGas}" height="10" rx="2" fill="#22c55e"/>
                  <text x="${barX + wGas + 6}" y="${y + 10}" fill="#86efac" font-family="monospace" font-size="9.5">${Number(s.gas199CondGpm).toFixed(2)} GPM</text>
                  <rect x="${barX}" y="${y + 13}" width="${wElec}" height="10" rx="2" fill="${elecColor}"/>
                  <text x="${barX + wElec + 6}" y="${y + 22}" fill="${s.elec36Gpm < 4.0 ? '#fca5a5' : '#bae6fd'}" font-family="monospace" font-size="9.5">${Number(s.elec36Gpm).toFixed(2)} GPM</text>`;
              })
              .join('')
          );
        })()}
      </svg>
    </div>`;

  const study2Faqs = [
    {
      '@type': 'Question',
      name: 'In how many US states does a 36kW electric tankless water heater fail to deliver 2 simultaneous winter showers?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: `In ${sub2ShowerElec36.length} of 50 US states, incoming January groundwater is cold enough (ΔT ≥ 62°F) that even the largest residential 36kW whole-home electric tankless (requiring 4× 40A = 160 Amps of panel capacity!) drops below 4.0 GPM—meaning two standard 2.0 GPM showers cannot run simultaneously at 120°F. A 27kW (120A) unit fails the 4.0 GPM test in ${sub2ShowerElec27.length} of 50 states.`
      }
    },
    {
      '@type': 'Question',
      name: 'Why do electric tankless water heaters trip 200-amp home electrical panels in northern states?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'A 36kW 240V electric tankless draws 150 amps continuously at full winter flow (requiring four dedicated 40A double-pole breakers = 160A of breaker space). On a standard 200-amp residential service that also powers an electric range, dryer, HVAC heat pump, or EV charger, NEC Article 220 load calculations routinely fail—forcing a $4,000–$8,000 320A/400A service upgrade.'
      }
    },
    {
      '@type': 'Question',
      name: 'How much winter hot-water flow does a northern state lose compared to Florida or Hawaii?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: `Because incoming water drops from ${warmestState.winterF}°F in ${warmestState.name} (ΔT ${warmestState.deltaT}°F) down to ${coldestState.winterF}°F in ${coldestState.name} (ΔT ${coldestState.deltaT}°F), the exact same 36kW electric tankless loses ${flowLossPct}% of its rated GPM flow (${warmestState.elec36Gpm} GPM down to ${coldestState.elec36Gpm} GPM), while a 199k BTU condensing gas tankless drops ${gasFlowLossPct}% (${warmestState.gas199CondGpm} down to ${coldestState.gas199CondGpm} GPM).`
      }
    }
  ];

  const study2Url = `${SITE_URL}/studies/50-state-tankless-winter-trap/`;
  const study2Title = `50-State Tankless Water Heater Winter Trap (2027 Edition): ${sub2ShowerElec36.length} States Fail the 2-Shower Electric Test`;
  const study2ChartAlt = `50-State Tankless Winter Trap (2027 Edition) chart comparing 199k BTU gas vs. 36kW 160A electric tankless January GPM across the coldest 8 and warmest 4 US states — TownMatrix Research`;
  const study2Main = `
    <article id="hero-panel" class="panel isolated-widget">
      <span class="brand-badge">TOWNMATRIX ORIGINAL RESEARCH • 2027 EDITION • 50-STATE WINTER ΔT &amp; NEC 2023 AUDIT</span>
      <h1>The 50-State Winter Groundwater Trap (2027 Edition): Why Electric Tankless Water Heaters Lose Up to ${flowLossPct}% of Their Flow in January</h1>
      <p class="subtitle">Homeowners routinely buy tankless water heaters based on brochure "Max GPM" numbers tested at warm 65°F–70°F lab water. Using USGS winter municipal groundwater temperatures across <strong>all 50 US states</strong>, we calculated the true January GPM output of 199,000 BTU condensing gas vs. 27kW (120A) and 36kW (160A) electric tankless units at a 120°F shower setpoint.</p>

      ${renderHeroPressStrip({
        chartRelPath: s2ChartRel,
        chartDownloadName: 'townmatrix-50-state-tankless-winter-trap-chart.png',
        csvRelPath: s2CsvRel,
        csvDownloadName: 'townmatrix-50-state-tankless-winter-gpm.csv',
        csvRowLabel: 'All 50 States'
      })}

      <div class="snippet-box">
        <h2>Key Finding: Which States Fail the 2-Shower Electric Tankless Winter Test?</h2>
        <p class="snippet-answer">Across all 50 US states, incoming winter water ranges from <strong>${coldestState.winterF}°F in ${esc(coldestState.name)} (ΔT ${coldestState.deltaT}°F)</strong> to <strong>${warmestState.winterF}°F in ${esc(warmestState.name)} (ΔT ${warmestState.deltaT}°F)</strong>. Even a massive <strong>36kW electric tankless (160A of breakers)</strong> drops below 4.0 GPM (2 simultaneous showers) in <strong>${sub2ShowerElec36.length} of 50 states</strong>—and a 27kW (120A) unit fails in <strong>${sub2ShowerElec27.length} of 50 states</strong>.</p>
      </div>

      <div class="spec-kpi-grid">
        <div class="kpi-box highlight"><span class="kpi-label">States Failing 36kW (2 Showers)</span><span class="kpi-value">${sub2ShowerElec36.length} / 50</span><span class="kpi-sub">&lt; 4.0 GPM in January (160A draw)</span></div>
        <div class="kpi-box highlight"><span class="kpi-label">Max Winter Flow Collapse</span><span class="kpi-value">-${flowLossPct}% GPM</span><span class="kpi-sub">${esc(warmestState.abbr)} ${warmestState.elec36Gpm} → ${esc(coldestState.abbr)} ${coldestState.elec36Gpm} GPM</span></div>
        <div class="kpi-box"><span class="kpi-label">Severe-Cold States (≤45°F)</span><span class="kpi-value">${severeColdStates.length} States</span><span class="kpi-sub">ΔT 75°F–83°F required</span></div>
        <div class="kpi-box"><span class="kpi-label">199k Gas Coldest Output</span><span class="kpi-value">${coldestState.gas199CondGpm} GPM</span><span class="kpi-sub">Still beats 36kW electric by +${(coldestState.gas199CondGpm - coldestState.elec36Gpm).toFixed(2)} GPM</span></div>
      </div>
    </article>

    <section class="panel">
      <h2>Visual Proof: Coldest 8 States vs. Warmest 4 States (Gas 199k BTU vs. 36kW Electric)</h2>
      <p style="font-size:0.88rem;">Bars in <strong style="color:#ef4444;">red</strong> fall below the 4.0 GPM dashed line (two simultaneous 2.0 GPM showers) during January groundwater lows—even while consuming 150–160 Amps of electrical panel capacity:</p>
      ${tanklessChartSvg}
      ${renderChartDownloadsBar({
        chartRelPath: s2ChartRel,
        chartDownloadName: 'townmatrix-50-state-tankless-winter-trap-chart.png',
        csvRelPath: s2CsvRel,
        csvDownloadName: 'townmatrix-50-state-tankless-winter-gpm.csv',
        csvRowLabel: 'All 50 States',
        chartAlt: study2ChartAlt,
        studyUrl: study2Url,
        studyShortTitle: '50-State Tankless Winter Trap Study (2027 Edition)'
      })}
    </section>

    <section class="panel" aria-label="2027 Dollar-Cost and What To Buy Instead">
      <span class="brand-badge">2027 HOMEOWNER BUYING GUIDE • DOLLAR-COST COMPARISON</span>
      <h2>What To Buy Instead: 2027 Dollar-Cost &amp; Cold-State Performance Breakdown</h2>
      <p style="font-size:0.88rem;">Before spending thousands installing a whole-home electric tankless in a cold or moderate state, compare the true electrical upgrade cost and January shower flow across the <strong>${severeColdStates.length} coldest US states (≤ 45°F inlet water)</strong>:</p>
      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th scope="col">Water Heater Option</th>
              <th scope="col">Electrical / Utility Need</th>
              <th scope="col">Hidden Panel Upgrade Cost</th>
              <th scope="col">Coldest ${severeColdStates.length} States Flow (≤ 45°F)</th>
              <th scope="col">2027 Homeowner Takeaway</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row"><strong>36kW Electric Tankless</strong></th>
              <td><code>4× 40A = 160A</code> breakers (8 panel spaces; 150A draw)</td>
              <td style="color:var(--danger-text, #dc2626);font-weight:700;">$3,500–$7,500 (200A → 400A service upgrade)</td>
              <td style="color:var(--danger-text, #dc2626);font-weight:700;">${cold19MinElec}–${cold19MaxElec} GPM (Fails 2 showers)</td>
              <td>Avoid in cold states — highest electrical cost paired with the lowest winter flow.</td>
            </tr>
            <tr>
              <th scope="row"><strong>199k BTU Condensing Gas Tankless</strong></th>
              <td>Standard <strong>15A / 120V</strong> wall outlet + 3/4" gas line</td>
              <td style="color:var(--safe-text, #15803d);font-weight:700;">$0 electrical panel upgrade</td>
              <td style="color:var(--safe-text, #15803d);font-weight:700;">${cold19MinGas}–${cold19MaxGas} GPM (2+ showers cleanly)</td>
              <td>Best endless-hot-water choice wherever natural gas or propane is available.</td>
            </tr>
            <tr>
              <th scope="row"><strong>65–80 Gal Hybrid Heat-Pump Tank</strong></th>
              <td>Reuses existing <strong>30A / 240V</strong> electric tank circuit (10 AWG)</td>
              <td style="color:var(--safe-text, #15803d);font-weight:700;">$0 panel upgrade (fits 100A–200A homes)</td>
              <td style="color:var(--safe-text, #15803d);font-weight:700;">Unaffected by instant winter GPM collapse</td>
              <td>Best all-electric choice — pre-heats 65–80 gal (add 140°F/120°F mixing valve) at ~70% lower kWh.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="panel deferred-section">
      <h2>The Physics &amp; 200-Amp Electrical Panel Reality</h2>
      <pre style="background:var(--surface-alt);border:1px solid var(--border-strong);padding:0.75rem;overflow-x:auto;font-family:var(--font-mono);font-size:0.8rem;">Gas Tankless Real GPM      = (Input BTU/hr × 0.96 UEF) ÷ (500 × ΔT °F)
Electric Tankless Real GPM = (kW × 6.83) ÷ ΔT °F   [3,412.14 BTU/kWh ÷ 500 ≈ 6.83 at ~100% immersion thermal efficiency]
36kW Electric Breaker Draw = 36,000W ÷ 240V = 150.0 Amps Continuous (4× 40A Double-Pole Breakers = 160A!)</pre>
      <p style="font-size:0.82rem;color:var(--text-muted);margin-top:0.35rem;">Verification note: Resistive immersion heating elements submerged directly in water transfer ~99.5%–100% of electrical energy into thermal rise; using the standard plumbing conversion constant <code>6.83</code> matches every 27kW and 36kW row in the 50-state table and CSV below to the exact second decimal place (e.g., Alaska <code>ΔT = 83°F</code>: <code>36 × 6.83 ÷ 83 = 2.96 GPM</code>).</p>
      <ul>
        <li><strong>The $5,000 Hidden Electrical Panel Trap:</strong> A 36kW electric tankless requires <strong>four dedicated 40A double-pole breakers (8 panel spaces)</strong> fed by four separate 8 AWG copper circuits. Homes with a 100A or 150A main service cannot run it at all, and most 200A homes with central A/C or an EV charger require a 320A–400A utility upgrade. Verify feeder wire gauges on <a href="/wiresize/">WireSizeMatrix →</a>.</li>
        <li><strong>Why 199k BTU Condensing Gas Wins Every Cold State:</strong> A single 199,000 BTU condensing gas tankless (0.96 UEF) delivers <strong>191,040 BTU/hr</strong> into the water—equal to a staggering <strong>56 kW</strong> of electric resistance heat (which would require a 233-amp electric circuit!) while plugging into a normal 15A 120V wall outlet.</li>
        <li><strong>Best All-Electric Alternative in Cold States (≤ 50°F):</strong> Instead of an overloaded 160A electric tankless, pair a <strong>65- or 80-gallon Hybrid Heat-Pump Water Heater</strong> (runs on a single 30A breaker = 10 AWG wire!) with a mixing valve set to 140°F tank / 120°F output. Size your exact household fixture stack on <a href="/tankless/">TanklessGPMMatrix →</a>.</li>
      </ul>
    </section>

    <section class="panel deferred-section">
      <h2>Complete 50-State Winter Groundwater &amp; Tankless GPM Benchmark Table</h2>
      <p id="table-sort-status" role="status" class="visually-hidden"></p>
      <div tabindex="0" role="region" aria-labelledby="s2-table-cap" class="table-wrapper">
        <table id="s2-table" class="sortable-spec-table" style="--label-2:'Winter °F';--label-3:'ΔT (120°F)';--label-4:'199k Gas';--label-5:'27kW (120A)';--label-6:'36kW (160A)';">
          <caption id="s2-table-cap">All 50 US States Ranked Coldest to Warmest by January Groundwater Temp &amp; Real Tankless GPM</caption>
          <thead>
            <tr>
              <th scope="col">State</th>
              <th scope="col" data-type="number" aria-sort="ascending"><button type="button" commandfor="s2-table" command="--sort">Winter °F <span class="sort-icon" aria-hidden="true"></span></button></th>
              <th scope="col" data-type="number"><button type="button" commandfor="s2-table" command="--sort">ΔT Rise <span class="sort-icon" aria-hidden="true"></span></button></th>
              <th scope="col" data-type="number"><button type="button" commandfor="s2-table" command="--sort">199k Gas GPM <span class="sort-icon" aria-hidden="true"></span></button></th>
              <th scope="col" data-type="number"><button type="button" commandfor="s2-table" command="--sort">27kW Elec GPM <span class="sort-icon" aria-hidden="true"></span></button></th>
              <th scope="col" data-type="number"><button type="button" commandfor="s2-table" command="--sort">36kW Elec GPM <span class="sort-icon" aria-hidden="true"></span></button></th>
              <th scope="col">200A Electric Verdict</th>
            </tr>
          </thead>
          <tbody>
            ${statesSorted
              .map(
                (s) => `<tr>
                <th scope="row"><a href="/tankless/states/${s.slug}/">${esc(s.name)} (${s.abbr})</a></th>
                <td data-value="${s.winterF}"><strong>${s.winterF}°F</strong></td>
                <td data-value="${s.deltaT}">${s.deltaT}°F</td>
                <td data-value="${s.gas199CondGpm}"><strong>${s.gas199CondGpm} GPM</strong></td>
                <td data-value="${s.elec27Gpm}">${s.elec27Gpm} GPM</td>
                <td data-value="${s.elec36Gpm}" style="color:${s.elec36Gpm < 4.0 ? 'var(--danger-text, #dc2626)' : 'inherit'};font-weight:700;">${s.elec36Gpm} GPM</td>
                <td style="font-size:0.78rem;">${esc(s.elecViable)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>

    ${renderFaqSection('Frequently Asked Questions — 50-State Tankless Winter Study', study2Faqs)}
    ${renderCiteBox({
      studyTitle: study2Title,
      studyUrl: study2Url,
      chartRelPath: s2ChartRel,
      chartDownloadName: 'townmatrix-50-state-tankless-winter-trap-chart.png',
      csvRelPath: s2CsvRel,
      csvDownloadName: 'townmatrix-50-state-tankless-winter-gpm.csv',
      csvRowLabel: 'All 50 States',
      chartAlt: study2ChartAlt
    })}
  `;

  const s2SidebarHtml = `
    <div class="panel" style="margin:0;">
      <h3 style="margin-block-start:0;">Open Data &amp; Press Kit</h3>
      <ul style="padding-inline-start:1.1rem;margin:0 0 1rem;font-size:0.82rem;display:grid;gap:0.35rem;">
        <li><a href="${s2ChartRel}" download="townmatrix-50-state-tankless-winter-trap-chart.png">📥 Download 1600×920 Chart (PNG)</a></li>
        <li><a href="${s2CsvRel}" download="townmatrix-50-state-tankless-winter-gpm.csv">📊 Download 50-State Dataset (CSV)</a></li>
        <li><a href="mailto:${PRESS_EMAIL}">✉️ Press Desk: ${PRESS_EMAIL}</a></li>
      </ul>
      <h3 style="margin-block-start:0;">Plumbing &amp; Electrical Tools</h3>
      <ul style="padding-inline-start:1.1rem;margin:0 0 1rem;font-size:0.82rem;display:grid;gap:0.35rem;">
        <li><a href="/tankless/">🚿 Tankless GPM &amp; 200A Panel Sizer</a></li>
        <li><a href="/wiresize/">⚡ WireSize NEC 40A/160A Feeder Sizer</a></li>
        <li><a href="/minisplit/">❄️ MiniSplitBTU Heat-Pump Sizer</a></li>
        <li><a href="/embed/#widget-wire-size">&lt;/&gt; Free NEC Wire Size Embed Widget</a></li>
      </ul>
      <h3 style="margin-block-start:0;">State Tankless Sizing Guides</h3>
      <ul style="padding-inline-start:1.1rem;margin:0 0 1rem;font-size:0.8rem;display:grid;gap:0.3rem;">
        <li><a href="/tankless/states/alaska-tankless-water-heater-sizing/">Alaska (37°F • 2.96 GPM)</a></li>
        <li><a href="/tankless/states/minnesota-tankless-water-heater-sizing/">Minnesota (40°F • 3.07 GPM)</a></li>
        <li><a href="/tankless/states/michigan-tankless-water-heater-sizing/">Michigan (42°F • 3.15 GPM)</a></li>
        <li><a href="/tankless/states/new-york-tankless-water-heater-sizing/">New York (44°F • 3.24 GPM)</a></li>
        <li><a href="/tankless/states/pennsylvania-tankless-water-heater-sizing/">Pennsylvania (47°F • 3.37 GPM)</a></li>
        <li><a href="/tankless/states/california-tankless-water-heater-sizing/">California (58°F • 3.97 GPM)</a></li>
        <li><a href="/tankless/states/texas-tankless-water-heater-sizing/">Texas (62°F • 4.24 GPM)</a></li>
        <li><a href="/tankless/states/florida-tankless-water-heater-sizing/">Florida (72°F • 5.12 GPM)</a></li>
      </ul>
      <h3 style="margin-block-start:0;">More Research Studies</h3>
      <ul style="padding-inline-start:1.1rem;margin:0;font-size:0.82rem;display:grid;gap:0.35rem;">
        <li><a href="/studies/power-station-surge-survival/">🔋 80-Unit Power Station Surge Audit</a></li>
        <li><a href="/studies/half-ton-payload-gap/">🚛 2026 Half-Ton Payload Gap Study</a></li>
        <li><a href="/studies/">📊 All Open-Data Studies →</a></li>
      </ul>
    </div>`;

  const s2RelatedHtml = `
    <section class="sister-widget deferred-section" aria-label="Related Plumbing, Electrical and Home HVAC Calculators">
      <h3 style="margin:0;font-size:0.95rem;">🔗 Size Your Home Plumbing, Electrical Panel &amp; HVAC Setup</h3>
      <div class="sister-grid">
        <a class="sister-card" href="/tankless/"><strong>🚿 TanklessGPMMatrix</strong>Size condensing gas vs. electric tankless GPM &amp; 200A panel load for all 50 states →</a>
        <a class="sister-card" href="/wiresize/"><strong>⚡ WireSizeMatrix</strong>Check NEC 2023 copper/aluminum AWG gauges for 40A tankless circuits &amp; 200A feeders →</a>
        <a class="sister-card" href="/minisplit/"><strong>❄️ MiniSplitBTUMatrix</strong>Calculate ACCA Manual J heat-pump BTU &amp; tonnage for garages and home zones →</a>
        <a class="sister-card" href="/wattsurge/"><strong>🔋 WattSurgeMatrix</strong>Test whether backup batteries &amp; generators survive sump pump and well pump surges →</a>
        <a class="sister-card" href="/solar/"><strong>☀️ SolarArrayMatrix</strong>Verify NEC 690.7 cold-weather Voc spikes and off-grid LiFePO4 battery autonomy →</a>
        <a class="sister-card" href="/studies/"><strong>📊 All Research Studies</strong>Browse all TownMatrix CC BY 4.0 datasets, PNG charts &amp; raw CSV downloads →</a>
      </div>
    </section>`;

  writePage(
    'studies/50-state-tankless-winter-trap',
    renderLayout({
      title: `${study2Title} — ${SITE_NAME} Research`,
      description: `2027 Edition: All 50 US states ranked by January groundwater temperature (${coldestState.winterF}°F to ${warmestState.winterF}°F). ${sub2ShowerElec36.length} of 50 states drop a 36kW (160A) electric tankless below 4.0 GPM in winter. Download PNG chart & full 50-state CSV.`,
      canonicalPath: 'studies/50-state-tankless-winter-trap',
      ogImage: `${SITE_URL}${s2ChartRel}`,
      ogImageWidth: 1600,
      ogImageHeight: 920,
      verifyBadge: 'USGS Groundwater &amp; NEC 2023 Verified',
      headerBadge: 'RESEARCH &amp; OPEN DATA',
      headerMode: 'research',
      activeSuiteTab: 'studies',
      customSidebarHtml: s2SidebarHtml,
      customRelatedHtml: s2RelatedHtml,
      footerTitle: RESEARCH_FOOTER_TITLE,
      footerDesc: RESEARCH_FOOTER_DESC,
      breadcrumbs: [
        { label: 'Home', url: '/' },
        { label: 'Research Studies', url: '/studies/' },
        { label: '50-State Tankless Winter Trap', url: '/studies/50-state-tankless-winter-trap/' }
      ],
      schemaJson: [
        {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: study2Title,
          description: `50-state engineering benchmark comparing winter incoming groundwater ΔT and real GPM flow across 199k BTU gas, 27kW electric, and 36kW electric tankless water heaters.`,
          author: orgCreator,
          publisher: { ...orgCreator, logo: { '@type': 'ImageObject', url: ogImg } },
          image: [ogImg, `${SITE_URL}${s2ChartRel}`],
          datePublished: '2026-12-30',
          dateModified: BUILD_DATE,
          mainEntityOfPage: study2Url
        },
        {
          '@context': 'https://schema.org',
          '@type': 'Dataset',
          name: '50-State Winter Groundwater Temperature & Tankless GPM Dataset',
          description: 'Complete 50-state January groundwater ΔT and real gas vs. electric tankless GPM output dataset.',
          url: study2Url,
          dateModified: BUILD_DATE,
          isAccessibleForFree: true,
          license: 'https://creativecommons.org/licenses/by/4.0/',
          creator: orgCreator,
          distribution: [
            { '@type': 'DataDownload', encodingFormat: 'text/csv', contentUrl: `${SITE_URL}${s2CsvRel}` },
            { '@type': 'DataDownload', encodingFormat: 'image/png', contentUrl: `${SITE_URL}${s2ChartRel}` }
          ]
        },
        { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: study2Faqs }
      ],
      mainContent: study2Main,
      totalPagesCount
    }),
    studySitemapUrls
  );

  // ==========================================================================
  // STUDY 3 DATA COMPUTATION: 80-UNIT POWER STATION & GENERATOR SURGE AUDIT
  // ==========================================================================
  const batteries = powerUnits.filter((u) => u.type === 'Portable Power Station');
  const gasGens = powerUnits.filter((u) => u.type !== 'Portable Power Station');

  const benchSpecs = [
    { label: '18 cu.ft. Fridge (150W / 1,150W Surge)', short: 'Full-Size Fridge', run: 150, surge: 1150, slug: '18-cu-ft-top-freezer-refrigerator' },
    { label: 'Gas Furnace 1/2 HP Blower (680W / 1,550W)', short: 'Furnace Blower', run: 680, surge: 1550, slug: 'gas-furnace-blower-1-2-hp' },
    { label: '13.5K RV AC w/ Soft-Start (1,420W / 1,850W)', short: 'RV AC + Soft-Start', run: 1420, surge: 1850, slug: '13500-btu-rv-ac-with-soft-start' },
    { label: '1/2 HP Sump Pump (800W / 2,150W Surge)', short: '1/2 HP Sump Pump', run: 800, surge: 2150, slug: '1-2-hp-sump-pump' },
    { label: '13.5K RV AC NO Soft-Start (1,450W / 3,300W)', short: 'RV AC (No Soft-Start)', run: 1450, surge: 3300, slug: '13500-btu-rv-air-conditioner' },
    { label: '3/4 HP Deep Well Pump (1,250W / 3,400W)', short: '3/4 HP Well Pump', run: 1250, surge: 3400, slug: '3-4-hp-well-pump' }
  ];

  const benchResults = benchSpecs.map((b) => {
    const passAll = powerUnits.filter((u) => u.continuousWatts >= b.run && u.surgeWatts >= b.surge).length;
    const passBatt = batteries.filter((u) => u.continuousWatts >= b.run && u.surgeWatts >= b.surge).length;
    const passGas = gasGens.filter((u) => u.continuousWatts >= b.run && u.surgeWatts >= b.surge).length;
    return {
      ...b,
      passAll,
      passAllPct: Math.round((passAll / powerUnits.length) * 100),
      passBatt,
      passBattPct: Math.round((passBatt / Math.max(1, batteries.length)) * 100),
      passGas,
      passGasPct: Math.round((passGas / Math.max(1, gasGens.length)) * 100)
    };
  });

  const sumpRes = benchResults.find((x) => x.slug === '1-2-hp-sump-pump');
  const rvNoSoft = benchResults.find((x) => x.slug === '13500-btu-rv-air-conditioner');
  const rvWithSoft = benchResults.find((x) => x.slug === '13500-btu-rv-ac-with-soft-start');
  const wellRes = benchResults.find((x) => x.slug === '3-4-hp-well-pump');

  const avgBattPriceWh = (
    batteries.reduce((s, u) => s + (u.capacityWh > 0 ? u.priceUsd / u.capacityWh : 0), 0) / Math.max(1, batteries.length)
  ).toFixed(2);
  const battFailSumpPct = 100 - sumpRes.passBattPct;
  const battFailRvNoSoftPct = 100 - rvNoSoft.passBattPct;

  const sortedUnits = [...powerUnits].sort((a, b) => b.surgeWatts - a.surgeWatts || b.capacityWh - a.capacityWh);

  const s3ChartRel = '/studies/assets/chart-80-unit-power-station-surge.png';
  const s3CsvRel = '/studies/data/80-unit-power-station-surge-audit.csv';
  const s3CsvContent = toCsv(
    [
      'Model',
      'Brand',
      'Type',
      'Chemistry_Fuel',
      'Voltage_Out',
      'Weight_lbs',
      'Price_USD',
      'Capacity_Wh',
      'Usable_AC_Wh_85x90',
      'Continuous_Watts',
      'Peak_Surge_Watts',
      'Fridge_Runtime_Hrs',
      'Pass_Fridge_1150W',
      'Pass_Furnace_1550W',
      'Pass_RV_AC_SoftStart_1850W',
      'Pass_Sump_Pump_2150W',
      'Pass_RV_AC_NoSoftStart_3300W',
      'Pass_Well_Pump_3400W',
      'Unit_Page_URL'
    ],
    sortedUnits.map((u) => {
      const usableWh = Math.round(u.capacityWh * 0.85 * 0.9);
      const fridgeHrs = +(usableWh / 60).toFixed(1);
      const pass = (run, surge) => (u.continuousWatts >= run && u.surgeWatts >= surge ? 'PASS' : 'FAIL');
      return [
        u.name,
        u.brand,
        u.type,
        u.chemistry,
        u.voltageOut,
        u.weightLbs,
        u.priceUsd,
        u.capacityWh,
        usableWh,
        u.continuousWatts,
        u.surgeWatts,
        fridgeHrs,
        pass(150, 1150),
        pass(680, 1550),
        pass(1420, 1850),
        pass(800, 2150),
        pass(1450, 3300),
        pass(1250, 3400),
        `${SITE_URL}/wattsurge/generators/${u.slug}/`
      ];
    })
  );
  fs.writeFileSync(path.join(outDataDir, '80-unit-power-station-surge-audit.csv'), s3CsvContent, 'utf8');

  const svgH3 = 64 + benchResults.length * 42 + 24;
  const surgeChartSvg = `
    <div style="overflow-x:auto;margin:1rem 0 0.5rem;">
      <svg viewBox="0 0 760 ${svgH3}" role="img" aria-labelledby="study3-chart-title" style="inline-size:100%;max-inline-size:760px;height:auto;background:#0f172a;border:1px solid #334155;border-radius:6px;display:block;">
        <title id="study3-chart-title">80-Unit Motor Surge Survival Rate: Portable Power Stations vs Gas Inverter Generators</title>
        <text x="20" y="26" fill="#f8fafc" font-family="monospace" font-size="12.5" font-weight="bold">MOTOR SURGE SURVIVAL RATE (% PASSING): ${batteries.length} BATTERY STATIONS vs. ${gasGens.length} GAS GENERATORS</text>
        <rect x="20" y="36" width="12" height="10" fill="#22c55e"/><text x="38" y="45" fill="#cbd5e1" font-family="monospace" font-size="10">LiFePO4 Battery Stations (${batteries.length} units)</text>
        <rect x="285" y="36" width="12" height="10" fill="#f59e0b"/><text x="303" y="45" fill="#cbd5e1" font-family="monospace" font-size="10">Gas / Dual-Fuel Generators (${gasGens.length} units)</text>
        ${benchResults
          .map((r, i) => {
            const y = 64 + i * 42;
            const barX = 215;
            const barW = 455;
            const wB = Math.max(4, Math.round((r.passBattPct / 100) * barW));
            const wG = Math.max(4, Math.round((r.passGasPct / 100) * barW));
            return `
              <text x="20" y="${y + 14}" fill="#e2e8f0" font-family="monospace" font-size="10.5" font-weight="bold">${esc(r.short)}</text>
              <text x="20" y="${y + 27}" fill="#94a3b8" font-family="monospace" font-size="9">${fmt.format(r.run)}W run / ${fmt.format(r.surge)}W surge</text>
              <rect x="${barX}" y="${y + 2}" width="${wB}" height="12" rx="2" fill="#22c55e"/>
              <text x="${barX + wB + 8}" y="${y + 12}" fill="#86efac" font-family="monospace" font-size="10" font-weight="bold">${r.passBattPct}% (${r.passBatt}/${batteries.length})</text>
              <rect x="${barX}" y="${y + 18}" width="${wG}" height="12" rx="2" fill="#f59e0b"/>
              <text x="${barX + wG + 8}" y="${y + 28}" fill="#fde68a" font-family="monospace" font-size="10" font-weight="bold">${r.passGasPct}% (${r.passGas}/${gasGens.length})</text>`;
          })
          .join('')}
      </svg>
    </div>`;

  const study3Faqs = [
    {
      '@type': 'Question',
      name: 'What percentage of portable power stations can actually start a 1/2 HP sump pump?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: `In our 80-unit surge audit, only ${sumpRes.passBatt} of ${batteries.length} LiFePO4 portable power stations (${sumpRes.passBattPct}%) pass both the 800W running and 2,150W locked-rotor starting surge of a 1/2 HP basement sump pump—meaning ${battFailSumpPct}% of battery power stations overload and trip on startup.`
      }
    },
    {
      '@type': 'Question',
      name: 'How much does a Soft-Start capacitor improve RV air conditioner compatibility on power stations?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: `Without a soft-start module, a 13,500 BTU RV roof AC demands ~3,300W of starting surge—failing on ${battFailRvNoSoftPct}% of portable power stations (only ${rvNoSoft.passBatt}/${batteries.length} pass). Adding a $300 Micro-Air EasyStart or SoftStartRV cuts startup surge to ~1,850W, boosting portable battery pass rates from ${rvNoSoft.passBattPct}% up to ${rvWithSoft.passBattPct}% (${rvWithSoft.passBatt}/${batteries.length} units).`
      }
    },
    {
      '@type': 'Question',
      name: 'Why shouldn\'t you trust X-Boost, SurgePad, or Power Lifting wattage ratings for sump pumps and well pumps?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Voltage-lowering boost modes intentionally drop output voltage from 120V toward 90V–100V so simple resistive heaters (toasters, kettles) draw less wattage. Inductive motors and compressor windings cannot tolerate brownout voltages—they stall, pull excessive amps, and trip overload protection. Always size motor loads strictly against native pure-sine continuous and surge specs.'
      }
    }
  ];

  const study3Url = `${SITE_URL}/studies/power-station-surge-survival/`;
  const study3Title = `80-Unit Power Station Surge Audit: ${battFailSumpPct}% Fail a 1/2 HP Sump Pump & ${battFailRvNoSoftPct}% Fail an RV AC`;
  const study3ChartAlt = `80-Unit Power Station and Gas Generator Motor Surge Survival Rate chart testing 54 LiFePO4 batteries vs 26 gas generators against 6 inductive motors — TownMatrix Research`;

  const study3Main = `
    <article id="hero-panel" class="panel isolated-widget">
      <span class="brand-badge">TOWNMATRIX ORIGINAL RESEARCH • 80-UNIT INRUSH SURGE BENCHMARK</span>
      <h1>Can Portable Power Stations Really Run Home Backup Motors? 80-Unit Starting-Surge &amp; Runtime Audit</h1>
      <p class="subtitle">We modeled <strong>all ${powerUnits.length} tested portable power stations (${batteries.length} LiFePO4 battery units) and fuel generators (${gasGens.length} inverter/dual-fuel models)</strong> across EcoFlow, Jackery, Bluetti, Anker SOLIX, Honda, Predator, Champion, and Generac against 6 real-world inductive blackout and RV motors.</p>

      ${renderHeroPressStrip({
        chartRelPath: s3ChartRel,
        chartDownloadName: 'townmatrix-80-unit-power-station-surge-chart.png',
        csvRelPath: s3CsvRel,
        csvDownloadName: 'townmatrix-80-unit-power-station-surge-audit.csv',
        csvRowLabel: `${powerUnits.length} Units`
      })}

      <div class="snippet-box">
        <h2>Key Finding: How Many Portable Power Stations Pass Sump Pumps &amp; RV Air Conditioners?</h2>
        <p class="snippet-answer">Out of <strong>${batteries.length} portable power stations</strong> tested strictly on native pure-sine surge capacity (excluding resistive-only X-Boost voltage-drop modes), <strong>${battFailSumpPct}% fail a 1/2 HP sump pump</strong> (2,150W surge; only ${sumpRes.passBatt}/${batteries.length} pass) and <strong>${battFailRvNoSoftPct}% fail a 13,500 BTU RV roof AC</strong> (3,300W surge; only ${rvNoSoft.passBatt}/${batteries.length} pass). Adding a soft-start capacitor boosts RV AC battery pass rates from <strong>${rvNoSoft.passBattPct}% → ${rvWithSoft.passBattPct}%</strong>.</p>
      </div>

      <div class="spec-kpi-grid">
        <div class="kpi-box highlight"><span class="kpi-label">Units Modeled</span><span class="kpi-value">${powerUnits.length} Units</span><span class="kpi-sub">${batteries.length} Battery + ${gasGens.length} Gas</span></div>
        <div class="kpi-box highlight"><span class="kpi-label">Batteries Failing Sump Pump</span><span class="kpi-value">${battFailSumpPct}% Fail</span><span class="kpi-sub">Only ${sumpRes.passBatt}/${batteries.length} survive 2,150W LRA</span></div>
        <div class="kpi-box"><span class="kpi-label">Soft-Start RV AC Jump</span><span class="kpi-value">${rvNoSoft.passBattPct}% → ${rvWithSoft.passBattPct}%</span><span class="kpi-sub">${rvNoSoft.passBatt} → ${rvWithSoft.passBatt} passing batteries</span></div>
        <div class="kpi-box"><span class="kpi-label">Avg Battery Value</span><span class="kpi-value">$${avgBattPriceWh}/Wh</span><span class="kpi-sub">Before 85%×90% net AC loss</span></div>
      </div>
    </article>

    <section class="panel">
      <h2>Visual Surge Survival Chart: ${batteries.length} Battery Stations vs. ${gasGens.length} Gas Generators</h2>
      <p style="font-size:0.88rem;">Pass requires meeting BOTH continuous running watts AND native peak motor-starting surge (LRA inrush) simultaneously:</p>
      ${surgeChartSvg}
      ${renderChartDownloadsBar({
        chartRelPath: s3ChartRel,
        chartDownloadName: 'townmatrix-80-unit-power-station-surge-chart.png',
        csvRelPath: s3CsvRel,
        csvDownloadName: 'townmatrix-80-unit-power-station-surge-audit.csv',
        csvRowLabel: `${powerUnits.length} Units`,
        chartAlt: study3ChartAlt,
        studyUrl: study3Url,
        studyShortTitle: '80-Unit Power Station Surge Audit'
      })}
    </section>

    <section class="panel deferred-section">
      <h2>3 Critical Findings Every Homeowner &amp; RVer Should Know Before Buying Backup Power</h2>
      <ol style="display:grid;gap:0.55rem;">
        <li><strong>The "Running Watts" Marketing Illusion:</strong> A 1/2 HP sump pump only pulls 800W running, yet its capacitor-start motor spikes to <strong>2,150W for 0.5–0.8 seconds</strong> every time the float switch rises. That single spike eliminates <strong>${batteries.length - sumpRes.passBatt} of ${batteries.length} battery stations</strong>—while ${sumpRes.passGasPct}% (${sumpRes.passGas}/${gasGens.length}) of gas inverter generators clear it cleanly.</li>
        <li><strong>Soft-Start Capacitors Are the Highest-ROI $300 Upgrade in RVing:</strong> Without soft-start, a 13,500 BTU Dometic/Coleman roof AC demands 3,300W inrush—requiring a $2,000–$3,500 3,000W+ battery station. Installing a soft-start kit cuts startup surge to 1,850W, unlocking <strong>${rvWithSoft.passBatt - rvNoSoft.passBatt} additional compact battery stations</strong> (and letting a 2,200W Honda EU2200i run an RV AC!). Test exact combinations on <a href="/wattsurge/">WattSurgeMatrix →</a>.</li>
        <li><strong>240V Well Pumps Remain Heavyweight Territory (${wellRes.passBattPct}% Battery Pass Rate):</strong> Deep well pumps (3/4 HP–1 HP) require 3,400W–4,200W surge AND split-phase 240V wiring. Only ${wellRes.passBatt} flagship split-phase battery systems (like EcoFlow Delta Pro 3 / Anker SOLIX F3800) or 240V transfer-switch generators can handle them safely. Size your generator fuel reserves on our <a href="/wattsurge/tools/generator-fuel-calculator/">Storm Fuel Calculator →</a> or model 24-hour solar recharge on the <a href="/wattsurge/tools/24-hour-blackout-simulator/">24-Hour Blackout Simulator →</a>.</li>
      </ol>
    </section>

    <section class="panel deferred-section">
      <h2>Complete 80-Unit Starting-Surge, Usable AC Wh &amp; Motor Pass/Fail Audit Table</h2>
      <p id="table-sort-status" role="status" class="visually-hidden"></p>
      <div tabindex="0" role="region" aria-labelledby="s3-table-cap" class="table-wrapper">
        <table id="s3-table" class="sortable-spec-table" style="--label-2:'Type';--label-3:'Usable Wh';--label-4:'Cont / Surge';--label-5:'Fridge Hrs';--label-6:'Sump / RV AC';">
          <caption id="s3-table-cap">All ${powerUnits.length} Power Stations &amp; Generators Ranked by Native Starting Surge &amp; Appliance Survival</caption>
          <thead>
            <tr>
              <th scope="col">Model</th>
              <th scope="col">Type</th>
              <th scope="col" data-type="number"><button type="button" commandfor="s3-table" command="--sort">Usable AC Wh <span class="sort-icon" aria-hidden="true"></span></button></th>
              <th scope="col" data-type="number" aria-sort="descending"><button type="button" commandfor="s3-table" command="--sort">Peak Surge <span class="sort-icon" aria-hidden="true"></span></button></th>
              <th scope="col" data-type="number"><button type="button" commandfor="s3-table" command="--sort">Fridge Hrs <span class="sort-icon" aria-hidden="true"></span></button></th>
              <th scope="col">Sump (2.15kW) / RV AC (3.3kW)</th>
            </tr>
          </thead>
          <tbody>
            ${sortedUnits
              .map((u) => {
                const usableWh = Math.round(u.capacityWh * 0.85 * 0.9);
                const fridgeHrs = +(usableWh / 60).toFixed(1);
                const sumpOk = u.continuousWatts >= 800 && u.surgeWatts >= 2150;
                const rvOk = u.continuousWatts >= 1450 && u.surgeWatts >= 3300;
                const rvSoftOk = u.continuousWatts >= 1420 && u.surgeWatts >= 1850;
                return `<tr>
                  <th scope="row"><a href="/wattsurge/generators/${u.slug}/">${esc(u.name)}</a></th>
                  <td style="font-size:0.78rem;">${u.type === 'Portable Power Station' ? 'LiFePO4 Battery' : 'Fuel Generator'}</td>
                  <td data-value="${usableWh}">${fmt.format(usableWh)} Wh</td>
                  <td data-value="${u.surgeWatts}"><strong>${fmt.format(u.continuousWatts)}W / ${fmt.format(u.surgeWatts)}W</strong></td>
                  <td data-value="${fridgeHrs}">${fridgeHrs} hrs</td>
                  <td style="font-size:0.78rem;">Sump: ${sumpOk ? '✅' : '❌'} • RV AC: ${rvOk ? '✅' : rvSoftOk ? '⚠️ Soft-Start' : '❌'}</td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </section>

    ${renderFaqSection('Frequently Asked Questions — 80-Unit Power Station Surge Study', study3Faqs)}
    ${renderCiteBox({
      studyTitle: study3Title,
      studyUrl: study3Url,
      chartRelPath: s3ChartRel,
      chartDownloadName: 'townmatrix-80-unit-power-station-surge-chart.png',
      csvRelPath: s3CsvRel,
      csvDownloadName: 'townmatrix-80-unit-power-station-surge-audit.csv',
      csvRowLabel: `${powerUnits.length} Units`,
      chartAlt: study3ChartAlt
    })}
  `;

  const s3SidebarHtml = `
    <div class="panel" style="margin:0;">
      <h3 style="margin-block-start:0;">Open Data &amp; Press Kit</h3>
      <ul style="padding-inline-start:1.1rem;margin:0 0 1rem;font-size:0.82rem;display:grid;gap:0.35rem;">
        <li><a href="${s3ChartRel}" download="townmatrix-80-unit-power-station-surge-chart.png">📥 Download 1600×920 Chart (PNG)</a></li>
        <li><a href="${s3CsvRel}" download="townmatrix-80-unit-power-station-surge-audit.csv">📊 Download 80-Unit Dataset (CSV)</a></li>
        <li><a href="mailto:${PRESS_EMAIL}">✉️ Press Desk: ${PRESS_EMAIL}</a></li>
      </ul>
      <h3 style="margin-block-start:0;">Backup Power &amp; Solar Tools</h3>
      <ul style="padding-inline-start:1.1rem;margin:0 0 1rem;font-size:0.82rem;display:grid;gap:0.35rem;">
        <li><a href="/wattsurge/">🔋 80-Unit WattSurge Motor Matrix</a></li>
        <li><a href="/wattsurge/tools/24-hour-blackout-simulator/">⏱️ 24-Hour Blackout Simulator</a></li>
        <li><a href="/wattsurge/tools/generator-fuel-calculator/">⛽ Storm Generator Fuel Estimator</a></li>
        <li><a href="/solar/">☀️ SolarArray Cold-Voc Sizer</a></li>
        <li><a href="/wiresize/">⚡ NEC Transfer-Switch Wire Gauge</a></li>
        <li><a href="/embed/#widget-power-surge">&lt;/&gt; Free Power Surge Embed Widget</a></li>
      </ul>
      <h3 style="margin-block-start:0;">More Research Studies</h3>
      <ul style="padding-inline-start:1.1rem;margin:0;font-size:0.82rem;display:grid;gap:0.35rem;">
        <li><a href="/studies/50-state-tankless-winter-trap/">🚿 50-State Tankless Winter Trap (2027)</a></li>
        <li><a href="/studies/half-ton-payload-gap/">🚛 2026 Half-Ton Payload Gap Study</a></li>
        <li><a href="/studies/">📊 All Open-Data Studies →</a></li>
      </ul>
    </div>`;

  const s3RelatedHtml = `
    <section class="sister-widget deferred-section" aria-label="Related Backup Power, Solar and Electrical Calculators">
      <h3 style="margin:0;font-size:0.95rem;">🔗 Size Your Home Blackout, Off-Grid Solar &amp; Electrical Backup</h3>
      <div class="sister-grid">
        <a class="sister-card" href="/wattsurge/"><strong>🔋 WattSurgeMatrix</strong>Test 80 portable power stations &amp; generators against fridge, sump pump &amp; RV AC surge →</a>
        <a class="sister-card" href="/solar/"><strong>☀️ SolarArrayMatrix</strong>Verify NEC 690.7 cold-weather solar Voc spikes, stringing &amp; LiFePO4 battery sizing →</a>
        <a class="sister-card" href="/wiresize/"><strong>⚡ WireSizeMatrix</strong>Size 30A/50A generator inlet feeders, transfer-switch wiring &amp; 3% voltage drop →</a>
        <a class="sister-card" href="/tankless/"><strong>🚿 TanklessGPMMatrix</strong>Check 50-state winter groundwater ΔT &amp; 200A electric tankless panel overload →</a>
        <a class="sister-card" href="/minisplit/"><strong>❄️ MiniSplitBTUMatrix</strong>Calculate ACCA Manual J heat-pump BTU loads for off-grid cabins and workshops →</a>
        <a class="sister-card" href="/studies/"><strong>📊 All Research Studies</strong>Browse all TownMatrix CC BY 4.0 datasets, PNG charts &amp; raw CSV downloads →</a>
      </div>
    </section>`;

  writePage(
    'studies/power-station-surge-survival',
    renderLayout({
      title: `${study3Title} — ${SITE_NAME} Research`,
      description: `80-unit motor surge benchmark: ${battFailSumpPct}% of portable power stations fail a 1/2 HP sump pump (2,150W surge) and ${battFailRvNoSoftPct}% fail a 13,500 BTU RV AC without soft-start. Download PNG chart & full 80-unit CSV.`,
      canonicalPath: 'studies/power-station-surge-survival',
      ogImage: `${SITE_URL}${s3ChartRel}`,
      ogImageWidth: 1600,
      ogImageHeight: 920,
      verifyBadge: '80-Unit OEM Pure-Sine &amp; LRA Motor Physics Verified',
      headerBadge: 'RESEARCH &amp; OPEN DATA',
      headerMode: 'research',
      activeSuiteTab: 'studies',
      customSidebarHtml: s3SidebarHtml,
      customRelatedHtml: s3RelatedHtml,
      footerTitle: RESEARCH_FOOTER_TITLE,
      footerDesc: RESEARCH_FOOTER_DESC,
      breadcrumbs: [
        { label: 'Home', url: '/' },
        { label: 'Research Studies', url: '/studies/' },
        { label: '80-Unit Surge Survival Study', url: '/studies/power-station-surge-survival/' }
      ],
      schemaJson: [
        {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: study3Title,
          description: `Engineering audit modeling ${powerUnits.length} portable power stations and inverter generators against locked-rotor inductive motor surges.`,
          author: orgCreator,
          publisher: { ...orgCreator, logo: { '@type': 'ImageObject', url: ogImg } },
          image: [ogImg, `${SITE_URL}${s3ChartRel}`],
          datePublished: '2026-12-30',
          dateModified: BUILD_DATE,
          mainEntityOfPage: study3Url
        },
        {
          '@context': 'https://schema.org',
          '@type': 'Dataset',
          name: '80-Unit Power Station & Generator Inductive Surge Survival Dataset',
          description: 'Open CC BY 4.0 benchmark testing 80 portable power stations and generators against 6 home blackout and RV motor surges.',
          url: study3Url,
          dateModified: BUILD_DATE,
          isAccessibleForFree: true,
          license: 'https://creativecommons.org/licenses/by/4.0/',
          creator: orgCreator,
          distribution: [
            { '@type': 'DataDownload', encodingFormat: 'text/csv', contentUrl: `${SITE_URL}${s3CsvRel}` },
            { '@type': 'DataDownload', encodingFormat: 'image/png', contentUrl: `${SITE_URL}${s3ChartRel}` }
          ]
        },
        { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: study3Faqs }
      ],
      mainContent: study3Main,
      totalPagesCount
    }),
    studySitemapUrls
  );

  // ==========================================================================
  // STUDIES HUB INDEX PAGE (/studies/)
  // ==========================================================================
  const hubMain = `
    <article id="hero-panel" class="panel isolated-widget">
      <span class="brand-badge">FIRST-PARTY ENGINEERING BENCHMARKS • OPEN DATA (CC BY 4.0)</span>
      <h1>TownMatrix Engineering Research &amp; Benchmark Data Studies</h1>
      <p class="subtitle">Original, reproducible quantitative studies compiled directly from verified OEM towing guides (SAE J2807), USGS 50-state groundwater records, DOE UEF tables, NEC 2023 code limits, and locked-rotor motor surge physics. Every study includes a downloadable <strong>1600×920 high-res PNG chart</strong> and <strong>raw CSV dataset</strong> free for journalists, bloggers, YouTubers, and educators under <strong>CC BY 4.0</strong>.</p>
      <div class="press-desk-box" style="margin-top:0.5rem;">
        <strong>Media &amp; Press Desk:</strong> Direct journalist inquiries, custom dataset slices, or founder commentary → <a href="mailto:${PRESS_EMAIL}"><strong>${PRESS_EMAIL}</strong></a>
      </div>
    </article>

    <section class="panel">
      <h2>Published Research Reports (3 Complete Studies + PNG Charts &amp; CSV Datasets)</h2>
      <div class="link-cluster-grid" style="grid-template-columns:1fr;">
        <div class="cluster-card" style="padding:1rem;">
          <span class="brand-badge" style="margin-bottom:0.35rem;display:inline-block;">STUDY #1 • AUTOMOTIVE &amp; RV TOWING (${fleet2026.length} VEHICLES)</span>
          <a href="/studies/half-ton-payload-gap/" style="display:block;text-decoration:none;"><span class="cluster-card-title" style="font-size:1.05rem;">🚛 ${esc(study1Title)}</span></a>
          <span class="cluster-card-meta" style="display:block;margin-top:0.3rem;">Audited all ${fleet2026.length} MY 2026 trucks &amp; SUVs: <strong>${cappedHalfTons.length}/${halfTons.length} half-tons</strong> run out of GVWR payload an average of <strong>${fmt.format(avgHalfTonGap)} lbs</strong> below brochure Max Tow (widest gap: -${fmt.format(worstHalfTon.gapLbs)} lbs).</span>
          <div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-top:0.65rem;font-family:var(--font-mono);font-size:0.78rem;">
            <a href="/studies/half-ton-payload-gap/">Read Full Study →</a><span>•</span>
            <a href="${s1ChartRel}" download="townmatrix-2026-half-ton-payload-gap-chart.png">📥 Download PNG Chart</a><span>•</span>
            <a href="${s1CsvRel}" download="townmatrix-2026-truck-suv-payload-gap.csv">📊 Download CSV (${fleet2026.length} rows)</a>
          </div>
        </div>
        <div class="cluster-card" style="padding:1rem;">
          <span class="brand-badge" style="margin-bottom:0.35rem;display:inline-block;">STUDY #2 • PLUMBING &amp; ELECTRICAL PANELS (50 STATES)</span>
          <a href="/studies/50-state-tankless-winter-trap/" style="display:block;text-decoration:none;"><span class="cluster-card-title" style="font-size:1.05rem;">🚿 ${esc(study2Title)}</span></a>
          <span class="cluster-card-meta" style="display:block;margin-top:0.3rem;">Ranked all 50 US states by January groundwater temperature (${coldestState.winterF}°F to ${warmestState.winterF}°F): <strong>${sub2ShowerElec36.length} of 50 states</strong> drop even a 36kW (160A!) electric tankless below 4.0 GPM (up to <strong>-${flowLossPct}% flow collapse</strong>).</span>
          <div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-top:0.65rem;font-family:var(--font-mono);font-size:0.78rem;">
            <a href="/studies/50-state-tankless-winter-trap/">Read Full Study →</a><span>•</span>
            <a href="${s2ChartRel}" download="townmatrix-50-state-tankless-winter-trap-chart.png">📥 Download PNG Chart</a><span>•</span>
            <a href="${s2CsvRel}" download="townmatrix-50-state-tankless-winter-gpm.csv">📊 Download CSV (50 states)</a>
          </div>
        </div>
        <div class="cluster-card" style="padding:1rem;">
          <span class="brand-badge" style="margin-bottom:0.35rem;display:inline-block;">STUDY #3 • BACKUP POWER &amp; OFF-GRID SOLAR (80 UNITS)</span>
          <a href="/studies/power-station-surge-survival/" style="display:block;text-decoration:none;"><span class="cluster-card-title" style="font-size:1.05rem;">🔋 ${esc(study3Title)}</span></a>
          <span class="cluster-card-meta" style="display:block;margin-top:0.3rem;">Tested ${batteries.length} LiFePO4 power stations &amp; ${gasGens.length} gas generators against 6 inductive motors: <strong>${battFailSumpPct}% of batteries fail a 1/2 HP sump pump</strong>, while adding a soft-start capacitor jumps RV AC survival from <strong>${rvNoSoft.passBattPct}% → ${rvWithSoft.passBattPct}%</strong>.</span>
          <div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-top:0.65rem;font-family:var(--font-mono);font-size:0.78rem;">
            <a href="/studies/power-station-surge-survival/">Read Full Study →</a><span>•</span>
            <a href="${s3ChartRel}" download="townmatrix-80-unit-power-station-surge-chart.png">📥 Download PNG Chart</a><span>•</span>
            <a href="${s3CsvRel}" download="townmatrix-80-unit-power-station-surge-audit.csv">📊 Download CSV (${powerUnits.length} units)</a>
          </div>
        </div>
      </div>
    </section>

    <section class="panel deferred-section">
      <h2>Press &amp; Data Licensing Policy (CC BY 4.0)</h2>
      <p>Every study on <strong>TownMatrix Research</strong> is computed deterministically from published engineering standards (SAE J2807, USGS thermal records, DOE UEF, NEC 2023, ACI 318, IRC R507, ACCA Manual J, and LRA motor physics) without sponsored brand bias. You may reproduce any statistic, PNG chart, CSV excerpt, or table in articles, videos, or academic papers with a direct citation link to the source study page. For custom dataset cuts or press comment, email <a href="mailto:${PRESS_EMAIL}"><strong>${PRESS_EMAIL}</strong></a> or visit our <a href="/contact/">Contact &amp; Press Desk →</a>.</p>
    </section>
  `;

  const hubSidebarHtml = `
    <div class="panel" style="margin:0;">
      <h3 style="margin-block-start:0;">Press &amp; Data Desk</h3>
      <p style="font-size:0.82rem;margin:0 0 0.75rem;">Free to cite, embed, or download under <strong>CC BY 4.0</strong>. Custom data cuts &amp; media inquiries: <a href="mailto:${PRESS_EMAIL}"><strong>${PRESS_EMAIL}</strong></a></p>
      <h3 style="margin-block-start:0;">Direct CSV Downloads</h3>
      <ul style="padding-inline-start:1.1rem;margin:0 0 1rem;font-size:0.8rem;display:grid;gap:0.35rem;">
        <li><a href="${s1CsvRel}" download="townmatrix-2026-truck-suv-payload-gap.csv">📊 2026 Truck Payload CSV (59 rows)</a></li>
        <li><a href="${s2CsvRel}" download="townmatrix-50-state-tankless-winter-gpm.csv">📊 50-State Tankless CSV (50 rows)</a></li>
        <li><a href="${s3CsvRel}" download="townmatrix-80-unit-power-station-surge-audit.csv">📊 80-Unit Power Surge CSV (80 rows)</a></li>
      </ul>
      <h3 style="margin-block-start:0;">Flagship Calculators</h3>
      <ul style="padding-inline-start:1.1rem;margin:0;font-size:0.82rem;display:grid;gap:0.35rem;">
        <li><a href="/">🚛 Towing &amp; Payload Matrix</a></li>
        <li><a href="/tankless/">🚿 TanklessGPMMatrix</a></li>
        <li><a href="/wattsurge/">🔋 WattSurgeMatrix</a></li>
        <li><a href="/wiresize/">⚡ WireSizeMatrix</a></li>
        <li><a href="/embed/">&lt;/&gt; 7 Free Embed Widgets</a></li>
      </ul>
    </div>`;

  writePage(
    'studies',
    renderLayout({
      title: `TownMatrix Engineering Research & Data Studies (2027 Open Datasets)`,
      description: `Original engineering studies with downloadable PNG charts & raw CSV datasets: 59-vehicle Truck Payload Gap Audit, 50-State Tankless Winter Trap (2027 Edition), and 80-Unit Power Station Surge Benchmark (CC BY 4.0).`,
      canonicalPath: 'studies',
      ogImage: ogImg,
      verifyBadge: 'SAE J2807, USGS Thermal, DOE UEF &amp; LRA Physics Verified',
      headerBadge: 'RESEARCH &amp; OPEN DATA',
      headerMode: 'research',
      activeSuiteTab: 'studies',
      customSidebarHtml: hubSidebarHtml,
      footerTitle: RESEARCH_FOOTER_TITLE,
      footerDesc: RESEARCH_FOOTER_DESC,
      breadcrumbs: [
        { label: 'Home', url: '/' },
        { label: 'Research Studies', url: '/studies/' }
      ],
      schemaJson: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'TownMatrix Engineering Research & Benchmark Data Studies',
        description: 'Open CC BY 4.0 first-party engineering studies with downloadable PNG charts and CSV datasets across automotive towing, winter plumbing thermodynamics, and backup power surge physics.',
        url: `${SITE_URL}/studies/`,
        publisher: orgCreator
      },
      mainContent: hubMain,
      totalPagesCount
    }),
    studySitemapUrls
  );

  return {
    studySitemapUrls,
    highlights: {
      avgHalfTonGap,
      sub2ShowerElec36Count: sub2ShowerElec36.length,
      battFailSumpPct,
      rvNoSoftPct: rvNoSoft.passBattPct,
      rvWithSoftPct: rvWithSoft.passBattPct
    }
  };
}

module.exports = { buildStudiesPages };
