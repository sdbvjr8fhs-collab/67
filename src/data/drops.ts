import type { ItemId } from './items';

export type DropTableId = 'monster' | 'boss';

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
  boss: [
    { itemId: 'gold', chance: 1, min: 100, max: 200 },
    { itemId: 'health-potion', chance: 1, min: 1, max: 1 },
    { itemId: 'mana-potion', chance: 1, min: 2, max: 3 },
    { itemId: 'berserk-potion', chance: 1, min: 1, max: 2 },
    { itemId: 'monster-tooth', chance: 1, min: 4, max: 8 },
    { itemId: 'enhance-stone', chance: 1, min: 2, max: 4 }
  ]
};
