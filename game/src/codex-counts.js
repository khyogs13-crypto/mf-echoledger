// ECHOLEDGER content counts: the single source of truth for every number in
// the title, the README and the in-game Codex. countContent() counts the real
// generated arrays, never a hand-typed claim.

import { UNIT_VARIANTS, ABILITY_COMBOS, RELICS, ACHIEVEMENTS, CLASSES, FACTIONS } from './unit-roster-generated.js';
import { CAMPAIGN_MAPS, BIOMES, TERRAIN } from './campaign-maps-generated.js';

export function countContent() {
  const counts = {
    unitVariants: UNIT_VARIANTS.length,       // 12 classes x 4 factions = 48
    classes: CLASSES.length,                  // 12
    factions: FACTIONS.length,                // 4
    campaignMaps: CAMPAIGN_MAPS.length,       // 12 biomes x 3 chapters = 36
    biomes: BIOMES.length,                    // 12
    abilityCombos: ABILITY_COMBOS.length,     // 12 strikes x 12 passives = 144
    relics: RELICS.length,                    // 24
    achievements: ACHIEVEMENTS.length,        // 36
    terrains: Object.keys(TERRAIN).length,    // 5
    skirmishSeeds: 'unlimited',
  };
  counts.totalCounted = counts.unitVariants + counts.campaignMaps
    + counts.abilityCombos + counts.relics + counts.achievements;
  return counts;
}

/** Rows for the Codex screen: label, count, and what the count is made of. */
export function codexRows() {
  const c = countContent();
  return [
    ['Unit variants', c.unitVariants, `${c.classes} classes x ${c.factions} factions, each with its own stats`],
    ['Campaign maps', c.campaignMaps, `${c.biomes} biomes x 3 chapters, seeded terrain and forces`],
    ['Ability combos', c.abilityCombos, '12 strikes x 12 passives'],
    ['Relics', c.relics, 'draft 1 of 3 after victory'],
    ['Achievements', c.achievements, 'tracked live as you play'],
    ['Terrain types', c.terrains, 'forest, hill, water, fort…'],
    ['Skirmish seeds', '∞', 'any seed, fresh battlefield'],
    ['TOTAL COUNTED', c.totalCounted, 'all generated, none typed'],
  ];
}
