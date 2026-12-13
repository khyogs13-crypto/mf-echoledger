// ECHOLEDGER campaign: 12 biomes x 3 chapters = 36 seeded maps, plus endless
// skirmish seeds. Each map really generates its terrain grid, squad and enemy
// force from its seed, so the 36 in the title are 36 different battles.

import { CLASSES, FACTIONS } from './unit-roster-generated.js';

export const GRID_W = 10;
export const GRID_H = 8;

export const TERRAIN = {
  plain: { id: 'plain', name: 'Plain', cost: 1, glyph: '', color: '#2e3d5c', alt: '#33456a' },
  forest: { id: 'forest', name: 'Forest', cost: 2, glyph: '♣', color: '#1f4d33', alt: '#25603f', cover: 2 },
  hill: { id: 'hill', name: 'Hill', cost: 2, glyph: '▲', color: '#6b5a3e', alt: '#7a6847', highGround: true },
  water: { id: 'water', name: 'Water', cost: 99, glyph: '≈', color: '#173f63', alt: '#1b4a73', impassable: true },
  fort: { id: 'fort', name: 'Fort', cost: 1, glyph: '⌂', color: '#5c4a72', alt: '#6a5684', cover: 2, heal: 3 },
};

export const BIOMES = [
  { id: 'ashfield', name: 'Ashfield', forest: 0.10, hill: 0.08, water: 0.02, fort: 0.04, hue: '#3a3f52' },
  { id: 'drowned', name: 'Drowned Parishes', forest: 0.06, hill: 0.04, water: 0.20, fort: 0.04, hue: '#1d3a52' },
  { id: 'thornwood', name: 'Thornwood', forest: 0.30, hill: 0.05, water: 0.03, fort: 0.03, hue: '#1e4230' },
  { id: 'highledger', name: 'High Ledger', forest: 0.05, hill: 0.26, water: 0.02, fort: 0.05, hue: '#54492e' },
  { id: 'emberfall', name: 'Emberfall', forest: 0.08, hill: 0.14, water: 0.00, fort: 0.06, hue: '#52302a' },
  { id: 'tidemere', name: 'Tidemere', forest: 0.12, hill: 0.06, water: 0.14, fort: 0.04, hue: '#24455c' },
  { id: 'voidsteppe', name: 'Voidsteppe', forest: 0.04, hill: 0.10, water: 0.04, fort: 0.08, hue: '#3c2f57' },
  { id: 'gravegarden', name: 'Gravegarden', forest: 0.18, hill: 0.10, water: 0.05, fort: 0.07, hue: '#2c4638' },
  { id: 'saltflats', name: 'Saltflats', forest: 0.02, hill: 0.06, water: 0.08, fort: 0.03, hue: '#4a4a42' },
  { id: 'bellmarsh', name: 'Bellmarsh', forest: 0.16, hill: 0.03, water: 0.16, fort: 0.05, hue: '#2a4a44' },
  { id: 'ironterraces', name: 'Iron Terraces', forest: 0.06, hill: 0.20, water: 0.03, fort: 0.10, hue: '#4d4038' },
  { id: 'lastrest', name: 'The Last Rest', forest: 0.14, hill: 0.14, water: 0.07, fort: 0.09, hue: '#413154' },
];

const CHAPTER_WORDS = ['First Tolling', 'The Ledger Opens', 'Names in Ink',
  'Second Tolling', 'Debts Come Due', 'The Long Page', 'Third Tolling',
  'What the Dead Owe', 'Closing the Book'];

/** Deterministic seeded RNG (mulberry32) so maps and battles replay identically. */
export function seededRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The 36 campaign map definitions (metadata; terrain is generated per seed). */
export function generateCampaignMaps() {
  const maps = [];
  BIOMES.forEach((biome, b) => {
    for (let chapter = 0; chapter < 3; chapter++) {
      const index = b * 3 + chapter;
      maps.push({
        index, biome: biome.id, biomeName: biome.name, chapter: chapter + 1,
        name: `${biome.name} — ${CHAPTER_WORDS[index % CHAPTER_WORDS.length]}`,
        seed: 1000 + index * 7919,
        enemyCount: 5 + Math.floor(index / 9),          // 5..8 enemies
        enemyLevel: Math.floor(index / 6),               // stat growth over campaign
        squadSize: 5,
      });
    }
  });
  return maps;
}

export const CAMPAIGN_MAPS = generateCampaignMaps();

function pickTerrain(biome, rng) {
  const r = rng();
  if (r < biome.water) return 'water';
  if (r < biome.water + biome.forest) return 'forest';
  if (r < biome.water + biome.forest + biome.hill) return 'hill';
  if (r < biome.water + biome.forest + biome.hill + biome.fort) return 'fort';
  return 'plain';
}

/**
 * Generate a full battlefield from a seed: terrain grid + both forces.
 * Player deploys on the left two columns, enemies on the right three.
 */
export function generateBattlefield(seed, enemyCount = 6, enemyLevel = 0, biomeId = null) {
  const rng = seededRng(seed);
  const biome = BIOMES.find((b) => b.id === biomeId) || BIOMES[Math.floor(rng() * BIOMES.length)];
  const tiles = [];
  for (let y = 0; y < GRID_H; y++) {
    const row = [];
    for (let x = 0; x < GRID_W; x++) {
      // Deployment columns stay walkable so nobody spawns drowning.
      row.push(x < 2 || x > GRID_W - 3 ? (rng() < 0.12 ? 'forest' : 'plain') : pickTerrain(biome, rng));
    }
    tiles.push(row);
  }
  const freeTile = (x0, x1) => {
    for (let tries = 0; tries < 200; tries++) {
      const x = x0 + Math.floor(rng() * (x1 - x0 + 1));
      const y = Math.floor(rng() * GRID_H);
      if (!TERRAIN[tiles[y][x]].impassable) return { x, y };
    }
    return { x: x0, y: 0 };
  };
  const taken = new Set();
  const place = (x0, x1) => {
    let p = freeTile(x0, x1);
    let guard = 0;
    while (taken.has(`${p.x},${p.y}`) && guard++ < 200) p = freeTile(x0, x1);
    taken.add(`${p.x},${p.y}`);
    return p;
  };
  const squadClasses = ['knight', 'archer', 'mage', 'cleric', 'rogue'];
  const squadFactions = ['ember', 'tide', 'void', 'thorn', 'ember'];
  const player = squadClasses.map((classId, i) => ({
    variantKey: `${squadFactions[i]}-${classId}`, ...place(0, 1),
  }));
  const enemy = [];
  for (let i = 0; i < enemyCount; i++) {
    const cls = CLASSES[Math.floor(rng() * CLASSES.length)];
    const fac = FACTIONS[Math.floor(rng() * FACTIONS.length)];
    enemy.push({ variantKey: `${fac.id}-${cls.id}`, level: enemyLevel, ...place(GRID_W - 3, GRID_W - 1) });
  }
  return { tiles, biome, player, enemy, seed };
}
