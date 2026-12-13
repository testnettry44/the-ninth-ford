// maps.js — terrain rules and the three campaign battles. Maps are plain
// ASCII so a glance shows the river, the ford, the keep and the ruin field.

export const TERRAIN = {
  plain: { id: 'plain', name: 'Meadow', moveCost: 1, blurb: 'Open ground.' },
  forest: { id: 'forest', name: 'Forest', moveCost: 2, cover: 20, blurb: 'Cover: attackers suffer -20% to hit you. Costs 2 move.' },
  hill: { id: 'hill', name: 'Hill', moveCost: 2, blurb: 'High ground: +10% to hit, +1 range for ranged units. Costs 2 move.' },
  river: { id: 'river', name: 'River', moveCost: Infinity, blurb: 'Too deep to cross. Being shoved in deals 8 damage.' },
  ford: { id: 'ford', name: 'Ford', moveCost: 3, blurb: 'Shallow stones. Crossing costs 3 move.' },
  bridge: { id: 'bridge', name: 'Bridge', moveCost: 1, blurb: 'A plank bridge over the river.' },
  ruin: { id: 'ruin', name: 'Ruin wall', moveCost: Infinity, blocksSight: true, blurb: 'Broken wall. Blocks movement and line of sight.' },
  fort: { id: 'fort', name: 'Keep stone', moveCost: 1, defence: 2, heal: 4, blurb: '+2 defence and heals 4 HP when your turn starts here.' },
};

const GLYPHS = {
  '.': 'plain', F: 'forest', H: 'hill', '~': 'river',
  '=': 'ford', B: 'bridge', R: 'ruin', T: 'fort',
};

export const BATTLES = [
  {
    name: 'Battle 1 — The Ford at Dusk',
    objective: 'Defeat every raider crossing the river.',
    kind: 'rout',
    rows: [
      '..F...~..F...',
      '....H.B....F.',
      '.F....~...H..',
      '......~.F....',
      '..H...=....F.',
      '.F....=..R...',
      '......~......',
      '...F..~..H.F.',
      '.H....~......',
      '..F...~..F...',
    ],
    heroes: [[2, 3], [2, 5], [3, 4], [2, 4], [3, 6]],
    enemies: [
      ['raider', 10, 3], ['raider', 10, 6], ['spearman', 8, 4],
      ['crossbow', 11, 2], ['raider', 11, 7], ['hexer', 11, 5],
    ],
  },
  {
    name: 'Battle 2 — The Old Keep',
    objective: 'Break the raiders holding the keep stone.',
    kind: 'rout',
    rows: [
      'F....H...F...',
      '...F.....H.F.',
      '.H...R.R.....',
      '....R.T.R..F.',
      '..F...R....H.',
      '.....F.......',
      '.F..H....F...',
      '....R...R....',
      '..H....F...H.',
      'F.....H....F.',
    ],
    heroes: [[1, 8], [2, 7], [1, 9], [2, 9], [3, 8]],
    enemies: [
      ['spearman', 6, 3], ['raider', 8, 4], ['crossbow', 9, 2],
      ['brute', 7, 5], ['raider', 10, 6], ['hexer', 9, 7], ['crossbow', 11, 4],
    ],
  },
  {
    name: 'Battle 3 — Captain of the Reeds',
    objective: 'Defeat Captain Vess. Beware the red ruin-mark.',
    kind: 'boss',
    rows: [
      '..R...F...R..',
      '.F..H....F...',
      '....R..R.....',
      '.H....T...H..',
      '...F.....F...',
      '.R...F....R..',
      '.....H.......',
      '..F..R...F...',
      '.H.......H...',
      '....F...F....',
    ],
    heroes: [[1, 8], [2, 9], [1, 9], [2, 8], [3, 9]],
    enemies: [
      ['captain', 6, 3], ['spearman', 5, 4], ['spearman', 7, 4],
      ['crossbow', 9, 2], ['hexer', 3, 2], ['raider', 8, 5], ['raider', 4, 5],
    ],
  },
];

export function parseMap(battle) {
  const height = battle.rows.length;
  const width = battle.rows[0].length;
  const tiles = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      tiles.push(GLYPHS[battle.rows[y][x]] || 'plain');
    }
  }
  return { width, height, tiles, name: battle.name, objective: battle.objective, kind: battle.kind };
}

export const BOONS = [
  { id: 'vigor', name: 'Company Vigor', blurb: 'Every hero gains +6 max HP and heals 6.' },
  { id: 'sharpened', name: 'Sharpened Steel', blurb: 'Every hero gains +2 attack.' },
  { id: 'swift', name: 'Swift Boots', blurb: 'Every hero gains +1 movement.' },
  { id: 'warding', name: 'Warding Cloaks', blurb: 'Every hero gains +1 defence.' },
  { id: 'keen', name: 'Keen Eyes', blurb: 'Every hero gains +10% to hit.' },
  { id: 'rest', name: 'A Night of Rest', blurb: 'Every hero heals to full HP.' },
];
