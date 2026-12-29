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
typeof CSS !== 'undefined' && CSS.supports && CSS.supports('accent-color', '#b45309');
const AWG_SPECS = [
{ awg: '14', cu60: 15, cu75: 20, al75: 0, ohmCu: 3.07, ohmAl: 5.06, areaThhn: 0.0097, conduit: '1/2"', ground: '14 AWG', costCu: 0.95, costAl: 0, svgRadius: 6 },
{ awg: '12', cu60: 20, cu75: 25, al75: 20, ohmCu: 1.93, ohmAl: 3.18, areaThhn: 0.0133, conduit: '1/2"', ground: '12 AWG', costCu: 1.35, costAl: 0.75, svgRadius: 7 },
{ awg: '10', cu60: 30, cu75: 35, al75: 30, ohmCu: 1.21, ohmAl: 2.00, areaThhn: 0.0211, conduit: '1/2"', ground: '10 AWG', costCu: 2.15, costAl: 1.10, svgRadius: 8.5 },
{ awg: '8', cu60: 40, cu75: 50, al75: 40, ohmCu: 0.764, ohmAl: 1.26, areaThhn: 0.0366, conduit: '3/4"', ground: '10 AWG', costCu: 3.40, costAl: 1.55, svgRadius: 10 },
{ awg: '6', cu60: 55, cu75: 65, al75: 50, ohmCu: 0.491, ohmAl: 0.808, areaThhn: 0.0507, conduit: '3/4"', ground: '10 AWG', costCu: 4.95, costAl: 2.10, svgRadius: 11.5 },
{ awg: '4', cu60: 70, cu75: 85, al75: 65, ohmCu: 0.308, ohmAl: 0.508, areaThhn: 0.0824, conduit: '1"', ground: '8 AWG', costCu: 7.40, costAl: 2.65, svgRadius: 13 },
{ awg: '3', cu60: 85, cu75: 100, al75: 75, ohmCu: 0.245, ohmAl: 0.403, areaThhn: 0.0973, conduit: '1-1/4"', ground: '8 AWG', costCu: 9.10, costAl: 3.10, svgRadius: 14 },
{ awg: '2', cu60: 95, cu75: 115, al75: 90, ohmCu: 0.194, ohmAl: 0.319, areaThhn: 0.1158, conduit: '1-1/4"', ground: '8 AWG', costCu: 11.20, costAl: 2.85, svgRadius: 15 },
{ awg: '1', cu60: 110, cu75: 130, al75: 100, ohmCu: 0.154, ohmAl: 0.253, areaThhn: 0.1562, conduit: '1-1/2"', ground: '6 AWG', costCu: 13.80, costAl: 3.45, svgRadius: 16.5 },
{ awg: '1/0', cu60: 125, cu75: 150, al75: 120, ohmCu: 0.122, ohmAl: 0.201, areaThhn: 0.1855, conduit: '1-1/2"', ground: '6 AWG', costCu: 16.50, costAl: 4.15, svgRadius: 17.5 },
{ awg: '2/0', cu60: 145, cu75: 175, al75: 135, ohmCu: 0.0967, ohmAl: 0.159, areaThhn: 0.2223, conduit: '2"', ground: '6 AWG', costCu: 20.40, costAl: 4.95, svgRadius: 19 },
{ awg: '3/0', cu60: 165, cu75: 200, al75: 155, ohmCu: 0.0766, ohmAl: 0.126, areaThhn: 0.2679, conduit: '2"', ground: '4 AWG', costCu: 25.10, costAl: 5.90, svgRadius: 20 },
{ awg: '4/0', cu60: 195, cu75: 230, al75: 180, ohmCu: 0.0608, ohmAl: 0.100, areaThhn: 0.3237, conduit: '2-1/2"', ground: '4 AWG', costCu: 31.00, costAl: 6.85, svgRadius: 21.5 }
];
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
function initQuickJumpSearch() {
const input = document.getElementById('global-wire-jump');
const datalist = document.getElementById('global-wire-datalist');
if (!input || !datalist) return;
const urlMap = new Map();
let hydrationPromise = null;
for (const opt of datalist.options) {
if (opt.dataset.url) {
urlMap.set(opt.value.toLowerCase(), opt.dataset.url);
}
}
function ensureHydrated() {
if (hydrationPromise || urlMap.size > 0) return hydrationPromise || Promise.resolve();
hydrationPromise = fetch('/wiresize/assets/wires-jump.json')
.then((res) => (res.ok ? res.json() : []))
.then((list) => {
if (!Array.isArray(list)) return;
const frag = document.createDocumentFragment();
for (let i = 0; i < list.length; i++) {
const item = list[i];
if (!item || !item.label || !item.url) continue;
const opt = document.createElement('option');
opt.value = item.label;
opt.dataset.url = item.url;
frag.appendChild(opt);
urlMap.set(item.label.toLowerCase(), item.url);
}
datalist.appendChild(frag);
})
.catch(() => {});
return hydrationPromise;
}
function tryJump() {
const val = input.value.trim().toLowerCase();
if (urlMap.has(val)) {
window.location.href = urlMap.get(val);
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
if (urlMap.has(val)) {
e.preventDefault();
window.location.href = urlMap.get(val);
}
}
});
}
function initNecWireCalculator() {
const calcRoot = document.getElementById('wire-calculator');
if (!calcRoot) return;
const inputAmps = document.getElementById('input-amps');
const inputDist = document.getElementById('input-distance-ft');
const inputVolt = document.getElementById('input-voltage');
const inputCableType = document.getElementById('input-cable-type');
const toggleContinuous = document.getElementById('toggle-continuous-load');
if (!inputAmps || !inputDist || !inputVolt || !inputCableType) return;
const dom = {
rAmps: document.getElementById('readout-amps'),
rDist: document.getElementById('readout-distance'),
barDrop: document.getElementById('gauge-bar-vdrop'),
txtDrop: document.getElementById('gauge-txt-vdrop'),
barAmpacity: document.getElementById('gauge-bar-ampacity'),
txtAmpacity: document.getElementById('gauge-txt-ampacity'),
barConduit: document.getElementById('gauge-bar-conduit'),
txtConduit: document.getElementById('gauge-txt-conduit'),
outCuAwg: document.getElementById('out-cu-awg'),
outAlAwg: document.getElementById('out-al-awg'),
outVdrop: document.getElementById('out-vdrop-pct'),
outSavings: document.getElementById('out-al-savings'),
verdictBanner: document.getElementById('verdict-banner'),
verdictTitle: document.getElementById('verdict-title-text'),
verdictBadge: document.getElementById('verdict-badge'),
verdictDesc: document.getElementById('verdict-desc'),
svgCuAwg: document.getElementById('svg-cu-awg'),
svgAlAwg: document.getElementById('svg-al-awg'),
svgVdropTxt: document.getElementById('svg-vdrop-txt'),
svgConduitTxt: document.getElementById('svg-conduit-txt'),
svgCostTxt: document.getElementById('svg-cost-txt'),
svgStatusBadge: document.getElementById('svg-status-badge'),
svgDropPill: document.getElementById('svg-drop-pill'),
c1: document.getElementById('svg-wire-c1'),
c2: document.getElementById('svg-wire-c2'),
c3: document.getElementById('svg-wire-c3'),
c4: document.getElementById('svg-wire-c4')
};
const rawParams = window.location.hash.length > 1 ? window.location.hash.slice(1) : window.location.search.slice(1);
const params = new URLSearchParams(rawParams);
if (params.has('amps')) inputAmps.value = params.get('amps');
if (params.has('dist')) inputDist.value = params.get('dist');
if (params.has('volt')) inputVolt.value = params.get('volt');
if (params.has('cable')) inputCableType.value = params.get('cable');
if (params.has('cont') && toggleContinuous) {
toggleContinuous.checked = params.get('cont') === '1';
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
bar.dataset.level = pct > 100 ? 'danger' : pct >= 80 ? 'warn' : 'safe';
}
if (txt) {
txt.textContent = usedText;
}
}
function computeNecSizing() {
const loadAmps = Number(inputAmps.value);
const distFt = Number(inputDist.value);
const voltage = Number(inputVolt.value);
const cableMode = inputCableType.value; // 'thhn75' or 'romex60'
const isContinuous = toggleContinuous ? toggleContinuous.checked : false;
const requiredAmpacity = isContinuous ? Math.ceil(loadAmps * 1.25) : loadAmps;
const is60C = cableMode === 'romex60';
if (dom.rAmps) {
dom.rAmps.textContent =
loadAmps + ' A' + (isContinuous ? ' (' + requiredAmpacity + 'A NEC 125%)' : '');
}
if (dom.rDist) dom.rDist.textContent = fmtNum.format(distFt) + ' ft (One-Way)';
const baseCuSpec =
AWG_SPECS.find((w) => (is60C ? w.cu60 : w.cu75) >= requiredAmpacity) ||
AWG_SPECS[AWG_SPECS.length - 1];
const baseAlSpec =
AWG_SPECS.find((w) => w.al75 >= requiredAmpacity) || AWG_SPECS[AWG_SPECS.length - 1];
const baseDropV = (2 * distFt * loadAmps * baseCuSpec.ohmCu) / 1000;
const baseDropPct = (baseDropV / voltage) * 100;
const recCuSpec =
AWG_SPECS.find((w) => {
const cap = is60C ? w.cu60 : w.cu75;
if (cap < requiredAmpacity) return false;
const vDrop = (2 * distFt * loadAmps * w.ohmCu) / 1000;
return (vDrop / voltage) * 100 <= 3.0;
}) || AWG_SPECS[AWG_SPECS.length - 1];
const recAlSpec =
AWG_SPECS.find((w) => {
if (w.al75 < requiredAmpacity) return false;
const vDrop = (2 * distFt * loadAmps * w.ohmAl) / 1000;
return (vDrop / voltage) * 100 <= 3.0;
}) || AWG_SPECS[AWG_SPECS.length - 1];
const actualDropV = (2 * distFt * loadAmps * recCuSpec.ohmCu) / 1000;
const actualDropPct = (actualDropV / voltage) * 100;
const deliveredVoltage = Math.max(0, voltage - actualDropV);
const wattsLostHeat = Math.round(loadAmps * actualDropV);
const estCostCu = Math.round(distFt * recCuSpec.costCu);
const estCostAl = recAlSpec.costAl > 0 ? Math.round(distFt * recAlSpec.costAl) : estCostCu;
const alSavings = Math.max(0, estCostCu - estCostAl);
const ratedCapCu = is60C ? recCuSpec.cu60 : recCuSpec.cu75;
const ampacityUtilPct = Math.round((requiredAmpacity / ratedCapCu) * 100);
const dropBudgetPct = Math.round((actualDropPct / 3.0) * 100);
setGauge(
dom.barDrop,
dom.txtDrop,
dropBudgetPct,
actualDropPct.toFixed(2) + '% Drop (' + deliveredVoltage.toFixed(1) + 'V Delivered • ' + wattsLostHeat + 'W Heat Loss)'
);
setGauge(
dom.barAmpacity,
dom.txtAmpacity,
ampacityUtilPct,
requiredAmpacity + 'A Required / ' + ratedCapCu + 'A Rated (' + recCuSpec.awg + ' AWG @ ' + (is60C ? '60°C Romex' : '75°C THHN') + ')'
);
setGauge(
dom.barConduit,
dom.txtConduit,
32,
'Min Conduit: ' + recCuSpec.conduit + ' EMT/PVC (4-Wire + ' + recCuSpec.ground + ' Ground)'
);
if (dom.outCuAwg) dom.outCuAwg.textContent = recCuSpec.awg + ' AWG Cu';
if (dom.outAlAwg) {
dom.outAlAwg.textContent =
recAlSpec.al75 >= requiredAmpacity ? recAlSpec.awg + ' AWG Al' : 'Copper Only';
}
if (dom.outVdrop) {
dom.outVdrop.textContent =
actualDropPct.toFixed(2) + '% (' + deliveredVoltage.toFixed(1) + 'V)';
}
if (dom.outSavings) {
dom.outSavings.textContent =
alSavings > 25 && voltage >= 120
? 'Save $' + fmtNum.format(alSavings) + ' w/ Al'
: '$' + fmtNum.format(estCostCu) + ' Est. Cu';
}
if (dom.svgCuAwg) dom.svgCuAwg.textContent = recCuSpec.awg + ' AWG COPPER';
if (dom.svgAlAwg) {
dom.svgAlAwg.textContent =
'OR ' + recAlSpec.awg + ' AWG ALUM (' + recCuSpec.conduit + ' CONDUIT)';
}
if (dom.svgVdropTxt) {
dom.svgVdropTxt.textContent =
voltage + 'V → ' + distFt + 'ft → ' + deliveredVoltage.toFixed(1) + 'V (' + actualDropPct.toFixed(2) + '% Drop)';
}
if (dom.svgConduitTxt) {
dom.svgConduitTxt.textContent = recCuSpec.conduit + ' CONDUIT (≤40% NEC FILL)';
}
if (dom.svgCostTxt) {
dom.svgCostTxt.textContent =
alSavings > 25 && voltage >= 120
? 'Cu: $' + fmtNum.format(estCostCu) + ' vs Al: $' + fmtNum.format(estCostAl) + ' (Save $' + fmtNum.format(alSavings) + ')'
: 'Est. Wire Material: $' + fmtNum.format(estCostCu) + ' (' + distFt + ' ft)';
}
if (dom.svgDropPill) {
dom.svgDropPill.setAttribute(
'fill',
actualDropPct > 3.0 ? '#dc2626' : recCuSpec.awg !== baseCuSpec.awg ? '#ca8a04' : '#16a34a'
);
}
const r = recCuSpec.svgRadius || 11;
[dom.c1, dom.c2, dom.c3].forEach((c) => {
if (c) c.setAttribute('r', String(r));
});
if (dom.c4) dom.c4.setAttribute('r', String(Math.max(5, Math.round(r * 0.75))));
const upsizedForDistance = recCuSpec.awg !== baseCuSpec.awg;
const romex60Trap =
is60C &&
AWG_SPECS.find((w) => w.cu75 >= requiredAmpacity)?.awg !== baseCuSpec.awg;
if (dom.verdictBanner && dom.verdictTitle && dom.verdictDesc) {
if (actualDropPct > 3.5) {
dom.verdictBanner.dataset.status = 'danger';
if (dom.verdictBadge) dom.verdictBadge.textContent = 'EXCESSIVE VOLTAGE DROP (' + actualDropPct.toFixed(1) + '%)';
dom.verdictTitle.textContent =
'VOLTAGE DROP ALERT: ' +
distFt +
'-Ft Run Exceeds 3% NEC Drop Even on ' +
recCuSpec.awg +
' AWG (' +
actualDropPct.toFixed(2) +
'% Loss)';
dom.verdictDesc.textContent =
'At ' +
distFt +
' feet and ' +
loadAmps +
' Amps (' +
voltage +
'V), even 4/0 AWG drops ' +
actualDropV.toFixed(1) +
'V (' +
wattsLostHeat +
'W wasted as cable heat). Parallel two conductors per phase or step up system voltage.';
if (dom.svgStatusBadge) dom.svgStatusBadge.textContent = 'EXCEEDS 3% NEC VOLTAGE DROP';
} else if (upsizedForDistance || romex60Trap) {
dom.verdictBanner.dataset.status = 'warning';
if (dom.verdictBadge) {
dom.verdictBadge.textContent = upsizedForDistance
? 'DISTANCE UPSIZE REQUIRED (' + baseCuSpec.awg + ' → ' + recCuSpec.awg + ' AWG)'
: 'NEC 334.80 ROMEX 60°C UPSIZE';
}
if (upsizedForDistance) {
dom.verdictTitle.textContent =
'3% VOLTAGE DROP TRAP: Must Upsize from ' +
baseCuSpec.awg +
' AWG to ' +
recCuSpec.awg +
' AWG Copper (or ' +
recAlSpec.awg +
' AWG Aluminum) at ' +
distFt +
' Feet!';
dom.verdictDesc.textContent =
'While ' +
baseCuSpec.awg +
' AWG Copper handles ' +
requiredAmpacity +
'A on short runs, running it ' +
distFt +
' feet drops ' +
baseDropPct.toFixed(2) +
'% voltage (' +
baseDropV.toFixed(1) +
'V lost)—violating the NEC 3% branch-circuit recommendation. Upsizing to ' +
recCuSpec.awg +
' AWG Copper (or ' +
recAlSpec.awg +
' AWG Aluminum, saving $' +
fmtNum.format(alSavings) +
') cuts voltage drop to ' +
actualDropPct.toFixed(2) +
'%.';
} else {
dom.verdictTitle.textContent =
'NEC 334.80 ROMEX TRAP: 60°C NM-B Rating Forces Upsize to ' +
recCuSpec.awg +
' AWG Copper!';
dom.verdictDesc.textContent =
'Under NEC 334.80, indoor Romex (NM-B) and UF-B cable must be sized using the 60°C ampacity column rather than the 75°C THHN column. For your ' +
requiredAmpacity +
'A design load, you must use ' +
recCuSpec.awg +
' AWG Romex (or switch to 75°C THHN in ' +
recCuSpec.conduit +
' conduit).';
}
if (dom.svgStatusBadge) {
dom.svgStatusBadge.textContent =
'UPSIZED TO ' + recCuSpec.awg + ' AWG CU FOR ' + distFt + ' FT RUN';
}
} else {
dom.verdictBanner.dataset.status = 'safe';
if (dom.verdictBadge) dom.verdictBadge.textContent = 'NEC 310.16 & <3% DROP COMPLIANT';
dom.verdictTitle.textContent =
'NEC COMPLIANT: Use ' +
recCuSpec.awg +
' AWG Copper (or ' +
recAlSpec.awg +
' AWG Aluminum) in ' +
recCuSpec.conduit +
' Conduit';
dom.verdictDesc.textContent =
'For ' +
loadAmps +
' Amps at ' +
distFt +
' feet (' +
voltage +
'V), ' +
recCuSpec.awg +
' AWG Copper delivers ' +
deliveredVoltage.toFixed(1) +
'V with only ' +
actualDropPct.toFixed(2) +
'% voltage drop. Equipment ground required: ' +
recCuSpec.ground +
' (NEC Table 250.122).';
if (dom.svgStatusBadge) {
dom.svgStatusBadge.textContent =
'NEC COMPLIANT • ' + actualDropPct.toFixed(2) + '% VOLTAGE DROP';
}
}
}
}
[inputAmps, inputDist, inputVolt, inputCableType].forEach((el) => {
updateRangeProgressFallback(el);
el.addEventListener('input', () => {
updateRangeProgressFallback(el);
computeNecSizing();
});
});
if (toggleContinuous) {
toggleContinuous.addEventListener('change', computeNecSizing);
}
document.querySelectorAll('[data-preset-amps]').forEach((btn) => {
btn.addEventListener('click', () => {
inputAmps.value = btn.dataset.presetAmps;
if (btn.dataset.presetDist) inputDist.value = btn.dataset.presetDist;
if (btn.dataset.presetVolt) inputVolt.value = btn.dataset.presetVolt;
if (toggleContinuous && btn.dataset.presetCont) {
toggleContinuous.checked = btn.dataset.presetCont === '1';
}
[inputAmps, inputDist].forEach(updateRangeProgressFallback);
computeNecSizing();
});
});
const shareBtn = document.getElementById('btn-copy-wire-link');
if (shareBtn) {
shareBtn.addEventListener('click', () => {
const url = new URL(window.location.href);
url.search = '';
const hashParams = new URLSearchParams();
hashParams.set('amps', inputAmps.value);
hashParams.set('dist', inputDist.value);
hashParams.set('volt', inputVolt.value);
hashParams.set('cable', inputCableType.value);
if (toggleContinuous && toggleContinuous.checked) {
hashParams.set('cont', '1');
}
url.hash = hashParams.toString();
window.history.replaceState({}, '', url.toString());
if (navigator.clipboard) {
navigator.clipboard.writeText(url.toString());
}
shareBtn.textContent = '✓ Wire Spec URL Copied!';
setTimeout(() => {
shareBtn.textContent = 'Copy Shareable Spec Link';
}, 2200);
});
}
const printBtn = document.getElementById('btn-print-worksheet');
if (printBtn) {
printBtn.addEventListener('click', () => {
window.print();
});
}
computeNecSizing();
}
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
function initAdOpsEngine() {
}
function initRetentionSuite() {
const adderRoot = document.getElementById('subpanel-load-adder');
const stackList = document.getElementById('adder-stack-list');
const adderSummary = document.getElementById('adder-summary');
const inputAmps = document.getElementById('input-amps');
if (adderRoot && stackList && inputAmps) {
let stack = [];
const renderStack = () => {
stackList.innerHTML = stack
.map((item, idx) => `<span class="stack-pill">${item.name} (${item.amps}A) <button type="button" data-rm="${idx}" aria-label="Remove">×</button></span>`)
.join('');
const totalAmps = stack.reduce((s, x) => s + x.amps, 0);
if (adderSummary) {
adderSummary.textContent = totalAmps > 0
? `Stacked Load: ${totalAmps}A (${stack.length} circuits) → Synced to NEC Calculator Above`
: 'Stacked Load: 0A (Click any circuit above to stack)';
}
if (totalAmps > 0) {
inputAmps.value = String(Math.min(250, Math.max(15, Math.ceil(totalAmps / 5) * 5)));
inputAmps.dispatchEvent(new Event('input', { bubbles: true }));
}
};
adderRoot.querySelectorAll('.adder-chip[data-load-amps]').forEach((btn) => {
btn.addEventListener('click', () => {
stack.push({ name: btn.dataset.loadName, amps: Number(btn.dataset.loadAmps) });
renderStack();
});
});
const clearBtn = document.getElementById('btn-clear-stack');
if (clearBtn) clearBtn.addEventListener('click', () => { stack = []; renderStack(); });
stackList.addEventListener('click', (e) => {
const rm = e.target.closest('button[data-rm]');
if (!rm) return;
stack.splice(Number(rm.dataset.rm), 1);
renderStack();
});
}
const bomRoot = document.getElementById('wire-bom-checklist');
if (bomRoot) {
const storageKey = 'wiresize-bom:' + window.location.pathname;
const rows = Array.from(bomRoot.querySelectorAll('.bom-row'));
const progressTxt = document.getElementById('bom-progress-txt');
const totalEl = document.getElementById('bom-grand-total');
let saved = {};
try { saved = JSON.parse(localStorage.getItem(storageKey) || '{}'); } catch (_) {}
const syncBom = () => {
let checked = 0;
let sum = 0;
const nextState = {};
rows.forEach((row) => {
const id = row.dataset.bomId;
const chk = row.querySelector('input[type="checkbox"]');
const priceInp = row.querySelector('.bom-price-input');
const price = Math.max(0, Number(priceInp?.value || 0));
sum += price;
if (chk?.checked) { checked += 1; row.classList.add('checked'); }
else row.classList.remove('checked');
nextState[id] = { checked: !!chk?.checked, price };
});
if (progressTxt) progressTxt.textContent = `${checked} / ${rows.length} Items Checked`;
if (totalEl) totalEl.textContent = fmtCurrency.format(sum);
try { localStorage.setItem(storageKey, JSON.stringify(nextState)); } catch (_) {}
};
rows.forEach((row) => {
const id = row.dataset.bomId;
const chk = row.querySelector('input[type="checkbox"]');
const priceInp = row.querySelector('.bom-price-input');
if (saved[id]) {
if (chk) chk.checked = !!saved[id].checked;
if (priceInp && typeof saved[id].price === 'number') priceInp.value = String(saved[id].price);
}
chk?.addEventListener('change', syncBom);
priceInp?.addEventListener('input', syncBom);
});
syncBom();
}
const BINDER_KEY = 'wiresize-binder-v1';
const drawer = document.getElementById('project-binder-drawer');
const backdrop = document.getElementById('binder-backdrop');
const openBtn = document.getElementById('btn-open-binder');
const closeBtn = document.getElementById('btn-close-binder');
const saveBtn = document.getElementById('btn-save-circuit');
const countEl = document.getElementById('binder-count');
const listEl = document.getElementById('binder-items-list');
const getBinder = () => {
try { return JSON.parse(localStorage.getItem(BINDER_KEY) || '[]'); } catch (_) { return []; }
};
const setBinder = (items) => {
try { localStorage.setItem(BINDER_KEY, JSON.stringify(items)); } catch (_) {}
};
const renderBinder = () => {
const items = getBinder();
if (countEl) countEl.textContent = String(items.length);
if (!listEl) return;
if (!items.length) {
listEl.innerHTML = '<p style="font-size:0.82rem;color:var(--text-muted);">No saved circuits yet. Click <strong>📌 Save to Project Binder</strong> on any calculator to bookmark your exact wire gauge &amp; distance.</p>';
return;
}
listEl.innerHTML = items.map((it, idx) => `
<div class="binder-item">
<strong>${it.label}</strong>
<div style="font-family:var(--font-mono);margin-block-start:0.25rem;">${it.spec}</div>
<div style="font-size:0.74rem;color:var(--text-muted);">${it.date}</div>
<div class="binder-item-actions">
<a href="${it.url}" class="preset-btn" style="text-decoration:none;">Open Spec →</a>
<button type="button" class="preset-btn" data-del-binder="${idx}">Delete</button>
</div>
</div>
`).join('');
};
const openDrawer = () => { drawer?.classList.add('open'); backdrop?.classList.add('open'); renderBinder(); };
const closeDrawer = () => { drawer?.classList.remove('open'); backdrop?.classList.remove('open'); };
openBtn?.addEventListener('click', openDrawer);
closeBtn?.addEventListener('click', closeDrawer);
backdrop?.addEventListener('click', closeDrawer);
if (saveBtn) {
saveBtn.addEventListener('click', () => {
const amps = document.getElementById('input-amps')?.value || '50';
const dist = document.getElementById('input-distance-ft')?.value || '100';
const volt = document.getElementById('input-voltage')?.value || '240';
const cu = document.getElementById('out-cu-awg')?.textContent || '';
const al = document.getElementById('out-al-awg')?.textContent || '';
const defaultName = `${amps}A @ ${dist}ft (${volt}V)`;
const label = window.prompt('Name this saved circuit (e.g., Garage Subpanel, EV Charger):', defaultName);
if (!label) return;
const shareUrl = `${window.location.pathname}#amps=${amps}&dist=${dist}&volt=${volt}`;
const items = getBinder();
items.unshift({
label: label.trim(),
spec: `${amps}A • ${dist}ft • ${volt}V → ${cu} / ${al}`,
url: shareUrl,
date: new Date().toLocaleDateString()
});
setBinder(items.slice(0, 20));
renderBinder();
openDrawer();
});
}
listEl?.addEventListener('click', (e) => {
const del = e.target.closest('button[data-del-binder]');
if (!del) return;
const items = getBinder();
items.splice(Number(del.dataset.delBinder), 1);
setBinder(items);
renderBinder();
});
renderBinder();
}
document.addEventListener('DOMContentLoaded', () => {
initThemeToggle();
initQuickJumpSearch();
initNecWireCalculator();
initSortableTables();
initAdOpsEngine();
initRetentionSuite();
});
})();