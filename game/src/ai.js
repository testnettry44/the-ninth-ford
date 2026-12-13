// ai.js — enemy decision-making. Each raider scores every tile it can reach
// and every hero it could strike from there by expected value: kills first,
// wounded heroes next, cover and high ground valued, exposure to the
// company's next activations and the captain's own ruin-mark feared.

import { TERRAIN } from './maps.js';
import { livingUnits, unitById } from './state.js';
import { manhattan, movementRange, optionsFor, terrainAt } from './rules.js';

function destinationScore(state, unit, x, y) {
  let score = 0;
  const terrain = terrainAt(state, x, y);
  if (terrain === 'forest') score += 3;
  if (terrain === 'fort') score += 4;
  if (terrain === 'hill' && unit.rangeMax > 1) score += 3;
  if (terrain === 'ford') score -= 2;
  // Standing in the captain's ruin-mark is death; raiders scatter from it.
  if (state.telegraph && state.telegraph.tiles.some((t) => t.x === x && t.y === y)) score -= 40;
  // Exposure: heroes who can reach and strike this tile next activation.
  for (const hero of livingUnits(state, 'player')) {
    const reach = hero.move + hero.rangeMax;
    const distance = manhattan(hero.x, hero.y, x, y);
    if (distance <= reach) {
      score -= Math.max(0, hero.atk - unit.def) * 0.32;
      if (hero.hp > 0 && unit.hp <= hero.atk) score -= 4; // could be finished here
    }
  }
  return score;
}

function strikeScore(state, unit, attack) {
  const target = unitById(state, attack.targetId);
  const expected = (attack.hit / 100) * ((attack.dmgMin + attack.dmgMax) / 2);
  let score = expected * 2;
  if (attack.dmgMin >= target.hp) score += 30; // certain kill
  else if (attack.dmgMax >= target.hp) score += 14; // possible kill
  score += (1 - target.hp / target.maxHp) * 6; // focus the wounded
  if (target.cls === 'cleric' || target.cls === 'pyromancer') score += 3; // priority targets
  if (attack.counter) {
    const counterExpected = (attack.counter.hit / 100)
      * ((attack.counter.dmgMin + attack.counter.dmgMax) / 2);
    score -= counterExpected * 1.1;
    if (attack.counter.dmgMax >= unit.hp) score -= 12; // do not trade your life cheaply
  }
  return score;
}

// Returns a plan: { path, moveTo, targetId } — targetId null means wait.
export function planEnemyActivation(state, unit) {
  const options = optionsFor(state, unit);
  let best = null;
  let bestScore = -Infinity;
  for (const option of options) {
    const ground = destinationScore(state, unit, option.x, option.y);
    for (const attack of option.attacks) {
      const score = ground + strikeScore(state, unit, attack);
      if (score > bestScore) {
        bestScore = score;
        best = { path: option.path, moveTo: { x: option.x, y: option.y }, targetId: attack.targetId };
      }
    }
  }
  if (best && bestScore > -6) return best;

  // No worthwhile strike: advance toward the nearest hero, keeping to cover
  // and out of the ruin-mark. Ranged raiders hold their distance band.
  const heroes = livingUnits(state, 'player');
  let bestAdvance = null;
  let bestAdvanceScore = -Infinity;
  for (const option of options) {
    const nearest = Math.min(...heroes.map((h) => manhattan(h.x, h.y, option.x, option.y)));
    let score = -nearest * 2.6 + destinationScore(state, unit, option.x, option.y);
    if (unit.rangeMax > 1 && nearest < unit.rangeMin) score -= 8;
    if (option.x === unit.x && option.y === unit.y) score -= 1; // prefer to move
    if (score > bestAdvanceScore) {
      bestAdvanceScore = score;
      bestAdvance = { path: option.path, moveTo: { x: option.x, y: option.y }, targetId: null };
    }
  }
  if (bestAdvance) return bestAdvance;
  const reach = movementRange(state, unit);
  const stay = reach.get(`${unit.x},${unit.y}`);
  return { path: stay.path, moveTo: { x: unit.x, y: unit.y }, targetId: null };
}
