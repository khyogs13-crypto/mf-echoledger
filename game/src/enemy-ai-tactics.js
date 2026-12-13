// ECHOLEDGER enemy AI: each enemy scores every reachable tile by what it can
// do from there — kill first, then damage, then cover/fort/hill, then closing
// distance — and it fears echo tiles: standing in a player echo's range costs
// score, because the dead collect. Clerics heal the most wounded ally instead.

import { TERRAIN } from './campaign-maps-generated.js';
import { reachableTiles, pathTo, canHitFrom, manhattan, key } from './grid-pathfinding.js';
import { forecastDamage } from './combat-resolution.js';

/**
 * Plan one enemy unit's turn. Returns { path, target|null, healTarget|null }
 * where path is the tile list to walk (possibly just the start tile).
 */
export function planEnemyTurn(tiles, unit, units, echoes) {
  const occupied = new Set(units.filter((u) => u.alive && u !== unit).map((u) => key(u.x, u.y)));
  const reachable = reachableTiles(tiles, unit, occupied);
  const foes = units.filter((u) => u.alive && u.side !== unit.side);
  const allies = units.filter((u) => u.alive && u.side === unit.side);
  const playerEchoes = echoes.filter((e) => e.owner !== unit.side);

  const echoDanger = (x, y) => {
    let danger = 0;
    for (const echo of playerEchoes) {
      const d = manhattan(x, y, echo.x, echo.y);
      if (d >= echo.minR && d <= echo.maxR) danger += echo.damage * 0.8;
    }
    return danger;
  };
  const tileBonus = (x, y) => {
    const t = TERRAIN[tiles[y][x]];
    return (t.cover || 0) * 1.5 + (t.heal ? 4 : 0) + (t.highGround && unit.maxR >= 2 ? 3 : 0);
  };

  let best = null;
  for (const node of reachable.values()) {
    const { x, y } = node;
    // Cleric: prefer healing the most wounded ally reachable from here.
    if (unit.classId === 'cleric') {
      for (const ally of allies) {
        if (ally.hp >= ally.maxHp) continue;
        if (!canHitFrom(tiles, unit, x, y, ally)) continue;
        const score = 30 + (ally.maxHp - ally.hp) + tileBonus(x, y) - echoDanger(x, y);
        if (!best || score > best.score) best = { score, x, y, target: null, healTarget: ally };
      }
    }
    for (const foe of foes) {
      if (!canHitFrom(tiles, unit, x, y, foe)) continue;
      const ghost = { ...unit, x, y };
      const dmg = forecastDamage(tiles, ghost, foe, node.cost);
      let score = dmg * 3 + tileBonus(x, y) - echoDanger(x, y);
      if (dmg >= foe.hp) score += 60;                    // secure the kill
      if (foe.classId === 'cleric') score += 8;          // focus the healer
      if (foe.hp < foe.maxHp * 0.4) score += 6;          // finish the wounded
      if (!best || score > best.score) best = { score, x, y, target: foe, healTarget: null };
    }
    // No attack from here: score by closing on the nearest foe, safely.
    if (foes.length) {
      const nearest = Math.min(...foes.map((f) => manhattan(x, y, f.x, f.y)));
      const score = -nearest * 2 + tileBonus(x, y) - echoDanger(x, y) * 0.6;
      if (!best || score > best.score) best = { score, x, y, target: null, healTarget: null };
    }
  }
  if (!best) return { path: [{ x: unit.x, y: unit.y }], target: null, healTarget: null };
  return { path: pathTo(reachable, best.x, best.y), target: best.target, healTarget: best.healTarget };
}

/** Enemy activation order: fastest first, like the initiative bar shows. */
export function enemyActivationOrder(units) {
  return units.filter((u) => u.alive && u.side === 'enemy')
    .sort((a, b) => b.spd - a.spd || a.id.localeCompare(b.id));
}
