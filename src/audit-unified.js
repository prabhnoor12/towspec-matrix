const fs = require('fs');
const path = require('path');
const { SITE_URL, ALL_SUBFOLDERS, getMountedSubfolders } = require('./subfolders-config');

const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const FORBIDDEN_DOMAINS = ALL_SUBFOLDERS.map((s) => s.oldOrigin.replace(/^https?:\/\//, ''));
const FORBIDDEN_SUBFOLDER_ENTRIES = ['privacy-policy', 'terms', 'contact', '404.html', 'robots.txt', 'sitemap.xml', 'wrangler.jsonc', 'src'];

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function resolveDiskTarget(urlPath) {
  const clean = urlPath.split('#')[0].split('?')[0];
  if (clean === '/' || clean === '') {
    return fs.existsSync(path.join(DIST_DIR, 'index.html'));
  }
  const rel = clean.replace(/^\/+/, '');
  if (clean.endsWith('/')) {
    return fs.existsSync(path.join(DIST_DIR, rel, 'index.html'));
  }
  return fs.existsSync(path.join(DIST_DIR, rel)) || fs.existsSync(path.join(DIST_DIR, rel, 'index.html'));
}

function urlPathFromHtmlFile(fullPath) {
  const rel = path.relative(DIST_DIR, fullPath).replace(/\\/g, '/');
  if (rel === 'index.html') return '/';
  if (rel === '404.html') return '/404.html';
  if (rel.endsWith('/index.html')) return '/' + rel.slice(0, -'index.html'.length);
  return '/' + rel;
}

function runAudit() {
  const t0 = Date.now();
  const mounted = getMountedSubfolders();
  const errors = [];
  const allFiles = walkFiles(DIST_DIR);
  const htmlFiles = allFiles.filter((f) => f.endsWith('.html'));

  // 1. Cloudflare Free Tier Limits & Homepage Weight
  if (allFiles.length >= 20000) {
    errors.push(`Cloudflare 20k asset cap exceeded: ${allFiles.length} files`);
  }
  let maxFileBytes = 0;
  let maxFileName = '';
  for (const f of allFiles) {
    const sz = fs.statSync(f).size;
    if (sz > maxFileBytes) {
      maxFileBytes = sz;
      maxFileName = path.relative(DIST_DIR, f);
    }
    if (sz > 25 * 1024 * 1024) errors.push(`File > 25 MiB: ${f}`);
  }
  const homeBytes = fs.statSync(path.join(DIST_DIR, 'index.html')).size;
  if (homeBytes > 75 * 1024) {
    errors.push(`Homepage index.html too heavy: ${(homeBytes / 1024).toFixed(1)} KB (target < 75 KB)`);
  }

  // 2. Forbidden boilerplate files inside mounted subfolders
  for (const m of mounted) {
    for (const bad of FORBIDDEN_SUBFOLDER_ENTRIES) {
      const p = path.join(DIST_DIR, m.slug, bad);
      if (fs.existsSync(p)) {
        errors.push(`Forbidden duplicate/edge item inside /${m.slug}/: ${bad}`);
      }
    }
  }

  // 3. Scan every HTML file for canonicals, titles, dead domains, broken href/src, JSON-LD, query strings
  const canonicals = new Map();
  const titles = new Map();
  const adj = new Map();
  const livePaths = new Set();
  const indexablePaths = new Set();
  const shieldedPaths = new Set();

  let brokenHrefs = 0;
  let brokenSrcs = 0;
  let deadDomainHits = 0;
  let queryHrefHits = 0;
  let invalidJsonLd = 0;
  let missingDatasetMeta = 0;
  let canonicalMismatch = 0;
  let brokenMetaQuotes = 0;
  let hiddenFaqPages = 0;
  let missingOgImages = 0;
  let doubleEncodedHits = 0;
  let seoJargonHits = 0;
  const referencedAssets = new Set();

  for (const f of htmlFiles) {
    const urlPath = urlPathFromHtmlFile(f);
    const html = fs.readFileSync(f, 'utf8');
    const is404 = urlPath === '/404.html';
    const isNoindex = /<meta\s+name="robots"\s+content="[^"]*noindex/i.test(html);
    if (!is404) {
      livePaths.add(urlPath);
      if (isNoindex) shieldedPaths.add(urlPath);
      else indexablePaths.add(urlPath);
    }

    if (is404 && !isNoindex) {
      errors.push('404.html missing noindex meta tag');
    }

    // Verify og:image meta tag & target PNG file existence on disk (skip raw iframe /embed/<slug>/ fragments)
    const isRawEmbedWidget = urlPath.startsWith('/embed/') && urlPath !== '/embed/';
    if (!is404 && !isRawEmbedWidget) {
      const ogM = html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i);
      const validOgPrefix =
        ogM && (ogM[1].startsWith(`${SITE_URL}/assets/og-`) || ogM[1].startsWith(`${SITE_URL}/studies/assets/chart-`));
      if (!validOgPrefix || !resolveDiskTarget(ogM[1].slice(SITE_URL.length))) {
        missingOgImages++;
        if (missingOgImages <= 5) errors.push(`Missing or broken og:image on ${urlPath}: ${ogM ? ogM[1] : 'NONE'}`);
      }
    }

    // Dead domains check
    for (const dom of FORBIDDEN_DOMAINS) {
      if (html.includes(dom)) {
        deadDomainHits++;
        if (deadDomainHits <= 5) errors.push(`Dead domain "${dom}" found in ${urlPath}`);
      }
    }

    // Canonical check
    const canMatch = html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i);
    if (!is404) {
      const expectedCan = `${SITE_URL}${urlPath}`;
      if (!canMatch || canMatch[1] !== expectedCan) {
        canonicalMismatch++;
        if (canonicalMismatch <= 5) {
          errors.push(`Canonical mismatch on ${urlPath}: got ${canMatch ? canMatch[1] : 'NONE'}, expected ${expectedCan}`);
        }
      } else {
        if (canonicals.has(canMatch[1])) {
          errors.push(`Duplicate canonical: ${canMatch[1]}`);
        }
        canonicals.set(canMatch[1], urlPath);
      }

      const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
      if (!titleMatch) {
        errors.push(`Missing <title> on ${urlPath}`);
      } else {
        const t = titleMatch[1].trim();
        if (titles.has(t)) {
          errors.push(`Duplicate <title> "${t}" on ${urlPath} and ${titles.get(t)}`);
        }
        titles.set(t, urlPath);
      }
    }

    // Check broken unescaped quotes inside <meta ...> tags
    const metaTags = html.match(/<meta\s+[^>]+>/gi) || [];
    for (const mt of metaTags) {
      const stripped = mt.replace(/^<meta\s+/i, '').replace(/\/?>$/, '').replace(/[a-zA-Z0-9:_-]+="[^"]*"/g, '').trim();
      if (stripped.length > 0) {
        brokenMetaQuotes++;
        if (brokenMetaQuotes <= 5) errors.push(`Broken unescaped quote in <meta> on ${urlPath}: ${mt.slice(0, 120)}`);
      }
    }

    // JSON-LD check + FAQPage visible parity check + double-encoding & visible SEO jargon checks
    const noScripts = html.replace(/<script[\s\S]*?<\/script>/gi, '');
    if (/&amp;(?:amp|quot|lt|gt|nbsp|#\d+);/i.test(noScripts)) {
      doubleEncodedHits++;
      if (doubleEncodedHits <= 5) errors.push(`Double-encoded HTML entity on ${urlPath}`);
    }
    const bodyVis = noScripts.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');
    if (/\b(?:E-E-A-T|EEAT|High-Intent)\b/i.test(bodyVis)) {
      seoJargonHits++;
      if (seoJargonHits <= 5) errors.push(`Visible SEO jargon leak on ${urlPath}`);
    }
    const ldRegex = /<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi;
    let ldm;
    while ((ldm = ldRegex.exec(html)) !== null) {
      try {
        const obj = JSON.parse(ldm[1]);
        const str = JSON.stringify(obj);
        for (const dom of FORBIDDEN_DOMAINS) {
          if (str.includes(dom)) {
            deadDomainHits++;
            if (deadDomainHits <= 5) errors.push(`Dead domain "${dom}" in JSON-LD on ${urlPath}`);
          }
        }
        if (obj['@type'] === 'Dataset') {
          if (!obj.creator || !obj.license || obj.isAccessibleForFree !== true) {
            missingDatasetMeta++;
            if (missingDatasetMeta <= 5) errors.push(`Dataset missing creator/license/isAccessibleForFree on ${urlPath}`);
          }
        }
        if (obj['@type'] === 'FAQPage' && Array.isArray(obj.mainEntity)) {
          for (const q of obj.mainEntity) {
            const probe = String(q.name || '').replace(/\s+/g, ' ').trim().slice(0, 32);
            if (probe && !bodyVis.includes(probe)) {
              hiddenFaqPages++;
              if (hiddenFaqPages <= 5) errors.push(`Hidden FAQPage question on ${urlPath}: "${q.name}"`);
              break;
            }
          }
        }
      } catch (e) {
        invalidJsonLd++;
        if (invalidJsonLd <= 5) errors.push(`Invalid JSON-LD on ${urlPath}: ${e.message}`);
      }
    }

    // Check hrefs & build BFS adjacency graph
    const neighbors = new Set();
    const hrefRegex = /href="([^"]+)"/g;
    let hm;
    while ((hm = hrefRegex.exec(html)) !== null) {
      const h = hm[1];
      if (h.startsWith('http://') || h.startsWith('https://') || h.startsWith('#') || h.startsWith('mailto:') || h.startsWith('tel:')) {
        continue;
      }
      if (h.includes('?')) {
        queryHrefHits++;
        if (queryHrefHits <= 5) errors.push(`Query-string href "${h}" on ${urlPath}`);
      }
      if (h.startsWith('/')) {
        if (h.includes('/assets/')) referencedAssets.add(h.replace(/^\/+/, ''));
        if (!resolveDiskTarget(h)) {
          brokenHrefs++;
          if (brokenHrefs <= 10) errors.push(`Broken href "${h}" on ${urlPath}`);
        } else {
          const cleanNav = h.split('#')[0].split('?')[0];
          if (cleanNav.endsWith('/')) neighbors.add(cleanNav);
        }
      }
    }
    adj.set(urlPath, neighbors);

    // Check asset src (and include /embed/<slug>/ iframes in BFS reachability)
    const srcRegex = /src="([^"]+)"/g;
    let sm;
    while ((sm = srcRegex.exec(html)) !== null) {
      const s = sm[1];
      if (s.startsWith('/')) {
        if (s.includes('/assets/')) referencedAssets.add(s.replace(/^\/+/, ''));
        if (!resolveDiskTarget(s)) {
          brokenSrcs++;
          if (brokenSrcs <= 10) errors.push(`Broken src "${s}" on ${urlPath}`);
        } else if (s.startsWith('/embed/') && s.endsWith('/')) {
          neighbors.add(s);
        }
      }
    }
  }

  // 4. Validate *-jump.json and app.*.js inside each mounted subfolder
  for (const m of mounted) {
    const assetsDir = path.join(DIST_DIR, m.slug, 'assets');
    if (!fs.existsSync(assetsDir)) {
      errors.push(`Missing assets dir for /${m.slug}/`);
      continue;
    }
    const assetFiles = fs.readdirSync(assetsDir);
    const jumpPath = path.join(assetsDir, m.jumpFile);
    if (!fs.existsSync(jumpPath)) {
      errors.push(`Missing jump file /${m.slug}/assets/${m.jumpFile}`);
    } else {
      const list = JSON.parse(fs.readFileSync(jumpPath, 'utf8'));
      if (!Array.isArray(list) || list.length === 0) {
        errors.push(`Empty jump JSON /${m.slug}/assets/${m.jumpFile}`);
      } else {
        let badJump = 0;
        for (const it of list) {
          if (!it.url || !it.url.startsWith(`/${m.slug}/`) || !resolveDiskTarget(it.url)) {
            badJump++;
            if (badJump <= 3) errors.push(`Invalid jump URL "${it.url}" in /${m.slug}/assets/${m.jumpFile}`);
          }
        }
      }
    }
    const jsFile = assetFiles.find((f) => /^app\.[a-f0-9]+\.js$/i.test(f));
    if (!jsFile) {
      errors.push(`Missing hashed app.*.js in /${m.slug}/assets/`);
    } else {
      const js = fs.readFileSync(path.join(assetsDir, jsFile), 'utf8');
      if (js.includes("fetch('/assets/") || js.includes('fetch("/assets/')) {
        errors.push(`Unprefixed fetch('/assets/...') in /${m.slug}/assets/${jsFile}`);
      }
      if (js.includes('href="/generators/') || js.includes("href='/generators/")) {
        errors.push(`Unprefixed /generators/ link in /${m.slug}/assets/${jsFile}`);
      }
      if (/\?amps=|\?\$\{q\.toString\(\)\}/.test(js)) {
        errors.push(`Legacy query-string share URL found in /${m.slug}/assets/${jsFile}`);
      }
    }
  }

  // 5. Validate Sitemap Index + all child sitemaps (100% 1-to-1 parity with indexable HTML files)
  const sitemapIdxPath = path.join(DIST_DIR, 'sitemap.xml');
  if (!fs.existsSync(sitemapIdxPath)) {
    errors.push('Missing root dist/sitemap.xml');
  } else {
    const idxXml = fs.readFileSync(sitemapIdxPath, 'utf8');
    const childMaps = [...idxXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    const expectedMaps = [
      `${SITE_URL}/sitemap-towing.xml`,
      `${SITE_URL}/sitemap-studies.xml`,
      ...mounted.map((m) => `${SITE_URL}/sitemap-${m.slug}.xml`)
    ];
    if (childMaps.length !== expectedMaps.length) {
      errors.push(`Sitemap index child count ${childMaps.length} != expected ${expectedMaps.length}`);
    }
    const allSitemapPaths = new Set();
    for (const loc of childMaps) {
      const relMap = loc.replace(`${SITE_URL}/`, '');
      const fullMap = path.join(DIST_DIR, relMap);
      if (!fs.existsSync(fullMap)) {
        errors.push(`Missing child sitemap file: ${relMap}`);
        continue;
      }
      const xml = fs.readFileSync(fullMap, 'utf8');
      const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
      for (const u of urls) {
        if (!u.startsWith(`${SITE_URL}/`)) {
          errors.push(`Non-canonical origin in ${relMap}: ${u}`);
          continue;
        }
        const p = u.slice(SITE_URL.length);
        if (shieldedPaths.has(p)) {
          errors.push(`Shielded noindex page leaked into ${relMap}: ${p}`);
        } else if (!indexablePaths.has(p)) {
          errors.push(`Sitemap URL not found on disk (${relMap}): ${p}`);
        }
        allSitemapPaths.add(p);
      }
    }
    for (const p of indexablePaths) {
      if (!allSitemapPaths.has(p)) {
        errors.push(`Indexable HTML file missing from sitemaps: ${p}`);
      }
    }
  }

  // 6. Validate _headers for all mounted subfolders, study downloads, and /embed/* iframe CSP
  const headersTxt = fs.readFileSync(path.join(DIST_DIR, '_headers'), 'utf8');
  if (!headersTxt.includes('/embed/*') || !headersTxt.includes('! X-Frame-Options') || !headersTxt.includes('frame-ancestors *')) {
    errors.push('Root _headers missing /embed/* ! X-Frame-Options / frame-ancestors * override');
  }
  if (!headersTxt.includes('/studies/assets/*') || !headersTxt.includes('/studies/data/*') || !headersTxt.includes('Content-Type: text/csv; charset=utf-8')) {
    errors.push('Root _headers missing /studies/assets/* or /studies/data/* CSV Content-Type rules');
  }
  for (const m of mounted) {
    if (!headersTxt.includes(`/${m.slug}/assets/*`) || !headersTxt.includes(`/sitemap-${m.slug}.xml`)) {
      errors.push(`Root _headers missing cache/XML rules for /${m.slug}/`);
    }
  }

  // 6a. Validate Research Studies journalist readiness (domain-accurate stamps, PNG charts, CSVs, press email, DataDownload JSON-LD)
  const studyChecks = [
    {
      path: '/studies/half-ton-payload-gap/',
      mustStamp: 'SAE J2807',
      forbidStamp: null,
      forbidBody: null,
      png: '/studies/assets/chart-2026-half-ton-payload-gap.png',
      csv: '/studies/data/2026-truck-suv-payload-gap.csv',
      expectedCsvRows: 59
    },
    {
      path: '/studies/50-state-tankless-winter-trap/',
      mustStamp: 'USGS Groundwater &amp; NEC 2023 Verified',
      forbidStamp: 'SAE J2807',
      forbidBody: ['Browse by Model Year', 'Popular Trailer Weight Classes', '0.99 Efficiency'],
      png: '/studies/assets/chart-50-state-tankless-winter-trap.png',
      csv: '/studies/data/50-state-tankless-winter-gpm.csv',
      expectedCsvRows: 50
    },
    {
      path: '/studies/power-station-surge-survival/',
      mustStamp: 'LRA Motor Physics',
      forbidStamp: 'SAE J2807',
      forbidBody: ['Browse by Model Year', 'Popular Trailer Weight Classes'],
      png: '/studies/assets/chart-80-unit-power-station-surge.png',
      csv: '/studies/data/80-unit-power-station-surge-audit.csv',
      expectedCsvRows: 80
    }
  ];
  for (const sc of studyChecks) {
    const htmlPath = path.join(DIST_DIR, sc.path.replace(/^\/+/, ''), 'index.html');
    if (!fs.existsSync(htmlPath)) {
      errors.push(`Missing study HTML: ${sc.path}`);
      continue;
    }
    const sh = fs.readFileSync(htmlPath, 'utf8');
    const stampM = sh.match(/<div class="verify-stamp">([\s\S]*?)<\/div>/i);
    if (!stampM) {
      errors.push(`Missing .verify-stamp on ${sc.path}`);
    } else {
      if (!stampM[1].includes(sc.mustStamp)) errors.push(`Study ${sc.path} stamp missing "${sc.mustStamp}"`);
      if (sc.forbidStamp && stampM[1].includes(sc.forbidStamp)) errors.push(`Study ${sc.path} stamp leaks forbidden "${sc.forbidStamp}"`);
    }
    if (sc.forbidBody) {
      for (const badTxt of sc.forbidBody) {
        if (sh.includes(badTxt)) errors.push(`Study ${sc.path} contains forbidden bleed/mismatch text: "${badTxt}"`);
      }
    }
    if (!sh.includes(`<meta property="og:image" content="${SITE_URL}${sc.png}">`)) {
      errors.push(`Study ${sc.path} og:image should point to its dedicated chart ${sc.png}`);
    }
    if (!sh.includes('mailto:press@townmatrix.com')) {
      errors.push(`Study ${sc.path} missing visible clickable press@townmatrix.com email`);
    }
    if (!sh.includes(`href="${sc.png}"`) || !sh.includes(`href="${sc.csv}"`)) {
      errors.push(`Study ${sc.path} missing PNG or CSV download href`);
    }
    if (!sh.includes('"DataDownload"') || !sh.includes('text/csv') || !sh.includes('image/png')) {
      errors.push(`Study ${sc.path} Dataset JSON-LD missing DataDownload distribution`);
    }
    const pngDisk = path.join(DIST_DIR, sc.png.replace(/^\/+/, ''));
    if (!fs.existsSync(pngDisk) || fs.statSync(pngDisk).size < 20000) {
      errors.push(`Study PNG missing or too small: ${sc.png}`);
    }
    const csvDisk = path.join(DIST_DIR, sc.csv.replace(/^\/+/, ''));
    if (!fs.existsSync(csvDisk)) {
      errors.push(`Study CSV missing on disk: ${sc.csv}`);
    } else {
      const csvRaw = fs.readFileSync(csvDisk, 'utf8').trim();
      const lines = csvRaw.split(/\r?\n/);
      if (lines.length !== sc.expectedCsvRows + 1) {
        errors.push(`Study CSV ${sc.csv} has ${lines.length - 1} data rows (expected ${sc.expectedCsvRows})`);
      }
      if (sc.path === '/studies/50-state-tankless-winter-trap/') {
        for (const ln of lines.slice(1)) {
          if (ln.includes(',FAIL,') && /Viable/i.test(ln)) {
            errors.push(`Study 2 CSV verdict contradiction (FAIL + Viable): ${ln.slice(0, 100)}`);
          }
        }
      }
    }
  }

  // 6b. Verify no unreferenced dead CSS/JS files in assets/
  for (const f of allFiles) {
    const rel = path.relative(DIST_DIR, f).replace(/\\/g, '/');
    if ((rel.includes('/assets/') || rel.startsWith('assets/')) && (rel.endsWith('.css') || rel.endsWith('.js'))) {
      if (!referencedAssets.has(rel)) {
        errors.push(`Unreferenced dead asset file: ${rel}`);
      }
    }
  }

  // 7. BFS Reachability (Orphan Check across ALL live HTML pages starting from '/')
  const visited = new Set(['/']);
  const queue = ['/'];
  while (queue.length > 0) {
    const cur = queue.shift();
    const nbrs = adj.get(cur);
    if (!nbrs) continue;
    for (const n of nbrs) {
      if (!visited.has(n) && livePaths.has(n)) {
        visited.add(n);
        queue.push(n);
      }
    }
  }
  const orphans = [...livePaths].filter((p) => !visited.has(p));
  if (orphans.length > 0) {
    errors.push(`Found ${orphans.length} orphan page(s) unreachable from '/': ${orphans.slice(0, 5).join(', ')}`);
  }

  const ms = Date.now() - t0;
  console.log('================================================================');
  console.log(`UNIFIED TOWNMATRIX AUDIT SUMMARY (${ms}ms)`);
  console.log(`  Mounted Subfolders : ${mounted.length} (${mounted.map((m) => '/' + m.slug + '/').join(', ') || 'Phase 0 baseline'})`);
  console.log(`  Live HTML Pages    : ${livePaths.size} (${indexablePaths.size} indexed in sitemaps + ${shieldedPaths.size} shielded noindex,follow)`);
  console.log(`  Total Dist Files   : ${allFiles.length} / 20,000 Cloudflare cap`);
  console.log(`  Homepage Weight    : ${(homeBytes / 1024).toFixed(1)} KB (max file: ${(maxFileBytes / 1024).toFixed(1)} KB ${maxFileName})`);
  console.log(`  Reachable from '/' : ${visited.size} / ${livePaths.size} (Orphans: ${orphans.length})`);
  console.log(`  Broken hrefs/srcs  : ${brokenHrefs} / ${brokenSrcs}`);
  console.log(`  Dead Domains       : ${deadDomainHits}`);
  console.log(`  Query Hrefs        : ${queryHrefHits}`);
  console.log(`  JSON-LD / Dataset  : ${invalidJsonLd} invalid / ${missingDatasetMeta} missing meta / ${hiddenFaqPages} hidden FAQ`);
  console.log(`  Canonical / Meta"  : ${canonicalMismatch} canonical / ${brokenMetaQuotes} broken meta quotes / ${missingOgImages} missing og:image`);
  console.log(`  Hygiene Gates      : ${doubleEncodedHits} double-encoded / ${seoJargonHits} SEO jargon leaks`);
  console.log(`  Total Errors       : ${errors.length}`);
  console.log('================================================================');

  if (errors.length > 0) {
    console.error('AUDIT FAILED! First 25 errors:');
    for (const e of errors.slice(0, 25)) console.error('  ✗', e);
    process.exit(1);
  }
  console.log('✅ ZERO-FAULT AUDIT PASSED!');
}

runAudit();
