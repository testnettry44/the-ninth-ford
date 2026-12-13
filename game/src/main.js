// main.js — boots The Ninth Ford, owns the controller (player commands,
// enemy activations, animation sequencing) and exposes a read-only snapshot
// handle so a playthrough can be verified with numbers, not screenshots.

import { ABILITIES, abilityOf } from './units.js';
import {
  activeUnit, applyBoon, livingUnits, newCampaign, startBattle, stateHash, unitById,
} from './state.js';
import {
  abilityTargetsFrom, attackPreview, beginActivation, blastTiles, canAttackFrom,
  checkBattleEnd, endActivation, manhattan, moveUnit, movementRange, optionsFor,
  resolveAbilityOnUnit, resolveBlastOnTile, resolveStrike, terrainAt, undoMove, unitAt,
} from './rules.js';
import { planEnemyActivation } from './ai.js';
import {
  BOARD_X, BOARD_Y, TILE, drawBackdrop, drawBoard, drawTurnOrder, tileCenter,
} from './render.js';
import { drawHud, hudButtons } from './ui.js';
import { boonCards, drawEnd, drawHelp, drawTitle, drawUpgrade, endButtons, titleButtons } from './screens.js';
import { attachInput } from './input.js';
import { setMuted, sounds } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const baseSeed = Number(params.get('seed')) || 20261213;
let restarts = 0;
let state = newCampaign(baseSeed);

const view = {
  reach: null,
  path: null,
  targetUnits: null,
  blastHover: null,
  preview: null,
  cardUnit: null,
  hoverButton: null,
  showCursor: false,
  animPositions: new Map(),
};

let busy = false; // an animation or enemy activation is resolving

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Slide a unit along its path, tile by tile.
async function animatePath(unit, path) {
  if (!path || path.length < 2) return;
  for (let i = 1; i < path.length; i++) {
    const from = tileCenter(path[i - 1].x, path[i - 1].y);
    const to = tileCenter(path[i].x, path[i].y);
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      view.animPositions.set(unit.id, {
        cx: from.cx + ((to.cx - from.cx) * s) / steps,
        cy: from.cy + ((to.cy - from.cy) * s) / steps - Math.sin((s / steps) * Math.PI) * 4,
      });
      await sleep(16);
    }
    sounds.step();
  }
  view.animPositions.delete(unit.id);
}

// A quick lunge toward the target and back.
async function animateLunge(unit, target) {
  const from = tileCenter(unit.x, unit.y);
  const toward = tileCenter(target.x, target.y);
  const dx = Math.sign(toward.cx - from.cx) * 14;
  const dy = Math.sign(toward.cy - from.cy) * 10;
  for (const t of [0.4, 0.8, 1, 0.6, 0.25, 0]) {
    view.animPositions.set(unit.id, { cx: from.cx + dx * t, cy: from.cy + dy * t });
    await sleep(28);
  }
  view.animPositions.delete(unit.id);
}

function playEventSounds(events) {
  for (const event of events) {
    if (event.type === 'damage') sounds.hit();
    else if (event.type === 'miss') sounds.miss();
    else if (event.type === 'heal') sounds.heal();
    else if (event.type === 'mark') sounds.mark();
    else if (event.type === 'death') sounds.death();
  }
}

function refreshView() {
  view.reach = null;
  view.path = null;
  view.targetUnits = null;
  view.blastHover = null;
  view.preview = null;
  view.cardUnit = null;
  if (state.screen !== 'battle') return;
  const unit = activeUnit(state);
  const hoverUnit = unitAt(state, state.hover.x, state.hover.y);
  view.cardUnit = hoverUnit && hoverUnit.side === 'enemy' ? hoverUnit : unit;
  if (!unit || unit.side !== 'player' || busy) return;

  if (state.phase === 'move' && !unit.hasMoved && !unit.hasActed) {
    view.reach = movementRange(state, unit);
    const spot = view.reach.get(`${state.hover.x},${state.hover.y}`);
    if (spot && spot.path.length > 1) view.path = spot.path;
  }
  if (state.phase === 'target') {
    if (state.pendingAbility === 'emberBlast') {
      const d = manhattan(unit.x, unit.y, state.hover.x, state.hover.y);
      if (d >= 2 && d <= 3) view.blastHover = blastTiles(state, state.hover.x, state.hover.y);
    } else if (state.pendingAbility) {
      view.targetUnits = abilityTargetsFrom(state, unit, state.pendingAbility);
    } else {
      view.targetUnits = livingUnits(state, 'enemy')
        .filter((foe) => canAttackFrom(state, unit, foe));
    }
  }
  // Damage preview for the hovered foe (basic attack or chosen ability).
  if (hoverUnit && hoverUnit.side === 'enemy' && !unit.hasActed
    && (state.phase === 'move' || state.phase === 'target')) {
    const abilityId = state.phase === 'target' ? state.pendingAbility : null;
    const inRange = abilityId
      ? abilityTargetsFrom(state, unit, abilityId).some((t) => t.id === hoverUnit.id)
      : canAttackFrom(state, unit, hoverUnit);
    if (inRange && abilityId !== 'mend' && abilityId !== 'mark') {
      view.preview = {
        attacker: unit,
        defender: hoverUnit,
        preview: attackPreview(state, unit, hoverUnit, abilityId),
        abilityId,
        abilityName: abilityId ? ABILITIES[abilityId].name : null,
      };
    } else if (inRange && abilityId === 'mark') {
      view.preview = {
        attacker: unit, defender: hoverUnit, abilityId, abilityName: 'Mark Prey',
        preview: { hit: 100, dmgMin: 0, dmgMax: 0, crit: 0, mods: [], counter: null },
      };
    }
  }
  if (state.phase === 'target' && state.pendingAbility === 'mend' && hoverUnit
    && hoverUnit.side === 'player') {
    const targets = abilityTargetsFrom(state, unit, 'mend');
    if (targets.some((t) => t.id === hoverUnit.id)) {
      view.preview = {
        attacker: unit, defender: hoverUnit, abilityId: 'mend', abilityName: 'Mend',
        preview: {
          hit: 100, dmgMin: Math.min(15, hoverUnit.maxHp - hoverUnit.hp),
          dmgMax: Math.min(15, hoverUnit.maxHp - hoverUnit.hp),
          crit: 0, mods: [], counter: null,
        },
      };
    }
  }
}

async function afterAction() {
  refreshView();
  if (checkBattleEnd(state)) {
    busy = false;
    if (state.screen === 'victory') sounds.victory();
    if (state.screen === 'defeat') sounds.defeat();
    return;
  }
  endActivation(state);
  await driveTurns();
}

// Run enemy activations (and start-of-turn effects) until a hero acts or
// the battle ends.
async function driveTurns() {
  if (state.screen !== 'battle') { busy = false; return; }
  let unit = activeUnit(state);
  while (unit && unit.side === 'enemy' && state.screen === 'battle') {
    busy = true;
    refreshView();
    await sleep(420);
    const plan = planEnemyActivation(state, unit);
    if (plan.moveTo.x !== unit.x || plan.moveTo.y !== unit.y) {
      sounds.move();
      await animatePath(unit, plan.path);
      moveUnit(state, unit, plan.moveTo.x, plan.moveTo.y);
    }
    if (plan.targetId) {
      const target = unitById(state, plan.targetId);
      if (target && target.alive) {
        await animateLunge(unit, target);
        const events = resolveStrike(state, unit, target, null, true);
        playEventSounds(events);
        refreshView();
        await sleep(520);
      }
    } else {
      await sleep(240);
    }
    if (checkBattleEnd(state)) {
      busy = false;
      if (state.screen === 'defeat') sounds.defeat();
      if (state.screen === 'victory') sounds.victory();
      return;
    }
    endActivation(state);
    unit = activeUnit(state);
  }
  busy = false;
  if (unit && unit.side === 'player') sounds.turn();
  refreshView();
}

async function playerMoveTo(unit, x, y) {
  const reach = movementRange(state, unit);
  const spot = reach.get(`${x},${y}`);
  if (!spot) return;
  busy = true;
  sounds.move();
  await animatePath(unit, spot.path);
  moveUnit(state, unit, x, y);
  state.cursor = { x, y };
  busy = false;
  refreshView();
}

async function playerStrike(unit, target, abilityId) {
  busy = true;
  state.phase = 'anim';
  await animateLunge(unit, target);
  const events = abilityId
    ? resolveAbilityOnUnit(state, unit, abilityId, target)
    : resolveStrike(state, unit, target, null, true);
  playEventSounds(events);
  unit.hasActed = true;
  state.pendingAbility = null;
  refreshView();
  await sleep(480);
  busy = false;
  await afterAction();
}

async function playerBlast(unit, x, y) {
  busy = true;
  state.phase = 'anim';
  sounds.blast();
  const events = resolveBlastOnTile(state, unit, x, y);
  playEventSounds(events);
  unit.hasActed = true;
  state.pendingAbility = null;
  refreshView();
  await sleep(560);
  busy = false;
  await afterAction();
}

function beginCampaign() {
  state = newCampaign(baseSeed + restarts);
  startBattle(state, 0);
  beginActivation(state);
  busy = false;
  refreshView();
  driveTurns();
}

function chooseBoon(boonId) {
  applyBoon(state, boonId);
  sounds.heal();
  startBattle(state, state.battleIndex + 1);
  beginActivation(state);
  refreshView();
  driveTurns();
}

function pressButton(id) {
  if (id === 'help') { state.helpOpen = !state.helpOpen; return; }
  if (id === 'sound') {
    state.muted = !state.muted;
    setMuted(state.muted);
    return;
  }
  if (state.helpOpen) return;
  if (id === 'begin' && state.screen === 'title') { sounds.select(); beginCampaign(); return; }
  if (id === 'restart' && (state.screen === 'victory' || state.screen === 'defeat')) {
    restarts++;
    sounds.select();
    beginCampaign();
    return;
  }
  if (id.startsWith('boon:') && state.screen === 'upgrade') {
    chooseBoon(id.slice(5));
    return;
  }
  if (state.screen !== 'battle' || busy) return;
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'player') return;
  if (id === 'attack' && !unit.hasActed) {
    state.phase = 'target';
    state.pendingAbility = null;
    sounds.select();
  } else if (id === 'ability' && !unit.hasActed) {
    const ability = abilityOf(unit);
    if (ability) {
      state.phase = 'target';
      state.pendingAbility = ability.id;
      sounds.select();
    }
  } else if (id === 'undo') {
    if (undoMove(state, unit)) {
      state.phase = 'move';
      state.pendingAbility = null;
      sounds.select();
    }
  } else if (id === 'wait') {
    unit.hasActed = true;
    state.pendingAbility = null;
    sounds.select();
    afterAction();
  }
  refreshView();
}

function clickTile(x, y) {
  if (state.helpOpen || state.screen !== 'battle' || busy) return;
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'player') return;
  state.cursor = { x, y };
  const clicked = unitAt(state, x, y);

  if (state.phase === 'target') {
    if (state.pendingAbility === 'emberBlast') {
      const d = manhattan(unit.x, unit.y, x, y);
      if (d >= 2 && d <= 3) { playerBlast(unit, x, y); return; }
    } else if (clicked) {
      const abilityId = state.pendingAbility;
      const valid = abilityId
        ? abilityTargetsFrom(state, unit, abilityId).some((t) => t.id === clicked.id)
        : canAttackFrom(state, unit, clicked);
      if (valid) { playerStrike(unit, clicked, abilityId); return; }
    }
    state.phase = 'move';
    state.pendingAbility = null;
    refreshView();
    return;
  }

  // Move phase: click a foe in range to strike at once, or a blue tile to move.
  if (clicked && clicked.side === 'enemy' && !unit.hasActed && canAttackFrom(state, unit, clicked)) {
    playerStrike(unit, clicked, null);
    return;
  }
  if (!unit.hasMoved && !unit.hasActed) {
    const reach = movementRange(state, unit);
    if (reach.has(`${x},${y}`) && !(x === unit.x && y === unit.y)) {
      playerMoveTo(unit, x, y);
      return;
    }
  }
  refreshView();
}

function allButtons() {
  if (state.screen === 'title') return titleButtons();
  if (state.screen === 'upgrade') return boonCards(state);
  if (state.screen === 'victory' || state.screen === 'defeat') return endButtons();
  return hudButtons(state);
}

const controller = {
  hover(px, py, tile) {
    state.hover = tile;
    view.hoverButton = null;
    for (const button of allButtons()) {
      if (px >= button.x && px <= button.x + button.w
        && py >= button.y && py <= button.y + button.h) {
        view.hoverButton = button.id;
      }
    }
    refreshView();
  },
  click(px, py, tile) {
    for (const button of allButtons()) {
      if (px >= button.x && px <= button.x + button.w
        && py >= button.y && py <= button.y + button.h) {
        if (button.enabled === false) return;
        pressButton(button.id);
        return;
      }
    }
    clickTile(tile.x, tile.y);
  },
  key(key) {
    const lower = key.toLowerCase();
    if (lower === 'h') { state.helpOpen = !state.helpOpen; return true; }
    if (lower === 'm') { pressButton('sound'); return true; }
    if (state.helpOpen) {
      if (key === 'Escape') state.helpOpen = false;
      return true;
    }
    if (state.screen === 'title') {
      if (key === 'Enter' || key === ' ') { beginCampaign(); return true; }
      return false;
    }
    if (state.screen === 'upgrade') {
      const index = ['1', '2', '3'].indexOf(key);
      if (index >= 0 && state.boonChoices[index]) {
        chooseBoon(state.boonChoices[index].id);
        return true;
      }
      return false;
    }
    if (state.screen === 'victory' || state.screen === 'defeat') {
      if (key === 'Enter' || key === ' ') { pressButton('restart'); return true; }
      return false;
    }
    if (state.screen !== 'battle') return false;
    const unit = activeUnit(state);
    const moves = {
      arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
      arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
    };
    if (moves[lower]) {
      view.showCursor = true;
      const [dx, dy] = moves[lower];
      state.cursor = {
        x: Math.max(0, Math.min(state.map.width - 1, state.cursor.x + dx)),
        y: Math.max(0, Math.min(state.map.height - 1, state.cursor.y + dy)),
      };
      state.hover = { ...state.cursor };
      refreshView();
      return true;
    }
    if (key === 'Enter') { clickTile(state.cursor.x, state.cursor.y); return true; }
    if (key === 'Tab') {
      view.showCursor = true;
      if (unit && unit.side === 'player') {
        const foes = livingUnits(state, 'enemy');
        const current = foes.findIndex((f) => f.x === state.cursor.x && f.y === state.cursor.y);
        const next = foes[(current + 1) % foes.length];
        if (next) {
          state.cursor = { x: next.x, y: next.y };
          state.hover = { ...state.cursor };
        }
      }
      refreshView();
      return true;
    }
    if (key === '1') { pressButton('attack'); return true; }
    if (key === '2') { pressButton('ability'); return true; }
    if (key === ' ') { pressButton('wait'); return true; }
    if (lower === 'u') { pressButton('undo'); return true; }
    if (key === 'Escape') {
      if (state.phase === 'target') {
        state.phase = 'move';
        state.pendingAbility = null;
        refreshView();
      }
      return true;
    }
    return false;
  },
};

attachInput(canvas, controller);

// Read-only verification handle: numbers a player can already see, plus the
// legal options for the active hero. No way to change the game through it.
window.__ninthFord = {
  snapshot() {
    const unit = activeUnit(state);
    const playerTurn = state.screen === 'battle' && unit && unit.side === 'player' && !busy;
    return {
      screen: state.screen,
      phase: state.phase,
      busy,
      battleIndex: state.battleIndex,
      round: state.round,
      activeId: state.activeId,
      queue: [...state.queue],
      queueIndex: state.queueIndex,
      units: state.units.map((u) => ({
        id: u.id, cls: u.cls, side: u.side, name: u.name, x: u.x, y: u.y,
        hp: u.hp, maxHp: u.maxHp, alive: u.alive, burn: u.burn, mark: u.mark,
        hasMoved: u.hasMoved, hasActed: u.hasActed, terrain: terrainAt(state, u.x, u.y),
      })),
      options: playerTurn && !unit.hasActed ? optionsFor(state, unit) : [],
      ability: playerTurn ? (abilityOf(unit)?.id || null) : null,
      abilityTargets: playerTurn && abilityOf(unit)
        ? abilityTargetsFrom(state, unit, abilityOf(unit).id).map((t) => t.id)
        : [],
      telegraph: state.telegraph
        ? { cx: state.telegraph.cx, cy: state.telegraph.cy, tiles: state.telegraph.tiles }
        : null,
      boonChoices: state.boonChoices.map((b) => b.id),
      boonsTaken: [...state.boonsTaken],
      stats: { ...state.stats, roundsPerBattle: [...state.stats.roundsPerBattle] },
      log: state.log.slice(-8),
      board: { x: BOARD_X, y: BOARD_Y, tile: TILE, width: state.map?.width, height: state.map?.height },
      buttons: allButtons().map((b) => ({
        id: b.id, x: b.x, y: b.y, w: b.w, h: b.h, enabled: b.enabled !== false,
      })),
      hash: stateHash(state),
    };
  },
  hash() {
    return stateHash(state);
  },
};

let lastFrame = performance.now();
function frame(now) {
  state.time = now / 1000;
  state.shake *= 0.86;
  if (state.shake < 0.05) state.shake = 0;
  ctx.save();
  drawBackdrop(ctx, state);
  if (state.screen === 'title') {
    drawTitle(ctx, state, view);
  } else if (state.screen === 'upgrade') {
    // Keep the won battlefield visible behind the boon choice.
    drawTurnOrder(ctx, state);
    drawBoard(ctx, state, view);
    drawHud(ctx, state, view);
    drawUpgrade(ctx, state, view);
  } else {
    drawTurnOrder(ctx, state);
    drawBoard(ctx, state, view);
    drawHud(ctx, state, view);
    if (state.screen === 'victory') drawEnd(ctx, state, view, true);
    if (state.screen === 'defeat') drawEnd(ctx, state, view, false);
  }
  if (state.helpOpen) drawHelp(ctx, state);
  ctx.restore();
  lastFrame = now;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
refreshView();
