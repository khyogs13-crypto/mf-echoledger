// ECHOLEDGER's twist, the whole game in one file:
// every fallen unit leaves an ECHO haunting its death tile. At the start of its
// owner's phase the echo replays the unit's last strike (same damage, same range)
// against the nearest enemy in reach, for 3 rounds (4 for Void). Where a unit
// dies is therefore a tactical decision: die on a fort, in a chokepoint, in
// range of their back line — the ledger keeps collecting.

import { manhattan } from './grid-pathfinding.js';

export const ECHO_BASE_ROUNDS = 3;

/** Create the echo a dying unit leaves behind. Pure data; battle applies it. */
export function createEchoFromFallen(unit, relicBonus = {}) {
  const rounds = ECHO_BASE_ROUNDS
    + (unit.faction === 'void' ? 1 : 0)
    + (relicBonus.echoRounds || 0);
  return {
    id: `echo-${unit.id}`,
    owner: unit.side,               // 'player' | 'enemy'
    x: unit.x, y: unit.y,           // the death tile it haunts
    glyph: unit.glyph, color: unit.color, name: unit.name,
    strikeName: unit.lastStrike ? unit.lastStrike.name : unit.strike,
    damage: (unit.lastStrike ? unit.lastStrike.damage : unit.atk) + (relicBonus.echoDmg || 0),
    minR: unit.minR, maxR: unit.maxR,
    roundsLeft: rounds, roundsTotal: rounds,
    bornRound: unit.diedRound || 0,
    strikesMade: 0,
  };
}

/** Nearest living opponent of the echo's owner inside the echo's strike range. */
export function echoTarget(echo, units) {
  let best = null;
  for (const u of units) {
    if (!u.alive || u.side === echo.owner) continue;
    const d = manhattan(echo.x, echo.y, u.x, u.y);
    if (d < echo.minR || d > echo.maxR) continue;
    if (!best || d < best.d || (d === best.d && u.hp < best.unit.hp)) best = { unit: u, d };
  }
  return best ? best.unit : null;
}

/**
 * Resolve one echo's replayed strike. Returns an event the battle animates:
 * { echo, target|null, damage, killed } — damage ignores half of DEF, because
 * the dead do not knock.
 */
export function resolveEchoStrike(echo, units) {
  const target = echoTarget(echo, units);
  echo.strikesMade++;
  if (!target) return { echo, target: null, damage: 0, killed: false };
  const damage = Math.max(1, echo.damage - Math.floor(target.def / 4));
  target.hp -= damage;
  const killed = target.hp <= 0;
  if (killed) { target.hp = 0; target.alive = false; }
  return { echo, target, damage, killed };
}

/** Age echoes after their owner's phase begins; drop the ones whose page closes. */
export function ageEchoes(echoes, owner) {
  const fading = [];
  for (const echo of echoes) {
    if (echo.owner !== owner) continue;
    echo.roundsLeft--;
    if (echo.roundsLeft <= 0) fading.push(echo);
  }
  return { remaining: echoes.filter((e) => !fading.includes(e)), fading };
}
