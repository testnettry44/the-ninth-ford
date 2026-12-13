// state.js — the whole game state in one plain object, campaign setup,
// battle setup, boons, and the read-only snapshot used to verify replays.

import { makeRng, hashString } from './rng.js';
import { BATTLES, BOONS, parseMap } from './maps.js';
import { CLASSES, HERO_NAMES, HERO_ORDER } from './units.js';

let nextUnitId = 1;

function makeUnit(cls, x, y, carry) {
  const base = CLASSES[cls];
  const unit = {
    id: nextUnitId++,
    cls,
    side: base.side,
    name: HERO_NAMES[cls] || base.name,
    x, y,
    maxHp: base.hp + (carry ? carry.bonusHp : 0),
    hp: base.hp + (carry ? carry.bonusHp : 0),
    atk: base.atk + (carry ? carry.bonusAtk : 0),
    def: base.def + (carry ? carry.bonusDef : 0),
    move: base.move + (carry ? carry.bonusMove : 0),
    hitBonus: carry ? carry.bonusHit : 0,
    rangeMin: base.rangeMin,
    rangeMax: base.rangeMax,
    speed: base.speed,
    alive: true,
    hasMoved: false,
    hasActed: false,
    movedFrom: null,
    burn: 0,
    mark: 0,
    telegraphCooldown: 0,
  };
  if (carry && carry.hp !== null) unit.hp = Math.min(unit.maxHp, carry.hp);
  return unit;
}

export function newCampaign(seed) {
  nextUnitId = 1;
  const state = {
    seed,
    rng: makeRng(seed),
    screen: 'title', // title | battle | upgrade | victory | defeat
    helpOpen: false,
    muted: false,
    battleIndex: 0,
    round: 1,
    map: null,
    units: [],
    queue: [],
    queueIndex: 0,
    activeId: null,
    phase: 'move', // move | target | anim | enemy | over
    pendingAbility: null, // null = basic attack, else ability id
    hover: { x: -1, y: -1 },
    cursor: { x: 0, y: 0 },
    log: [],
    boonsTaken: [],
    boonChoices: [],
    carry: {}, // hero cls -> persistent bonuses and hp between battles
    telegraph: null, // { tiles: [{x,y}], byId } boss ruin-mark
    winner: null,
    stats: {
      activations: 0, moves: 0, attacks: 0, hits: 0, misses: 0,
      damageDealt: 0, damageTaken: 0, kills: 0, heals: 0, roundsPerBattle: [],
    },
    floaters: [], // floating combat text, renderer-owned timing
    shake: 0,
    time: 0,
  };
  for (const cls of HERO_ORDER) {
    state.carry[cls] = { bonusHp: 0, bonusAtk: 0, bonusDef: 0, bonusMove: 0, bonusHit: 0, hp: null };
  }
  return state;
}

export function startBattle(state, battleIndex) {
  const battle = BATTLES[battleIndex];
  state.battleIndex = battleIndex;
  state.map = parseMap(battle);
  state.round = 1;
  state.enrageLevel = 0;
  state.units = [];
  state.telegraph = null;
  state.winner = null;
  state.pendingAbility = null;
  HERO_ORDER.forEach((cls, i) => {
    const [x, y] = battle.heroes[i];
    const unit = makeUnit(cls, x, y, state.carry[cls]);
    if (unit.hp <= 0) unit.hp = Math.ceil(unit.maxHp / 2); // fallen heroes return at half strength
    state.units.push(unit);
  });
  for (const [cls, x, y] of battle.enemies) {
    state.units.push(makeUnit(cls, x, y, null));
  }
  state.screen = 'battle';
  state.log = [`${battle.name}`, battle.objective];
  buildQueue(state);
}

export function buildQueue(state) {
  state.queue = state.units
    .filter((u) => u.alive)
    .sort((a, b) => b.speed - a.speed || a.id - b.id)
    .map((u) => u.id);
  state.queueIndex = 0;
}

export function unitById(state, id) {
  return state.units.find((u) => u.id === id) || null;
}

export function activeUnit(state) {
  return unitById(state, state.activeId);
}

export function livingUnits(state, side) {
  return state.units.filter((u) => u.alive && (!side || u.side === side));
}

export function saveCarry(state) {
  for (const unit of state.units) {
    if (unit.side !== 'player') continue;
    const carry = state.carry[unit.cls];
    carry.hp = unit.alive ? unit.hp : 0;
  }
}

export function offerBoons(state) {
  const pool = [...BOONS];
  const choices = [];
  while (choices.length < 3 && pool.length > 0) {
    const pick = Math.floor(state.rng.next() * pool.length);
    choices.push(pool.splice(pick, 1)[0]);
  }
  state.boonChoices = choices;
  state.screen = 'upgrade';
}

export function applyBoon(state, boonId) {
  state.boonsTaken.push(boonId);
  for (const cls of HERO_ORDER) {
    const carry = state.carry[cls];
    if (boonId === 'vigor') { carry.bonusHp += 6; if (carry.hp > 0) carry.hp += 6; }
    if (boonId === 'sharpened') carry.bonusAtk += 2;
    if (boonId === 'swift') carry.bonusMove += 1;
    if (boonId === 'warding') carry.bonusDef += 1;
    if (boonId === 'keen') carry.bonusHit += 10;
    if (boonId === 'rest') carry.hp = null; // null means full at battle start
  }
  if (boonId !== 'rest') {
    // A breather between battles: survivors recover half of missing HP.
    for (const cls of HERO_ORDER) {
      const carry = state.carry[cls];
      const maxHp = CLASSES[cls].hp + carry.bonusHp;
      if (carry.hp !== null && carry.hp > 0) {
        carry.hp = Math.min(maxHp, carry.hp + Math.ceil((maxHp - carry.hp) / 2));
      }
    }
  }
}

export function pushLog(state, line) {
  state.log.push(line);
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}

// Canonical text of everything that decides the battle, for replay checks.
export function canonicalState(state) {
  const units = state.units
    .map((u) => [u.id, u.cls, u.x, u.y, u.hp, u.alive ? 1 : 0, u.burn, u.mark].join(','))
    .join(';');
  return [
    state.screen, state.battleIndex, state.round, state.activeId,
    state.queue.join('.'), state.queueIndex, state.rng.state, units,
    state.boonsTaken.join('.'),
  ].join('|');
}

export function stateHash(state) {
  return hashString(canonicalState(state));
}
