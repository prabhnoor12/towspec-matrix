const path = require('path');

const SCRATCH_ROOT = path.resolve(__dirname, '..', '..');
const SITE_URL = 'https://townmatrix.com';
const SITE_NAME = 'TownMatrix';

// Ordered rollout list of all 9 Matrix subfolder calculators under https://townmatrix.com/
const ALL_SUBFOLDERS = [
  {
    slug: 'tankless',
    repoDir: path.join(SCRATCH_ROOT, 'tanklessgpm-matrix'),
    oldOrigin: 'https://tanklessgpmmatrix.com',
    name: 'TanklessGPMMatrix',
    shortTitle: 'Tankless Water Heater GPM & ΔT',
    icon: '🚿',
    badge: '50-STATE WINTER ΔT & GPM',
    summary: 'Size gas & electric tankless water heaters by simultaneous showers, winter groundwater temp, and 120A–160A panel trap.',
    standard: 'DOE / ASHRAE Winter Groundwater ΔT & GPM',
    jumpFile: 'gpm-jump.json'
  },
  {
    slug: 'wiresize',
    repoDir: path.join(SCRATCH_ROOT, 'wiresize-matrix'),
    oldOrigin: 'https://wiresizematrix.com',
    name: 'WireSizeMatrix',
    shortTitle: 'NEC Wire Size & Voltage Drop',
    icon: '⚡',
    badge: 'NEC 2023 TABLE 310.16',
    summary: 'Calculate copper vs. aluminum AWG wire gauge, 3% voltage drop, conduit fill, and EV / RV 50A pedestal feeder circuits.',
    standard: 'NEC 2023 Table 310.16 & 210.19 Voltage Drop',
    jumpFile: 'wires-jump.json'
  },
  {
    slug: 'slabyard',
    repoDir: path.join(SCRATCH_ROOT, 'slabyard-matrix'),
    oldOrigin: 'https://slabyardmatrix.com',
    name: 'SlabYardMatrix',
    shortTitle: 'Concrete Slab, Footing & Gravel',
    icon: '🧱',
    badge: 'ACI 318 CONCRETE & YARDS',
    summary: 'Calculate cubic yards, 80 lb concrete bags, ready-mix short-load break-even, rebar grid, and gravel tons for slabs & RV pads.',
    standard: 'ACI 318 Structural Concrete & Aggregate Yield',
    jumpFile: 'slabs-jump.json'
  },
  {
    slug: 'minisplit',
    repoDir: path.join(SCRATCH_ROOT, 'minisplit-btu-matrix'),
    oldOrigin: 'https://minisplitbtumatrix.com',
    name: 'MiniSplitBTUMatrix',
    shortTitle: 'Mini-Split HVAC BTU & Tonnage',
    icon: '❄️',
    badge: 'ACCA MANUAL J BTU SIZING',
    summary: 'Size single-zone and multi-zone mini-split heat pumps for rooms, garages, workshops, and basements by insulation & climate.',
    standard: 'ACCA Manual J & ASHRAE Climate Zone BTU',
    jumpFile: 'hvac-jump.json'
  },
  {
    slug: 'deckspan',
    repoDir: path.join(SCRATCH_ROOT, 'deckspan-matrix'),
    oldOrigin: 'https://deckspanmatrix.com',
    name: 'DeckSpanMatrix',
    shortTitle: 'Deck Joist, Beam & Rafter Spans',
    icon: '🪵',
    badge: 'IRC R507 LUMBER SPANS',
    summary: 'Verify IRC R507 maximum deck joist spans, 2-ply/3-ply drop beams, cantilevers, snow-load rafters, and ledger fasteners.',
    standard: 'IRC R507 / NDS Structural Wood Span Tables',
    jumpFile: 'deck-jump.json'
  },
  {
    slug: 'roofpitch',
    repoDir: path.join(SCRATCH_ROOT, 'roofpitch-matrix'),
    oldOrigin: 'https://roofpitchmatrix.com',
    name: 'RoofPitchMatrix',
    shortTitle: 'Roof Pitch, Shingles & Metal Roof',
    icon: '🏠',
    badge: 'SLOPE MULTIPLIER & BUNDLES',
    summary: 'Convert roof pitch (1/12 to 18/12) into slope multipliers, shingle bundles with hip/valley waste, and standing-seam panels.',
    standard: 'NRCA Slope Multipliers & Asphalt/Metal Takeoff',
    jumpFile: 'roof-jump.json'
  },
  {
    slug: 'solar',
    repoDir: path.join(SCRATCH_ROOT, 'solararray-matrix'),
    oldOrigin: 'https://solararraymatrix.com',
    name: 'SolarArrayMatrix',
    shortTitle: 'Solar Array, Cold-Voc MPPT & LiFePO4',
    icon: '☀️',
    badge: 'NEC 690.7 COLD-VOC & MPPT',
    summary: 'Prevent fried MPPT controllers with NEC 690.7 cold-weather Voc calculations, series/parallel stringing, and LiFePO4 battery banks.',
    standard: 'NEC 690.7 Cold-Weather Voc & Solar Array Sizing',
    jumpFile: 'solar-jump.json'
  },
  {
    slug: 'tires',
    repoDir: path.join(SCRATCH_ROOT, 'tireratio-matrix'),
    oldOrigin: 'https://tireratiomatrix.com',
    name: 'TireRatioMatrix',
    shortTitle: 'Tire Size, Axle Gear Ratio & ST Tires',
    icon: '🛞',
    badge: 'EFFECTIVE GEAR & ST LOAD',
    summary: 'Compare truck & SUV tires, speedometer error, effective axle gear ratio towing loss, and ST trailer tire Load Range C–H limits.',
    standard: 'TRA Tire Dimension & ST Trailer Load Range Standards',
    jumpFile: 'tires-jump.json'
  },
  {
    slug: 'wattsurge',
    repoDir: path.join(SCRATCH_ROOT, 'wattsurge-matrix'),
    oldOrigin: 'https://wattsurgematrix.com',
    name: 'WattSurgeMatrix',
    shortTitle: 'Appliance Surge & Power Station Runtime',
    icon: '🔋',
    badge: 'INRUSH SURGE & BLACKOUT',
    summary: 'Test if EcoFlow, Jackery, Bluetti, Anker, or Honda generators survive 3x–5x appliance starting surges and compute real battery runtime.',
    standard: 'Appliance LRA Starting Surge & Inverter Efficiency Physics',
    jumpFile: 'units-jump.json'
  }
];

// Controlled one-by-one rollout gate (all 9 Matrix subfolders active)
const MOUNTED_SLUGS = ['tankless', 'wiresize', 'slabyard', 'minisplit', 'deckspan', 'roofpitch', 'solar', 'tires', 'wattsurge'];

// Crawl-Budget Shield for fresh domains (< DR 15): keeps all 5,596 pages live for human visitors,
// while focusing Googlebot & XML Sitemaps strictly on the ~2,700 highest-intent money pages.
// Set to false once GSC shows 80%+ indexation & DR 15+ to unlock all long-tail permutations!
const LEAN_INDEX_SHIELD = true;

const WATTSURGE_FLAGSHIP_UNITS = new Set([
  'ecoflow-delta-2',
  'ecoflow-delta-2-max',
  'ecoflow-delta-3-plus',
  'ecoflow-delta-pro',
  'ecoflow-delta-pro-3',
  'ecoflow-river-2-pro',
  'jackery-explorer-1000-v2',
  'jackery-explorer-1000-plus',
  'jackery-explorer-2000-plus',
  'jackery-explorer-3000-pro',
  'anker-solix-c1000',
  'anker-solix-f2000',
  'anker-solix-f3800',
  'bluetti-ac180',
  'bluetti-ac200l',
  'bluetti-ac300',
  'honda-eu2200i',
  'honda-eu3000is',
  'predator-3500',
  'champion-4500',
  'generac-gp6500'
]);

const WATTSURGE_FLAGSHIP_APP_RE = /^(?:1-2-hp-sump-pump|3-4-hp-well-pump|1-2-hp-deep-well-pump|18-cu-ft-top-freezer-refrigerator|26-cu-ft-french-door-refrigerator|7-cu-ft-chest-freezer|gas-furnace-blower-1-2-hp|13500-btu-rv-air-conditioner|13500-btu-rv-ac-with-soft-start|15000-btu-rv-air-conditioner|resmed-airsense|starlink-standard|1500w-portable-space-heater|8000-btu-window-ac)/i;

function getMountedSubfolders() {
  const set = new Set(MOUNTED_SLUGS);
  return ALL_SUBFOLDERS.filter((s) => set.has(s.slug));
}

function getOriginToSlugMap() {
  const map = new Map();
  for (const s of ALL_SUBFOLDERS) {
    map.set(s.oldOrigin, `/${s.slug}/`);
    map.set(`${s.oldOrigin}/`, `/${s.slug}/`);
  }
  map.set(SITE_URL, '/');
  map.set(`${SITE_URL}/`, '/');
  return map;
}

module.exports = {
  SCRATCH_ROOT,
  SITE_URL,
  SITE_NAME,
  ALL_SUBFOLDERS,
  MOUNTED_SLUGS,
  LEAN_INDEX_SHIELD,
  WATTSURGE_FLAGSHIP_UNITS,
  WATTSURGE_FLAGSHIP_APP_RE,
  getMountedSubfolders,
  getOriginToSlugMap
};
