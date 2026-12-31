const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
  SITE_URL,
  SITE_NAME,
  ALL_SUBFOLDERS,
  LEAN_INDEX_SHIELD,
  WATTSURGE_FLAGSHIP_UNITS,
  WATTSURGE_FLAGSHIP_APP_RE,
  getMountedSubfolders
} = require('./subfolders-config');

const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const BUILD_DATE = '2026-12-29';

const EXCLUDED_DIRS = new Set(['privacy-policy', 'terms', 'contact', 'src']);
const EXCLUDED_ROOT_FILES = new Set([
  '404.html',
  'robots.txt',
  'ads.txt',
  '_headers',
  '_redirects',
  'wrangler.jsonc',
  '.assetsignore',
  'manifest.json',
  'favicon.svg',
  'sitemap.xml'
]);

const ROOT_PRESERVED_PATHS = new Set([
  '/privacy-policy/',
  '/terms/',
  '/contact/',
  '/embed/',
  '/studies/',
  '/sitemap.xml',
  '/favicon.svg',
  '/manifest.json',
  '/robots.txt'
]);

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function walkHtmlFiles(dirPath, baseDir, out = []) {
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    const rel = path.relative(baseDir, full).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      const topDir = rel.split('/')[0];
      if (EXCLUDED_DIRS.has(topDir) || topDir === 'assets') continue;
      walkHtmlFiles(full, baseDir, out);
    } else if (entry.isFile() && entry.name.endsWith('.html')) {
      if (!rel.includes('/') && EXCLUDED_ROOT_FILES.has(entry.name)) continue;
      out.push({ full, rel });
    }
  }
  return out;
}

function buildSisterSectionHtml(currentSlug, mountedTools) {
  const cards = [
    `<a class="sister-card" href="/"><strong>🚛 TownMatrix Towing &amp; Payload</strong>Check SAE J2807 towing capacity, yellow door-jamb payload limits &amp; CAT Scale axles across 521 trucks →</a>`
  ];
  for (const t of mountedTools) {
    if (t.slug === currentSlug) continue;
    cards.push(
      `<a class="sister-card" href="/${t.slug}/"><strong>${t.icon} ${t.name}</strong>${t.summary} →</a>`
    );
  }
  return `<section class="sister-widget deferred-section" aria-label="TownMatrix Engineering Calculator Suite">
        <h3 style="margin:0;font-size:0.96rem;">🔗 Complete Your Build — TownMatrix Engineering Calculators</h3>
        <div class="sister-grid">
          ${cards.join('\n          ')}
        </div>
      </section>`;
}

function rewriteOriginUrl(str, tool, mountedOriginMap) {
  if (typeof str !== 'string') return str;
  const oldBase = tool.oldOrigin;
  if (str === oldBase || str === `${oldBase}/`) {
    return `${SITE_URL}/${tool.slug}/`;
  }
  if (str.startsWith(`${oldBase}/`)) {
    const suffix = str.slice(oldBase.length); // starts with /
    if (ROOT_PRESERVED_PATHS.has(suffix)) {
      return `${SITE_URL}${suffix}`;
    }
    return `${SITE_URL}/${tool.slug}${suffix}`;
  }
  for (const [origin, targetPath] of mountedOriginMap.entries()) {
    if (str === origin || str === `${origin}/`) {
      return `${SITE_URL}${targetPath}`;
    }
    if (str.startsWith(`${origin}/`)) {
      return `${SITE_URL}${targetPath}${str.slice(origin.length + 1)}`;
    }
  }
  return str;
}

function walkAndRewriteJson(node, tool, mountedOriginMap) {
  if (typeof node === 'string') {
    return rewriteOriginUrl(node, tool, mountedOriginMap);
  }
  if (Array.isArray(node)) {
    return node.map((item) => walkAndRewriteJson(item, tool, mountedOriginMap));
  }
  if (node && typeof node === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      out[k] = walkAndRewriteJson(v, tool, mountedOriginMap);
    }
    if (out['@type'] === 'Dataset') {
      out.creator = { '@type': 'Organization', name: SITE_NAME, url: `${SITE_URL}/` };
      if (!out.license) out.license = 'https://creativecommons.org/licenses/by/4.0/';
      out.isAccessibleForFree = true;
    }
    if (out['@type'] === 'BreadcrumbList' && Array.isArray(out.itemListElement)) {
      const items = out.itemListElement.map((el, idx) => {
        const copy = { ...el, position: idx + 2 };
        if (idx === 0 && (copy.name === 'Home' || copy.name === tool.name)) {
          copy.name = tool.name;
          copy.item = `${SITE_URL}/${tool.slug}/`;
        }
        return copy;
      });
      out.itemListElement = [
        {
          '@type': 'ListItem',
          position: 1,
          name: SITE_NAME,
          item: `${SITE_URL}/`
        },
        ...items
      ];
    }
    return out;
  }
  return node;
}

function transformHtml({ html, relPath, tool, mountedTools, mountedOriginMap, mountedSlugsSet, jsRename }) {
  const slug = tool.slug;
  const dirPart = relPath === 'index.html' ? '' : relPath.replace(/\/index\.html$/, '');
  const canonicalUrl = dirPart ? `${SITE_URL}/${slug}/${dirPart}/` : `${SITE_URL}/${slug}/`;

  // 1. Replace sister-widget section first so all cross-network cards are 100% live internal links
  const sisterHtml = buildSisterSectionHtml(slug, mountedTools);
  html = html.replace(
    /<section\s+class="sister-widget[^"]*"[^>]*>[\s\S]*?<\/section>/gi,
    sisterHtml
  );

  // 2. Transform all JSON-LD scripts cleanly via JSON.parse()
  html = html.replace(
    /<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi,
    (match, jsonBody) => {
      try {
        const parsed = JSON.parse(jsonBody);
        const rewritten = walkAndRewriteJson(parsed, tool, mountedOriginMap);
        return `<script type="application/ld+json">${JSON.stringify(rewritten)}</script>`;
      } catch (err) {
        throw new Error(`Invalid JSON-LD in ${tool.slug}/${relPath}: ${err.message}`);
      }
    }
  );

  // 3. Rewrite Speculation Rules to exclude /sitemap* and /robots.txt
  html = html.replace(
    /<script\s+type="speculationrules">([\s\S]*?)<\/script>/gi,
    () => {
      const rules = {
        prefetch: [
          {
            tag: `${slug}-prefetch`,
            where: {
              and: [
                { href_matches: `/${slug}/*` },
                { not: { href_matches: '/sitemap*' } },
                { not: { href_matches: '/robots.txt' } }
              ]
            },
            eagerness: 'moderate'
          }
        ]
      };
      return `<script type="speculationrules">${JSON.stringify(rules)}</script>`;
    }
  );

  // 4. Rewrite head meta og:site_name (canonical & og:url enforced strictly after href rewriting below)
  html = html.replace(
    /<meta\s+property="og:site_name"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:site_name" content="${SITE_NAME}">`
  );

  // 5. Rewrite stylesheet & script /assets/ paths (and updated JS filename hash)
  html = html.replace(/href="\/assets\//g, `href="/${slug}/assets/`);
  html = html.replace(/src="\/assets\//g, `src="/${slug}/assets/`);
  if (jsRename && jsRename.oldName && jsRename.newName && jsRename.oldName !== jsRename.newName) {
    html = html.split(`/${slug}/assets/${jsRename.oldName}`).join(`/${slug}/assets/${jsRename.newName}`);
  }

  // 6. Rewrite all href="..." attributes deterministically
  html = html.replace(/href="([^"]+)"/g, (fullMatch, rawHref) => {
    // External matrix domains -> live internal path (or root '/' if sibling not yet mounted)
    if (rawHref.startsWith('http://') || rawHref.startsWith('https://')) {
      const clean = rawHref.replace(/\/+$/, '');
      if (clean === tool.oldOrigin) return `href="/${slug}/"`;
      if (rawHref.startsWith(`${tool.oldOrigin}/`)) {
        const sub = rawHref.slice(tool.oldOrigin.length);
        if (ROOT_PRESERVED_PATHS.has(sub)) return `href="${sub}"`;
        return `href="/${slug}${sub}"`;
      }
      if (clean === SITE_URL) return `href="/"`;
      if (rawHref.startsWith(`${SITE_URL}/`)) {
        return `href="${rawHref.slice(SITE_URL.length)}"`;
      }
      if (mountedOriginMap.has(clean)) {
        return `href="${mountedOriginMap.get(clean)}"`;
      }
      // Check if it is an unmounted sibling matrix domain -> safely point to hub '/'
      for (const s of ALL_SUBFOLDERS) {
        if (clean === s.oldOrigin || rawHref.startsWith(`${s.oldOrigin}/`)) {
          return mountedSlugsSet.has(s.slug) ? `href="/${s.slug}/"` : `href="/"`;
        }
      }
      return fullMatch;
    }

    // Fragment-only or mailto/tel links stay untouched
    if (!rawHref.startsWith('/')) return fullMatch;

    // Preserve root legal & root config paths
    if (ROOT_PRESERVED_PATHS.has(rawHref)) return fullMatch;

    // Already prefixed with this subfolder or another mounted subfolder
    if (rawHref === `/${slug}` || rawHref.startsWith(`/${slug}/`)) return fullMatch;
    const firstSeg = rawHref.split('/')[1];
    if (mountedSlugsSet.has(firstSeg)) return fullMatch;

    // Root link inside tool (except links inside already-replaced sister-widget, handled carefully below)
    if (rawHref === '/') {
      return `href="/${slug}/"`;
    }
    if (rawHref.startsWith('/#')) {
      return `href="/${slug}${rawHref}"`;
    }

    // Any other root-relative tool route -> prefix with /<slug>
    return `href="/${slug}${rawHref}"`;
  });

  // Restore exact root href="/" ONLY on the TownMatrix card inside sister-widget (step 6 turned "/" -> "/slug/")
  html = html.replace(
    `<a class="sister-card" href="/${slug}/"><strong>🚛 TownMatrix Towing &amp; Payload</strong>`,
    `<a class="sister-card" href="/"><strong>🚛 TownMatrix Towing &amp; Payload</strong>`
  );

  // 7. Upgrade visible breadcrumbs to include TownMatrix root -> Tool Name (matches BreadcrumbList JSON-LD 1-to-1)
  // Style A: <nav class="breadcrumbs" ...><ol><li><a href="/slug/">Home</a></li>
  html = html.replace(
    new RegExp(`(<nav\\s+class="breadcrumbs"[^>]*>\\s*<ol>\\s*)<li><a\\s+href="/${slug}/">Home</a></li>`, 'i'),
    `$1<li><a href="/">TownMatrix</a></li><li><a href="/${slug}/">${tool.name}</a></li>`
  );
  // Style B: <nav class="breadcrumb" ...><a href="/slug/">Home</a>
  html = html.replace(
    new RegExp(`(<nav\\s+class="breadcrumb"[^>]*>\\s*)<a\\s+href="/${slug}/">Home</a>`, 'i'),
    `$1<a href="/">TownMatrix</a><span>/</span><a href="/${slug}/">${tool.name}</a>`
  );

  // 8. Prepend a 1-click return link to TownMatrix Hub & Free Embeds in the top header nav
  let navInjected = false;
  html = html.replace(
    /(<nav\s+class="(?:site-nav|nav-links)"[^>]*>)/i,
    (m) => {
      navInjected = true;
      return `${m}<a href="/">← All Tools</a><a href="/embed/">&lt;/&gt; Embed</a>`;
    }
  );
  if (!navInjected) {
    throw new Error(`Could not find header nav in ${tool.slug}/${relPath}`);
  }

  // 9. Clean any remaining bare text references to old matrix domains (e.g. footer text)
  for (const s of ALL_SUBFOLDERS) {
    const bareOld = s.oldOrigin.replace(/^https?:\/\//, '');
    if (html.includes(s.oldOrigin)) {
      const target = mountedSlugsSet.has(s.slug) ? `${SITE_URL}/${s.slug}/` : `${SITE_URL}/`;
      html = html.split(s.oldOrigin).join(target);
    }
    if (html.includes(bareOld)) {
      html = html.split(bareOld).join(`townmatrix.com/${s.slug}`);
    }
  }

  // 10. Strictly enforce absolute canonical and og:url AFTER all href/domain rewrites
  html = html.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${canonicalUrl}">`
  );
  html = html.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${canonicalUrl}">`
  );

  // 11. Sanitize any unescaped inner double quotes (e.g. 1-1/2" conduit, 16" laptop) inside <meta ... content="...">
  html = html.replace(
    /<meta\s+((?:name|property)="(?:description|og:title|og:description)")\s+content="([\s\S]*?)">/gi,
    (_, attr, val) => `<meta ${attr} content="${val.replace(/"/g, '&quot;')}">`
  );

  // 12. Inject branded 1200x630 OpenGraph + Twitter Card social preview meta tags
  const ogImageUrl = `${SITE_URL}/assets/og-${slug}.png`;
  const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
  const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
  const safeTitle = (titleMatch ? titleMatch[1].trim() : tool.name).replace(/"/g, '&quot;');
  const safeDesc = (descMatch ? descMatch[1].trim() : tool.summary).replace(/"/g, '&quot;');
  if (!/<meta\s+property="og:image"/i.test(html)) {
    const socialTags = [
      `  <meta property="og:image" content="${ogImageUrl}">`,
      `  <meta property="og:image:width" content="1200">`,
      `  <meta property="og:image:height" content="630">`,
      `  <meta name="twitter:card" content="summary_large_image">`,
      `  <meta name="twitter:title" content="${safeTitle}">`,
      `  <meta name="twitter:description" content="${safeDesc}">`,
      `  <meta name="twitter:image" content="${ogImageUrl}">`
    ].join('\n');
    html = html.replace('</head>', `${socialTags}\n</head>`);
  }

  return { html, canonicalUrl };
}

function shouldShieldSubfolderPage(slug, relPath) {
  if (!LEAN_INDEX_SHIELD) return false;
  // Shield thin subfolder /about/ stubs (consolidated under unified root /about/)
  if (relPath === 'about/index.html') return true;
  if (slug === 'wattsurge') {
    if (relPath.startsWith('can-it-run/')) {
      const pairSlug = relPath.slice('can-it-run/'.length).replace(/\/index\.html$/, '');
      const idx = pairSlug.indexOf('-run-');
      if (idx === -1) return true;
      const unitSlug = pairSlug.slice(0, idx);
      const appSlug = pairSlug.slice(idx + 5);
      const isFlagshipUnit = [...WATTSURGE_FLAGSHIP_UNITS].some((u) => unitSlug === u || unitSlug.startsWith(u));
      const isFlagshipApp = WATTSURGE_FLAGSHIP_APP_RE.test(appSlug);
      return !(isFlagshipUnit && isFlagshipApp);
    }
    if (relPath.startsWith('compare/')) {
      const pairSlug = relPath.slice('compare/'.length).replace(/\/index\.html$/, '');
      const parts = pairSlug.split('-vs-');
      if (parts.length !== 2) return true;
      const aOk = [...WATTSURGE_FLAGSHIP_UNITS].some((u) => parts[0] === u || parts[0].startsWith(u));
      const bOk = [...WATTSURGE_FLAGSHIP_UNITS].some((u) => parts[1] === u || parts[1].startsWith(u));
      return !(aOk && bOk);
    }
  }
  return false;
}

function mountOneSubfolder(tool, mountedTools, mountedOriginMap, mountedSlugsSet) {
  const srcDist = path.join(tool.repoDir, 'dist');
  const destDir = path.join(DIST_DIR, tool.slug);
  if (!fs.existsSync(srcDist)) {
    throw new Error(`Missing dist/ for ${tool.name} at ${srcDist}`);
  }

  if (fs.existsSync(destDir)) {
    fs.rmSync(destDir, { recursive: true, force: true });
  }
  ensureDir(destDir);
  const destAssetsDir = path.join(destDir, 'assets');
  ensureDir(destAssetsDir);

  // 1. Copy & transform assets/
  const srcAssetsDir = path.join(srcDist, 'assets');
  let jsRename = null;
  for (const fname of fs.readdirSync(srcAssetsDir)) {
    const srcFile = path.join(srcAssetsDir, fname);
    if (!fs.statSync(srcFile).isFile()) continue;

    if (fname.endsWith('-jump.json')) {
      const arr = JSON.parse(fs.readFileSync(srcFile, 'utf8'));
      const updated = arr.map((item) => {
        if (item && typeof item.url === 'string' && item.url.startsWith('/')) {
          const prefixed = item.url.startsWith(`/${tool.slug}/`) ? item.url : `/${tool.slug}${item.url}`;
          return { ...item, url: prefixed };
        }
        return item;
      });
      fs.writeFileSync(path.join(destAssetsDir, fname), JSON.stringify(updated), 'utf8');
    } else if (/^app\.[a-f0-9]+\.js$/i.test(fname)) {
      let js = fs.readFileSync(srcFile, 'utf8');
      js = js.split(`fetch('/assets/`).join(`fetch('/${tool.slug}/assets/`);
      js = js.split(`fetch("/assets/`).join(`fetch("/${tool.slug}/assets/`);
      // Fix hardcoded internal generator links in wattsurge app.js
      js = js.split(`href="/generators/`).join(`href="/${tool.slug}/generators/`);
      js = js.split(`href='/generators/`).join(`href='/${tool.slug}/generators/`);
      const newHash = crypto.createHash('sha256').update(js).digest('hex').slice(0, 8);
      const newName = `app.${newHash}.js`;
      jsRename = { oldName: fname, newName };
      fs.writeFileSync(path.join(destAssetsDir, newName), js, 'utf8');
    } else if (fname === 'styles.css') {
      // Skip duplicate unhashed styles.css if hashed styles.<hash>.css is present
      const hasHashed = fs.readdirSync(srcAssetsDir).some((f) => /^styles\.[a-f0-9]+\.css$/i.test(f));
      if (!hasHashed) {
        fs.copyFileSync(srcFile, path.join(destAssetsDir, fname));
      }
    } else {
      fs.copyFileSync(srcFile, path.join(destAssetsDir, fname));
    }
  }

  // 2. Transform and write all kept HTML pages
  const htmlFiles = walkHtmlFiles(srcDist, srcDist);
  const sitemapUrls = [];
  let shieldedCount = 0;
  for (const { full, rel } of htmlFiles) {
    const rawHtml = fs.readFileSync(full, 'utf8');
    let { html, canonicalUrl } = transformHtml({
      html: rawHtml,
      relPath: rel,
      tool,
      mountedTools,
      mountedOriginMap,
      mountedSlugsSet,
      jsRename
    });
    const isShielded = shouldShieldSubfolderPage(tool.slug, rel);
    if (isShielded) {
      shieldedCount++;
      if (!/<meta\s+name="robots"/i.test(html)) {
        html = html.replace('</head>', '  <meta name="robots" content="noindex, follow">\n</head>');
      }
    } else {
      sitemapUrls.push(canonicalUrl);
    }
    const outPath = path.join(destDir, rel);
    ensureDir(path.dirname(outPath));
    fs.writeFileSync(outPath, html, 'utf8');
  }

  // 3. Emit dedicated child sitemap for Google Search Console per-tool tracking
  const uniqueUrls = [...new Set(sitemapUrls)];
  const childSitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${uniqueUrls.map((u) => `  <url><loc>${u}</loc><lastmod>${BUILD_DATE}</lastmod></url>`).join('\n')}
</urlset>`;
  fs.writeFileSync(path.join(DIST_DIR, `sitemap-${tool.slug}.xml`), childSitemapXml, 'utf8');

  return { slug: tool.slug, name: tool.name, pages: uniqueUrls.length, shielded: shieldedCount };
}

function runMount() {
  const start = Date.now();
  const mountedTools = getMountedSubfolders();
  const isRemoteCiWithoutSiblings =
    mountedTools.length > 0 &&
    !fs.existsSync(mountedTools[0].repoDir) &&
    fs.existsSync(path.join(DIST_DIR, mountedTools[0].slug, 'index.html'));
  if (isRemoteCiWithoutSiblings) {
    console.log('[MountSubfolders] Pre-built unified 10-project dist/ detected in remote CI — skipping remount.');
    return;
  }
  const mountedSlugsSet = new Set(mountedTools.map((t) => t.slug));
  const mountedOriginMap = new Map();
  for (const t of mountedTools) {
    mountedOriginMap.set(t.oldOrigin, `/${t.slug}/`);
  }

  // Remove any previously mounted subfolder dirs or child sitemaps NOT in MOUNTED_SLUGS
  for (const s of ALL_SUBFOLDERS) {
    if (!mountedSlugsSet.has(s.slug)) {
      const staleDir = path.join(DIST_DIR, s.slug);
      if (fs.existsSync(staleDir)) fs.rmSync(staleDir, { recursive: true, force: true });
      const staleMap = path.join(DIST_DIR, `sitemap-${s.slug}.xml`);
      if (fs.existsSync(staleMap)) fs.unlinkSync(staleMap);
    }
  }

  if (mountedTools.length === 0) {
    console.log('[MountSubfolders] 0 subfolders configured (Phase 0 baseline).');
    return;
  }

  const results = [];
  for (const tool of mountedTools) {
    const r = mountOneSubfolder(tool, mountedTools, mountedOriginMap, mountedSlugsSet);
    results.push(r);
    console.log(`  ✓ Mounted /${r.slug}/ (${r.name}): ${r.pages} indexed + ${r.shielded} shielded (noindex,follow) -> /sitemap-${r.slug}.xml`);
  }

  const totIdx = results.reduce((a, b) => a + b.pages, 0);
  const totSh = results.reduce((a, b) => a + b.shielded, 0);
  console.log(`[MountSubfolders] Mounted ${results.length} subfolder(s) (${totIdx} indexed, ${totSh} shielded) in ${Date.now() - start}ms.`);
}

runMount();
