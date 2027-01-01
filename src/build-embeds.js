const fs = require('fs');
const path = require('path');

const SITE_URL = 'https://townmatrix.com';
const SITE_NAME = 'TownMatrix';

const EMBED_WIDGETS = [
  {
    slug: 'towing-payload',
    title: 'Truck & RV Payload + Tongue Weight Calculator',
    shortName: 'Towing & Payload',
    icon: '🚛',
    audience: 'RV Dealerships, Hitch Installers & Camper Rental Sites',
    height: 470,
    targetUrl: `${SITE_URL}/`,
    targetLabel: 'TownMatrix Towing Calculator',
    desc: 'Lets RV shoppers enter their truck door-jamb payload, trailer weight, and passengers to verify safe tongue weight before buying.'
  },
  {
    slug: 'cat-scale',
    title: 'CAT Scale Ticket & Axle Weight Calculator',
    shortName: 'CAT Scale Audit',
    icon: '⚖️',
    audience: 'RV Safety Blogs, Weigh-Station Guides & Towing Schools',
    height: 480,
    targetUrl: `${SITE_URL}/tools/cat-scale-calculator/`,
    targetLabel: 'TownMatrix CAT Scale Calculator',
    desc: 'Converts 3 CAT Scale ticket pads into exact tongue weight %, GVWR headroom, and Rear Axle (RAWR) compliance.'
  },
  {
    slug: 'concrete-slab',
    title: 'Concrete Slab Yards & 80 lb Bags Calculator',
    shortName: 'Concrete Slab',
    icon: '🧱',
    audience: 'Concrete Contractors, Ready-Mix Yards & Landscape Suppliers',
    height: 440,
    targetUrl: `${SITE_URL}/slabyard/`,
    targetLabel: 'TownMatrix Concrete Calculator',
    desc: 'Computes exact cubic yards, 80 lb concrete bags, and ready-mix vs. bag break-even for patios, driveways, and RV pads.'
  },
  {
    slug: 'wire-size',
    title: 'NEC Wire Gauge & 3% Voltage Drop Calculator',
    shortName: 'NEC Wire Size',
    icon: '⚡',
    audience: 'Electrical Contractors, EV Charger Installers & RV Parks',
    height: 450,
    targetUrl: `${SITE_URL}/wiresize/`,
    targetLabel: 'TownMatrix Wire Size Calculator',
    desc: 'Sizes copper and aluminum AWG wire for 120V/240V subpanels, EV chargers, and RV pedestals with NEC 125% continuous load.'
  },
  {
    slug: 'power-surge',
    title: 'Power Station Starting-Surge & Runtime Calculator',
    shortName: 'Power Surge',
    icon: '🔋',
    audience: 'Solar Installers, Van Builders & LiFePO4 Resellers',
    height: 460,
    targetUrl: `${SITE_URL}/wattsurge/`,
    targetLabel: 'TownMatrix WattSurge Calculator',
    desc: 'Checks whether a portable power station or generator survives inductive motor surges and computes real AC runtime hours.'
  },
  {
    slug: 'deck-span',
    title: 'IRC R507 Deck Joist & Cantilever Span Calculator',
    shortName: 'Deck Span',
    icon: '🪵',
    audience: 'Lumber Yards, Deck Contractors & Home Improvement Blogs',
    height: 420,
    targetUrl: `${SITE_URL}/deckspan/`,
    targetLabel: 'TownMatrix Deck Span Calculator',
    desc: 'Look up IRC R507 legal deck joist spans and maximum overhang cantilevers by lumber species, joist size, and spacing.'
  },
  {
    slug: 'tire-ratio',
    title: 'Tire Size, Speedometer Error & Gear Ratio Calculator',
    shortName: 'Tire & Gear Ratio',
    icon: '🛞',
    audience: 'Tire Shops, 4×4 Off-Road Outfitters & Lift Kit Dealers',
    height: 450,
    targetUrl: `${SITE_URL}/tires/`,
    targetLabel: 'TownMatrix Tire Ratio Calculator',
    desc: 'Compares stock vs. upgraded truck/SUV tires for diameter gain, real MPH speedometer error, and effective axle gear ratio.'
  }
];

function escHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderEmbedShell({ slug, title, targetUrl, targetLabel, bodyHtml, scriptJs }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, follow">
  <title>${escHtml(title)} — Embed Widget | ${SITE_NAME}</title>
  <link rel="canonical" href="${SITE_URL}/embed/${slug}/">
  <style>
    :root{--bg:#ffffff;--surf:#f8fafc;--text:#0f172a;--muted:#475569;--bdr:#cbd5e1;--brand:#1d4ed8;--ok-bg:#dcfce7;--ok-fg:#166534;--warn-bg:#fef3c7;--warn-fg:#92400e;--bad-bg:#fee2e2;--bad-fg:#991b1b;--mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;--sans:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
    body.dark{--bg:#0f172a;--surf:#1e293b;--text:#f8fafc;--muted:#94a3b8;--bdr:#334155;--brand:#38bdf8;--ok-bg:#052e16;--ok-fg:#86efac;--warn-bg:#451a03;--warn-fg:#fde68a;--bad-bg:#450a0a;--bad-fg:#fca5a5}
    *{box-sizing:border-box}
    body{margin:0;padding:12px;background:var(--bg);color:var(--text);font-family:var(--sans);font-size:14px;line-height:1.4}
    .w-card{border:1px solid var(--bdr);border-radius:8px;background:var(--surf);padding:14px}
    .w-hdr{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid var(--bdr)}
    .w-title{margin:0;font-size:15px;font-weight:800;letter-spacing:-0.01em}
    .w-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;margin-bottom:10px}
    .w-fld label{display:block;font-size:11px;font-weight:700;color:var(--muted);margin-bottom:3px;font-family:var(--mono)}
    .w-fld input,.w-fld select{width:100%;padding:6px 8px;border:1px solid var(--bdr);border-radius:4px;background:var(--bg);color:var(--text);font-family:var(--mono);font-size:13px}
    .w-verdict{padding:9px 11px;border-radius:6px;font-size:13px;font-weight:700;margin-bottom:10px;border:1px solid transparent}
    .w-verdict.ok{background:var(--ok-bg);color:var(--ok-fg)}
    .w-verdict.warn{background:var(--warn-bg);color:var(--warn-fg)}
    .w-verdict.bad{background:var(--bad-bg);color:var(--bad-fg)}
    .w-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(115px,1fr));gap:8px}
    .w-kpi{background:var(--bg);border:1px solid var(--bdr);border-radius:6px;padding:8px;text-align:center}
    .w-kpi span{display:block;font-size:10px;color:var(--muted);font-family:var(--mono);text-transform:uppercase}
    .w-kpi strong{display:block;font-size:16px;font-family:var(--mono);margin-top:2px;color:var(--text)}
    .w-ftr{display:flex;justify-content:space-between;align-items:center;margin-top:10px;padding-top:8px;border-top:1px solid var(--bdr);font-size:11px;color:var(--muted);font-family:var(--mono)}
    .w-ftr a{color:var(--brand);font-weight:700;text-decoration:none}
    .w-ftr a:hover{text-decoration:underline}
  </style>
</head>
<body>
  <div class="w-card">
    <div class="w-hdr">
      <h1 class="w-title">${escHtml(title)}</h1>
      <span style="font-family:var(--mono);font-size:10px;padding:2px 6px;border:1px solid var(--bdr);border-radius:4px;color:var(--muted);">FREE TOOL</span>
    </div>
    ${bodyHtml}
    <div class="w-ftr">
      <span>100% Client-Side • Zero Ads</span>
      <span>Powered by <a href="${targetUrl}" target="_blank" rel="noopener">${escHtml(targetLabel)} ↗</a></span>
    </div>
  </div>
  <script>
    if (new URLSearchParams(location.search).get('theme') === 'dark') document.body.classList.add('dark');
    ${scriptJs}
  </script>
</body>
</html>`;
}

function buildEmbedPages({ renderLayout, writePage, totalPagesCount, distDir }) {
  const ensureDir = (d) => fs.mkdirSync(d, { recursive: true });
  const writeWidget = (slug, html) => {
    const out = path.join(distDir, 'embed', slug);
    ensureDir(out);
    fs.writeFileSync(path.join(out, 'index.html'), html, 'utf8');
  };

  // 1. Towing & Payload Widget
  writeWidget(
    'towing-payload',
    renderEmbedShell({
      slug: 'towing-payload',
      title: '🚛 Truck & RV Payload + Tongue Weight Calculator',
      targetUrl: `${SITE_URL}/`,
      targetLabel: 'TownMatrix',
      bodyHtml: `
        <div class="w-grid">
          <div class="w-fld"><label for="e-pay">Door Payload (lbs)</label><input id="e-pay" type="number" value="1750" min="500" max="7500"></div>
          <div class="w-fld"><label for="e-tow">Max Tow (lbs)</label><input id="e-tow" type="number" value="11200" min="1000" max="38000"></div>
          <div class="w-fld"><label for="e-trl">Loaded Trailer (lbs)</label><input id="e-trl" type="number" value="7500" min="500" max="30000"></div>
          <div class="w-fld"><label for="e-tng">Tongue Ratio (%)</label><input id="e-tng" type="number" value="13" min="8" max="25"></div>
          <div class="w-fld"><label for="e-cab">Passengers + Gear (lbs)</label><input id="e-cab" type="number" value="550" min="150" max="2500"></div>
        </div>
        <div id="e-v" class="w-verdict ok">Calculating...</div>
        <div class="w-kpis">
          <div class="w-kpi"><span>Tongue Weight</span><strong id="o-tng">--</strong></div>
          <div class="w-kpi"><span>Payload Margin</span><strong id="o-rem">--</strong></div>
          <div class="w-kpi"><span>Max Real Camper</span><strong id="o-max">--</strong></div>
        </div>`,
      scriptJs: `
        const ids=['e-pay','e-tow','e-trl','e-tng','e-cab'];
        function run(){
          const pay=+document.getElementById('e-pay').value||0, tow=+document.getElementById('e-tow').value||0,
                trl=+document.getElementById('e-trl').value||0, pct=(+document.getElementById('e-tng').value||13)/100,
                cab=+document.getElementById('e-cab').value||0;
          const tng=Math.round(trl*pct), rem=pay-(cab+tng), maxReal=Math.min(tow,Math.max(0,Math.floor((pay-cab)/pct)));
          document.getElementById('o-tng').textContent=tng.toLocaleString()+' lbs';
          document.getElementById('o-rem').textContent=(rem>=0?'+':'')+rem.toLocaleString()+' lbs';
          document.getElementById('o-max').textContent=maxReal.toLocaleString()+' lbs';
          const v=document.getElementById('e-v');
          if(rem<0||trl>tow){v.className='w-verdict bad';v.textContent='OVERLOADED: Exceeds '+(rem<0?'Door-Jamb Payload by '+Math.abs(rem).toLocaleString()+' lbs':'Max Tow Rating');}
          else if(rem<250){v.className='w-verdict warn';v.textContent='TIGHT MARGIN: Legal, but only '+rem.toLocaleString()+' lbs payload left (verify on CAT Scale).';}
          else{v.className='w-verdict ok';v.textContent='SAFE TO TOW: Passes both Payload (+'+rem.toLocaleString()+' lbs margin) and Max Tow.';}
        }
        ids.forEach(i=>document.getElementById(i).addEventListener('input',run)); run();`
    })
  );

  // 2. CAT Scale Widget
  writeWidget(
    'cat-scale',
    renderEmbedShell({
      slug: 'cat-scale',
      title: '⚖️ CAT Scale Ticket & Tongue Weight Audit',
      targetUrl: `${SITE_URL}/tools/cat-scale-calculator/`,
      targetLabel: 'TownMatrix',
      bodyHtml: `
        <div class="w-grid">
          <div class="w-fld"><label for="c-s">Steer Pad (lbs)</label><input id="c-s" type="number" value="3180"></div>
          <div class="w-fld"><label for="c-d">Drive Pad (lbs)</label><input id="c-d" type="number" value="3640"></div>
          <div class="w-fld"><label for="c-t">Trailer Pad (lbs)</label><input id="c-t" type="number" value="6420"></div>
          <div class="w-fld"><label for="c-u">Truck Only (lbs)</label><input id="c-u" type="number" value="5880"></div>
          <div class="w-fld"><label for="c-g">Truck GVWR (lbs)</label><input id="c-g" type="number" value="7050"></div>
        </div>
        <div id="c-v" class="w-verdict ok">Calculating...</div>
        <div class="w-kpis">
          <div class="w-kpi"><span>Actual Tongue</span><strong id="co-t">--</strong></div>
          <div class="w-kpi"><span>Tongue %</span><strong id="co-p">--</strong></div>
          <div class="w-kpi"><span>GVWR Margin</span><strong id="co-g">--</strong></div>
        </div>`,
      scriptJs: `
        function run(){
          const s=+document.getElementById('c-s').value||0, d=+document.getElementById('c-d').value||0,
                t=+document.getElementById('c-t').value||0, u=+document.getElementById('c-u').value||0, g=+document.getElementById('c-g').value||0;
          const trk=s+d, tng=Math.max(0,trk-u), gtw=t+tng, pct=gtw>0?(tng/gtw*100):0, gm=g-trk;
          document.getElementById('co-t').textContent=tng.toLocaleString()+' lbs';
          document.getElementById('co-p').textContent=pct.toFixed(1)+'%';
          document.getElementById('co-g').textContent=(gm>=0?'+':'')+gm.toLocaleString()+' lbs';
          const v=document.getElementById('c-v');
          if(gm<0){v.className='w-verdict bad';v.textContent='OVER GVWR by '+Math.abs(gm).toLocaleString()+' lbs (Loaded truck: '+trk.toLocaleString()+' lbs).';}
          else if(pct<10||pct>16){v.className='w-verdict warn';v.textContent='GVWR OK, but tongue ratio ('+pct.toFixed(1)+'%) is outside ideal 12%–15% anti-sway zone.';}
          else{v.className='w-verdict ok';v.textContent='COMPLIANT: Within GVWR (+'+gm.toLocaleString()+' lbs) and ideal '+pct.toFixed(1)+'% tongue ratio.';}
        }
        ['c-s','c-d','c-t','c-u','c-g'].forEach(i=>document.getElementById(i).addEventListener('input',run)); run();`
    })
  );

  // 3. Concrete Slab Widget
  writeWidget(
    'concrete-slab',
    renderEmbedShell({
      slug: 'concrete-slab',
      title: '🧱 Concrete Slab Yards & 80 lb Bags Calculator',
      targetUrl: `${SITE_URL}/slabyard/`,
      targetLabel: 'TownMatrix SlabYard',
      bodyHtml: `
        <div class="w-grid">
          <div class="w-fld"><label for="s-l">Length (ft)</label><input id="s-l" type="number" value="12" min="1" max="200"></div>
          <div class="w-fld"><label for="s-w">Width (ft)</label><input id="s-w" type="number" value="16" min="1" max="200"></div>
          <div class="w-fld"><label for="s-t">Thickness (in)</label><input id="s-t" type="number" value="4" min="2" max="24" step="0.5"></div>
          <div class="w-fld"><label for="s-wst">Waste Factor (%)</label><input id="s-wst" type="number" value="10" min="0" max="25"></div>
        </div>
        <div id="s-v" class="w-verdict ok">Calculating...</div>
        <div class="w-kpis">
          <div class="w-kpi"><span>Cubic Yards</span><strong id="so-yd">--</strong></div>
          <div class="w-kpi"><span>80 lb Bags</span><strong id="so-b80">--</strong></div>
          <div class="w-kpi"><span>Total Bag Weight</span><strong id="so-wt">--</strong></div>
        </div>`,
      scriptJs: `
        function run(){
          const l=+document.getElementById('s-l').value||0, w=+document.getElementById('s-w').value||0,
                t=+document.getElementById('s-t').value||4, wst=(+document.getElementById('s-wst').value||10)/100;
          const cuft=l*w*(t/12)*(1+wst), yds=cuft/27, bags80=Math.ceil(cuft/0.6), lbs=bags80*80;
          document.getElementById('so-yd').textContent=yds.toFixed(2)+' yd³';
          document.getElementById('so-b80').textContent=bags80.toLocaleString()+' bags';
          document.getElementById('so-wt').textContent=(lbs/2000).toFixed(2)+' tons';
          const v=document.getElementById('s-v');
          if(yds>=1.75){v.className='w-verdict warn';v.textContent='ORDER READY-MIX TRUCK: '+bags80+' bags ('+lbs.toLocaleString()+' lbs) exceeds DIY mixing sweet spot.';}
          else{v.className='w-verdict ok';v.textContent='DIY BAG SWEET SPOT: '+bags80+' × 80 lb bags beats ready-mix short-load delivery fees.';}
        }
        ['s-l','s-w','s-t','s-wst'].forEach(i=>document.getElementById(i).addEventListener('input',run)); run();`
    })
  );

  // 4. NEC Wire Size Widget
  writeWidget(
    'wire-size',
    renderEmbedShell({
      slug: 'wire-size',
      title: '⚡ NEC Wire Gauge & 3% Voltage Drop Calculator',
      targetUrl: `${SITE_URL}/wiresize/`,
      targetLabel: 'TownMatrix WireSize',
      bodyHtml: `
        <div class="w-grid">
          <div class="w-fld"><label for="w-a">Load Amps</label><input id="w-a" type="number" value="50" min="5" max="200"></div>
          <div class="w-fld"><label for="w-d">One-Way Feet</label><input id="w-d" type="number" value="100" min="5" max="500"></div>
          <div class="w-fld"><label for="w-v">Voltage</label><select id="w-v"><option value="240" selected>240V AC</option><option value="120">120V AC</option><option value="12">12V DC</option></select></div>
          <div class="w-fld"><label for="w-c">Continuous (&gt;3h)</label><select id="w-c"><option value="0" selected>No (100%)</option><option value="1">Yes (125% NEC)</option></select></div>
        </div>
        <div id="w-out-v" class="w-verdict ok">Calculating...</div>
        <div class="w-kpis">
          <div class="w-kpi"><span>Copper AWG</span><strong id="wo-cu">--</strong></div>
          <div class="w-kpi"><span>Aluminum AWG</span><strong id="wo-al">--</strong></div>
          <div class="w-kpi"><span>Voltage Drop</span><strong id="wo-vd">--</strong></div>
        </div>`,
      scriptJs: `
        const tbl=[
          {g:'14 AWG',cu:15,al:0,cm:4110},{g:'12 AWG',cu:20,al:15,cm:6530},{g:'10 AWG',cu:30,al:25,cm:10380},
          {g:'8 AWG',cu:50,al:40,cm:16510},{g:'6 AWG',cu:65,al:50,cm:26240},{g:'4 AWG',cu:85,al:65,cm:41740},
          {g:'3 AWG',cu:100,al:75,cm:52620},{g:'2 AWG',cu:115,al:90,cm:66360},{g:'1 AWG',cu:130,al:100,cm:83690},
          {g:'1/0 AWG',cu:150,al:120,cm:105600},{g:'2/0 AWG',cu:175,al:135,cm:133100},{g:'3/0 AWG',cu:200,al:155,cm:167800},{g:'4/0 AWG',cu:230,al:180,cm:211600}
        ];
        function run(){
          const a=+document.getElementById('w-a').value||20, d=+document.getElementById('w-d').value||50,
                v=+document.getElementById('w-v').value||240, cont=document.getElementById('w-c').value==='1';
          const reqA=cont?a*1.25:a;
          const cu=tbl.find(x=>x.cu>=reqA&&((2*12.9*a*d)/x.cm)/v*100<=3.0)||tbl[tbl.length-1];
          const al=tbl.find(x=>x.al>=reqA&&((2*21.2*a*d)/x.cm)/v*100<=3.0)||tbl[tbl.length-1];
          const vd=((2*12.9*a*d)/cu.cm)/v*100;
          document.getElementById('wo-cu').textContent=cu.g;
          document.getElementById('wo-al').textContent=al.g;
          document.getElementById('wo-vd').textContent=vd.toFixed(2)+'%';
          const el=document.getElementById('w-out-v');
          el.className=vd<=3?'w-verdict ok':'w-verdict warn';
          el.textContent=(vd<=3?'NEC COMPLIANT (≤3% Drop): ':'HIGH DROP: ')+'Use '+cu.g+' Copper or '+al.g+' Aluminum ('+reqA.toFixed(0)+'A design ampacity).';
        }
        ['w-a','w-d','w-v','w-c'].forEach(i=>document.getElementById(i).addEventListener('input',run)); run();`
    })
  );

  // 5. Power Station Surge & Runtime Widget
  writeWidget(
    'power-surge',
    renderEmbedShell({
      slug: 'power-surge',
      title: '🔋 Power Station Surge & Runtime Calculator',
      targetUrl: `${SITE_URL}/wattsurge/`,
      targetLabel: 'TownMatrix WattSurge',
      bodyHtml: `
        <div class="w-grid">
          <div class="w-fld"><label for="p-wh">Battery (Wh)</label><input id="p-wh" type="number" value="1024" min="100" max="20000"></div>
          <div class="w-fld"><label for="p-srg">Unit Max Surge (W)</label><input id="p-srg" type="number" value="2700" min="300" max="15000"></div>
          <div class="w-fld"><label for="p-run">Appliance Run (W)</label><input id="p-run" type="number" value="150" min="10" max="8000"></div>
          <div class="w-fld"><label for="p-as">Appliance Surge (W)</label><input id="p-as" type="number" value="1200" min="10" max="12000"></div>
          <div class="w-fld"><label for="p-d">Duty Cycle (%)</label><input id="p-d" type="number" value="40" min="10" max="100"></div>
        </div>
        <div id="p-v" class="w-verdict ok">Calculating...</div>
        <div class="w-kpis">
          <div class="w-kpi"><span>Usable AC Wh</span><strong id="po-wh">--</strong></div>
          <div class="w-kpi"><span>Real Runtime</span><strong id="po-hr">--</strong></div>
          <div class="w-kpi"><span>Surge Margin</span><strong id="po-sm">--</strong></div>
        </div>`,
      scriptJs: `
        function run(){
          const wh=+document.getElementById('p-wh').value||1000, us=+document.getElementById('p-srg').value||2000,
                ar=+document.getElementById('p-run').value||150, as=+document.getElementById('p-as').value||1200, d=(+document.getElementById('p-d').value||40)/100;
          const usable=Math.round(wh*0.85*0.9), avgW=Math.max(10,ar*d), hrs=usable/avgW, sm=us-as;
          document.getElementById('po-wh').textContent=usable.toLocaleString()+' Wh';
          document.getElementById('po-hr').textContent=hrs.toFixed(1)+' hrs';
          document.getElementById('po-sm').textContent=(sm>=0?'+':'')+sm.toLocaleString()+' W';
          const v=document.getElementById('p-v');
          if(sm<0){v.className='w-verdict bad';v.textContent='INVERTER OVERLOAD: Appliance '+as.toLocaleString()+'W surge trips '+us.toLocaleString()+'W ceiling!';}
          else{v.className='w-verdict ok';v.textContent='PASSES SURGE TEST: Runs ~'+hrs.toFixed(1)+' hours (after 15% AC inverter & 10% BMS loss).';}
        }
        ['p-wh','p-srg','p-run','p-as','p-d'].forEach(i=>document.getElementById(i).addEventListener('input',run)); run();`
    })
  );

  // 6. IRC R507 Deck Span Widget
  writeWidget(
    'deck-span',
    renderEmbedShell({
      slug: 'deck-span',
      title: '🪵 IRC R507 Deck Joist & Cantilever Span Calculator',
      targetUrl: `${SITE_URL}/deckspan/`,
      targetLabel: 'TownMatrix DeckSpan',
      bodyHtml: `
        <div class="w-grid">
          <div class="w-fld"><label for="d-sp">Lumber Species (#2)</label><select id="d-sp"><option value="syp" selected>Southern Pine (SYP)</option><option value="df">Douglas Fir-Larch</option><option value="spf">Spruce-Pine-Fir (SPF)</option></select></div>
          <div class="w-fld"><label for="d-sz">Joist Size</label><select id="d-sz"><option value="2x6">2×6</option><option value="2x8" selected>2×8</option><option value="2x10">2×10</option><option value="2x12">2×12</option></select></div>
          <div class="w-fld"><label for="d-oc">Joist Spacing</label><select id="d-oc"><option value="12">12" OC</option><option value="16" selected>16" OC</option><option value="24">24" OC</option></select></div>
        </div>
        <div id="d-v" class="w-verdict ok">Calculating...</div>
        <div class="w-kpis">
          <div class="w-kpi"><span>Max Clear Span</span><strong id="do-sp">--</strong></div>
          <div class="w-kpi"><span>Max Cantilever</span><strong id="do-ct">--</strong></div>
          <div class="w-kpi"><span>Code Basis</span><strong>IRC R507.6</strong></div>
        </div>`,
      scriptJs: `
        const spans={
          syp:{'2x6':{12:119,16:108,24:90},'2x8':{12:157,16:142,24:116},'2x10':{12:194,16:168,24:137},'2x12':{12:228,16:198,24:162}},
          df:{'2x6':{12:114,16:104,24:85},'2x8':{12:150,16:136,24:111},'2x10':{12:191,16:166,24:135},'2x12':{12:226,16:196,24:160}},
          spf:{'2x6':{12:108,16:98,24:81},'2x8':{12:142,16:128,24:105},'2x10':{12:177,16:153,24:125},'2x12':{12:208,16:180,24:147}}
        };
        const fmtIn=i=>Math.floor(i/12)+"' "+(i%12)+'"';
        function run(){
          const sp=document.getElementById('d-sp').value, sz=document.getElementById('d-sz').value, oc=document.getElementById('d-oc').value;
          const maxIn=spans[sp][sz][oc], cantIn=Math.min(Math.floor(maxIn/4), sz==='2x6'?18:sz==='2x8'?24:30);
          document.getElementById('do-sp').textContent=fmtIn(maxIn);
          document.getElementById('do-ct').textContent=fmtIn(cantIn);
          document.getElementById('d-v').textContent='IRC R507.6 (40 psf Live + 10 psf Dead): Max '+fmtIn(maxIn)+' clear span + up to '+fmtIn(cantIn)+' overhang.';
        }
        ['d-sp','d-sz','d-oc'].forEach(i=>document.getElementById(i).addEventListener('change',run)); run();`
    })
  );

  // 7. Tire Size & Gear Ratio Widget
  writeWidget(
    'tire-ratio',
    renderEmbedShell({
      slug: 'tire-ratio',
      title: '🛞 Tire Size, Speedometer & Gear Ratio Calculator',
      targetUrl: `${SITE_URL}/tires/`,
      targetLabel: 'TownMatrix TireRatio',
      bodyHtml: `
        <div class="w-grid">
          <div class="w-fld"><label for="t-d1">Stock Tire Dia (in)</label><input id="t-d1" type="number" value="31.9" step="0.1"></div>
          <div class="w-fld"><label for="t-d2">New Tire Dia (in)</label><input id="t-d2" type="number" value="34.8" step="0.1"></div>
          <div class="w-fld"><label for="t-gr">Stock Axle Gear</label><input id="t-gr" type="number" value="3.73" step="0.01"></div>
        </div>
        <div id="t-v" class="w-verdict ok">Calculating...</div>
        <div class="w-kpis">
          <div class="w-kpi"><span>Real MPH @ 65</span><strong id="to-mph">--</strong></div>
          <div class="w-kpi"><span>Effective Gear</span><strong id="to-gr">--</strong></div>
          <div class="w-kpi"><span>Diameter Diff</span><strong id="to-df">--</strong></div>
        </div>`,
      scriptJs: `
        function run(){
          const d1=+document.getElementById('t-d1').value||32, d2=+document.getElementById('t-d2').value||35, gr=+document.getElementById('t-gr').value||3.73;
          const pct=((d2-d1)/d1)*100, mph=65*(d2/d1), eff=gr*(d1/d2);
          document.getElementById('to-mph').textContent=mph.toFixed(1)+' MPH';
          document.getElementById('to-gr').textContent=eff.toFixed(2)+':1';
          document.getElementById('to-df').textContent=(pct>=0?'+':'')+pct.toFixed(1)+'%';
          const v=document.getElementById('t-v');
          if(Math.abs(pct)>=6){v.className='w-verdict warn';v.textContent='RE-GEAR / CALIBRATE: '+pct.toFixed(1)+'% larger tire drops effective ratio to '+eff.toFixed(2)+':1 (reduces towing torque).';}
          else{v.className='w-verdict ok';v.textContent='WITHIN TOLERANCE: Speedometer reads 65 MPH at '+mph.toFixed(1)+' MPH actual speed.';}
        }
        ['t-d1','t-d2','t-gr'].forEach(i=>document.getElementById(i).addEventListener('input',run)); run();`
    })
  );

  // ==========================================================================
  // INDEXABLE EMBED GALLERY & COPY-CODE GENERATOR PAGE (/embed/)
  // ==========================================================================
  const embedFaqs = [
    {
      '@type': 'Question',
      name: 'Are TownMatrix embeddable calculator widgets really 100% free with zero ads?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes. All 7 TownMatrix embeddable widgets are completely free for RV dealerships, concrete contractors, electricians, solar installers, lumber yards, tire shops, and bloggers. Embed iframes contain zero advertisements, zero popups, and zero tracking cookies.'
      }
    },
    {
      '@type': 'Question',
      name: 'Do these calculator widgets work on WordPress, Shopify, Wix, Squarespace, and Webflow?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes. Every widget is a standard responsive HTML iframe that drops directly into any WordPress Custom HTML block, Shopify product description, Wix HTML embed, Squarespace Code block, or Webflow embed container—and supports both Light and Dark themes (?theme=dark).'
      }
    }
  ];

  const embedGalleryCards = EMBED_WIDGETS.map((w) => {
    const snippetLight = `<iframe src="${SITE_URL}/embed/${w.slug}/" width="100%" height="${w.height}" style="border:0;max-width:680px;border-radius:8px;" loading="lazy" title="${w.title}"></iframe>\n<p style="font-size:12px;margin:4px 0 0;">Powered by <a href="${w.targetUrl}" target="_blank" rel="noopener">${SITE_NAME}</a></p>`;
    return `
      <section class="panel" id="widget-${w.slug}">
        <span class="brand-badge">BEST FOR: ${escHtml(w.audience.toUpperCase())}</span>
        <h2>${w.icon} ${escHtml(w.title)}</h2>
        <p class="subtitle">${escHtml(w.desc)}</p>
        <div style="margin:0.75rem 0;">
          <iframe src="/embed/${w.slug}/" width="100%" height="${w.height}" style="border:0;max-width:680px;border-radius:8px;display:block;" loading="lazy" title="${escHtml(w.title)}"></iframe>
        </div>
        <div style="margin-top:0.65rem;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;">
            <strong style="font-family:var(--font-mono);font-size:0.78rem;">COPY HTML EMBED CODE (ADD <code>?theme=dark</code> FOR DARK SITES):</strong>
            <button type="button" class="garage-btn" onclick="navigator.clipboard&&navigator.clipboard.writeText(this.closest('div').nextElementSibling.textContent);this.textContent='✓ Embed Code Copied!';setTimeout(()=>this.textContent='📋 Copy Embed Code',2000);">📋 Copy Embed Code</button>
          </div>
          <pre style="margin:0.35rem 0 0;background:var(--surface-alt);border:1px solid var(--border-strong);padding:0.7rem;overflow-x:auto;font-family:var(--font-mono);font-size:0.76rem;white-space:pre-wrap;">${escHtml(snippetLight)}</pre>
        </div>
      </section>`;
  }).join('\n');

  const embedHubHtml = renderLayout({
    title: `Free Embeddable Engineering Calculator Widgets (Zero Ads) — ${SITE_NAME}`,
    description: `Add free, zero-ad, responsive RV Towing, CAT Scale, Concrete Slab, NEC Wire Size, Power Station Surge, Deck Span & Tire Ratio calculator widgets to your website in 10 seconds.`,
    canonicalPath: 'embed',
    breadcrumbs: [
      { label: 'Home', url: '/' },
      { label: 'Free Embeddable Widgets', url: '/embed/' }
    ],
    schemaJson: [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Free Embeddable Engineering Calculator Widgets — TownMatrix',
        description: 'Zero-ad responsive iframe calculator widgets for RV dealers, contractors, solar installers, lumber yards, and tire shops.',
        url: `${SITE_URL}/embed/`
      },
      { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: embedFaqs }
    ],
    totalPagesCount,
    verifyBadge: '100% Client-Side • Zero Ads • Standards-Verified Widgets',
    headerBadge: 'FREE WIDGETS',
    activeSuiteTab: 'embed',
    footerTitle: `${SITE_NAME} — Free Zero-Ad Embeddable Engineering Calculator Widgets`,
    footerDesc: 'Lightweight, client-side responsive HTML iframe calculators for RV dealerships, concrete contractors, electricians, solar installers, lumber yards, and tire shops.',
    mainContent: `
      <article id="hero-panel" class="panel isolated-widget">
        <span class="brand-badge">FREE FOR DEALERS, CONTRACTORS &amp; BLOGGERS • ZERO ADS</span>
        <h1>Free Embeddable Engineering Calculator Widgets</h1>
        <p class="subtitle">Drop a fast, responsive, <strong>100% ad-free</strong> interactive calculator onto your WordPress, Shopify, Wix, Squarespace, or custom website in 10 seconds. Helps your customers check truck payload, concrete yards, wire gauge, power station surge, deck spans, or tire ratios without leaving your page.</p>
        <div class="year-pill-bar" style="margin-top:0.5rem;">
          <strong style="font-family:var(--font-mono);font-size:0.74rem;margin-inline-end:0.25rem;">JUMP TO WIDGET:</strong>
          ${EMBED_WIDGETS.map((w) => `<a href="#widget-${w.slug}" class="year-pill">${w.icon} ${escHtml(w.shortName)}</a>`).join('')}
        </div>
      </article>
      ${embedGalleryCards}
      <section class="panel deferred-section" aria-label="Frequently Asked Questions">
        <h2>Frequently Asked Questions — Free Calculator Embeds</h2>
        <div class="faq-list">
          ${embedFaqs
            .map(
              (q) =>
                `<details open style="margin-block-end:0.65rem;padding:0.65rem 0.8rem;border:1px solid var(--border-strong);background:var(--surface-alt);"><summary style="font-weight:700;cursor:pointer;">${escHtml(q.name)}</summary><p style="margin:0.45rem 0 0;font-size:0.88rem;">${escHtml(q.acceptedAnswer.text)}</p></details>`
            )
            .join('')}
        </div>
      </section>
    `
  });

  const sitemapUrlsOut = [];
  writePage('embed', embedHubHtml, sitemapUrlsOut);
  return { embedSitemapUrls: sitemapUrlsOut, widgetCount: EMBED_WIDGETS.length };
}

module.exports = { buildEmbedPages, EMBED_WIDGETS };
