export type ItemId = 'health-potion' | 'mana-potion' | 'enhance-stone' | 'gold';

export type ItemShape = 'potion' | 'stone' | 'coin';

export interface ConsumableEffect {
  hp?: number;
  mp?: number;
  cooldown: number; // 毫秒
}

export interface ItemDefinition {
  id: ItemId;
  name: string;
  description: string;
  color: number;
  shape: ItemShape;
  hotkey?: string; // 道具欄上顯示的快捷鍵
  consumable?: ConsumableEffect;
}

export const ITEM_IDS: ItemId[] = ['health-potion', 'mana-potion', 'enhance-stone', 'gold'];

export const ITEMS: Record<ItemId, ItemDefinition> = {
  'health-potion': {
    id: 'health-potion',
    name: '生命藥水',
    description: '恢復 30 點生命值。',
    color: 0xe74c3c,
    shape: 'potion',
    hotkey: '1',
    consumable: { hp: 30, cooldown: 5000 }
  },
  'mana-potion': {
    id: 'mana-potion',
    name: '魔力藥水',
    description: '恢復 35 點魔力值。',
    color: 0x3498db,
    shape: 'potion',
    hotkey: '2',
    consumable: { mp: 35, cooldown: 3000 }
  },
  'enhance-stone': {
    id: 'enhance-stone',
    name: '強化材料',
    description: '可用於強化裝備的材料。',
    color: 0x9b59b6,
    shape: 'stone'
  },
  gold: {
    id: 'gold',
    name: '金幣',
    description: '冒險途中收集的通用貨幣。',
    color: 0xf1c40f,
    shape: 'coin'
  }
};

// 新遊戲的初始道具（方便實測）
export const INITIAL_INVENTORY: Partial<Record<ItemId, number>> = {
  'health-potion': 3,
  'mana-potion': 3,
  gold: 100
};
