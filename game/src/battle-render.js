// ECHOLEDGER rendering: board, terrain, unit tokens, ghost echoes with their
// ECHO banner and round pips, initiative bar, side panel, and every screen
// (title, codex, help, campaign, victory, defeat). Colour is always paired
// with a glyph, shape or label so nothing reads by colour alone.

import { GRID_W, GRID_H, TERRAIN } from './campaign-maps-generated.js';
import { codexRows, countContent } from './codex-counts.js';
import { UNIT_VARIANTS, RELICS, ACHIEVEMENTS } from './unit-roster-generated.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const TILE = 64;
export const BOARD_X = 24;
export const BOARD_Y = 112;
export const PANEL_X = 688;

export const tileCenter = (x, y) => ({
  px: BOARD_X + x * TILE + TILE / 2,
  py: BOARD_Y + y * TILE + TILE / 2,
});
export const pixelToTile = (px, py) => ({
  x: Math.floor((px - BOARD_X) / TILE),
  y: Math.floor((py - BOARD_Y) / TILE),
});

const INK = '#eef2ff';
const MUTED = '#a9b4d6';
const GOLD = '#ffd166';
const GHOST = '#9be7ff';

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawButton(ctx, btn, hover) {
  const { x, y, w, h, label, primary, disabled } = btn;
  ctx.save();
  ctx.globalAlpha = disabled ? 0.45 : 1;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = primary ? (hover ? '#ffb84d' : GOLD) : (hover ? '#2c3a63' : '#1d2747');
  ctx.fill();
  ctx.strokeStyle = primary ? '#8a5a12' : '#46588f';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = primary ? '#2a1c05' : INK;
  ctx.font = `700 ${btn.fontSize || 17}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.restore();
}

function drawTerrainTile(ctx, terrainId, x, y, time) {
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  const t = TERRAIN[terrainId];
  ctx.fillStyle = (x + y) % 2 === 0 ? t.color : t.alt;
  ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = 'rgba(8,12,26,0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  ctx.save();
  if (terrainId === 'forest') {
    ctx.fillStyle = 'rgba(16,60,34,0.9)';
    for (const [ox, oy, s] of [[18, 40, 15], [38, 30, 18], [28, 48, 13]]) {
      ctx.beginPath();
      ctx.moveTo(px + ox, py + oy - s);
      ctx.lineTo(px + ox - s * 0.62, py + oy);
      ctx.lineTo(px + ox + s * 0.62, py + oy);
      ctx.closePath(); ctx.fill();
    }
  } else if (terrainId === 'hill') {
    ctx.fillStyle = 'rgba(70,54,30,0.95)';
    ctx.beginPath();
    ctx.moveTo(px + 10, py + 50); ctx.lineTo(px + 32, py + 16); ctx.lineTo(px + 54, py + 50);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath();
    ctx.moveTo(px + 26, py + 26); ctx.lineTo(px + 32, py + 16); ctx.lineTo(px + 38, py + 26);
    ctx.closePath(); ctx.fill();
  } else if (terrainId === 'water') {
    ctx.strokeStyle = 'rgba(140,210,255,0.75)';
    ctx.lineWidth = 2.5;
    for (let row = 0; row < 3; row++) {
      const wy = py + 16 + row * 16 + Math.sin(time * 2 + x + row) * 1.6;
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const wx = px + 8 + i * 12;
        const yy = wy + Math.sin(time * 3 + i * 1.4 + x) * 2.4;
        if (i === 0) ctx.moveTo(wx, yy); else ctx.lineTo(wx, yy);
      }
      ctx.stroke();
    }
  } else if (terrainId === 'fort') {
    ctx.fillStyle = 'rgba(40,28,60,0.95)';
    ctx.fillRect(px + 12, py + 24, 40, 28);
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 12 + i * 11, py + 15, 7, 10);
    ctx.fillStyle = GOLD;
    ctx.fillRect(px + 29, py + 36, 7, 16);
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('+', px + 32, py + 13);
  }
  ctx.restore();
}

/** The ghost echo: translucent wavy-bottom spirit, ECHO banner, round pips. */
export function drawEcho(ctx, echo, time) {
  const { px, py } = tileCenter(echo.x, echo.y);
  const bob = Math.sin(time * 2.6 + echo.x * 1.7 + echo.y) * 3;
  ctx.save();
  // Haunted tile tint + pulsing ring so the twist reads at thumbnail size.
  ctx.fillStyle = 'rgba(120,220,255,0.16)';
  ctx.fillRect(BOARD_X + echo.x * TILE + 2, BOARD_Y + echo.y * TILE + 2, TILE - 4, TILE - 4);
  ctx.strokeStyle = `rgba(155,231,255,${0.55 + Math.sin(time * 4) * 0.3})`;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 5]);
  ctx.strokeRect(BOARD_X + echo.x * TILE + 3, BOARD_Y + echo.y * TILE + 3, TILE - 6, TILE - 6);
  ctx.setLineDash([]);
  // Ghost body.
  ctx.globalAlpha = 0.88;
  const gx = px, gy = py + bob;
  const grad = ctx.createLinearGradient(gx, gy - 24, gx, gy + 24);
  grad.addColorStop(0, 'rgba(220,248,255,0.95)');
  grad.addColorStop(1, 'rgba(110,200,255,0.35)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(gx, gy - 6, 19, Math.PI, 0);
  ctx.lineTo(gx + 19, gy + 20);
  for (let i = 0; i < 4; i++) {
    const wx = gx + 19 - (i + 0.5) * 9.5;
    ctx.quadraticCurveTo(wx, gy + 13, gx + 19 - (i + 1) * 9.5, gy + 20);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = echo.owner === 'player' ? '#57c8ff' : '#ff7d9c';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Eyes + class glyph.
  ctx.fillStyle = '#0b2440';
  ctx.beginPath(); ctx.arc(gx - 6, gy - 9, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(gx + 6, gy - 9, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(echo.glyph, gx, gy + 8);
  // Banner ribbon: ECHO + damage.
  ctx.globalAlpha = 1;
  const label = `ECHO ${echo.damage}`;
  ctx.font = '800 11px system-ui, sans-serif';
  const w = ctx.measureText(label).width + 12;
  roundRect(ctx, gx - w / 2, gy - 40, w, 16, 5);
  ctx.fillStyle = echo.owner === 'player' ? '#0e4d73' : '#73203a';
  ctx.fill();
  ctx.strokeStyle = GHOST; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#eaf9ff';
  ctx.fillText(label, gx, gy - 28);
  // Round pips: filled = rounds remaining.
  for (let i = 0; i < echo.roundsTotal; i++) {
    ctx.beginPath();
    ctx.arc(gx - (echo.roundsTotal - 1) * 6 + i * 12, gy + 27, 4, 0, Math.PI * 2);
    ctx.fillStyle = i < echo.roundsLeft ? GHOST : 'rgba(120,150,190,0.35)';
    ctx.fill();
    ctx.strokeStyle = '#0b2440'; ctx.lineWidth = 1; ctx.stroke();
  }
  ctx.restore();
}

export function drawUnitToken(ctx, unit, time, opts = {}) {
  const { px, py } = tileCenter(unit.x, unit.y);
  const drawX = px + (opts.offsetX || 0);
  const drawY = py + (opts.offsetY || 0) + Math.sin(time * 2.2 + unit.id.length + unit.x) * 1.2;
  ctx.save();
  if (unit.acted && unit.side === 'player' && !opts.forceBright) ctx.globalAlpha = 0.55;
  // Shadow + body disc in faction colour, ring colour = side.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(drawX, drawY + 20, 18, 6, 0, 0, Math.PI * 2); ctx.fill();
  const body = ctx.createRadialGradient(drawX - 7, drawY - 10, 4, drawX, drawY, 24);
  body.addColorStop(0, opts.flash ? '#ffffff' : unit.color);
  body.addColorStop(1, opts.flash ? '#dfe9ff' : unit.dark);
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(drawX, drawY, 21, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = unit.side === 'player' ? '#57c8ff' : '#ff5c7a';
  ctx.stroke();
  if (opts.selected) {
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.beginPath(); ctx.arc(drawX, drawY, 27 + Math.sin(time * 5) * 2, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  // Class glyph + side chevron (shape, not colour alone).
  ctx.fillStyle = '#10182e';
  ctx.font = '900 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(unit.glyph, drawX, drawY + 7);
  ctx.fillStyle = unit.side === 'player' ? '#57c8ff' : '#ff5c7a';
  ctx.beginPath();
  if (unit.side === 'player') {
    ctx.moveTo(drawX - 6, drawY - 24); ctx.lineTo(drawX + 6, drawY - 24); ctx.lineTo(drawX, drawY - 32);
  } else {
    ctx.moveTo(drawX - 6, drawY - 32); ctx.lineTo(drawX + 6, drawY - 32); ctx.lineTo(drawX, drawY - 24);
  }
  ctx.closePath(); ctx.fill();
  // HP bar with ghost drain.
  const barW = 46, barX = drawX - barW / 2, barY = drawY + 24;
  ctx.fillStyle = 'rgba(5,8,18,0.85)';
  ctx.fillRect(barX - 1, barY - 1, barW + 2, 8);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  const ghostFrac = Math.max(frac, (unit.ghostHp ?? unit.hp) / unit.maxHp);
  ctx.fillStyle = '#ffdf8a';
  ctx.fillRect(barX, barY, barW * ghostFrac, 6);
  ctx.fillStyle = frac > 0.5 ? '#5ee08a' : frac > 0.25 ? '#ffd166' : '#ff5c5c';
  ctx.fillRect(barX, barY, barW * frac, 6);
  ctx.fillStyle = INK;
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.fillText(`${unit.hp}`, drawX, barY + 17);
  if (unit.acted && unit.side === 'player') {
    ctx.fillStyle = '#5ee08a';
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.fillText('✓', drawX + 18, drawY - 14);
  }
  if (unit.burn) {
    ctx.fillStyle = '#ffb84d';
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.fillText('♨', drawX - 18, drawY - 14);
  }
  ctx.restore();
}

export function drawBoard(ctx, state, time) {
  const { tiles, units, echoes, selected, moveTiles, attackTiles, hoverTile, pathPreview } = state;
  ctx.save();
  roundRect(ctx, BOARD_X - 6, BOARD_Y - 6, GRID_W * TILE + 12, GRID_H * TILE + 12, 14);
  ctx.fillStyle = '#131c36';
  ctx.fill();
  ctx.strokeStyle = '#3d4f85';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) drawTerrainTile(ctx, tiles[y][x], x, y, time);
  }
  // Move highlight: cyan wash + centre dot.
  if (moveTiles) {
    for (const node of moveTiles.values()) {
      if (node.cost === 0) continue;
      const px = BOARD_X + node.x * TILE, py = BOARD_Y + node.y * TILE;
      ctx.fillStyle = 'rgba(87,200,255,0.30)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = 'rgba(200,240,255,0.95)';
      ctx.beginPath();
      ctx.arc(px + TILE / 2, py + TILE / 2, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Attack highlight: red frame; heal targets get a green cross frame.
  if (attackTiles) {
    for (const t of attackTiles) {
      const px = BOARD_X + t.x * TILE, py = BOARD_Y + t.y * TILE;
      ctx.strokeStyle = t.heal ? '#5ee08a' : '#ff5c5c';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
      ctx.fillStyle = t.heal ? '#5ee08a' : '#ff5c5c';
      ctx.font = '900 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t.heal ? '+' : '✕', px + TILE - 11, py + 17);
    }
  }
  if (pathPreview && pathPreview.length > 1) {
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 4;
    ctx.setLineDash([2, 9]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    pathPreview.forEach((p, i) => {
      const { px, py } = tileCenter(p.x, p.y);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (hoverTile) {
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    ctx.strokeRect(BOARD_X + hoverTile.x * TILE + 1, BOARD_Y + hoverTile.y * TILE + 1, TILE - 2, TILE - 2);
  }
  for (const echo of echoes) drawEcho(ctx, echo, time);
  const sorted = [...units.filter((u) => u.alive)].sort((a, b) => a.y - b.y);
  for (const unit of sorted) {
    const anim = state.animOffsets && state.animOffsets.get(unit.id);
    drawUnitToken(ctx, unit, time, {
      selected: selected === unit,
      flash: state.juice.flash.has(unit.id),
      offsetX: anim ? anim.x : 0,
      offsetY: anim ? anim.y : 0,
    });
  }
}

/** Initiative bar: every living unit in speed order, side chevron + glyph. */
export function drawInitiativeBar(ctx, state) {
  const y = 648;
  ctx.save();
  roundRect(ctx, BOARD_X - 6, y, GRID_W * TILE + 12, 52, 12);
  ctx.fillStyle = '#131c36'; ctx.fill();
  ctx.strokeStyle = '#3d4f85'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = MUTED;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('INITIATIVE', BOARD_X + 6, y + 20);
  ctx.fillText('fastest acts first', BOARD_X + 6, y + 38);
  const order = [...state.units.filter((u) => u.alive)]
    .sort((a, b) => b.spd - a.spd || a.id.localeCompare(b.id));
  order.forEach((unit, i) => {
    const cx = BOARD_X + 118 + i * 42;
    const cy = y + 26;
    ctx.fillStyle = unit.color;
    ctx.beginPath(); ctx.arc(cx, cy, 16, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = unit.side === 'player' ? '#57c8ff' : '#ff5c7a';
    ctx.stroke();
    ctx.fillStyle = '#10182e';
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(unit.glyph, cx, cy + 5);
    ctx.fillStyle = MUTED;
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.fillText(String(unit.spd), cx, cy + 27);
  });
  ctx.restore();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = word; yy += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy + lineHeight;
}

export function drawSidePanel(ctx, state) {
  const x = PANEL_X, w = VIEW_W - PANEL_X - 24;
  ctx.save();
  roundRect(ctx, x, BOARD_Y - 6, w, GRID_H * TILE + 12, 14);
  ctx.fillStyle = '#131c36'; ctx.fill();
  ctx.strokeStyle = '#3d4f85'; ctx.lineWidth = 2; ctx.stroke();
  const unit = state.selected || state.hoverUnit;
  let y = BOARD_Y + 22;
  ctx.textAlign = 'left';
  if (unit) {
    ctx.fillStyle = unit.color;
    ctx.beginPath(); ctx.arc(x + 34, y + 8, 20, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = unit.side === 'player' ? '#57c8ff' : '#ff5c7a';
    ctx.stroke();
    ctx.fillStyle = '#10182e';
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(unit.glyph, x + 34, y + 15);
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = '800 21px system-ui, sans-serif';
    ctx.fillText(unit.name, x + 66, y + 4);
    ctx.fillStyle = GOLD;
    ctx.font = 'italic 600 14px system-ui, sans-serif';
    ctx.fillText(unit.epithet, x + 66, y + 24);
    y += 46;
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillStyle = INK;
    const stats = [
      ['HP', `${unit.hp}/${unit.maxHp}`], ['ATK', unit.atk], ['DEF', unit.def],
      ['MOVE', unit.move + (unit.moveMod || 0)], ['RANGE', `${unit.minR}-${unit.maxR}`], ['SPD', unit.spd],
    ];
    stats.forEach(([label, value], i) => {
      const sx = x + 18 + (i % 3) * 178;
      const sy = y + Math.floor(i / 3) * 30;
      ctx.fillStyle = MUTED;
      ctx.fillText(label, sx, sy);
      ctx.fillStyle = INK;
      ctx.fillText(String(value), sx + 62, sy);
    });
    y += 66;
    ctx.fillStyle = GHOST;
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillText(`⚔ ${unit.strike} · ${unit.passive}`, x + 18, y);
    y += 22;
    ctx.fillStyle = MUTED;
    ctx.font = '600 14.5px system-ui, sans-serif';
    y = wrapText(ctx, `${unit.desc} ${unit.trait}.`, x + 18, y, w - 36, 19);
    if (state.forecast) {
      y += 4;
      roundRect(ctx, x + 14, y - 18, w - 28, 34, 8);
      ctx.fillStyle = state.forecast.heal ? 'rgba(46,120,70,0.55)' : 'rgba(140,40,50,0.55)';
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.fillText(state.forecast.text, x + 26, y + 4);
      y += 26;
    }
  } else {
    ctx.fillStyle = INK;
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText('The ledger is open.', x + 18, y + 6);
    y += 30;
    ctx.fillStyle = MUTED;
    ctx.font = '600 15px system-ui, sans-serif';
    y = wrapText(ctx,
      'Click a blue-ringed unit, click a cyan tile to move, click a red-framed enemy to strike. '
      + 'When a unit falls, its ECHO haunts the death tile and replays its last strike for 3 rounds. '
      + 'Die in the right place.', x + 18, y, w - 36, 20);
  }
  // Battle log.
  const logY = BOARD_Y + 300;
  ctx.fillStyle = MUTED;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('BATTLE LEDGER', x + 18, logY);
  ctx.font = '600 14px system-ui, sans-serif';
  state.log.slice(-7).forEach((line, i) => {
    ctx.fillStyle = i === Math.min(6, state.log.length - 1) ? INK : MUTED;
    ctx.fillText(line.slice(0, 62), x + 18, logY + 22 + i * 20);
  });
  ctx.restore();
}

export function drawTopBar(ctx, state) {
  ctx.save();
  ctx.fillStyle = '#0e1530';
  ctx.fillRect(0, 0, VIEW_W, 64);
  ctx.fillStyle = GOLD;
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ECHOLEDGER', 24, 42);
  ctx.fillStyle = MUTED;
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText((state.mapName || '').slice(0, 36), 252, 42);
  const phaseText = state.phase === 'player' ? 'YOUR MOVE' : state.phase === 'enemy' ? 'ENEMY MOVE' : 'ECHOES STRIKE';
  const phaseColor = state.phase === 'player' ? '#57c8ff' : state.phase === 'enemy' ? '#ff5c7a' : GHOST;
  ctx.fillStyle = phaseColor;
  ctx.font = '900 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`ROUND ${state.round} · ${phaseText}`, 712, 42);
  ctx.restore();
}

export function drawTitleScreen(ctx, state, time) {
  const c = countContent();
  ctx.save();
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#101a3d');
  grad.addColorStop(1, '#0b0e1a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Ambient drifting ghosts behind the title.
  for (let i = 0; i < 9; i++) {
    const gx = 90 + i * 140 + Math.sin(time * 0.7 + i * 2.1) * 26;
    const gy = 150 + (i % 3) * 190 + Math.cos(time * 0.9 + i) * 18;
    ctx.globalAlpha = 0.16;
    drawEcho(ctx, {
      x: (gx - BOARD_X) / TILE - 0.5, y: (gy - BOARD_Y) / TILE - 0.5,
      glyph: '✦', damage: 9, owner: i % 2 ? 'enemy' : 'player',
      roundsLeft: 3, roundsTotal: 3,
    }, time + i);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = '900 92px system-ui, sans-serif';
  ctx.fillText('ECHOLEDGER', VIEW_W / 2, 168);
  ctx.fillStyle = GHOST;
  ctx.font = '800 27px system-ui, sans-serif';
  ctx.fillText('Every fallen unit haunts its death tile, replaying its last strike for 3 rounds.', VIEW_W / 2, 216);
  ctx.fillStyle = INK;
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillText('Death is a weapon. Where you fall is a decision.', VIEW_W / 2, 250);
  ctx.fillStyle = MUTED;
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(`${c.unitVariants} unit variants · ${c.campaignMaps} campaign maps · ${c.abilityCombos} ability combos · ${c.relics} relics · ${c.achievements} achievements`,
    VIEW_W / 2, 292);
  ctx.restore();
}

export function drawCodexScreen(ctx, state) {
  ctx.save();
  ctx.fillStyle = '#0d1430';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText('CODEX OF THE LEDGER', 48, 70);
  ctx.fillStyle = MUTED;
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText('Every count below is generated by code and shown by countContent() — nothing hand-typed.', 48, 100);
  let y = 150;
  for (const [label, count, note] of codexRows()) {
    const isTotal = label.startsWith('TOTAL');
    roundRect(ctx, 48, y - 30, 700, 44, 10);
    ctx.fillStyle = isTotal ? 'rgba(255,209,102,0.16)' : 'rgba(40,56,102,0.55)';
    ctx.fill();
    ctx.fillStyle = isTotal ? GOLD : INK;
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText(label, 68, y);
    ctx.textAlign = 'right';
    ctx.fillText(String(count), 420, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = MUTED;
    ctx.font = '600 14.5px system-ui, sans-serif';
    ctx.fillText(note, 445, y);
    y += 54;
  }
  // Roster strip: all 48 variant glyphs in faction colours.
  ctx.fillStyle = INK;
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.fillText('THE 48 VARIANTS', 800, 140);
  UNIT_VARIANTS.forEach((v, i) => {
    const cx = 824 + (i % 8) * 52;
    const cy = 176 + Math.floor(i / 8) * 52;
    ctx.fillStyle = v.color;
    ctx.beginPath(); ctx.arc(cx, cy, 19, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#10182e';
    ctx.font = '900 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(v.glyph, cx, cy + 6);
  });
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.fillText(`RELICS (${RELICS.length}) · ACHIEVEMENTS (${ACHIEVEMENTS.length})`, 800, 520);
  ctx.fillStyle = MUTED;
  ctx.font = '600 14.5px system-ui, sans-serif';
  ctx.fillText(`Unlocked: ${state.unlocked.size} / ${ACHIEVEMENTS.length} achievements`, 800, 548);
  ctx.fillText(`Relics held: ${state.relics.length}`, 800, 574);
  ctx.fillText(`Maps cleared: ${state.clearedMaps.size} / 36`, 800, 600);
  ctx.restore();
}

export function drawHelpScreen(ctx) {
  ctx.save();
  ctx.fillStyle = '#0d1430';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText('HOW THE LEDGER WORKS', 48, 70);
  const lines = [
    ['THE TWIST', 'When a unit falls, an ECHO haunts its death tile for 3 rounds (4 for Void). At the start of its owner\'s phase it replays the unit\'s last strike at the nearest enemy in range. Position your deaths like artillery.'],
    ['YOUR TURN', 'Click a blue-ringed unit. Cyan tiles = move (forest/hill cost 2, water blocks). Red frames = strike, green + = cleric heal. Each unit moves and acts once, in any order. END TURN hands over.'],
    ['TERRAIN', 'Forest ♣ and fort ⌂ give cover (-2 damage taken). Forts heal 3 at phase start. Hills ▲ give +1 damage and +1 range to ranged units. Water ≈ is impassable.'],
    ['COMBAT', 'Damage = ATK - half DEF + terrain. 15% crits (x1.5). Defenders counterattack at half strength if you are in their range. Class passives (splash, snare, thorns...) are on each unit card.'],
    ['WINNING', 'Wipe out the enemy force. Echoes do not count as alive. After victory, draft 1 of 3 relics and march to the next of 36 maps — or roll a skirmish seed forever.'],
    ['KEYS', 'E = end turn · C = codex · H = help · M = mute · P = pause · Esc = back / deselect'],
  ];
  let y = 126;
  for (const [head, body] of lines) {
    ctx.fillStyle = GHOST;
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillText(head, 48, y);
    ctx.fillStyle = INK;
    ctx.font = '600 16.5px system-ui, sans-serif';
    y = wrapText(ctx, body, 48, y + 26, 1180, 22) + 16;
  }
  ctx.restore();
}

export function drawCampaignScreen(ctx, state) {
  ctx.save();
  ctx.fillStyle = '#0d1430';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText('CAMPAIGN — 36 MAPS', 48, 70);
  ctx.fillStyle = MUTED;
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText('12 biomes x 3 chapters. Click any map to march. ✓ = cleared.', 48, 100);
  ctx.restore();
}

export function drawEndScreen(ctx, state, victory) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,9,20,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = victory ? GOLD : '#ff5c7a';
  ctx.font = '900 76px system-ui, sans-serif';
  ctx.fillText(victory ? 'THE LEDGER BALANCES' : 'THE PAGE CLOSES', VIEW_W / 2, 170);
  ctx.fillStyle = INK;
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillText(victory ? 'Victory — the dead fought well.' : 'Defeat — but every echo was heard.', VIEW_W / 2, 216);
  const s = state.stats;
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillStyle = MUTED;
  ctx.fillText(`Rounds ${state.round} · Kills ${s.kills} · Echo kills ${s.echoKills} · Units lost ${s.lost} · Damage dealt ${s.damageDealt}`,
    VIEW_W / 2, 262);
  if (victory && state.relicChoices) {
    ctx.fillStyle = GHOST;
    ctx.font = '800 21px system-ui, sans-serif';
    ctx.fillText('Draft one relic:', VIEW_W / 2, 322);
  }
  ctx.restore();
}
