// ECHOLEDGER combat math: damage, crits, terrain cover, class passives,
// counterattacks and cleric healing. Every number the player sees comes from
// here, and the damage preview uses the same function as the real strike.

import { TERRAIN } from './campaign-maps-generated.js';
import { manhattan } from './grid-pathfinding.js';

/** Forecast (no crit) so the UI can show "DMG 9" before the player commits. */
export function forecastDamage(tiles, attacker, defender, movedTiles = 0) {
  let atk = attacker.atk;
  if (attacker.classId === 'lancer') atk += Math.min(4, movedTiles);
  const defPart = attacker.classId === 'mage'
    ? Math.floor(defender.def / 4) : Math.floor(defender.def / 2);
  let dmg = atk - defPart;
  if (tiles[attacker.y][attacker.x] === 'hill') dmg += 1;
  const cover = TERRAIN[tiles[defender.y][defender.x]].cover || 0;
  dmg -= cover;
  return Math.max(1, dmg);
}

export function critChance(tiles, attacker, defender, relicBonus = {}) {
  let chance = 0.15 + (relicBonus.crit || 0) / 100;
  if (attacker.classId === 'archer' && tiles[attacker.y][attacker.x] === 'hill') chance += 0.15;
  if (attacker.classId === 'rogue' && defender.acted) chance += 0.25;
  return Math.min(0.85, chance);
}

/**
 * Resolve one strike. Mutates defender HP/alive and returns an event list the
 * battle animates: main hit, optional duelist second hit, pyro splash, thorns,
 * burn, snare/chill riders. rng is the battle's seeded generator.
 */
export function resolveStrike(tiles, attacker, defender, units, rng, movedTiles = 0, relicBonus = {}) {
  const events = [];
  const hitOnce = (scale, label) => {
    if (!defender.alive) return;
    const crit = rng() < critChance(tiles, attacker, defender, relicBonus);
    let dmg = Math.round(forecastDamage(tiles, attacker, defender, movedTiles) * scale);
    if (crit) dmg = Math.round(dmg * 1.5);
    defender.hp -= dmg;
    const killed = defender.hp <= 0;
    if (killed) { defender.hp = 0; defender.alive = false; }
    events.push({ type: 'hit', attacker, defender, damage: dmg, crit, killed, label });
    attacker.lastStrike = { name: attacker.strike, damage: Math.max(attacker.atk, dmg) };
  };
  hitOnce(1, attacker.strike);
  // Duelist: First Blood — a second strike against a target that was at full HP.
  if (attacker.classId === 'duelist' && defender.alive && defender.wasFullHp) hitOnce(0.7, 'First Blood');
  // Pyro splash: 3 to enemies beside the target.
  if (attacker.classId === 'pyro') {
    for (const u of units) {
      if (!u.alive || u.side === attacker.side || u === defender) continue;
      if (manhattan(u.x, u.y, defender.x, defender.y) === 1) {
        u.hp -= 3;
        const killed = u.hp <= 0;
        if (killed) { u.hp = 0; u.alive = false; }
        events.push({ type: 'splash', attacker, defender: u, damage: 3, crit: false, killed, label: 'Splash' });
      }
    }
  }
  // Riders that change the next turn.
  if (defender.alive && attacker.classId === 'warden' && defender.classId !== 'golem') {
    defender.moveMod = (defender.moveMod || 0) - 2;
    events.push({ type: 'rider', defender, label: 'SNARED -2 MOVE' });
  }
  if (defender.alive && attacker.classId === 'frost') {
    defender.moveMod = (defender.moveMod || 0) - 1;
    events.push({ type: 'rider', defender, label: 'CHILLED -1 MOVE' });
  }
  if (defender.alive && attacker.faction === 'ember') {
    defender.burn = 1;
    events.push({ type: 'rider', defender, label: 'BURNING' });
  }
  // Golem thorns bite the attacker back.
  if (defender.classId === 'golem' && attacker.alive) {
    attacker.hp -= 3;
    const killed = attacker.hp <= 0;
    if (killed) { attacker.hp = 0; attacker.alive = false; }
    events.push({ type: 'thorns', attacker: defender, defender: attacker, damage: 3, crit: false, killed, label: 'Thorns' });
  }
  return events;
}

/** Cleric Mend: heal an ally (or self) instead of attacking. */
export function resolveHeal(cleric, ally, relicBonus = {}) {
  const amount = Math.min(ally.maxHp - ally.hp, 10 + (relicBonus.heal || 0));
  ally.hp += amount;
  cleric.lastStrike = { name: 'Mend', damage: cleric.atk };
  return { type: 'heal', attacker: cleric, defender: ally, damage: amount, killed: false, label: 'Mend' };
}

/** Can the defender counterattack? Alive, attacker inside defender's range. */
export function canCounter(tiles, defender, attacker) {
  if (!defender.alive || !attacker.alive) return false;
  const d = manhattan(defender.x, defender.y, attacker.x, attacker.y);
  const maxR = defender.maxR + (tiles[defender.y][defender.x] === 'hill' && defender.maxR >= 2 ? 1 : 0);
  return d >= defender.minR && d <= maxR;
}
