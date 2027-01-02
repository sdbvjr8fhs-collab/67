export type ItemId = 'health-potion' | 'instant-health-potion' | 'mana-potion' | 'berserk-potion'
  | 'enhance-stone' | 'monster-tooth' | 'gold' | 'beginner-sword' | 'iron-sword'
  | 'leather-armor' | 'iron-shield' | 'vitality-charm';

export type ItemShape = 'potion' | 'stone' | 'coin' | 'weapon' | 'armor' | 'charm';
export type ItemRarity = 'common' | 'uncommon' | 'rare';
export type ItemCategory = 'consumable' | 'material' | 'loot' | 'currency' | 'equipment';
export type EquipmentSlot = 'weapon' | 'armor' | 'offhand' | 'accessory';

export interface ConsumableEffect {
  kind: 'health' | 'mana' | 'buff';
  hp?: number;
  mp?: number;
  regen?: { duration: number; potency: number; tickInterval: number };
  statuses?: Array<{ type: 'attack-up'; duration: number; potency: number }>;
  cooldown: number;
}

export interface EquipmentStats {
  attack?: number;
  defense?: number;
  maxHp?: number;
}

export interface ItemDefinition {
  id: ItemId;
  name: string;
  description: string;
  color: number;
  shape: ItemShape;
  rarity: ItemRarity;
  category: ItemCategory;
  sellPrice: number;
  hotkey?: string;
  consumable?: ConsumableEffect;
  equipmentSlot?: EquipmentSlot;
  equipmentStats?: EquipmentStats;
}

export const ITEM_IDS: ItemId[] = [
  'health-potion', 'instant-health-potion', 'mana-potion', 'berserk-potion',
  'enhance-stone', 'monster-tooth', 'beginner-sword', 'iron-sword',
  'leather-armor', 'iron-shield', 'vitality-charm', 'gold'
];

export const ITEMS: Record<ItemId, ItemDefinition> = {
  'health-potion': {
    id: 'health-potion', name: '持續回復血瓶', description: '5 秒內每秒恢復 6 HP，共恢復 30 HP。',
    color: 0x2ecc71, shape: 'potion', rarity: 'common', category: 'consumable', sellPrice: 12, hotkey: '1',
    consumable: { kind: 'health', regen: { duration: 5000, potency: 6, tickInterval: 1000 }, cooldown: 5000 }
  },
  'instant-health-potion': {
    id: 'instant-health-potion', name: '瞬間回復血瓶', description: '立即恢復 20 HP。',
    color: 0xff7675, shape: 'potion', rarity: 'common', category: 'consumable', sellPrice: 15, hotkey: '2',
    consumable: { kind: 'health', hp: 20, cooldown: 3000 }
  },
  'mana-potion': {
    id: 'mana-potion', name: '魔力藥水', description: '恢復 35 點魔力值。',
    color: 0x3498db, shape: 'potion', rarity: 'common', category: 'consumable', sellPrice: 12, hotkey: '3',
    consumable: { kind: 'mana', mp: 35, cooldown: 3000 }
  },
  'berserk-potion': {
    id: 'berserk-potion', name: '狂暴藥水', description: '10 秒內攻擊力提升 30%。',
    color: 0xe74c3c, shape: 'potion', rarity: 'uncommon', category: 'consumable', sellPrice: 20, hotkey: '4',
    consumable: { kind: 'buff', statuses: [{ type: 'attack-up', duration: 10000, potency: 0.3 }], cooldown: 12000 }
  },
  'enhance-stone': {
    id: 'enhance-stone', name: '強化石', description: '可出售換取金幣，亦可留待未來強化裝備。',
    color: 0x9b59b6, shape: 'stone', rarity: 'rare', category: 'material', sellPrice: 30
  },
  'monster-tooth': {
    id: 'monster-tooth', name: '怪物尖牙', description: '怪物掉落的戰利品，可出售換取金幣。',
    color: 0xd5d8dc, shape: 'stone', rarity: 'common', category: 'loot', sellPrice: 8
  },
  'beginner-sword': {
    id: 'beginner-sword', name: '新手劍', description: '攻擊 +5｜適合剛踏上冒險的劍士。',
    color: 0xecf0f1, shape: 'weapon', rarity: 'common', category: 'equipment', sellPrice: 35,
    equipmentSlot: 'weapon', equipmentStats: { attack: 5 }
  },
  'iron-sword': {
    id: 'iron-sword', name: '鐵劍', description: '攻擊 +12｜鍛造精良的可靠武器。',
    color: 0x85c1e9, shape: 'weapon', rarity: 'uncommon', category: 'equipment', sellPrice: 100,
    equipmentSlot: 'weapon', equipmentStats: { attack: 12 }
  },
  'leather-armor': {
    id: 'leather-armor', name: '皮甲', description: '防禦 +5｜提供基本防護。',
    color: 0xecf0f1, shape: 'armor', rarity: 'common', category: 'equipment', sellPrice: 40,
    equipmentSlot: 'armor', equipmentStats: { defense: 5 }
  },
  'iron-shield': {
    id: 'iron-shield', name: '鐵盾', description: '防禦 +10｜抵擋更多來襲傷害。',
    color: 0x9b59b6, shape: 'armor', rarity: 'rare', category: 'equipment', sellPrice: 95,
    equipmentSlot: 'offhand', equipmentStats: { defense: 10 }
  },
  'vitality-charm': {
    id: 'vitality-charm', name: '活力護符', description: '最大 HP +25｜提升冒險續航力。',
    color: 0x85c1e9, shape: 'charm', rarity: 'uncommon', category: 'equipment', sellPrice: 75,
    equipmentSlot: 'accessory', equipmentStats: { maxHp: 25 }
  },
  gold: {
    id: 'gold', name: '金幣', description: '冒險途中收集的通用貨幣。',
    color: 0xf1c40f, shape: 'coin', rarity: 'common', category: 'currency', sellPrice: 0
  }
};

export const RARITY_COLORS: Record<ItemRarity, string> = {
  common: '#ffffff', uncommon: '#5dade2', rare: '#bb8fce'
};

export const INITIAL_INVENTORY: Partial<Record<ItemId, number>> = {
  'health-potion': 3, 'mana-potion': 3, gold: 100
};