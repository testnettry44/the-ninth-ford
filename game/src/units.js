// units.js — every class in the game: the five banner-company heroes, the
// raider kinds they face, and the boss captain. Stats, ranges, abilities and
// the colours the renderer paints their silhouettes with.

export const ABILITIES = {
  shieldBash: {
    id: 'shieldBash', name: 'Shield Bash', kind: 'enemy', rangeMin: 1, rangeMax: 1,
    blurb: 'Shove the foe one tile. Rivers and walls hurt.',
  },
  volley: {
    id: 'volley', name: 'Volley', kind: 'enemy', rangeMin: 2, rangeMax: 3,
    blurb: 'Arrows hit the target and foes beside it.',
  },
  emberBlast: {
    id: 'emberBlast', name: 'Ember Blast', kind: 'tile', rangeMin: 2, rangeMax: 3,
    blurb: 'A 3x3 burst of fire. Burns friend and foe.',
  },
  mend: {
    id: 'mend', name: 'Mend', kind: 'ally', rangeMin: 0, rangeMax: 2,
    blurb: 'Restore 15 HP to an ally or yourself.',
  },
  mark: {
    id: 'mark', name: 'Mark Prey', kind: 'enemy', rangeMin: 1, rangeMax: 3,
    blurb: '+15% to be hit, +2 damage taken, 2 rounds.',
  },
};

export const CLASSES = {
  knight: {
    id: 'knight', name: 'Knight', side: 'player', hp: 38, move: 4, atk: 12, def: 4,
    rangeMin: 1, rangeMax: 1, speed: 5, ability: 'shieldBash',
    weapon: 'sword', cloak: '#3f6fb5', trim: '#d9b45b', skin: '#e8b98d',
    blurb: 'Armoured anchor. Shield Bash shoves foes into rivers and walls.',
  },
  archer: {
    id: 'archer', name: 'Archer', side: 'player', hp: 25, move: 4, atk: 11, def: 1,
    rangeMin: 2, rangeMax: 3, speed: 7, ability: 'volley',
    weapon: 'bow', cloak: '#4d8a4f', trim: '#e5d9a0', skin: '#c98a5e',
    blurb: 'Longbow at range 2-3. Volley splashes clustered foes. Hills extend range.',
  },
  pyromancer: {
    id: 'pyromancer', name: 'Pyromancer', side: 'player', hp: 23, move: 3, atk: 13, def: 0,
    rangeMin: 2, rangeMax: 3, speed: 4, ability: 'emberBlast',
    weapon: 'staff', cloak: '#b5502e', trim: '#f2a541', skin: '#e8b98d',
    blurb: 'Ember Blast burns a 3x3 area. Fragile — keep her behind the line.',
  },
  cleric: {
    id: 'cleric', name: 'Cleric', side: 'player', hp: 27, move: 4, atk: 9, def: 2,
    rangeMin: 1, rangeMax: 2, speed: 6, ability: 'mend',
    weapon: 'mace', cloak: '#e8e0c8', trim: '#c9a227', skin: '#8a5a3b',
    blurb: 'Mend keeps the company standing. Smite reaches two tiles.',
  },
  scout: {
    id: 'scout', name: 'Scout', side: 'player', hp: 27, move: 6, atk: 10, def: 1,
    rangeMin: 1, rangeMax: 1, speed: 9, ability: 'mark',
    weapon: 'daggers', cloak: '#5b4a8a', trim: '#b8a8e8', skin: '#e8b98d',
    blurb: 'Fastest blade. Marks prey for the company; always strikes as a flank.',
  },
  raider: {
    id: 'raider', name: 'Raider', side: 'enemy', hp: 18, move: 4, atk: 8, def: 1,
    rangeMin: 1, rangeMax: 1, speed: 6, ability: null,
    weapon: 'axe', cloak: '#7a3b3b', trim: '#c8c8c8', skin: '#c98a5e',
    blurb: 'River raider with a hand axe.',
  },
  spearman: {
    id: 'spearman', name: 'Spearman', side: 'enemy', hp: 22, move: 4, atk: 8, def: 3,
    rangeMin: 1, rangeMax: 1, speed: 4, ability: null,
    weapon: 'spear', cloak: '#6b5a3e', trim: '#d9b45b', skin: '#8a5a3b',
    blurb: 'Braced spear: counters hard. Shoot him or flank him.',
  },
  crossbow: {
    id: 'crossbow', name: 'Crossbow', side: 'enemy', hp: 17, move: 4, atk: 9, def: 0,
    rangeMin: 2, rangeMax: 3, speed: 5, ability: null,
    weapon: 'crossbow', cloak: '#4a4a55', trim: '#a33b3b', skin: '#e8b98d',
    blurb: 'Bolts from range 2-3. Forest cover blunts him.',
  },
  brute: {
    id: 'brute', name: 'Brute', side: 'enemy', hp: 27, move: 3, atk: 11, def: 2,
    rangeMin: 1, rangeMax: 1, speed: 3, ability: null,
    weapon: 'club', cloak: '#54443a', trim: '#8a7a5a', skin: '#a8764e',
    blurb: 'Huge and slow. His hits shove you a tile.',
  },
  hexer: {
    id: 'hexer', name: 'Hexer', side: 'enemy', hp: 17, move: 4, atk: 8, def: 0,
    rangeMin: 2, rangeMax: 2, speed: 7, ability: null,
    weapon: 'wand', cloak: '#3b2e4a', trim: '#7fd4c1', skin: '#d8c8b0',
    blurb: 'Hex bolts set you burning for two rounds.',
  },
  captain: {
    id: 'captain', name: 'Captain Vess', side: 'enemy', hp: 45, move: 4, atk: 12, def: 3,
    rangeMin: 1, rangeMax: 1, speed: 6, ability: null, boss: true,
    weapon: 'greatsword', cloak: '#2e2e3a', trim: '#d43b3b', skin: '#c98a5e',
    blurb: 'Raider captain. Paints a 3x3 ruin-mark a round before it falls.',
  },
};

export const HERO_NAMES = {
  knight: 'Ser Branna',
  archer: 'Tomas Reed',
  pyromancer: 'Ilya Ember',
  cleric: 'Mother Senn',
  scout: 'Wren Quick',
};

export const HERO_ORDER = ['knight', 'archer', 'pyromancer', 'cleric', 'scout'];

export function classOf(unit) {
  return CLASSES[unit.cls];
}

export function abilityOf(unit) {
  const id = CLASSES[unit.cls].ability;
  return id ? ABILITIES[id] : null;
}
