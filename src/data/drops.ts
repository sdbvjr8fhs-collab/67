import type { ItemId } from './items';

export type DropTableId =
  | 'monster'
  | 'elite-slime'
  | 'razor-wolf'
  | 'arcane-wisp'
  | 'stone-golem'
  | 'boss';

export interface DropRule {
  itemId: ItemId;
  chance: number; // 0 ~ 1
  min: number;
  max: number;
}

export const DROP_TABLES: Record<DropTableId, DropRule[]> = {
  monster: [
    { itemId: 'gold', chance: 0.7, min: 5, max: 15 },
    { itemId: 'health-potion', chance: 0.3, min: 1, max: 1 },
    { itemId: 'instant-health-potion', chance: 0.18, min: 1, max: 1 },
    { itemId: 'mana-potion', chance: 0.15, min: 1, max: 1 },
    { itemId: 'berserk-potion', chance: 0.08, min: 1, max: 1 },
    { itemId: 'experience-potion', chance: 0.15, min: 1, max: 1 },
    { itemId: 'monster-tooth', chance: 0.3, min: 1, max: 2 },
    { itemId: 'enhance-stone', chance: 0.06, min: 1, max: 1 }
  ],
  'elite-slime': [
    { itemId: 'gold', chance: 1, min: 30, max: 60 },
    { itemId: 'monster-tooth', chance: 1, min: 2, max: 3 },
    { itemId: 'enhance-stone', chance: 0.4, min: 1, max: 1 },
    { itemId: 'arcane-core', chance: 0.15, min: 1, max: 1 },
    { itemId: 'golem-core', chance: 0.1, min: 1, max: 1 }
  ],
  'razor-wolf': [
    { itemId: 'gold', chance: 0.8, min: 8, max: 20 },
    { itemId: 'health-potion', chance: 0.25, min: 1, max: 1 },
    { itemId: 'instant-health-potion', chance: 0.2, min: 1, max: 1 },
    { itemId: 'wolf-fang', chance: 0.55, min: 1, max: 2 },
    { itemId: 'monster-tooth', chance: 0.3, min: 1, max: 1 },
    { itemId: 'enhance-stone', chance: 0.08, min: 1, max: 1 },
    { itemId: 'gale-fang-charm', chance: 0.03, min: 1, max: 1 }
  ],
  'arcane-wisp': [
    { itemId: 'gold', chance: 0.8, min: 12, max: 28 },
    { itemId: 'mana-potion', chance: 0.4, min: 1, max: 2 },
    { itemId: 'experience-potion', chance: 0.15, min: 1, max: 1 },
    { itemId: 'arcane-core', chance: 0.35, min: 1, max: 1 },
    { itemId: 'enhance-stone', chance: 0.1, min: 1, max: 1 },
    { itemId: 'wisp-orb', chance: 0.03, min: 1, max: 1 }
  ],
  'stone-golem': [
    { itemId: 'gold', chance: 1, min: 60, max: 110 },
    { itemId: 'monster-tooth', chance: 1, min: 2, max: 4 },
    { itemId: 'golem-core', chance: 0.8, min: 1, max: 2 },
    { itemId: 'enhance-stone', chance: 0.6, min: 1, max: 2 },
    { itemId: 'arcane-core', chance: 0.2, min: 1, max: 1 },
    { itemId: 'golem-plate', chance: 0.1, min: 1, max: 1 }
  ],
  boss: [
    { itemId: 'gold', chance: 1, min: 100, max: 200 },
    { itemId: 'health-potion', chance: 1, min: 1, max: 1 },
    { itemId: 'mana-potion', chance: 1, min: 2, max: 3 },
    { itemId: 'berserk-potion', chance: 1, min: 1, max: 2 },
    { itemId: 'monster-tooth', chance: 1, min: 4, max: 8 },
    { itemId: 'enhance-stone', chance: 1, min: 2, max: 4 },
    { itemId: 'abyss-heart', chance: 1, min: 1, max: 1 },
    { itemId: 'golem-core', chance: 1, min: 2, max: 3 },
    { itemId: 'arcane-core', chance: 0.5, min: 1, max: 2 },
    { itemId: 'golem-plate', chance: 0.25, min: 1, max: 1 },
    { itemId: 'abyss-crest', chance: 0.4, min: 1, max: 1 }
  ]
};
