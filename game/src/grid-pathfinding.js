// ECHOLEDGER grid movement: Dijkstra over terrain costs for the move highlight,
// path reconstruction for the walk animation, and Manhattan attack-range tiles.

import { GRID_W, GRID_H, TERRAIN } from './campaign-maps-generated.js';

export const key = (x, y) => `${x},${y}`;
export const inGrid = (x, y) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

/**
 * Tiles a unit can reach this turn. Forest/hill cost 2, water is impassable,
 * Thorn-faction units pay 1 for forest, occupied tiles block passage and landing.
 * Returns a Map key -> {x, y, cost, prev} including the start tile at cost 0.
 */
export function reachableTiles(tiles, unit, occupied) {
  const budget = Math.max(0, unit.move + (unit.moveMod || 0));
  const dist = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, prev: null };
  dist.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inGrid(nx, ny)) continue;
      const terrain = TERRAIN[tiles[ny][nx]];
      if (terrain.impassable) continue;
      if (occupied.has(key(nx, ny))) continue;
      let step = terrain.cost;
      if (unit.faction === 'thorn' && terrain.id === 'forest') step = 1;
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const existing = dist.get(key(nx, ny));
      if (!existing || cost < existing.cost) {
        const node = { x: nx, y: ny, cost, prev: cur };
        dist.set(key(nx, ny), node);
        queue.push(node);
      }
    }
  }
  return dist;
}

/** Reconstruct the walk path (start..destination) from a reachableTiles result. */
export function pathTo(reachable, x, y) {
  let node = reachable.get(key(x, y));
  if (!node) return null;
  const path = [];
  while (node) { path.unshift({ x: node.x, y: node.y }); node = node.prev; }
  return path;
}

/** Effective max range: hills extend ranged units (maxR >= 2) by 1. */
export function effectiveMaxRange(tiles, unit) {
  const onHill = tiles[unit.y][unit.x] === 'hill';
  return unit.maxR + (onHill && unit.maxR >= 2 ? 1 : 0);
}

/** All tiles inside [minR, maxR] Manhattan range from a position. */
export function attackRangeTiles(tiles, unit, fromX = unit.x, fromY = unit.y) {
  const maxR = effectiveMaxRange(tiles, { ...unit, x: fromX, y: fromY });
  const out = [];
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const d = manhattan(fromX, fromY, x, y);
      if (d >= unit.minR && d <= maxR) out.push({ x, y });
    }
  }
  return out;
}

export function canHitFrom(tiles, unit, fromX, fromY, target) {
  const d = manhattan(fromX, fromY, target.x, target.y);
  return d >= unit.minR && d <= effectiveMaxRange(tiles, { ...unit, x: fromX, y: fromY });
}
