// rules.js — the tactics engine: movement ranges, line of sight, hit and
// damage previews with named modifiers, attack and ability resolution,
// status effects, pushes, the boss ruin-mark, and the initiative queue.

import { TERRAIN } from './maps.js';
import { ABILITIES, CLASSES } from './units.js';
import {
  activeUnit, buildQueue, livingUnits, offerBoons, pushLog, saveCarry, unitById,
} from './state.js';

export function inBounds(state, x, y) {
  return x >= 0 && y >= 0 && x < state.map.width && y < state.map.height;
}

export function terrainAt(state, x, y) {
  if (!inBounds(state, x, y)) return 'ruin';
  return state.map.tiles[y * state.map.width + x];
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

// Ranged units on a hill reach one tile farther.
export function effectiveRangeMax(state, unit, fromX = unit.x, fromY = unit.y) {
  const hillBonus = unit.rangeMax > 1 && terrainAt(state, fromX, fromY) === 'hill' ? 1 : 0;
  return unit.rangeMax + hillBonus;
}

// Breadth-first movement: terrain costs, enemies block, allies may be passed
// through but not stopped on. Returns a Map keyed "x,y" with cost and path.
export function movementRange(state, unit) {
  const result = new Map();
  const startKey = `${unit.x},${unit.y}`;
  result.set(startKey, { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] });
  const frontier = [{ x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] }];
  while (frontier.length > 0) {
    frontier.sort((a, b) => a.cost - b.cost);
    const current = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      if (!inBounds(state, nx, ny)) continue;
      const terrain = TERRAIN[terrainAt(state, nx, ny)];
      if (!Number.isFinite(terrain.moveCost)) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = current.cost + terrain.moveCost;
      if (cost > unit.move) continue;
      const key = `${nx},${ny}`;
      const known = result.get(key);
      if (known && known.cost <= cost) continue;
      const entry = { x: nx, y: ny, cost, path: [...current.path, { x: nx, y: ny }] };
      result.set(key, entry);
      frontier.push(entry);
    }
  }
  // Tiles occupied by allies are pass-through only, never a destination.
  for (const [key, entry] of result) {
    const occupant = unitAt(state, entry.x, entry.y);
    if (occupant && occupant.id !== unit.id) result.delete(key);
  }
  return result;
}

// Ruin walls block sight; forest and hills do not. Endpoints never block.
export function hasLineOfSight(state, x0, y0, x1, y1) {
  let x = x0;
  let y = y0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const stepX = x0 < x1 ? 1 : -1;
  const stepY = y0 < y1 ? 1 : -1;
  let error = dx - dy;
  while (x !== x1 || y !== y1) {
    const doubled = 2 * error;
    if (doubled > -dy) { error -= dy; x += stepX; }
    if (doubled < dx) { error += dx; y += stepY; }
    if (x === x1 && y === y1) break;
    if (TERRAIN[terrainAt(state, x, y)].blocksSight) return false;
  }
  return true;
}

// A defender is flanked when two of the attacker's side stand beside it, or
// when the Scout strikes — she always finds the blind side.
export function isFlanked(state, attacker, defender) {
  if (attacker.cls === 'scout') return manhattan(attacker.x, attacker.y, defender.x, defender.y) === 1;
  if (manhattan(attacker.x, attacker.y, defender.x, defender.y) !== 1) return false;
  let adjacentAllies = 1; // the attacker itself, at the position being previewed
  for (const unit of state.units) {
    if (!unit.alive || unit.side !== attacker.side || unit.id === attacker.id) continue;
    if (manhattan(unit.x, unit.y, defender.x, defender.y) === 1) adjacentAllies++;
  }
  return adjacentAllies >= 2;
}

function defenceOf(state, unit) {
  const terrain = TERRAIN[terrainAt(state, unit.x, unit.y)];
  return unit.def + (terrain.defence || 0);
}

// The full preview a player sees before committing: hit chance, damage
// range, crit, every modifier spelled out, and the counterattack if any.
export function attackPreview(state, attacker, defender, abilityId = null, fromX = attacker.x, fromY = attacker.y) {
  const mods = [];
  let hit = 85 + (attacker.hitBonus || 0);
  if (attacker.hitBonus) mods.push({ label: 'Keen Eyes', value: attacker.hitBonus });
  const distance = manhattan(fromX, fromY, defender.x, defender.y);
  if (terrainAt(state, fromX, fromY) === 'hill' && distance > 1) {
    hit += 10;
    mods.push({ label: 'High ground', value: 10 });
  }
  const cover = TERRAIN[terrainAt(state, defender.x, defender.y)].cover || 0;
  if (cover && distance > 1) {
    hit -= cover;
    mods.push({ label: 'Forest cover', value: -cover });
  }
  const flanked = isFlanked(state, { ...attacker, x: fromX, y: fromY }, defender);
  if (flanked) {
    hit += 15;
    mods.push({ label: 'Flank', value: 15 });
  }
  if (defender.mark > 0) {
    hit += 15;
    mods.push({ label: 'Marked prey', value: 15 });
  }
  hit = Math.max(5, Math.min(100, hit));

  let base = attacker.atk - defenceOf(state, defender);
  if (abilityId === 'shieldBash') base = Math.round(base * 0.6);
  if (abilityId === 'volley') base = Math.round(base * 0.7);
  if (abilityId === 'emberBlast') base = attacker.atk - Math.floor(defenceOf(state, defender) / 2);
  if (flanked) base += 3;
  if (defender.mark > 0) base += 2;
  const dmgMin = Math.max(1, base - 2);
  const dmgMax = Math.max(1, base + 2);
  const crit = flanked && attacker.cls === 'scout' ? 25 : 10;

  let counter = null;
  if (!abilityId && defender.alive) {
    const backDistance = manhattan(defender.x, defender.y, fromX, fromY);
    const inBand = backDistance >= defender.rangeMin
      && backDistance <= effectiveRangeMax(state, defender);
    if (inBand && hasLineOfSight(state, defender.x, defender.y, fromX, fromY)) {
      const counterPreview = attackPreview(state, defender, { ...attacker, x: fromX, y: fromY }, 'counter');
      counter = { hit: counterPreview.hit, dmgMin: counterPreview.dmgMin, dmgMax: counterPreview.dmgMax };
    }
  }
  return { hit, dmgMin, dmgMax, crit, mods, counter, flanked };
}

export function canAttackFrom(state, attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  if (!defender.alive || defender.side === attacker.side) return false;
  const distance = manhattan(fromX, fromY, defender.x, defender.y);
  if (distance < attacker.rangeMin || distance > effectiveRangeMax(state, attacker, fromX, fromY)) return false;
  return hasLineOfSight(state, fromX, fromY, defender.x, defender.y);
}

export function abilityTargetsFrom(state, unit, abilityId, fromX = unit.x, fromY = unit.y) {
  const ability = ABILITIES[abilityId];
  if (!ability) return [];
  const targets = [];
  for (const other of state.units) {
    if (!other.alive) continue;
    if (ability.kind === 'enemy' && other.side === unit.side) continue;
    if (ability.kind === 'ally' && other.side !== unit.side) continue;
    const distance = manhattan(fromX, fromY, other.x, other.y);
    if (distance < ability.rangeMin || distance > ability.rangeMax) continue;
    if (distance > 0 && !hasLineOfSight(state, fromX, fromY, other.x, other.y)) continue;
    targets.push(other);
  }
  return targets;
}

export function blastTiles(state, cx, cy) {
  const tiles = [];
  for (let y = cy - 1; y <= cy + 1; y++) {
    for (let x = cx - 1; x <= cx + 1; x++) {
      if (inBounds(state, x, y)) tiles.push({ x, y });
    }
  }
  return tiles;
}

function addFloater(state, x, y, text, color, heavy = false) {
  state.floaters.push({ x, y, text, color, heavy, born: state.time });
  if (state.floaters.length > 24) state.floaters.splice(0, state.floaters.length - 24);
}

function dealDamage(state, source, target, amount, events, note = '') {
  target.hp -= amount;
  if (source && source.side === 'player' && target.side === 'enemy') state.stats.damageDealt += amount;
  if (source && source.side === 'enemy' && target.side === 'player') state.stats.damageTaken += amount;
  events.push({ type: 'damage', unitId: target.id, amount, x: target.x, y: target.y });
  addFloater(state, target.x, target.y, `-${amount}`, target.side === 'player' ? '#ff8a7a' : '#ffd76a', amount >= 12);
  if (amount >= 12) state.shake = Math.max(state.shake, 5);
  if (target.hp <= 0 && target.alive) {
    target.hp = 0;
    target.alive = false;
    target.burn = 0;
    target.mark = 0;
    if (source && source.side === 'player') state.stats.kills++;
    events.push({ type: 'death', unitId: target.id, x: target.x, y: target.y });
    addFloater(state, target.x, target.y, 'FALLEN', '#ffffff', true);
    pushLog(state, `${target.name} falls${note}.`);
    if (state.telegraph && state.telegraph.byId === target.id) state.telegraph = null;
  }
}

// One strike with hit roll, crit, miss reason and optional counterattack.
export function resolveStrike(state, attacker, defender, abilityId = null, allowCounter = true) {
  const events = [];
  const preview = attackPreview(state, attacker, defender, abilityId);
  state.stats.attacks++;
  if (!state.rng.chance(preview.hit)) {
    state.stats.misses++;
    const worst = preview.mods.filter((m) => m.value < 0).sort((a, b) => a.value - b.value)[0];
    const reason = worst ? worst.label.toLowerCase() : 'dodged';
    events.push({ type: 'miss', unitId: defender.id, x: defender.x, y: defender.y, reason });
    addFloater(state, defender.x, defender.y, `Miss — ${reason}`, '#cfd8e3');
    pushLog(state, `${attacker.name} misses ${defender.name} (${reason}, ${preview.hit}% to hit).`);
    return events;
  }
  state.stats.hits++;
  let damage = state.rng.int(preview.dmgMin, preview.dmgMax);
  const crit = state.rng.chance(preview.crit);
  if (crit) damage = Math.floor(damage * 1.5);
  pushLog(state, `${attacker.name} hits ${defender.name} for ${damage}${crit ? ' — CRITICAL' : ''}.`);
  if (crit) addFloater(state, defender.x, defender.y, 'CRIT!', '#ffdf6b', true);
  dealDamage(state, attacker, defender, damage, events);
  if (defender.alive && attacker.cls === 'hexer' && !abilityId) {
    defender.burn = Math.max(defender.burn, 2);
    pushLog(state, `${defender.name} is set burning.`);
    addFloater(state, defender.x, defender.y, 'BURNING', '#ff9a3c');
  }
  if (defender.alive && (abilityId === 'shieldBash' || (attacker.cls === 'brute' && !abilityId))) {
    events.push(...resolvePush(state, attacker, defender));
  }
  if (allowCounter && !abilityId && defender.alive && preview.counter) {
    pushLog(state, `${defender.name} counterattacks!`);
    events.push(...resolveStrike(state, defender, attacker, 'counter', false));
  }
  return events;
}

// Shove the defender one tile away from the attacker; hazards punish.
export function resolvePush(state, attacker, defender) {
  const events = [];
  const dx = Math.sign(defender.x - attacker.x);
  const dy = Math.sign(defender.y - attacker.y);
  const nx = defender.x + dx;
  const ny = defender.y + dy;
  const terrain = terrainAt(state, nx, ny);
  if (!inBounds(state, nx, ny) || terrain === 'ruin') {
    pushLog(state, `${defender.name} is slammed into stone (+4).`);
    dealDamage(state, attacker, defender, 4, events);
  } else if (terrain === 'river') {
    pushLog(state, `${defender.name} is shoved toward the river and clings to the bank (+8).`);
    dealDamage(state, attacker, defender, 8, events);
  } else if (unitAt(state, nx, ny)) {
    const other = unitAt(state, nx, ny);
    pushLog(state, `${defender.name} crashes into ${other.name} (+2 each).`);
    dealDamage(state, attacker, defender, 2, events);
    if (other.alive) dealDamage(state, attacker, other, 2, events);
  } else {
    defender.x = nx;
    defender.y = ny;
    events.push({ type: 'push', unitId: defender.id, x: nx, y: ny });
    pushLog(state, `${defender.name} is shoved back.`);
  }
  return events;
}

// Resolve a class ability aimed at a unit (bash, volley, mend, mark).
export function resolveAbilityOnUnit(state, unit, abilityId, target) {
  const events = [];
  if (abilityId === 'shieldBash') {
    events.push(...resolveStrike(state, unit, target, 'shieldBash', false));
  } else if (abilityId === 'volley') {
    const splashed = livingUnits(state, target.side)
      .filter((u) => u.id === target.id || manhattan(u.x, u.y, target.x, target.y) === 1);
    pushLog(state, `${unit.name} looses a volley over ${target.name}.`);
    for (const victim of splashed) {
      if (victim.alive) events.push(...resolveStrike(state, unit, victim, 'volley', false));
    }
  } else if (abilityId === 'mend') {
    const healed = Math.min(15, target.maxHp - target.hp);
    target.hp += healed;
    state.stats.heals++;
    events.push({ type: 'heal', unitId: target.id, amount: healed, x: target.x, y: target.y });
    addFloater(state, target.x, target.y, `+${healed}`, '#8fe388');
    pushLog(state, `${unit.name} mends ${target.name} for ${healed} HP.`);
  } else if (abilityId === 'mark') {
    target.mark = 2;
    events.push({ type: 'mark', unitId: target.id, x: target.x, y: target.y });
    addFloater(state, target.x, target.y, 'MARKED', '#c9a8ff');
    pushLog(state, `${unit.name} marks ${target.name} — the company strikes truer.`);
  }
  return events;
}

// Ember Blast aimed at a tile: everyone in the 3x3 burns, friend or foe.
export function resolveBlastOnTile(state, unit, cx, cy) {
  const events = [];
  pushLog(state, `${unit.name} calls down an ember blast.`);
  for (const tile of blastTiles(state, cx, cy)) {
    const victim = unitAt(state, tile.x, tile.y);
    if (!victim) continue;
    const preview = attackPreview(state, unit, victim, 'emberBlast');
    state.stats.attacks++;
    if (!state.rng.chance(preview.hit)) {
      state.stats.misses++;
      addFloater(state, victim.x, victim.y, 'Miss — cover', '#cfd8e3');
      pushLog(state, `${victim.name} ducks the blast.`);
      continue;
    }
    state.stats.hits++;
    const damage = state.rng.int(preview.dmgMin, preview.dmgMax);
    pushLog(state, `Embers scorch ${victim.name} for ${damage}.`);
    dealDamage(state, unit, victim, damage, events);
    if (victim.alive) {
      victim.burn = Math.max(victim.burn, 2);
      addFloater(state, victim.x, victim.y, 'BURNING', '#ff9a3c');
    }
  }
  state.shake = Math.max(state.shake, 6);
  return events;
}

export function moveUnit(state, unit, x, y) {
  if (unit.x === x && unit.y === y) return;
  unit.movedFrom = { x: unit.x, y: unit.y };
  unit.x = x;
  unit.y = y;
  unit.hasMoved = true;
  state.stats.moves++;
}

export function undoMove(state, unit) {
  if (!unit.movedFrom || unit.hasActed) return false;
  unit.x = unit.movedFrom.x;
  unit.y = unit.movedFrom.y;
  unit.movedFrom = null;
  unit.hasMoved = false;
  return true;
}

// Returns 'player', 'enemy' or null; on a decided battle, moves the campaign
// to the upgrade choice, victory or defeat screen.
export function checkBattleEnd(state) {
  if (state.screen !== 'battle') return state.winner;
  const heroesAlive = livingUnits(state, 'player').length;
  const foesAlive = livingUnits(state, 'enemy').length;
  const bossAlive = state.units.some((u) => u.alive && CLASSES[u.cls].boss);
  let winner = null;
  if (heroesAlive === 0) winner = 'enemy';
  else if (state.map.kind === 'boss' && !bossAlive) winner = 'player';
  else if (foesAlive === 0) winner = 'player';
  if (!winner) return null;
  state.winner = winner;
  state.phase = 'over';
  state.stats.roundsPerBattle.push(state.round);
  if (winner === 'enemy') {
    state.screen = 'defeat';
    pushLog(state, 'The company is broken at the ford.');
  } else {
    saveCarry(state);
    if (state.battleIndex >= 2) {
      state.screen = 'victory';
      pushLog(state, 'Captain Vess falls. The ninth ford holds.');
    } else {
      pushLog(state, 'The crossing is yours. Choose a boon for the company.');
      offerBoons(state);
    }
  }
  return winner;
}

// Start-of-activation effects: burn ticks, keep-stone healing, the boss
// ruin-mark falling, then control passes to the player or the AI.
export function beginActivation(state) {
  const events = [];
  let guard = 0;
  while (guard++ < 40) {
    if (state.queueIndex >= state.queue.length) {
      state.round++;
      buildQueue(state);
      pushLog(state, `— Round ${state.round} —`);
      // Anti-stall pressure: from round 8 the raiders grow bold, +1 attack
      // every two rounds, so no battle can drag forever.
      const enrage = state.round >= 8 ? Math.floor((state.round - 8) / 2) + 1 : 0;
      if (enrage > (state.enrageLevel || 0)) {
        state.enrageLevel = enrage;
        for (const foe of livingUnits(state, 'enemy')) foe.atk += 1;
        pushLog(state, 'The raiders grow bold: +1 attack!');
      }
    }
    const unit = unitById(state, state.queue[state.queueIndex]);
    if (!unit || !unit.alive) {
      state.queueIndex++;
      continue;
    }
    state.activeId = unit.id;
    unit.hasMoved = false;
    unit.hasActed = false;
    unit.movedFrom = null;
    state.pendingAbility = null;
    state.stats.activations++;

    if (unit.burn > 0) {
      unit.burn--;
      pushLog(state, `${unit.name} burns for 3.`);
      dealDamage(state, null, unit, 3, events);
      if (!unit.alive) {
        if (checkBattleEnd(state)) return events;
        state.queueIndex++;
        continue;
      }
    }
    const terrain = TERRAIN[terrainAt(state, unit.x, unit.y)];
    if (terrain.heal && unit.hp < unit.maxHp) {
      const healed = Math.min(terrain.heal, unit.maxHp - unit.hp);
      unit.hp += healed;
      addFloater(state, unit.x, unit.y, `+${healed}`, '#8fe388');
      pushLog(state, `The keep stone restores ${unit.name} (+${healed}).`);
    }
    if (CLASSES[unit.cls].boss && state.telegraph && state.telegraph.byId === unit.id) {
      pushLog(state, 'The ruin-mark falls!');
      for (const tile of state.telegraph.tiles) {
        const victim = unitAt(state, tile.x, tile.y);
        if (victim && victim.id !== unit.id) {
          pushLog(state, `Ruin-fire hits ${victim.name} for 9.`);
          dealDamage(state, unit, victim, 9, events);
        }
      }
      state.telegraph = null;
      unit.telegraphCooldown = 2;
      state.shake = Math.max(state.shake, 7);
      if (checkBattleEnd(state)) return events;
    }
    if (unit.mark > 0) unit.mark--;
    if (unit.telegraphCooldown > 0) unit.telegraphCooldown--;
    state.phase = unit.side === 'player' ? 'move' : 'enemy';
    state.cursor = { x: unit.x, y: unit.y };
    return events;
  }
  return events;
}

export function endActivation(state) {
  const unit = activeUnit(state);
  if (unit) {
    unit.hasActed = true;
    // The captain paints his ruin-mark at the end of his activation, a full
    // round before it falls, so the company can scatter.
    if (CLASSES[unit.cls].boss && unit.alive && !state.telegraph && unit.telegraphCooldown === 0) {
      const mark = chooseTelegraph(state, unit);
      if (mark) {
        state.telegraph = mark;
        pushLog(state, 'Captain Vess paints a red ruin-mark — move out of it!');
      }
    }
  }
  if (checkBattleEnd(state)) return;
  state.queueIndex++;
  beginActivation(state);
}

export function chooseTelegraph(state, boss) {
  let best = null;
  let bestScore = 0;
  for (let cy = 0; cy < state.map.height; cy++) {
    for (let cx = 0; cx < state.map.width; cx++) {
      if (manhattan(boss.x, boss.y, cx, cy) > 6) continue;
      let score = 0;
      for (const tile of blastTiles(state, cx, cy)) {
        const victim = unitAt(state, tile.x, tile.y);
        if (!victim || victim.id === boss.id) continue;
        score += victim.side === 'player' ? 9 + (victim.hp <= 9 ? 20 : 0) : -9;
      }
      if (score > bestScore) {
        bestScore = score;
        best = { tiles: blastTiles(state, cx, cy), byId: boss.id, cx, cy };
      }
    }
  }
  return bestScore >= 9 ? best : null;
}

// Every legal move-and-strike combination for a unit, with previews. Used by
// the enemy AI and by the verification snapshot.
export function optionsFor(state, unit) {
  const options = [];
  const reach = movementRange(state, unit);
  for (const spot of reach.values()) {
    const attacks = [];
    for (const foe of livingUnits(state, unit.side === 'player' ? 'enemy' : 'player')) {
      if (canAttackFrom(state, unit, foe, spot.x, spot.y)) {
        const preview = attackPreview(state, unit, foe, null, spot.x, spot.y);
        attacks.push({
          targetId: foe.id, hit: preview.hit,
          dmgMin: preview.dmgMin, dmgMax: preview.dmgMax,
          counter: preview.counter,
        });
      }
    }
    options.push({ x: spot.x, y: spot.y, cost: spot.cost, path: spot.path, attacks });
  }
  return options;
}
