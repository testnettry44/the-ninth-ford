// render.js — everything drawn on the canvas: beveled procedural terrain,
// distinct class silhouettes, translucent move/range overlays that never hide
// the board, the initiative strip, floating combat text and the screens.

import { tileNoise } from './rng.js';
import { TERRAIN } from './maps.js';
import { CLASSES } from './units.js';
import { activeUnit, livingUnits, unitById } from './state.js';
import { terrainAt } from './rules.js';

export const TILE = 64;
export const BOARD_X = 16;
export const BOARD_Y = 72;
export const HUD_X = 864;
export const VIEW_W = 1280;
export const VIEW_H = 720;

export function tileCenter(x, y) {
  return { cx: BOARD_X + x * TILE + TILE / 2, cy: BOARD_Y + y * TILE + TILE / 2 };
}

export function pixelToTile(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  return { x, y };
}

const TERRAIN_COLORS = {
  plain: ['#7d9b58', '#759352'],
  forest: ['#5d7f47', '#557544'],
  hill: ['#a08b5a', '#97824f'],
  river: ['#3d6e9e', '#35648f'],
  ford: ['#6e93a8', '#64879c'],
  bridge: ['#8a6b45', '#7d603c'],
  ruin: ['#8d8d94', '#82828a'],
  fort: ['#9a8f7a', '#8f8470'],
};

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawBackdrop(ctx, state) {
  const gradient = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  gradient.addColorStop(0, '#1b2432');
  gradient.addColorStop(0.55, '#141b26');
  gradient.addColorStop(1, '#0e131c');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Distant hills and a low moon for dusk mood behind the board frame.
  ctx.fillStyle = 'rgba(240,230,200,0.85)';
  ctx.beginPath();
  ctx.arc(1218, 42, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(27,36,50,0.9)';
  ctx.beginPath();
  ctx.arc(1208, 36, 17, 0, Math.PI * 2);
  ctx.fill();
  if (state.shake > 0.2) {
    const dx = (Math.random() - 0.5) * state.shake;
    const dy = (Math.random() - 0.5) * state.shake;
    ctx.translate(dx, dy);
  }
}

function drawTileBase(ctx, state, x, y) {
  const terrain = terrainAt(state, x, y);
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  const colors = TERRAIN_COLORS[terrain];
  ctx.fillStyle = colors[(x + y) % 2];
  ctx.fillRect(px, py, TILE, TILE);
  // Deterministic speckles give the ground a hand-painted texture.
  for (let i = 0; i < 7; i++) {
    const sx = px + 5 + tileNoise(x, y, i) * (TILE - 10);
    const sy = py + 5 + tileNoise(x, y, i + 20) * (TILE - 10);
    ctx.fillStyle = tileNoise(x, y, i + 40) > 0.5 ? 'rgba(255,255,240,0.07)' : 'rgba(20,30,15,0.10)';
    ctx.beginPath();
    ctx.arc(sx, sy, 1.6 + tileNoise(x, y, i + 60) * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Bevel: light from the top-left.
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(px, py, TILE, 2);
  ctx.fillRect(px, py, 2, TILE);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(px, py + TILE - 2, TILE, 2);
  ctx.fillRect(px + TILE - 2, py, 2, TILE);
  ctx.strokeStyle = 'rgba(15,20,12,0.35)';
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function drawPine(ctx, cx, cy, size) {
  ctx.fillStyle = '#4a3826';
  ctx.fillRect(cx - 2, cy + size * 0.55, 4, size * 0.3);
  for (let tier = 0; tier < 3; tier++) {
    const w = size * (0.95 - tier * 0.24);
    const top = cy - size * 0.75 + tier * size * 0.42;
    ctx.fillStyle = ['#2e5638', '#356442', '#3f734c'][tier];
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, top + size * 0.62);
    ctx.lineTo(cx, top);
    ctx.lineTo(cx + w / 2, top + size * 0.62);
    ctx.closePath();
    ctx.fill();
  }
}

function drawTerrainFeature(ctx, state, x, y) {
  const terrain = terrainAt(state, x, y);
  const { cx, cy } = tileCenter(x, y);
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  if (terrain === 'forest') {
    drawPine(ctx, cx - 15, cy + 8, 34);
    drawPine(ctx, cx + 14, cy + 12, 30);
    drawPine(ctx, cx + 1, cy - 4, 40);
  } else if (terrain === 'hill') {
    ctx.strokeStyle = 'rgba(90,70,35,0.55)';
    ctx.lineWidth = 2.5;
    for (const r of [24, 16, 8]) {
      ctx.beginPath();
      ctx.arc(cx, cy + 14, r, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }
    ctx.fillStyle = '#c9b183';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 8, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(70,55,25,0.8)';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HIGH', cx, py + TILE - 6);
  } else if (terrain === 'river') {
    ctx.strokeStyle = 'rgba(200,230,255,0.5)';
    ctx.lineWidth = 2;
    for (let row = 0; row < 3; row++) {
      const wy = py + 14 + row * 18;
      const offset = Math.sin(state.time * 1.6 + x * 1.3 + row) * 4;
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const wx = px + 6 + i * 13 + offset;
        if (i === 0) ctx.moveTo(wx, wy);
        else ctx.quadraticCurveTo(wx - 6, wy - 4, wx, wy);
      }
      ctx.stroke();
    }
  } else if (terrain === 'ford') {
    for (let i = 0; i < 6; i++) {
      const sx = px + 9 + tileNoise(x, y, i + 3) * (TILE - 18);
      const sy = py + 9 + tileNoise(x, y, i + 9) * (TILE - 18);
      ctx.fillStyle = '#b9c4c9';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 6.5, 4.5, tileNoise(x, y, i) * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(sx - 2, sy - 1.5, 2.6, 1.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(20,40,55,0.85)';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FORD', cx, py + TILE - 6);
  } else if (terrain === 'bridge') {
    ctx.fillStyle = '#6e5334';
    ctx.fillRect(px + 2, py + 8, TILE - 4, TILE - 16);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#96754c' : '#87683f';
      ctx.fillRect(px + 4 + i * 12, py + 10, 10, TILE - 20);
    }
    ctx.fillStyle = '#543e24';
    ctx.fillRect(px + 2, py + 6, TILE - 4, 4);
    ctx.fillRect(px + 2, py + TILE - 10, TILE - 4, 4);
  } else if (terrain === 'ruin') {
    const blocks = [[-20, 6, 24, 18], [2, 10, 22, 14], [-12, -14, 26, 20], [10, -8, 16, 18]];
    for (const [bx, by, bw, bh] of blocks) {
      ctx.fillStyle = '#a9a9b2';
      ctx.fillRect(cx + bx, cy + by, bw, bh);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(cx + bx, cy + by, bw, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(cx + bx, cy + by + bh - 3, bw, 3);
      ctx.strokeStyle = 'rgba(40,40,48,0.6)';
      ctx.strokeRect(cx + bx + 0.5, cy + by + 0.5, bw - 1, bh - 1);
    }
  } else if (terrain === 'fort') {
    ctx.fillStyle = '#b3a888';
    ctx.fillRect(px + 7, py + 12, TILE - 14, TILE - 18);
    ctx.strokeStyle = 'rgba(60,50,30,0.65)';
    ctx.strokeRect(px + 7.5, py + 12.5, TILE - 15, TILE - 19);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = '#c2b696';
      ctx.fillRect(px + 8 + i * 13, py + 5, 9, 9);
    }
    ctx.strokeStyle = '#5a4a2a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, py + 14);
    ctx.lineTo(cx, py + 34);
    ctx.stroke();
    ctx.fillStyle = '#c9a227';
    ctx.beginPath();
    ctx.moveTo(cx, py + 14);
    ctx.lineTo(cx + 13, py + 18);
    ctx.lineTo(cx, py + 23);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(60,50,25,0.9)';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KEEP +2', cx, py + TILE - 5);
  }
}

// One figure, drawn from shapes: cloak, head, headgear and a weapon that
// reads at a glance. Bosses stand larger with a horned helm and red plume.
export function drawUnitFigure(ctx, unit, cx, cy, scale = 1, ghost = false) {
  const cls = CLASSES[unit.cls];
  const s = scale * (cls.boss ? 1.28 : 1);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  if (ghost) ctx.globalAlpha = 0.55;
  // Shadow and team ring.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(0, 20, 17, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#ffd76a' : '#ff6b5e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 19, 18, 7, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Cloak body.
  ctx.fillStyle = cls.cloak;
  ctx.beginPath();
  ctx.moveTo(-13, 19);
  ctx.quadraticCurveTo(-15, -4, -7, -12);
  ctx.lineTo(7, -12);
  ctx.quadraticCurveTo(15, -4, 13, 19);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.moveTo(2, -12);
  ctx.lineTo(7, -12);
  ctx.quadraticCurveTo(15, -4, 13, 19);
  ctx.lineTo(4, 19);
  ctx.closePath();
  ctx.fill();
  // Belt and trim.
  ctx.fillStyle = cls.trim;
  ctx.fillRect(-10, 4, 20, 3.5);
  // Head.
  ctx.fillStyle = cls.skin;
  ctx.beginPath();
  ctx.arc(0, -19, 8, 0, Math.PI * 2);
  ctx.fill();
  // Headgear by class.
  ctx.fillStyle = cls.trim;
  if (unit.cls === 'knight') {
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath();
    ctx.arc(0, -20, 9, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(-9, -21, 18, 3);
    ctx.fillStyle = '#3f6fb5';
    ctx.fillRect(-2, -32, 4, 8);
  } else if (unit.cls === 'captain') {
    ctx.fillStyle = '#3a3a46';
    ctx.beginPath();
    ctx.arc(0, -20, 9.5, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = '#d8d8e0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-8, -24);
    ctx.quadraticCurveTo(-17, -30, -15, -38);
    ctx.moveTo(8, -24);
    ctx.quadraticCurveTo(17, -30, 15, -38);
    ctx.stroke();
    ctx.fillStyle = '#d43b3b';
    ctx.beginPath();
    ctx.moveTo(-3, -29);
    ctx.quadraticCurveTo(0, -40, 6, -31);
    ctx.lineTo(3, -27);
    ctx.closePath();
    ctx.fill();
  } else if (unit.cls === 'pyromancer' || unit.cls === 'hexer') {
    ctx.fillStyle = cls.cloak;
    ctx.beginPath();
    ctx.moveTo(-10, -16);
    ctx.lineTo(1, -36);
    ctx.lineTo(10, -16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = cls.trim;
    ctx.fillRect(-11, -17, 22, 3);
  } else if (unit.cls === 'cleric') {
    ctx.strokeStyle = '#c9a227';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, -29, 8, 3, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (unit.cls === 'scout') {
    ctx.fillStyle = cls.cloak;
    ctx.beginPath();
    ctx.arc(0, -19, 9.5, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    ctx.fillRect(-9, -20, 18, 3);
  } else if (unit.cls === 'archer') {
    ctx.fillStyle = '#3d6b3f';
    ctx.beginPath();
    ctx.arc(0, -20, 9, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(-10, -21, 20, 3);
  } else {
    ctx.fillStyle = '#5a4a3a';
    ctx.beginPath();
    ctx.arc(0, -20, 9, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(-9, -21, 18, 3);
  }
  drawWeapon(ctx, cls.weapon, cls.trim);
  ctx.restore();
}

function drawWeapon(ctx, weapon, trim) {
  ctx.save();
  ctx.translate(13, -2);
  ctx.rotate(0.25);
  ctx.lineWidth = 3;
  if (weapon === 'sword' || weapon === 'greatsword') {
    const len = weapon === 'greatsword' ? 30 : 23;
    ctx.strokeStyle = '#e8ecf2';
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(0, 6 - len); ctx.stroke();
    ctx.strokeStyle = trim;
    ctx.beginPath(); ctx.moveTo(-6, 6); ctx.lineTo(6, 6); ctx.stroke();
    ctx.strokeStyle = '#4a3826';
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(0, 12); ctx.stroke();
  } else if (weapon === 'bow') {
    ctx.strokeStyle = '#6e4a26';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(-4, -6, 17, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(7, -19); ctx.lineTo(7, 7); ctx.stroke();
    ctx.strokeStyle = '#d8c8a0';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-6, -6); ctx.lineTo(9, -6); ctx.stroke();
  } else if (weapon === 'staff' || weapon === 'wand') {
    ctx.strokeStyle = '#5a3d22';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(0, -20); ctx.stroke();
    const glow = ctx.createRadialGradient(0, -24, 1, 0, -24, 10);
    glow.addColorStop(0, 'rgba(255,220,150,0.95)');
    glow.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, -24, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.beginPath(); ctx.arc(0, -24, 4.5, 0, Math.PI * 2); ctx.fill();
  } else if (weapon === 'mace') {
    ctx.strokeStyle = '#5a3d22';
    ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(0, -10); ctx.stroke();
    ctx.fillStyle = '#c9a227';
    ctx.beginPath(); ctx.arc(0, -14, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff2c8';
    ctx.beginPath(); ctx.arc(-2, -16, 2, 0, Math.PI * 2); ctx.fill();
  } else if (weapon === 'daggers') {
    ctx.strokeStyle = '#e8ecf2';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(3, -11); ctx.stroke();
    ctx.save();
    ctx.translate(-26, 2);
    ctx.rotate(-0.5);
    ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(-3, -11); ctx.stroke();
    ctx.restore();
  } else if (weapon === 'axe') {
    ctx.strokeStyle = '#5a3d22';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(0, -16); ctx.stroke();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.quadraticCurveTo(13, -13, 11, -2);
    ctx.quadraticCurveTo(5, -5, 0, -5);
    ctx.closePath();
    ctx.fill();
  } else if (weapon === 'spear') {
    ctx.strokeStyle = '#6e4a26';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(0, -22); ctx.stroke();
    ctx.fillStyle = '#e8ecf2';
    ctx.beginPath();
    ctx.moveTo(-3.5, -22); ctx.lineTo(0, -32); ctx.lineTo(3.5, -22);
    ctx.closePath(); ctx.fill();
  } else if (weapon === 'crossbow') {
    ctx.strokeStyle = '#5a3d22';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(-11, -8); ctx.lineTo(11, -8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, 8); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-11, -8); ctx.lineTo(0, -2); ctx.lineTo(11, -8); ctx.stroke();
  } else if (weapon === 'club') {
    ctx.strokeStyle = '#6e4a26';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(2, -14); ctx.stroke();
    ctx.fillStyle = '#8a6b45';
    ctx.beginPath(); ctx.arc(2, -16, 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // Knight and spearman carry a shield on the other arm.
}

function drawUnitBadges(ctx, state, unit, cx, cy) {
  const w = 44;
  const x = cx - w / 2;
  const y = cy - 44;
  ctx.fillStyle = 'rgba(10,14,20,0.78)';
  roundedRect(ctx, x - 2, y - 2, w + 4, 11, 4);
  ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#7ed957' : frac > 0.25 ? '#ffb347' : '#ff5e4d';
  roundedRect(ctx, x, y, Math.max(3, w * frac), 7, 3);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${unit.hp}`, cx, y + 7);
  let badgeX = cx - 22;
  if (unit.burn > 0) {
    ctx.fillStyle = '#ff7a2e';
    ctx.beginPath();
    ctx.moveTo(badgeX, cy - 30);
    ctx.quadraticCurveTo(badgeX + 6, cy - 40, badgeX + 3, cy - 46);
    ctx.quadraticCurveTo(badgeX + 10, cy - 38, badgeX + 8, cy - 30);
    ctx.closePath();
    ctx.fill();
    badgeX += 14;
  }
  if (unit.mark > 0) {
    ctx.fillStyle = '#c9a8ff';
    ctx.beginPath();
    ctx.moveTo(badgeX + 5, cy - 46);
    ctx.lineTo(badgeX + 10, cy - 38);
    ctx.lineTo(badgeX + 5, cy - 30);
    ctx.lineTo(badgeX, cy - 38);
    ctx.closePath();
    ctx.fill();
  }
  if (CLASSES[unit.cls].boss) {
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 12px Georgia, serif';
    ctx.fillText('★ BOSS', cx, cy + 34);
  }
}

export function drawBoard(ctx, state, view) {
  const { width, height } = state.map;
  // Frame.
  ctx.fillStyle = '#2a2118';
  roundedRect(ctx, BOARD_X - 8, BOARD_Y - 8, width * TILE + 16, height * TILE + 16, 10);
  ctx.fill();
  ctx.strokeStyle = '#c9a227';
  ctx.lineWidth = 2;
  roundedRect(ctx, BOARD_X - 8, BOARD_Y - 8, width * TILE + 16, height * TILE + 16, 10);
  ctx.stroke();

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) drawTileBase(ctx, state, x, y);
  }

  // Boss ruin-mark under everything else, impossible to miss.
  if (state.telegraph) {
    const pulse = 0.34 + Math.sin(state.time * 5) * 0.12;
    for (const tile of state.telegraph.tiles) {
      const px = BOARD_X + tile.x * TILE;
      const py = BOARD_Y + tile.y * TILE;
      ctx.fillStyle = `rgba(220,40,40,${pulse})`;
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(255,90,80,0.95)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    }
    const { cx, cy } = tileCenter(state.telegraph.cx, state.telegraph.cy);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', cx, cy - 18);
  }

  // Movement range: translucent blue, board stays readable beneath.
  if (view.reach) {
    for (const spot of view.reach.values()) {
      const px = BOARD_X + spot.x * TILE;
      const py = BOARD_Y + spot.y * TILE;
      ctx.fillStyle = spot.cost === 0 ? 'rgba(255,215,106,0.30)' : 'rgba(70,150,255,0.34)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(160,210,255,0.75)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    }
  }
  // Targetable foes / allies while choosing an action.
  if (view.targetUnits) {
    for (const target of view.targetUnits) {
      const px = BOARD_X + target.x * TILE;
      const py = BOARD_Y + target.y * TILE;
      ctx.fillStyle = target.side === 'enemy' ? 'rgba(255,70,55,0.30)' : 'rgba(90,220,130,0.30)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = target.side === 'enemy' ? '#ff7a6b' : '#8fe388';
      ctx.lineWidth = 3;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    }
  }
  // Ember-blast footprint under the cursor.
  if (view.blastHover) {
    for (const tile of view.blastHover) {
      const px = BOARD_X + tile.x * TILE;
      const py = BOARD_Y + tile.y * TILE;
      ctx.fillStyle = 'rgba(255,130,40,0.42)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) drawTerrainFeature(ctx, state, x, y);
  }

  // Path preview dots.
  if (view.path && view.path.length > 1) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const step of view.path.slice(1)) {
      const { cx, cy } = tileCenter(step.x, step.y);
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,90,180,0.9)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  // Units, back row first so front figures overlap naturally.
  const units = livingUnits(state).sort((a, b) => a.y - b.y);
  const active = activeUnit(state);
  for (const unit of units) {
    const anim = view.animPositions && view.animPositions.get(unit.id);
    const { cx, cy } = anim || tileCenter(unit.x, unit.y);
    const bob = unit.id === state.activeId ? Math.sin(state.time * 4) * 2.5 : 0;
    if (active && unit.id === active.id) {
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 19, 24 + Math.sin(state.time * 4) * 2, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy - 58 + bob);
      ctx.lineTo(cx + 8, cy - 58 + bob);
      ctx.lineTo(cx, cy - 48 + bob);
      ctx.closePath();
      ctx.fill();
    }
    drawUnitFigure(ctx, unit, cx, cy + bob, 1);
    drawUnitBadges(ctx, state, unit, cx, cy + bob);
  }

  // Hover and keyboard cursor.
  const hover = state.hover;
  if (hover.x >= 0 && state.screen === 'battle') {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(BOARD_X + hover.x * TILE + 1.5, BOARD_Y + hover.y * TILE + 1.5, TILE - 3, TILE - 3);
  }
  if (view.showCursor) {
    const px = BOARD_X + state.cursor.x * TILE;
    const py = BOARD_Y + state.cursor.y * TILE;
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 3.5;
    const c = 13;
    for (const [ox, oy, dx, dy] of [[0, 0, 1, 1], [TILE, 0, -1, 1], [0, TILE, 1, -1], [TILE, TILE, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(px + ox + dx * c, py + oy);
      ctx.lineTo(px + ox, py + oy);
      ctx.lineTo(px + ox, py + oy + dy * c);
      ctx.stroke();
    }
  }

  drawFloaters(ctx, state);
}

function drawFloaters(ctx, state) {
  ctx.textAlign = 'center';
  for (const floater of state.floaters) {
    const age = state.time - floater.born;
    if (age > 1.5) continue;
    const { cx, cy } = tileCenter(floater.x, floater.y);
    const rise = age * 34;
    ctx.globalAlpha = Math.max(0, 1 - age / 1.5);
    ctx.font = floater.heavy ? 'bold 26px system-ui, sans-serif' : 'bold 19px system-ui, sans-serif';
    ctx.strokeStyle = 'rgba(8,10,14,0.85)';
    ctx.lineWidth = 4;
    const textY = cy - 52 - rise;
    ctx.strokeText(floater.text, cx, textY);
    ctx.fillStyle = floater.color;
    ctx.fillText(floater.text, cx, textY);
    ctx.globalAlpha = 1;
  }
  state.floaters = state.floaters.filter((f) => state.time - f.born <= 1.5);
}

// The initiative strip across the top: who acts now, who is next, all round.
export function drawTurnOrder(ctx, state) {
  const x0 = BOARD_X;
  const y0 = 15;
  const w = state.map ? state.map.width * TILE : 832;
  ctx.fillStyle = 'rgba(18,24,34,0.92)';
  roundedRect(ctx, x0 - 8, y0 - 4, w + 16, 58, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(201,162,39,0.65)';
  ctx.lineWidth = 1.6;
  roundedRect(ctx, x0 - 8, y0 - 4, w + 16, 58, 10);
  ctx.stroke();
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('TURN', x0 + 2, y0 + 20);
  ctx.fillText('ORDER', x0 + 2, y0 + 39);

  const upcoming = [];
  for (let i = state.queueIndex; i < state.queue.length && upcoming.length < 15; i++) {
    const unit = unitById(state, state.queue[i]);
    if (unit && unit.alive) upcoming.push({ unit, now: i === state.queueIndex });
  }
  if (upcoming.length < 15) {
    const nextRound = livingUnits(state).sort((a, b) => b.speed - a.speed || a.id - b.id);
    for (const unit of nextRound) {
      if (upcoming.length >= 15) break;
      upcoming.push({ unit, now: false, nextRound: true });
    }
  }
  let px = x0 + 58;
  for (const entry of upcoming) {
    const size = entry.now ? 48 : 42;
    const py = y0 + (50 - size) / 2 + 1;
    ctx.fillStyle = entry.unit.side === 'player' ? 'rgba(63,111,181,0.55)' : 'rgba(163,59,59,0.55)';
    if (entry.nextRound) ctx.fillStyle = 'rgba(90,100,115,0.4)';
    roundedRect(ctx, px, py, size, size, 8);
    ctx.fill();
    ctx.strokeStyle = entry.now ? '#ffd76a' : entry.unit.side === 'player' ? '#7fb2e8' : '#e88a7f';
    ctx.lineWidth = entry.now ? 3.5 : 1.8;
    roundedRect(ctx, px, py, size, size, 8);
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    roundedRect(ctx, px, py, size, size, 8);
    ctx.clip();
    drawUnitFigure(ctx, entry.unit, px + size / 2, py + size / 2 + 8, size / 62, entry.nextRound);
    ctx.restore();
    // Mini HP bar under the portrait.
    const frac = Math.max(0, entry.unit.hp / entry.unit.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(px + 3, py + size - 7, size - 6, 4);
    ctx.fillStyle = frac > 0.5 ? '#7ed957' : frac > 0.25 ? '#ffb347' : '#ff5e4d';
    ctx.fillRect(px + 3, py + size - 7, (size - 6) * frac, 4);
    if (entry.now) {
      ctx.fillStyle = '#ffd76a';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('NOW', px + size / 2, py - 3);
    }
    px += size + 5;
  }
}

export { roundedRect };
