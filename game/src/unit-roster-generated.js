// ECHOLEDGER unit roster: 12 classes x 4 factions = 48 generated unit variants.
// Every variant is real data the battle uses: stats, glyph, colour and a passive
// ability. Ability combos are the 12 class strikes x 12 passives = 144 pairings,
// each with a generated name and a real numeric rider applied in combat.

export const FACTIONS = [
  { id: 'ember', name: 'Ember', color: '#ff8a5c', dark: '#8a3b1e', hp: 0, atk: 2, def: 0, spd: 0, trait: '+2 ATK, strikes burn for 1' },
  { id: 'tide', name: 'Tide', color: '#4cc9f0', dark: '#1d5a73', hp: 4, atk: 0, def: 1, spd: 0, trait: '+4 HP +1 DEF, heals 1 in water-adjacent tiles' },
  { id: 'thorn', name: 'Thorn', color: '#7bd88a', dark: '#2c6e3a', hp: 2, atk: 1, def: 0, spd: 1, trait: '+1 SPD, forest costs 1 to enter' },
  { id: 'void', name: 'Void', color: '#c39bff', dark: '#4b2e83', hp: -2, atk: 2, def: 0, spd: 2, trait: '+2 SPD, echoes last 4 rounds instead of 3' },
];

// hp, atk, def, move, range (min-max), speed (initiative), glyph drawn on the token.
export const CLASSES = [
  { id: 'knight', name: 'Knight', glyph: 'K', hp: 34, atk: 11, def: 5, move: 4, minR: 1, maxR: 1, spd: 5, strike: 'Oathblade', passive: 'Bulwark', desc: 'Front-line wall. Adjacent allies take -2 damage.' },
  { id: 'archer', name: 'Archer', glyph: 'A', hp: 22, atk: 10, def: 2, move: 4, minR: 2, maxR: 3, spd: 7, strike: 'Longshot', passive: 'Deadeye', desc: 'Range 2-3. +15% crit from a hill.' },
  { id: 'mage', name: 'Mage', glyph: 'M', hp: 20, atk: 13, def: 1, move: 3, minR: 1, maxR: 2, spd: 6, strike: 'Starfall', passive: 'Overchannel', desc: 'Ignores half of target DEF.' },
  { id: 'cleric', name: 'Cleric', glyph: 'C', hp: 24, atk: 7, def: 3, move: 4, minR: 1, maxR: 2, spd: 6, strike: 'Mend', passive: 'Grace', desc: 'Click an ally to heal instead of attacking.' },
  { id: 'rogue', name: 'Rogue', glyph: 'R', hp: 24, atk: 10, def: 2, move: 6, minR: 1, maxR: 1, spd: 10, strike: 'Backstab', passive: 'Opportunist', desc: '+25% crit against a target that already acted.' },
  { id: 'lancer', name: 'Lancer', glyph: 'L', hp: 28, atk: 11, def: 3, move: 6, minR: 1, maxR: 1, spd: 8, strike: 'Charge', passive: 'Momentum', desc: '+1 damage per tile moved this turn, up to +4.' },
  { id: 'warden', name: 'Warden', glyph: 'W', hp: 30, atk: 9, def: 4, move: 4, minR: 1, maxR: 2, spd: 5, strike: 'Rootbind', passive: 'Snare', desc: 'Hits reduce target MOVE by 2 next turn.' },
  { id: 'pyro', name: 'Pyro', glyph: 'P', hp: 21, atk: 12, def: 1, move: 4, minR: 1, maxR: 2, spd: 7, strike: 'Cinderburst', passive: 'Splash', desc: 'Splashes 3 damage to enemies beside the target.' },
  { id: 'frost', name: 'Frostcaller', glyph: 'F', hp: 22, atk: 10, def: 2, move: 4, minR: 1, maxR: 3, spd: 6, strike: 'Rimebolt', passive: 'Chill', desc: 'Hits reduce target SPD and MOVE by 1.' },
  { id: 'bard', name: 'Bard', glyph: 'B', hp: 23, atk: 8, def: 2, move: 5, minR: 1, maxR: 2, spd: 9, strike: 'Dirge', passive: 'Encore', desc: 'Allies beside the Bard gain +2 ATK.' },
  { id: 'golem', name: 'Golem', glyph: 'G', hp: 44, atk: 12, def: 7, move: 3, minR: 1, maxR: 1, spd: 3, strike: 'Slam', passive: 'Thorns', desc: 'Attackers take 3 damage back. Cannot be snared.' },
  { id: 'duelist', name: 'Duelist', glyph: 'D', hp: 26, atk: 11, def: 3, move: 5, minR: 1, maxR: 1, spd: 9, strike: 'Riposte', passive: 'First Blood', desc: 'Strikes twice against a full-HP target.' },
];

const VARIANT_EPITHETS = ['the Patient', 'the Loud', 'the Ledger-Keeper', 'the Twice-Buried',
  'the Cartographer', 'the Undertaker', 'the Bell-Ringer', 'the Ink-Stained',
  'the Last Witness', 'the Grave-Digger', 'the Oath-Bound', 'the Echo-Touched'];

/** All 48 unit variants: every class in every faction, stats really differ. */
export function generateUnitVariants() {
  const variants = [];
  for (const faction of FACTIONS) {
    for (const cls of CLASSES) {
      variants.push({
        key: `${faction.id}-${cls.id}`,
        name: `${faction.name} ${cls.name}`,
        epithet: VARIANT_EPITHETS[(variants.length * 5 + 3) % VARIANT_EPITHETS.length],
        faction: faction.id, classId: cls.id, glyph: cls.glyph,
        color: faction.color, dark: faction.dark,
        hp: cls.hp + faction.hp, atk: cls.atk + faction.atk,
        def: cls.def + faction.def, move: cls.move,
        minR: cls.minR, maxR: cls.maxR, spd: cls.spd + faction.spd,
        strike: cls.strike, passive: cls.passive, desc: cls.desc, trait: faction.trait,
      });
    }
  }
  return variants;
}

export const PASSIVES = CLASSES.map((c) => ({ name: c.passive, fromClass: c.name, desc: c.desc }));

/** 144 ability combos: each class strike paired with each passive, named + rider. */
export function generateAbilityCombos() {
  const combos = [];
  for (const cls of CLASSES) {
    for (const passive of PASSIVES) {
      const rider = ((combos.length * 7) % 4) + 1; // +1..+4 damage rider, deterministic
      combos.push({
        name: `${cls.strike} of ${passive.name}`,
        strike: cls.strike, passive: passive.name, rider,
        text: `${cls.strike} carrying ${passive.name}: +${rider} damage when the echo replays it.`,
      });
    }
  }
  return combos;
}

const RELIC_NAMES = ['Ledger of Small Debts', 'Bell Without a Tower', 'Coin for the Ferryman',
  'Inkwell of the Drowned', 'Second Funeral', 'Map of Graves', 'Tolling Glove',
  'Candle That Burns Downward', 'Nameplate, Blank', 'Echo in a Jar', 'Widow\'s Abacus',
  'Shroud of Pockets', 'Key to No Door', 'Last Page, Torn', 'Mourning Ribbon',
  'Gravedigger\'s Lunch', 'Tombstone Compass', 'Vigil Lantern', 'Obituary Quill',
  'Salt for the Threshold', 'Mirror, Face Down', 'Hourglass of Ash', 'Unposted Letter',
  'Choir of One'];
const RELIC_EFFECTS = [
  { kind: 'echoDmg', amount: 2, text: 'Echoes strike for +2 damage.' },
  { kind: 'echoRounds', amount: 1, text: 'Echoes last +1 round.' },
  { kind: 'squadHp', amount: 4, text: 'Squad gains +4 max HP.' },
  { kind: 'squadAtk', amount: 1, text: 'Squad gains +1 ATK.' },
  { kind: 'crit', amount: 10, text: '+10% crit chance.' },
  { kind: 'heal', amount: 3, text: 'Forts and clerics heal +3 more.' },
];

/** 24 relics: pick 1 of 3 after each victory; effects really apply to the run. */
export function generateRelics() {
  return RELIC_NAMES.map((name, i) => {
    const eff = RELIC_EFFECTS[i % RELIC_EFFECTS.length];
    const tier = 1 + Math.floor(i / RELIC_EFFECTS.length); // tiers 1..4 scale the amount
    return { name, kind: eff.kind, amount: eff.amount * tier, tier,
      text: eff.text.replace(/\+\d+/, `+${eff.amount * tier}`) };
  });
}

const ACHIEVEMENT_SEEDS = [
  ['First Entry', 'Win your first battle'], ['Debt Collector', 'Kill 10 enemies with echoes'],
  ['Well-Placed Death', 'An echo kills from a fort tile'], ['Choir', 'Have 3 echoes alive at once'],
  ['Untouched', 'Win without losing a unit'], ['Pyrrhic', 'Win with one unit standing'],
  ['Cartographer', 'Clear 6 campaign maps'], ['Atlas', 'Clear all 36 campaign maps'],
  ['Relic Hunter', 'Hold 5 relics'], ['Hoarder', 'Hold 10 relics'],
  ['Brutal Honesty', 'Win on Brutal'], ['Storyteller', 'Win on Story'],
  ['Long Game', 'Win in 12+ rounds'], ['Blitz', 'Win in 4 rounds or fewer'],
  ['Hill King', 'Kill from a hill'], ['Forest Ghost', 'An echo strikes from a forest'],
  ['Countered', 'Kill with a counterattack'], ['First Blood', 'Duelist double-strike kill'],
  ['Splash Zone', 'Pyro splash kills 2 at once'], ['Frozen Ledger', 'Chill 5 enemies in one battle'],
  ['Snared', 'Rootbind the same enemy twice'], ['Encore!', 'Bard aura assists a kill'],
  ['Thornmail', 'Golem thorns kill an attacker'], ['Mended', 'Heal 40 HP in one battle'],
  ['Ledger Balanced', 'Both sides have echoes at once'], ['Skirmisher', 'Win a skirmish'],
  ['Seed Sower', 'Play 5 skirmishes'], ['No Retreat', 'Never end a turn with a unit unmoved'],
  ['Echo Chamber', 'An echo strikes 3 rounds in a row'], ['Void Walker', 'Void echo lasts 4 rounds'],
  ['Ember Burns', 'Burn finishes an enemy'], ['Tide Turner', 'Win after losing 3 units'],
  ['Thorn Path', 'Move through 4 forests in one turn'], ['Perfect Page', 'Win with full HP squad'],
  ['The Undertaker', '50 total kills'], ['Final Entry', 'Win the 36th map'],
];

/** 36 achievements shown in the Codex; the battle tracker unlocks them for real. */
export function generateAchievements() {
  return ACHIEVEMENT_SEEDS.map(([name, text], i) => ({ id: `ach-${i}`, name, text }));
}

export const UNIT_VARIANTS = generateUnitVariants();
export const ABILITY_COMBOS = generateAbilityCombos();
export const RELICS = generateRelics();
export const ACHIEVEMENTS = generateAchievements();

export function variantByKey(key) {
  return UNIT_VARIANTS.find((v) => v.key === key) || UNIT_VARIANTS[0];
}
