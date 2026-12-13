// ui.js — the right-hand command panel: objective and round, the active
// hero's card, action buttons, the damage-preview panel that spells out
// every modifier, and the combat log.

import { ABILITIES, CLASSES, abilityOf } from './units.js';
import { activeUnit, livingUnits } from './state.js';
import { terrainAt } from './rules.js';
import { TERRAIN } from './maps.js';
import { HUD_X, drawUnitFigure, roundedRect } from './render.js';

export const PANEL_W = 400;

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// The buttons the player can press right now, with their screen rectangles.
// Input hit-tests these; the renderer draws exactly what is returned.
export function hudButtons(state) {
  const buttons = [];
  const x = HUD_X + 16;
  const w = (PANEL_W - 42) / 2;
  const unit = activeUnit(state);
  const playerTurn = state.screen === 'battle' && unit && unit.side === 'player'
    && (state.phase === 'move' || state.phase === 'target');
  const ability = unit ? abilityOf(unit) : null;
  const y = 392;
  buttons.push({
    id: 'attack', x, y, w, h: 46,
    label: '⚔ Attack', sub: 'key 1',
    enabled: playerTurn && !unit.hasActed,
    chosen: playerTurn && state.phase === 'target' && !state.pendingAbility,
  });
  buttons.push({
    id: 'ability', x: x + w + 10, y, w, h: 46,
    label: ability ? `✦ ${ability.name}` : '✦ Ability', sub: 'key 2',
    enabled: playerTurn && !unit.hasActed && !!ability,
    chosen: playerTurn && state.phase === 'target' && !!state.pendingAbility,
  });
  buttons.push({
    id: 'undo', x, y: y + 54, w, h: 40,
    label: '↩ Undo move', sub: 'key U',
    enabled: playerTurn && !!unit.movedFrom && !unit.hasActed,
    chosen: false,
  });
  buttons.push({
    id: 'wait', x: x + w + 10, y: y + 54, w, h: 40,
    label: '⏳ Wait', sub: 'Space',
    enabled: playerTurn,
    chosen: false,
  });
  buttons.push({
    id: 'help', x, y: 664, w, h: 36,
    label: '？ Help', sub: 'key H', enabled: true, chosen: state.helpOpen,
  });
  buttons.push({
    id: 'sound', x: x + w + 10, y: 664, w, h: 36,
    label: state.muted ? '🔇 Sound off' : '🔊 Sound on', sub: 'key M',
    enabled: true, chosen: false,
  });
  return buttons;
}

function drawButton(ctx, button) {
  ctx.fillStyle = button.chosen ? '#8a6d1f' : button.enabled ? '#2c3a4f' : 'rgba(40,48,60,0.55)';
  roundedRect(ctx, button.x, button.y, button.w, button.h, 9);
  ctx.fill();
  ctx.strokeStyle = button.chosen ? '#ffd76a' : button.enabled ? '#7fb2e8' : 'rgba(120,130,145,0.4)';
  ctx.lineWidth = button.chosen ? 3 : 1.8;
  roundedRect(ctx, button.x, button.y, button.w, button.h, 9);
  ctx.stroke();
  ctx.fillStyle = button.enabled ? '#ffffff' : 'rgba(200,208,220,0.45)';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + 1);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = button.enabled ? 'rgba(200,220,245,0.75)' : 'rgba(200,208,220,0.35)';
  ctx.fillText(button.sub, button.x + button.w / 2, button.y + button.h / 2 + 17);
}

function drawUnitCard(ctx, state, unit, y) {
  const x = HUD_X + 16;
  const w = PANEL_W - 32;
  const cls = CLASSES[unit.cls];
  ctx.fillStyle = unit.side === 'player' ? 'rgba(44,66,98,0.85)' : 'rgba(98,44,44,0.85)';
  roundedRect(ctx, x, y, w, 118, 10);
  ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#7fb2e8' : '#e88a7f';
  ctx.lineWidth = 2;
  roundedRect(ctx, x, y, w, 118, 10);
  ctx.stroke();
  // Portrait.
  ctx.save();
  roundedRect(ctx, x + 8, y + 8, 76, 102, 8);
  ctx.clip();
  ctx.fillStyle = 'rgba(16,22,32,0.9)';
  ctx.fillRect(x + 8, y + 8, 76, 102);
  drawUnitFigure(ctx, unit, x + 46, y + 62, 1.25);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  roundedRect(ctx, x + 8, y + 8, 76, 102, 8);
  ctx.stroke();

  const tx = x + 96;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText(unit.name, tx, y + 28);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#ffd76a';
  const status = [unit.burn > 0 ? '🔥 burning' : '', unit.mark > 0 ? '◆ marked' : '']
    .filter(Boolean).join('  ');
  ctx.fillText(`${cls.name}${status ? '  ' + status : ''}`, tx, y + 49);
  // HP bar with numbers.
  const barW = w - 112;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundedRect(ctx, tx, y + 58, barW, 16, 5);
  ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#7ed957' : frac > 0.25 ? '#ffb347' : '#ff5e4d';
  roundedRect(ctx, tx, y + 58, Math.max(6, barW * frac), 16, 5);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`HP ${unit.hp} / ${unit.maxHp}`, tx + barW / 2, y + 70);
  ctx.textAlign = 'left';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#dbe7f5';
  const range = unit.rangeMin === unit.rangeMax ? `${unit.rangeMax}` : `${unit.rangeMin}-${unit.rangeMax}`;
  ctx.fillText(`Move ${unit.move} · Rng ${range} · Atk ${unit.atk} · Def ${unit.def} · Spd ${unit.speed}`, tx, y + 94);
  const terrain = TERRAIN[terrainAt(state, unit.x, unit.y)];
  ctx.font = '13.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(219,231,245,0.8)';
  ctx.fillText(`Standing on: ${terrain.name}`, tx, y + 112);
  return y + 118;
}

function drawPreview(ctx, state, view, y) {
  const x = HUD_X + 16;
  const w = PANEL_W - 32;
  ctx.fillStyle = 'rgba(24,32,46,0.92)';
  roundedRect(ctx, x, y, w, 104, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(201,162,39,0.55)';
  ctx.lineWidth = 1.6;
  roundedRect(ctx, x, y, w, 104, 10);
  ctx.stroke();
  ctx.textAlign = 'left';
  if (!view.preview) {
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('Damage preview', x + 14, y + 26);
    ctx.fillStyle = 'rgba(219,231,245,0.85)';
    ctx.font = '14.5px system-ui, sans-serif';
    const unit = activeUnit(state);
    let hint = 'Hover a foe in range to see hit, damage and counter.';
    if (state.screen === 'battle' && unit && unit.side === 'enemy') hint = `${unit.name} is acting…`;
    else if (state.phase === 'target') hint = 'Click a highlighted target — or Esc to cancel.';
    else if (state.phase === 'move') hint = 'Blue tiles are your move. Click one, then strike.';
    for (const [i, line] of wrapText(ctx, hint, w - 28).entries()) {
      ctx.fillText(line, x + 14, y + 50 + i * 20);
    }
    return;
  }
  const { attacker, defender, preview, abilityName } = view.preview;
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 16.5px system-ui, sans-serif';
  ctx.fillText(`${abilityName || 'Attack'}: ${attacker.name} → ${defender.name}`, x + 14, y + 25);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText(
    `Hit ${preview.hit}%    Dmg ${preview.dmgMin}-${preview.dmgMax}    Crit ${preview.crit}%`,
    x + 14, y + 52,
  );
  ctx.font = '14px system-ui, sans-serif';
  let lineY = y + 74;
  if (preview.mods.length > 0) {
    ctx.fillStyle = '#cfe0f2';
    const mods = preview.mods
      .map((m) => `${m.label} ${m.value > 0 ? '+' : ''}${m.value}%`)
      .join('   ·   ');
    ctx.fillText(mods, x + 14, lineY);
    lineY += 20;
  }
  if (preview.dmgMin >= defender.hp) {
    ctx.fillStyle = '#7ed957';
    ctx.font = 'bold 14.5px system-ui, sans-serif';
    ctx.fillText('☠ A certain kill.', x + 14, lineY);
  } else if (preview.counter) {
    ctx.fillStyle = '#ffb3a3';
    ctx.fillText(
      `Counter: ${preview.counter.hit}% for ${preview.counter.dmgMin}-${preview.counter.dmgMax}`,
      x + 14, lineY,
    );
  } else if (abilityName) {
    ctx.fillStyle = 'rgba(219,231,245,0.85)';
    ctx.fillText(ABILITIES[view.preview.abilityId]?.blurb || '', x + 14, lineY);
  }
}

export function drawHud(ctx, state, view) {
  const x = HUD_X;
  ctx.fillStyle = 'rgba(17,23,33,0.96)';
  roundedRect(ctx, x, 72, PANEL_W, 640, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(201,162,39,0.7)';
  ctx.lineWidth = 2;
  roundedRect(ctx, x, 72, PANEL_W, 640, 12);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 31px Georgia, serif';
  ctx.fillText('THE NINTH FORD', x + PANEL_W / 2, 112);
  ctx.fillStyle = '#dbe7f5';
  ctx.font = 'bold 16.5px system-ui, sans-serif';
  ctx.fillText(state.map.name, x + PANEL_W / 2, 137);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(219,231,245,0.9)';
  for (const [i, line] of wrapText(ctx, `Objective: ${state.map.objective}`, PANEL_W - 36).entries()) {
    ctx.fillText(line, x + PANEL_W / 2, 159 + i * 19);
  }
  const foes = livingUnits(state, 'enemy').length;
  const heroes = livingUnits(state, 'player').length;
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`Round ${state.round}    ·    Heroes ${heroes}    ·    Foes ${foes}`, x + PANEL_W / 2, 205);

  const unit = view.cardUnit || activeUnit(state);
  if (unit) drawUnitCard(ctx, state, unit, 218);
  // Phase prompt: whose activation, and what they can do about it.
  const active = activeUnit(state);
  ctx.textAlign = 'center';
  if (active && state.screen === 'battle') {
    ctx.font = 'bold 16.5px system-ui, sans-serif';
    ctx.fillStyle = active.side === 'player' ? '#ffd76a' : '#ffb3a3';
    let prompt;
    if (active.side === 'enemy') prompt = `${active.name} is acting…`;
    else if (state.phase === 'target') {
      prompt = state.pendingAbility
        ? `${ABILITIES[state.pendingAbility].name}: choose a target (Esc cancels)`
        : 'Attack: choose a highlighted foe (Esc cancels)';
    } else if (!active.hasMoved) prompt = `${active.name}: move, then strike — or strike now`;
    else prompt = `${active.name}: strike, use an ability, or wait`;
    ctx.fillText(prompt, x + PANEL_W / 2, 360);
    const ability = abilityOf(active);
    if (ability && active.side === 'player') {
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(219,231,245,0.85)';
      const blurb = `✦ ${ability.name} — ${ability.blurb}`;
      if (ctx.measureText(blurb).width > PANEL_W - 24) ctx.font = '12.5px system-ui, sans-serif';
      ctx.fillText(blurb, x + PANEL_W / 2, 381);
    }
  }
  for (const button of hudButtons(state)) drawButton(ctx, button);
  drawPreview(ctx, state, view, 494);

  // Combat log.
  const logY = 608;
  ctx.fillStyle = 'rgba(219,231,245,0.92)';
  ctx.font = '13.5px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const lines = state.log.slice(-3);
  lines.forEach((line, i) => {
    const clipped = line.length > 54 ? `${line.slice(0, 53)}…` : line;
    ctx.fillText(clipped, x + 16, logY + i * 18);
  });
}
