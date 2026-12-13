// screens.js — title, between-battle boon choice, victory, defeat and the
// help overlay (controls, terrain legend, class roster).

import { TERRAIN } from './maps.js';
import { ABILITIES, CLASSES, HERO_NAMES, HERO_ORDER } from './units.js';
import { livingUnits } from './state.js';
import { VIEW_H, VIEW_W, drawUnitFigure, roundedRect } from './render.js';

export function titleButtons() {
  return [
    { id: 'begin', x: VIEW_W / 2 - 170, y: 520, w: 340, h: 62, label: '⚔  Begin the campaign' },
    { id: 'help', x: VIEW_W / 2 - 170, y: 596, w: 340, h: 46, label: '？ How to play  (H)' },
  ];
}

export function boonCards(state) {
  return state.boonChoices.map((boon, i) => ({
    id: `boon:${boon.id}`,
    boon,
    x: 190 + i * 310,
    y: 300,
    w: 280,
    h: 210,
  }));
}

export function endButtons() {
  return [{ id: 'restart', x: VIEW_W / 2 - 170, y: 560, w: 340, h: 58, label: '↻  Play again' }];
}

function drawBigButton(ctx, button, hoverId) {
  const hovered = hoverId === button.id;
  ctx.fillStyle = hovered ? '#8a6d1f' : '#2c3a4f';
  roundedRect(ctx, button.x, button.y, button.w, button.h, 12);
  ctx.fill();
  ctx.strokeStyle = hovered ? '#ffd76a' : '#7fb2e8';
  ctx.lineWidth = hovered ? 3.5 : 2.2;
  roundedRect(ctx, button.x, button.y, button.w, button.h, 12);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 23px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + 8);
}

function dimBackground(ctx) {
  ctx.fillStyle = 'rgba(10,14,20,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

export function drawTitle(ctx, state, view) {
  // A painted river valley behind the title: hills, river, ford stones.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, '#27354d');
  sky.addColorStop(0.5, '#3d4a5e');
  sky.addColorStop(0.72, '#7d9b58');
  sky.addColorStop(1, '#5d7f47');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#f0e6c8';
  ctx.beginPath();
  ctx.arc(1090, 110, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(39,53,77,0.85)';
  ctx.beginPath();
  ctx.arc(1072, 98, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2e4438';
  ctx.beginPath();
  ctx.moveTo(0, 470);
  ctx.quadraticCurveTo(300, 360, 640, 450);
  ctx.quadraticCurveTo(980, 540, 1280, 430);
  ctx.lineTo(1280, 720);
  ctx.lineTo(0, 720);
  ctx.closePath();
  ctx.fill();
  // The river and its ford.
  ctx.strokeStyle = '#3d6e9e';
  ctx.lineWidth = 54;
  ctx.beginPath();
  ctx.moveTo(-40, 640);
  ctx.quadraticCurveTo(420, 560, 760, 620);
  ctx.quadraticCurveTo(1050, 670, 1330, 600);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(200,230,255,0.45)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(120 + i * 230, 622 - i * 4 + Math.sin(state.time * 1.5 + i) * 3);
    ctx.quadraticCurveTo(190 + i * 230, 610 - i * 4, 260 + i * 230, 622 - i * 4);
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(8,10,14,0.45)';
  ctx.font = 'bold 88px Georgia, serif';
  ctx.fillText('THE NINTH FORD', VIEW_W / 2 + 4, 164);
  ctx.fillStyle = '#ffd76a';
  ctx.fillText('THE NINTH FORD', VIEW_W / 2, 160);
  ctx.font = 'italic 25px Georgia, serif';
  ctx.fillStyle = '#f2ead2';
  ctx.fillText('Five heroes. Three crossings. One banner that must not fall.', VIEW_W / 2, 204);
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(242,234,210,0.92)';
  ctx.fillText(
    'Turn-based tactics: initiative order, terrain that changes the plan,',
    VIEW_W / 2, 240,
  );
  ctx.fillText(
    'abilities that combine — mark, shove, burn, mend — and a captain who paints ruin.',
    VIEW_W / 2, 268,
  );

  // The company, lined up on the bank.
  HERO_ORDER.forEach((cls, i) => {
    const cx = VIEW_W / 2 + (i - 2) * 150;
    const cy = 400 + Math.sin(state.time * 2 + i * 1.3) * 3;
    const fake = { cls, side: 'player' };
    drawUnitFigure(ctx, fake, cx, cy, 1.7);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(HERO_NAMES[cls], cx, cy + 58);
    ctx.font = '14.5px system-ui, sans-serif';
    ctx.fillStyle = '#ffd76a';
    ctx.fillText(CLASSES[cls].name, cx, cy + 78);
  });

  for (const button of titleButtons()) drawBigButton(ctx, button, view.hoverButton);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('Mouse or keyboard · H for help · M for sound', VIEW_W / 2, 684);
}

export function drawUpgrade(ctx, state, view) {
  dimBackground(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText('The crossing is yours', VIEW_W / 2, 170);
  ctx.fillStyle = '#f2ead2';
  ctx.font = '21px system-ui, sans-serif';
  const survivors = livingUnits(state, 'player').length;
  ctx.fillText(
    `${survivors} of 5 heroes still stand. Choose one boon for the whole company:`,
    VIEW_W / 2, 214,
  );
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(242,234,210,0.8)';
  ctx.fillText('Wounds partly mend overnight. Fallen heroes return at half strength.', VIEW_W / 2, 242);

  for (const card of boonCards(state)) {
    const hovered = view.hoverButton === card.id;
    ctx.fillStyle = hovered ? 'rgba(80,64,24,0.96)' : 'rgba(28,38,54,0.96)';
    roundedRect(ctx, card.x, card.y, card.w, card.h, 14);
    ctx.fill();
    ctx.strokeStyle = hovered ? '#ffd76a' : '#7fb2e8';
    ctx.lineWidth = hovered ? 3.5 : 2;
    roundedRect(ctx, card.x, card.y, card.w, card.h, 14);
    ctx.stroke();
    ctx.fillStyle = '#ffd76a';
    ctx.font = '44px system-ui, sans-serif';
    const icons = { vigor: '❤', sharpened: '⚔', swift: '👢', warding: '🛡', keen: '🎯', rest: '🌙' };
    ctx.fillText(icons[card.boon.id] || '✦', card.x + card.w / 2, card.y + 66);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 25px Georgia, serif';
    ctx.fillText(card.boon.name, card.x + card.w / 2, card.y + 112);
    ctx.font = '17.5px system-ui, sans-serif';
    ctx.fillStyle = '#dbe7f5';
    const words = card.boon.blurb.split(' ');
    let line = '';
    let ly = card.y + 146;
    for (const word of words) {
      if (ctx.measureText(`${line} ${word}`).width > card.w - 36 && line) {
        ctx.fillText(line, card.x + card.w / 2, ly);
        ly += 24;
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    if (line) ctx.fillText(line, card.x + card.w / 2, ly);
  }
  // Company status strip.
  ctx.font = '16.5px system-ui, sans-serif';
  ctx.fillStyle = '#dbe7f5';
  const status = state.units
    .filter((u) => u.side === 'player')
    .map((u) => `${u.name.split(' ').pop()} ${u.alive ? `${u.hp}/${u.maxHp}` : 'fallen'}`)
    .join('   ·   ');
  ctx.fillText(status, VIEW_W / 2, 580);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Click a boon, or press 1, 2 or 3', VIEW_W / 2, 620);
}

export function drawEnd(ctx, state, view, victory) {
  dimBackground(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = victory ? '#ffd76a' : '#ff8a7a';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText(victory ? 'THE FORD HOLDS' : 'THE BANNER FALLS', VIEW_W / 2, 190);
  ctx.fillStyle = '#f2ead2';
  ctx.font = 'italic 23px Georgia, serif';
  ctx.fillText(
    victory
      ? 'Captain Vess is broken, and the river runs quiet again.'
      : 'The raiders take the crossing. The company will be remembered.',
    VIEW_W / 2, 236,
  );
  if (victory) {
    HERO_ORDER.forEach((cls, i) => {
      const unit = state.units.find((u) => u.cls === cls);
      const cx = VIEW_W / 2 + (i - 2) * 150;
      drawUnitFigure(ctx, { cls, side: 'player' }, cx, 350, 1.6, !unit || !unit.alive);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText(HERO_NAMES[cls], cx, 412);
      ctx.font = '14.5px system-ui, sans-serif';
      ctx.fillStyle = unit && unit.alive ? '#7ed957' : '#ff8a7a';
      ctx.fillText(unit && unit.alive ? `HP ${unit.hp}/${unit.maxHp}` : 'fallen', cx, 434);
    });
  }
  const s = state.stats;
  ctx.fillStyle = '#dbe7f5';
  ctx.font = '19px system-ui, sans-serif';
  const rounds = s.roundsPerBattle.join(' + ') || '—';
  ctx.fillText(
    `Rounds per battle: ${rounds}    ·    Foes felled: ${s.kills}    ·    Damage dealt: ${s.damageDealt}    ·    Taken: ${s.damageTaken}`,
    VIEW_W / 2, 492,
  );
  ctx.fillText(
    `Strikes: ${s.hits} hit, ${s.misses} missed    ·    Mends: ${s.heals}    ·    Boons: ${state.boonsTaken.join(', ') || 'none'}`,
    VIEW_W / 2, 524,
  );
  for (const button of endButtons()) drawBigButton(ctx, button, view.hoverButton);
}

const TERRAIN_LEGEND = ['forest', 'hill', 'river', 'ford', 'bridge', 'ruin', 'fort'];

export function drawHelp(ctx, state) {
  ctx.fillStyle = 'rgba(8,11,16,0.88)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x = 90;
  const y = 46;
  const w = VIEW_W - 180;
  const h = VIEW_H - 92;
  ctx.fillStyle = 'rgba(22,30,43,0.98)';
  roundedRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = '#c9a227';
  ctx.lineWidth = 2.4;
  roundedRect(ctx, x, y, w, h, 16);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('How to play', x + 36, y + 52);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(219,231,245,0.85)';
  ctx.fillText('Press H or Esc to close', x + w - 230, y + 52);

  const colA = x + 36;
  let ly = y + 96;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('Your activation', colA, ly);
  ly += 28;
  ctx.font = '16.5px system-ui, sans-serif';
  ctx.fillStyle = '#dbe7f5';
  const flow = [
    'Units act in speed order — the TURN ORDER strip',
    'shows who is next. On your hero\'s activation:',
    '1. Move over the blue tiles (hover shows the path).',
    '2. Then Attack, use the ✦ ability, or Wait.',
    'Hover any foe to preview hit %, damage, crit,',
    'every modifier, and the counterattack.',
    'Undo move (U) works until you act.',
    '',
    'Combine abilities: Mark a foe, shove it into the',
    'river, burn a cluster, mend the Knight, and let',
    'the Archer volley what the Scout has marked.',
    'Red tiles are the captain\'s ruin-mark: it falls',
    'at the start of his next activation. Scatter!',
  ];
  for (const line of flow) {
    ctx.fillText(line, colA, ly);
    ly += 24;
  }
  ly += 8;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('Controls', colA, ly);
  ly += 28;
  ctx.font = '16.5px system-ui, sans-serif';
  ctx.fillStyle = '#dbe7f5';
  const controls = [
    'Mouse: click to move / target, hover to preview',
    'Arrows or WASD: move the gold cursor, Enter: confirm',
    'Tab: cycle targets    1: Attack    2: Ability',
    'Space: Wait    U: Undo move    Esc: cancel',
    'H: help    M: sound on/off',
  ];
  for (const line of controls) {
    ctx.fillText(line, colA, ly);
    ly += 24;
  }

  const colB = x + 560;
  let ry = y + 96;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('Terrain', colB, ry);
  ry += 28;
  ctx.font = '15.5px system-ui, sans-serif';
  for (const id of TERRAIN_LEGEND) {
    const terrain = TERRAIN[id];
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 15.5px system-ui, sans-serif';
    ctx.fillText(terrain.name, colB, ry);
    ctx.fillStyle = '#dbe7f5';
    ctx.font = '14.5px system-ui, sans-serif';
    ctx.fillText(terrain.blurb, colB + 100, ry);
    ry += 25;
  }
  ry += 14;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('The company', colB, ry);
  ry += 30;
  for (const cls of HERO_ORDER) {
    const def = CLASSES[cls];
    drawUnitFigure(ctx, { cls, side: 'player' }, colB + 22, ry - 6, 0.72);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText(`${HERO_NAMES[cls]} — ${def.name}`, colB + 52, ry - 8);
    ctx.fillStyle = '#dbe7f5';
    ctx.font = '14.5px system-ui, sans-serif';
    const ability = ABILITIES[def.ability];
    ctx.fillText(`${ability.name}: ${ability.blurb}`, colB + 52, ry + 13);
    ry += 44;
  }
}
