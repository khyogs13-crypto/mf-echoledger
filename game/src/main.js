// ECHOLEDGER main: screens, battle flow, input and animation sequencing.
// Turn structure: player phase (move + act each unit, any order) -> enemy
// phase (AI in initiative order). Echoes strike at the start of their owner's
// phase. All combat numbers come from combat-resolution.js; all echo rules
// from echo-ledger-twist.js.

import { CAMPAIGN_MAPS, generateBattlefield, seededRng, TERRAIN } from './campaign-maps-generated.js';
import { variantByKey, RELICS, ACHIEVEMENTS } from './unit-roster-generated.js';
import { reachableTiles, attackRangeTiles, canHitFrom, key, manhattan } from './grid-pathfinding.js';
import { createEchoFromFallen, resolveEchoStrike, ageEchoes } from './echo-ledger-twist.js';
import { resolveStrike, resolveHeal, canCounter, forecastDamage } from './combat-resolution.js';
import { planEnemyTurn, enemyActivationOrder } from './enemy-ai-tactics.js';
import { Juice } from './juice-feedback.js';
import { SoundSynth } from './sound-synth.js';
import { countContent } from './codex-counts.js';
import {
  VIEW_W, VIEW_H, TILE, BOARD_X, BOARD_Y, PANEL_X, tileCenter, pixelToTile,
  drawButton, drawBoard, drawInitiativeBar, drawSidePanel, drawTopBar,
  drawTitleScreen, drawCodexScreen, drawHelpScreen, drawCampaignScreen, drawEndScreen, roundRect,
} from './battle-render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
const statusEl = document.getElementById('status');
const juice = new Juice();
const sound = new SoundSynth();

const DIFFICULTIES = [
  { id: 'story', name: 'Story', enemyMult: 0.8 },
  { id: 'standard', name: 'Standard', enemyMult: 1.0 },
  { id: 'brutal', name: 'Brutal', enemyMult: 1.25 },
];

const state = {
  screen: 'title', returnScreen: 'title',
  difficulty: 1,
  mapIndex: 0, mapName: '', skirmishSeed: null,
  tiles: [], units: [], echoes: [], round: 1, phase: 'player',
  selected: null, hoverUnit: null, hoverTile: null,
  moveTiles: null, attackTiles: null, pathPreview: null, forecast: null,
  log: [], busy: false, paused: false, banner: null, bannerUntil: 0,
  relics: [], relicChoices: null, clearedMaps: new Set(), unlocked: new Set(),
  stats: { kills: 0, echoKills: 0, lost: 0, damageDealt: 0, healed: 0, skirmishes: 0 },
  buttons: [], mouse: { x: 0, y: 0 }, time: 0, animOffsets: new Map(),
  rng: seededRng(12345), juice,
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (side) => state.units.filter((u) => u.alive && u.side === side);
const unitAt = (x, y) => state.units.find((u) => u.alive && u.x === x && u.y === y);

function relicBonus() {
  const bonus = {};
  for (const relic of state.relics) bonus[relic.kind] = (bonus[relic.kind] || 0) + relic.amount;
  return bonus;
}

function log(line) {
  state.log.push(line);
  if (state.log.length > 40) state.log.shift();
  statusEl.textContent = line;
}

function unlock(index) {
  const ach = ACHIEVEMENTS[index];
  if (!ach || state.unlocked.has(ach.id)) return;
  state.unlocked.add(ach.id);
  log(`★ Achievement: ${ach.name}`);
  juice.floatText(VIEW_W / 2, 110, `★ ${ach.name}`, '#ffd166', true);
}

function makeUnit(variantKey, x, y, side, level = 0) {
  const v = variantByKey(variantKey);
  const bonus = side === 'player' ? relicBonus() : {};
  const mult = side === 'enemy' ? DIFFICULTIES[state.difficulty].enemyMult : 1;
  const maxHp = Math.round((v.hp + level * 2 + (bonus.squadHp || 0)) * mult);
  return {
    id: `${side}-${variantKey}-${x}-${y}-${Math.floor(state.rng() * 1e6)}`,
    side, x, y, renderX: x, renderY: y,
    variantKey, name: v.name, epithet: v.epithet, glyph: v.glyph,
    color: v.color, dark: v.dark, faction: v.faction, classId: v.classId,
    hp: maxHp, maxHp, ghostHp: maxHp,
    atk: Math.round((v.atk + level + (bonus.squadAtk || 0)) * mult),
    def: v.def + Math.floor(level / 2), move: v.move, moveMod: 0,
    minR: v.minR, maxR: v.maxR, spd: v.spd,
    strike: v.strike, passive: v.passive, desc: v.desc, trait: v.trait,
    alive: true, acted: false, movedTiles: 0, burn: 0, lastStrike: null, wasFullHp: true,
  };
}

function startBattle({ mapIndex = null, seed = null }) {
  const map = mapIndex !== null ? CAMPAIGN_MAPS[mapIndex] : null;
  const battleSeed = seed !== null ? seed : map.seed;
  state.mapIndex = mapIndex;
  state.skirmishSeed = seed;
  state.mapName = map ? `Map ${map.index + 1}/36 · ${map.name}` : `Skirmish · seed ${battleSeed}`;
  const field = generateBattlefield(battleSeed,
    map ? map.enemyCount : 6, map ? map.enemyLevel : 1, map ? map.biome : null);
  state.tiles = field.tiles;
  state.rng = seededRng(battleSeed * 31 + 7);
  state.units = [
    ...field.player.map((p) => makeUnit(p.variantKey, p.x, p.y, 'player')),
    ...field.enemy.map((p) => makeUnit(p.variantKey, p.x, p.y, 'enemy', p.level)),
  ];
  state.echoes = [];
  state.round = 1;
  state.phase = 'player';
  state.selected = null;
  state.moveTiles = null;
  state.attackTiles = null;
  state.forecast = null;
  state.relicChoices = null;
  state.stats = { kills: 0, echoKills: 0, lost: 0, damageDealt: 0, healed: 0, skirmishes: state.stats.skirmishes };
  state.log = [];
  state.screen = 'battle';
  state.paused = false;
  log(`${state.mapName}. The ledger opens.`);
  log('Click a blue-ringed unit to move and strike.');
  showBanner('ROUND 1 — YOUR MOVE');
}

function showBanner(text, seconds = 1.6) {
  state.banner = text;
  state.bannerUntil = state.time + seconds;
}

/** A unit has fallen: leave its echo on the death tile. The twist, applied. */
function handleDeath(unit, byEcho = false) {
  unit.diedRound = state.round;
  const echo = createEchoFromFallen(unit, unit.side === 'player' ? relicBonus() : {});
  state.echoes.push(echo);
  const { px, py } = tileCenter(unit.x, unit.y);
  juice.burst(px, py, '#9be7ff', 30, 200, 5, 120);
  juice.ring(px, py, '#9be7ff');
  juice.floatText(px, py - 44, 'ECHO RISES', '#9be7ff', true);
  sound.death();
  setTimeout(() => sound.echoBorn(), 220);
  log(`${unit.name} falls — its ECHO haunts the tile for ${echo.roundsTotal} rounds.`);
  if (unit.side === 'enemy') {
    state.stats.kills++;
    if (byEcho) { state.stats.echoKills++; unlock(1); }
    if (state.stats.kills >= 50) unlock(34);
  } else {
    state.stats.lost++;
  }
  if (state.echoes.length >= 3) unlock(3);
  if (state.echoes.some((e) => e.owner === 'player') && state.echoes.some((e) => e.owner === 'enemy')) unlock(24);
}

async function animateEvents(events, byEcho = false) {
  for (const ev of events) {
    const target = ev.defender;
    const { px, py } = tileCenter(target.x, target.y);
    if (ev.type === 'heal') {
      juice.burst(px, py, '#5ee08a', 18, 110, 4, -160);
      juice.floatText(px, py - 34, `+${ev.damage}`, '#5ee08a', true);
      sound.heal();
      state.stats.healed += ev.damage;
      if (state.stats.healed >= 40) unlock(23);
    } else if (ev.type === 'rider') {
      juice.floatText(px, py - 34, ev.label, '#ffd166');
    } else {
      juice.flashUnit(target.id);
      juice.burst(px, py, ev.crit ? '#ffd166' : '#ff8a7a', ev.crit ? 30 : 18, 210, 4.5);
      juice.floatText(px, py - 36, ev.crit ? `${ev.damage} CRIT!` : `-${ev.damage}`,
        ev.crit ? '#ffd166' : '#ffffff', ev.crit);
      if (ev.crit) { sound.crit(); juice.shake(0.45); juice.freeze(0.07); }
      else { sound.strike(); juice.shake(0.22); }
      if (ev.attacker && ev.attacker.side === 'player') state.stats.damageDealt += ev.damage;
      log(`${ev.attacker ? ev.attacker.name : 'Echo'} ${ev.label} → ${target.name} ${ev.damage}${ev.crit ? ' CRIT' : ''}`);
    }
    if (ev.killed) handleDeath(target, byEcho);
    await sleep(ev.type === 'rider' ? 160 : 340);
  }
}

async function animateMove(unit, path) {
  if (!path || path.length < 2) { unit.movedTiles = 0; return; }
  unit.movedTiles = path.length - 1;
  sound.move();
  const dest = path[path.length - 1];
  unit.x = dest.x; unit.y = dest.y;
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      unit.renderX = from.x + (to.x - from.x) * (s / steps);
      unit.renderY = from.y + (to.y - from.y) * (s / steps);
      await sleep(16);
    }
  }
  unit.renderX = unit.x; unit.renderY = unit.y;
  const { px, py } = tileCenter(unit.x, unit.y);
  juice.burst(px, py + 18, 'rgba(200,215,255,0.8)', 8, 70, 3, 60);
}

function refreshSelection() {
  const unit = state.selected;
  state.moveTiles = null;
  state.attackTiles = null;
  state.pathPreview = null;
  state.forecast = null;
  if (!unit || !unit.alive || unit.acted || state.phase !== 'player') return;
  const occupied = new Set(state.units.filter((u) => u.alive && u !== unit).map((u) => key(u.x, u.y)));
  state.moveTiles = reachableTiles(state.tiles, unit, occupied);
  state.attackTiles = [];
  for (const foe of alive('enemy')) {
    if (canHitFrom(state.tiles, unit, unit.x, unit.y, foe)) {
      state.attackTiles.push({ x: foe.x, y: foe.y, heal: false });
    }
  }
  if (unit.classId === 'cleric') {
    for (const ally of alive('player')) {
      if (ally.hp < ally.maxHp && manhattan(unit.x, unit.y, ally.x, ally.y) <= unit.maxR) {
        state.attackTiles.push({ x: ally.x, y: ally.y, heal: true });
      }
    }
  }
}

function selectUnit(unit) {
  state.selected = unit;
  if (unit) sound.select();
  refreshSelection();
}

async function playerStrike(attacker, defender) {
  state.busy = true;
  defender.wasFullHp = defender.hp >= defender.maxHp;
  const events = resolveStrike(state.tiles, attacker, defender, state.units,
    state.rng, attacker.movedTiles, relicBonus());
  await animateEvents(events);
  if (canCounter(state.tiles, defender, attacker)) {
    const dmg = Math.max(1, Math.round(forecastDamage(state.tiles, defender, attacker) / 2));
    attacker.hp -= dmg;
    const killed = attacker.hp <= 0;
    if (killed) { attacker.hp = 0; attacker.alive = false; }
    await animateEvents([{ type: 'hit', attacker: defender, defender: attacker, damage: dmg, crit: false, killed, label: 'counter' }]);
    if (killed) unlock(16);
  }
  attacker.acted = true;
  selectUnit(null);
  state.busy = false;
  checkBattleEnd();
}

async function clickTile(x, y) {
  if (state.screen !== 'battle' || state.busy || state.paused || state.phase !== 'player') return;
  const clicked = unitAt(x, y);
  const sel = state.selected;
  if (sel && !sel.acted) {
    // Strike / heal a framed target.
    if (clicked && clicked !== sel && state.attackTiles
      && state.attackTiles.some((t) => t.x === x && t.y === y)) {
      if (clicked.side === 'player' && sel.classId === 'cleric') {
        state.busy = true;
        await animateEvents([resolveHeal(sel, clicked, relicBonus())]);
        sel.acted = true;
        selectUnit(null);
        state.busy = false;
        return;
      }
      if (clicked.side === 'enemy') { await playerStrike(sel, clicked); return; }
    }
    // Move to a cyan tile, then re-frame targets from the new position.
    if (state.moveTiles && state.moveTiles.has(key(x, y)) && !(x === sel.x && y === sel.y)) {
      state.busy = true;
      const node = state.moveTiles.get(key(x, y));
      const path = [];
      let cur = node;
      while (cur) { path.unshift({ x: cur.x, y: cur.y }); cur = cur.prev; }
      await animateMove(sel, path);
      state.busy = false;
      refreshSelection();
      log(`${sel.name} moves. Strike a red-framed enemy, or click elsewhere to wait.`);
      return;
    }
    if (clicked === sel) { // click self again = wait
      sel.acted = true;
      log(`${sel.name} waits.`);
      selectUnit(null);
      return;
    }
  }
  if (clicked && clicked.side === 'player' && !clicked.acted) selectUnit(clicked);
  else if (clicked) { state.selected = clicked; state.moveTiles = null; state.attackTiles = null; sound.select(); }
  else selectUnit(null);
}

/** Echoes of `owner` replay their strikes, then age. Start-of-phase ritual. */
async function echoPhase(owner) {
  const mine = state.echoes.filter((e) => e.owner === owner);
  if (!mine.length) return;
  state.phase = 'echo';
  showBanner(owner === 'player' ? 'YOUR ECHOES STRIKE' : 'ENEMY ECHOES STRIKE', 1.2);
  await sleep(650);
  for (const echo of [...mine]) {
    const result = resolveEchoStrike(echo, state.units);
    const from = tileCenter(echo.x, echo.y);
    if (result.target) {
      const to = tileCenter(result.target.x, result.target.y);
      for (let i = 0; i <= 10; i++) {
        juice.burst(from.px + (to.px - from.px) * (i / 10),
          from.py + (to.py - from.py) * (i / 10) - Math.sin(i / 10 * Math.PI) * 26,
          '#9be7ff', 2, 24, 4, 0);
        await sleep(22);
      }
      sound.echoStrike();
      juice.flashUnit(result.target.id);
      juice.shake(0.3);
      juice.floatText(to.px, to.py - 38, `ECHO -${result.damage}`, '#9be7ff', true);
      log(`Echo of ${echo.name} replays ${echo.strikeName} → ${result.target.name} ${result.damage}`);
      if (owner === 'player') state.stats.damageDealt += result.damage;
      if (result.killed) handleDeath(result.target, true);
      if (echo.strikesMade >= 3) unlock(28);
    } else {
      juice.floatText(from.px, from.py - 40, 'ECHO WAITS…', '#9be7ff');
      log(`Echo of ${echo.name} finds no one in reach.`);
    }
    await sleep(420);
    if (checkBattleEnd()) return;
  }
  const { remaining, fading } = ageEchoes(state.echoes, owner);
  state.echoes = remaining;
  for (const echo of fading) {
    const { px, py } = tileCenter(echo.x, echo.y);
    juice.burst(px, py, '#9be7ff', 22, 90, 4, -80);
    juice.floatText(px, py - 36, 'PAGE CLOSED', '#a9b4d6');
    log(`Echo of ${echo.name} fades. The page closes.`);
  }
}

function phaseUpkeep(side) {
  for (const unit of alive(side)) {
    const terrain = TERRAIN[state.tiles[unit.y][unit.x]];
    if (terrain.heal && unit.hp < unit.maxHp) {
      unit.hp = Math.min(unit.maxHp, unit.hp + terrain.heal);
      const { px, py } = tileCenter(unit.x, unit.y);
      juice.floatText(px, py - 34, `FORT +${terrain.heal}`, '#5ee08a');
    }
    if (unit.faction === 'tide') {
      const nearWater = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .some(([dx, dy]) => state.tiles[unit.y + dy] && state.tiles[unit.y + dy][unit.x + dx] === 'water');
      if (nearWater && unit.hp < unit.maxHp) unit.hp = Math.min(unit.maxHp, unit.hp + 1);
    }
    if (unit.burn) {
      unit.hp -= 1;
      unit.burn = 0;
      const { px, py } = tileCenter(unit.x, unit.y);
      juice.floatText(px, py - 34, 'BURN -1', '#ffb84d');
      if (unit.hp <= 0) { unit.hp = 0; unit.alive = false; handleDeath(unit); }
    }
    unit.moveMod = 0;
    unit.movedTiles = 0;
  }
}

async function endTurn() {
  if (state.screen !== 'battle' || state.busy || state.phase !== 'player') return;
  state.busy = true;
  selectUnit(null);
  sound.turnBell();
  // Enemy phase: their echoes first, then AI in initiative order.
  await echoPhase('enemy');
  if (state.screen !== 'battle') { state.busy = false; return; }
  state.phase = 'enemy';
  showBanner('ENEMY MOVE', 1.1);
  phaseUpkeep('enemy');
  await sleep(500);
  for (const unit of enemyActivationOrder(state.units)) {
    if (!unit.alive || state.screen !== 'battle') continue;
    const plan = planEnemyTurn(state.tiles, unit, state.units, state.echoes);
    await animateMove(unit, plan.path);
    if (plan.healTarget && plan.healTarget.alive) {
      await animateEvents([resolveHeal(unit, plan.healTarget)]);
    } else if (plan.target && plan.target.alive
      && canHitFrom(state.tiles, unit, unit.x, unit.y, plan.target)) {
      plan.target.wasFullHp = plan.target.hp >= plan.target.maxHp;
      const events = resolveStrike(state.tiles, unit, plan.target, state.units,
        state.rng, unit.movedTiles);
      await animateEvents(events);
      if (canCounter(state.tiles, plan.target, unit)) {
        const dmg = Math.max(1, Math.round(forecastDamage(state.tiles, plan.target, unit) / 2));
        unit.hp -= dmg;
        const killed = unit.hp <= 0;
        if (killed) { unit.hp = 0; unit.alive = false; }
        await animateEvents([{ type: 'hit', attacker: plan.target, defender: unit, damage: dmg, crit: false, killed, label: 'counter' }]);
      }
    }
    unit.acted = true;
    if (checkBattleEnd()) { state.busy = false; return; }
    await sleep(180);
  }
  // New round: player echoes strike, upkeep, hand control back.
  state.round++;
  await echoPhase('player');
  if (state.screen !== 'battle') { state.busy = false; return; }
  state.phase = 'player';
  phaseUpkeep('player');
  for (const unit of state.units) unit.acted = false;
  showBanner(`ROUND ${state.round} — YOUR MOVE`, 1.2);
  sound.turnBell();
  log(`Round ${state.round}. Your move.`);
  state.busy = false;
  checkBattleEnd();
}

function checkBattleEnd() {
  if (state.screen !== 'battle') return false;
  const enemiesLeft = alive('enemy').length;
  const playersLeft = alive('player').length;
  if (enemiesLeft > 0 && playersLeft > 0) return false;
  const victory = enemiesLeft === 0 && playersLeft > 0;
  state.screen = victory ? 'victory' : 'defeat';
  state.busy = false;
  if (victory) {
    sound.victory();
    juice.burst(VIEW_W / 2, 300, '#ffd166', 90, 320, 5, 260);
    juice.burst(VIEW_W / 2, 300, '#9be7ff', 60, 240, 4, 200);
    if (state.mapIndex !== null && state.mapIndex !== undefined) {
      state.clearedMaps.add(state.mapIndex);
      unlock(0);
      if (state.clearedMaps.size >= 6) unlock(6);
      if (state.clearedMaps.size >= 36) unlock(7);
      if (state.mapIndex === 35) unlock(35);
    } else {
      unlock(25);
    }
    if (state.stats.lost === 0) unlock(4);
    if (playersLeft === 1) unlock(5);
    if (state.round <= 4) unlock(13);
    if (state.round >= 12) unlock(12);
    if (DIFFICULTIES[state.difficulty].id === 'brutal') unlock(10);
    if (DIFFICULTIES[state.difficulty].id === 'story') unlock(11);
    const pool = [...RELICS];
    state.relicChoices = [];
    for (let i = 0; i < 3; i++) {
      state.relicChoices.push(pool.splice(Math.floor(state.rng() * pool.length), 1)[0]);
    }
  } else {
    sound.defeat();
  }
  return true;
}

// ---- Buttons per screen -------------------------------------------------
function layoutButtons() {
  const b = [];
  const add = (id, x, y, w, h, label, opts = {}) => b.push({ id, x, y, w, h, label, ...opts });
  if (state.screen === 'title') {
    const cx = VIEW_W / 2;
    add('campaign', cx - 190, 340, 380, 58, '⚔  CAMPAIGN — 36 MAPS', { primary: true, fontSize: 20 });
    add('quick', cx - 190, 412, 184, 50, 'Quick Battle');
    add('skirmish', cx + 6, 412, 184, 50, 'Skirmish ∞');
    add('codex', cx - 190, 476, 184, 50, 'Codex');
    add('help', cx + 6, 476, 184, 50, 'How to Play');
    add('difficulty', cx - 190, 540, 380, 46, `Difficulty: ${DIFFICULTIES[state.difficulty].name}  (click to change)`);
    add('mute', cx - 190, 600, 380, 40, sound.muted ? '🔇 Sound: OFF (M)' : '🔊 Sound: ON (M)');
  } else if (state.screen === 'campaign') {
    CAMPAIGN_MAPS.forEach((map, i) => {
      const col = i % 6, row = Math.floor(i / 6);
      const cleared = state.clearedMaps.has(i);
      add(`map-${i}`, 48 + col * 200, 140 + row * 78, 188, 66,
        `${cleared ? '✓ ' : ''}${i + 1}. ${map.biomeName}`, { fontSize: 15 });
    });
    add('back', 48, 622, 180, 48, '← Back');
  } else if (state.screen === 'battle' || state.screen === 'victory' || state.screen === 'defeat') {
    add('codex', 856, 12, 92, 40, 'Codex', { fontSize: 15 });
    add('help', 956, 12, 92, 40, 'Help', { fontSize: 15 });
    add('mute', 1056, 12, 92, 40, sound.muted ? '🔇 Mute' : '🔊 Sound', { fontSize: 15 });
    add('menu', 1156, 12, 100, 40, 'Menu', { fontSize: 15 });
    if (state.screen === 'battle') {
      add('endturn', PANEL_X + 18, 648, 330, 52, 'END TURN  ⏎', {
        primary: true, fontSize: 20, disabled: state.phase !== 'player' || state.busy,
      });
      add('pause', PANEL_X + 362, 648, 170, 52, state.paused ? '▶ Resume' : '⏸ Pause', { fontSize: 17 });
      if (state.selected && state.selected.side === 'player' && !state.selected.acted && !state.busy) {
        add('wait', PANEL_X + 18, 592, 200, 42, 'Wait (end unit)', { fontSize: 15 });
      }
    }
    if (state.screen === 'victory' && state.relicChoices) {
      state.relicChoices.forEach((relic, i) => {
        add(`relic-${i}`, 240 + i * 280, 352, 260, 118, '', {});
      });
      add('nextmap', VIEW_W / 2 - 330, 512, 320, 56, 'Next Map →', { primary: true, fontSize: 19 });
      add('menu2', VIEW_W / 2 + 10, 512, 320, 56, 'Campaign Map', { fontSize: 19 });
    }
    if (state.screen === 'defeat') {
      add('retry', VIEW_W / 2 - 330, 420, 320, 56, 'Retry Battle', { primary: true, fontSize: 19 });
      add('menu2', VIEW_W / 2 + 10, 420, 320, 56, 'Campaign Map', { fontSize: 19 });
    }
  } else if (state.screen === 'codex' || state.screen === 'help') {
    add('back', 48, 640, 200, 52, '← Back (Esc)', { primary: true });
  }
  state.buttons = b;
  return b;
}

async function pressButton(id) {
  sound.ensure();
  sound.uiClick();
  if (id === 'campaign') state.screen = 'campaign';
  else if (id === 'quick') startBattle({ mapIndex: 0 });
  else if (id === 'skirmish') {
    state.stats.skirmishes++;
    if (state.stats.skirmishes >= 5) unlock(26);
    startBattle({ seed: Math.floor(Math.random() * 900000) + 1000 });
  } else if (id === 'codex') { state.returnScreen = state.screen; state.screen = 'codex'; }
  else if (id === 'help') { state.returnScreen = state.screen; state.screen = 'help'; }
  else if (id === 'difficulty') state.difficulty = (state.difficulty + 1) % DIFFICULTIES.length;
  else if (id === 'mute') sound.toggleMute();
  else if (id === 'back') state.screen = state.returnScreen === 'battle' ? 'battle' : 'title';
  else if (id === 'menu') state.screen = 'title';
  else if (id === 'menu2') state.screen = 'campaign';
  else if (id === 'endturn') await endTurn();
  else if (id === 'pause') state.paused = !state.paused;
  else if (id === 'wait' && state.selected) {
    state.selected.acted = true;
    log(`${state.selected.name} waits.`);
    selectUnit(null);
  } else if (id.startsWith('map-')) startBattle({ mapIndex: Number(id.slice(4)) });
  else if (id.startsWith('relic-')) {
    const relic = state.relicChoices[Number(id.slice(6))];
    if (relic && !state.relics.includes(relic)) {
      state.relics.push(relic);
      log(`Relic drafted: ${relic.name} — ${relic.text}`);
      if (state.relics.length >= 5) unlock(8);
      if (state.relics.length >= 10) unlock(9);
      state.relicChoices = null;
    }
  } else if (id === 'nextmap') {
    const next = state.mapIndex !== null && state.mapIndex !== undefined
      ? Math.min(35, state.mapIndex + 1) : 0;
    startBattle({ mapIndex: next });
  } else if (id === 'retry') {
    if (state.skirmishSeed !== null && state.skirmishSeed !== undefined) startBattle({ seed: state.skirmishSeed });
    else startBattle({ mapIndex: state.mapIndex || 0 });
  }
}

// ---- Input ---------------------------------------------------------------
function toViewCoords(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * VIEW_W,
    y: (event.clientY - rect.top) / rect.height * VIEW_H,
  };
}

canvas.addEventListener('pointermove', (event) => {
  const p = toViewCoords(event);
  state.mouse = p;
  const tile = pixelToTile(p.x, p.y);
  state.hoverTile = tile.x >= 0 && tile.y >= 0 && tile.x < 10 && tile.y < 8 ? tile : null;
  state.hoverUnit = state.hoverTile ? unitAt(tile.x, tile.y) : null;
  // Damage forecast + path preview for the selected unit.
  state.forecast = null;
  state.pathPreview = null;
  const sel = state.selected;
  if (sel && state.screen === 'battle' && state.hoverTile) {
    if (state.moveTiles && state.moveTiles.has(key(tile.x, tile.y))) {
      const path = [];
      let cur = state.moveTiles.get(key(tile.x, tile.y));
      while (cur) { path.unshift({ x: cur.x, y: cur.y }); cur = cur.prev; }
      state.pathPreview = path;
    }
    const target = state.hoverUnit;
    if (target && target.side === 'enemy' && canHitFrom(state.tiles, sel, sel.x, sel.y, target)) {
      const dmg = forecastDamage(state.tiles, sel, target, sel.movedTiles);
      state.forecast = { heal: false, text: `${sel.strike} → ${target.name}: DMG ${dmg}${dmg >= target.hp ? '  ☠ LETHAL' : ''}` };
    } else if (target && target.side === 'player' && sel.classId === 'cleric' && target.hp < target.maxHp) {
      state.forecast = { heal: true, text: `Mend → ${target.name}: +${Math.min(target.maxHp - target.hp, 10)} HP` };
    }
  }
});

canvas.addEventListener('pointerdown', async (event) => {
  sound.ensure();
  const p = toViewCoords(event);
  const buttons = layoutButtons();
  const hit = [...buttons].reverse().find((btn) =>
    p.x >= btn.x && p.x <= btn.x + btn.w && p.y >= btn.y && p.y <= btn.y + btn.h);
  if (hit && !hit.disabled) { await pressButton(hit.id); return; }
  if (state.screen === 'battle') {
    const tile = pixelToTile(p.x, p.y);
    if (tile.x >= 0 && tile.y >= 0 && tile.x < 10 && tile.y < 8) await clickTile(tile.x, tile.y);
  }
});

window.addEventListener('keydown', async (event) => {
  const k = event.key.toLowerCase();
  if (k === 'm') sound.toggleMute();
  else if (k === 'e' && state.screen === 'battle') await endTurn();
  else if (k === 'c') { state.returnScreen = state.screen; state.screen = 'codex'; }
  else if (k === 'h') { state.returnScreen = state.screen; state.screen = 'help'; }
  else if (k === 'p' && state.screen === 'battle') state.paused = !state.paused;
  else if (k === 'escape') {
    if (state.screen === 'codex' || state.screen === 'help') {
      state.screen = state.returnScreen === 'battle' ? 'battle' : 'title';
    } else if (state.screen === 'battle') selectUnit(null);
    else state.screen = 'title';
  }
});

// ---- Render loop: fixed-timestep updates, DPR capped at 2 ----------------
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

function update(dt) {
  state.time += dt;
  juice.update(dt);
  for (const unit of state.units) {
    if (unit.ghostHp > unit.hp) unit.ghostHp = Math.max(unit.hp, unit.ghostHp - dt * 14);
    else unit.ghostHp = unit.hp;
    state.animOffsets.set(unit.id, {
      x: (unit.renderX - unit.x) * TILE,
      y: (unit.renderY - unit.y) * TILE,
    });
  }
}

function render() {
  const scale = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
  const ox = (canvas.width - VIEW_W * scale) / 2;
  const oy = (canvas.height - VIEW_H * scale) / 2;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b0e1a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const shake = juice.cameraOffset();
  ctx.setTransform(scale, 0, 0, scale, ox + shake.x * scale, oy + shake.y * scale);
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.rotate(shake.rot);
  ctx.translate(-VIEW_W / 2, -VIEW_H / 2);

  if (state.screen === 'title') drawTitleScreen(ctx, state, state.time);
  else if (state.screen === 'codex') drawCodexScreen(ctx, state);
  else if (state.screen === 'help') drawHelpScreen(ctx);
  else if (state.screen === 'campaign') {
    drawCampaignScreen(ctx, state);
    // Map sub-labels under each button are drawn after buttons below.
  } else {
    drawTopBar(ctx, state);
    drawBoard(ctx, state, state.time);
    drawSidePanel(ctx, state);
    drawInitiativeBar(ctx, state);
    if (state.screen === 'victory') drawEndScreen(ctx, state, true);
    if (state.screen === 'defeat') drawEndScreen(ctx, state, false);
    if (state.banner && state.time < state.bannerUntil && state.screen === 'battle') {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '900 34px system-ui, sans-serif';
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(5,8,18,0.92)';
      const text = state.banner;
      ctx.strokeText(text, BOARD_X + 320, BOARD_Y + 44);
      ctx.fillStyle = '#ffd166';
      ctx.fillText(text, BOARD_X + 320, BOARD_Y + 44);
      ctx.restore();
    }
    if (state.paused && state.screen === 'battle') {
      ctx.fillStyle = 'rgba(6,9,20,0.7)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = '#eef2ff';
      ctx.font = '900 54px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⏸ PAUSED', VIEW_W / 2, VIEW_H / 2);
    }
  }

  const buttons = layoutButtons();
  for (const btn of buttons) {
    const hover = state.mouse.x >= btn.x && state.mouse.x <= btn.x + btn.w
      && state.mouse.y >= btn.y && state.mouse.y <= btn.y + btn.h;
    if (btn.id.startsWith('relic-') && state.relicChoices) {
      const relic = state.relicChoices[Number(btn.id.slice(6))];
      ctx.save();
      roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 12);
      ctx.fillStyle = hover ? '#2c3a63' : '#1d2747';
      ctx.fill();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.font = '800 17px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(relic.name, btn.x + btn.w / 2, btn.y + 34);
      ctx.fillStyle = '#eef2ff';
      ctx.font = '600 15px system-ui, sans-serif';
      ctx.fillText(relic.text, btn.x + btn.w / 2, btn.y + 64);
      ctx.fillStyle = '#a9b4d6';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.fillText(`tier ${relic.tier} relic`, btn.x + btn.w / 2, btn.y + 90);
      ctx.restore();
    } else {
      drawButton(ctx, btn, hover);
    }
  }
  if (state.screen === 'campaign') {
    ctx.save();
    ctx.fillStyle = '#a9b4d6';
    ctx.font = '600 12.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    CAMPAIGN_MAPS.forEach((map, i) => {
      const col = i % 6, row = Math.floor(i / 6);
      ctx.fillText(`ch.${map.chapter} · ${map.enemyCount} foes`,
        48 + col * 200 + 94, 140 + row * 78 + 54);
    });
    ctx.restore();
  }
  juice.draw(ctx);
}

let lastFrame = performance.now();
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let elapsed = (now - lastFrame) / 1000;
  lastFrame = now;
  elapsed = Math.min(elapsed, 0.25);
  if (juice.hitStop > 0) {
    juice.hitStop -= elapsed;
    render();
    return;
  }
  accumulator += elapsed;
  const step = 1 / 60;
  while (accumulator >= step) {
    if (!state.paused) update(step);
    accumulator -= step;
  }
  render();
}
requestAnimationFrame(frame);

// ---- Screenshot staging (?shot=cover|battle|codex|victory) ---------------
// Stages real battle state through the same functions gameplay uses, so the
// screenshots are honest renders of the game mid-play.
function stageShot(kind) {
  if (kind === 'codex') { state.screen = 'codex'; return; }
  startBattle({ mapIndex: kind === 'cover' ? 21 : 4 });
  const players = alive('player');
  const enemies = alive('enemy');
  const put = (unit, x, y) => { unit.x = x; unit.y = y; unit.renderX = x; unit.renderY = y; };
  if (kind === 'cover') {
    state.round = 3;
    put(players[0], 4, 3); put(players[1], 3, 5); put(players[2], 2, 2);
    put(players[3], 1, 6); put(players[4], 5, 6);
    put(enemies[0], 6, 3); put(enemies[1], 7, 5); put(enemies[2], 8, 2);
    if (enemies[3]) put(enemies[3], 8, 6);
    if (enemies[4]) put(enemies[4], 9, 4);
    players[0].hp = 19; players[1].hp = 14; enemies[0].hp = 9; enemies[1].hp = 21;
    players[0].lastStrike = { name: players[0].strike, damage: 13 };
    // A fallen mage and a fallen enemy haunt the mid-board: the twist, visible.
    const fallenMage = players[2];
    put(fallenMage, 5, 2);
    fallenMage.hp = 0; fallenMage.alive = false;
    fallenMage.lastStrike = { name: 'Starfall', damage: 15 };
    handleDeath(fallenMage);
    const fallenEnemy = enemies[enemies.length - 1];
    put(fallenEnemy, 6, 5);
    fallenEnemy.hp = 0; fallenEnemy.alive = false;
    fallenEnemy.lastStrike = { name: fallenEnemy.strike, damage: 11 };
    handleDeath(fallenEnemy);
    state.log = [
      'Ember Knight Oathblade → Tide Golem 9',
      'Void Mage falls — its ECHO haunts the tile for 4 rounds.',
      'Echo of Void Mage replays Starfall → Ember Archer 13',
      'Round 3. Your move. Die in the right place.',
    ];
    selectUnit(players[0]);
    juice.floaters = [];
    showBanner('THE DEAD KEEP FIGHTING', 9999);
    const c = tileCenter(6, 3);
    juice.floatText(c.px, c.py - 40, '-9', '#ffffff', true);
    const e = tileCenter(5, 2);
    juice.floatText(e.px, e.py - 52, 'ECHO -13', '#9be7ff', true);
  } else if (kind === 'battle') {
    state.round = 2;
    put(players[0], 3, 3); put(players[1], 3, 5); put(players[2], 2, 1);
    put(players[3], 1, 4); put(players[4], 4, 6);
    put(enemies[0], 6, 5); put(enemies[1], 7, 3); put(enemies[2], 8, 6);
    if (enemies[3]) put(enemies[3], 8, 1);
    if (enemies[4]) put(enemies[4], 9, 4);
    players[1].hp = 16; enemies[0].hp = 12;
    selectUnit(players[1]); // archer: move tiles + red strike frame on enemy
    state.forecast = { heal: false, text: `Longshot → ${enemies[0].name}: DMG 8` };
    showBanner('ROUND 2 — YOUR MOVE', 9999);
  } else if (kind === 'victory') {
    state.round = 5;
    for (const enemy of enemies) { enemy.hp = 0; enemy.alive = false; }
    const fallen = players[4];
    put(fallen, 5, 4);
    fallen.hp = 0; fallen.alive = false;
    fallen.lastStrike = { name: fallen.strike, damage: 12 };
    handleDeath(fallen);
    juice.floaters = [];
    checkBattleEnd();
    state.stats = { kills: 6, echoKills: 2, lost: 1, damageDealt: 148, healed: 20, skirmishes: 0 };
  }
}

const params = new URLSearchParams(location.search);
if (params.get('shot')) stageShot(params.get('shot'));

// Test hooks: the same handlers the mouse uses, exposed for headless play-tests.
window.__echo = {
  state, countContent, startBattle, clickTile, endTurn, selectUnit, pressButton,
  aliveCount: (side) => alive(side).length,
  echoCount: () => state.echoes.length,
};
