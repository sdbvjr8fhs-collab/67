import type { ClassId } from './classes';

export type ItemId = 'health-potion' | 'instant-health-potion' | 'mana-potion' | 'berserk-potion' | 'experience-potion'
  | 'enhance-stone' | 'monster-tooth' | 'gold' | 'beginner-sword' | 'iron-sword'
  | 'apprentice-staff' | 'arcane-staff' | 'hunter-pistol' | 'precision-rifle'
  | 'leather-knuckles' | 'iron-gauntlets' | 'shadow-dagger' | 'venom-blade'
  | 'oak-mace' | 'holy-scepter'
  | 'leather-armor' | 'iron-shield' | 'vitality-charm'
  | 'forged-blade' | 'forged-staff' | 'forged-pistol' | 'forged-knuckles'
  | 'forged-dagger' | 'forged-scepter' | 'forged-armor' | 'forged-charm'
  | 'wolf-fang' | 'arcane-core' | 'golem-core' | 'abyss-heart'
  | 'gale-fang-charm' | 'wisp-orb' | 'golem-plate' | 'abyss-crest'
  | 'core-forged-armor';

export type ItemShape = 'potion' | 'stone' | 'coin' | 'weapon' | 'armor' | 'charm';
export type ItemRarity = 'common' | 'uncommon' | 'rare';
export type ItemCategory = 'consumable' | 'material' | 'loot' | 'currency' | 'equipment';
export type EquipmentSlot = 'weapon' | 'armor' | 'offhand' | 'accessory';

export interface ConsumableEffect {
  kind: 'health' | 'mana' | 'buff' | 'experience';
  hp?: number;
  mp?: number;
  regen?: { duration: number; potency: number; tickInterval: number };
  statuses?: Array<{ type: 'attack-up'; duration: number; potency: number }>;
  expMultiplier?: number;
  expDuration?: number;
  cooldown: number;
}

export interface EquipmentStats {
  attack?: number;
  defense?: number;
  maxHp?: number;
  critRate?: number;
  attackSpeed?: number;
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
  classIds?: ClassId[];
  craftOnly?: boolean;
}

export const ITEM_IDS: ItemId[] = [
  'health-potion', 'instant-health-potion', 'mana-potion', 'berserk-potion', 'experience-potion',
  'enhance-stone', 'monster-tooth', 'beginner-sword', 'iron-sword',
  'apprentice-staff', 'arcane-staff', 'hunter-pistol', 'precision-rifle',
  'leather-knuckles', 'iron-gauntlets', 'shadow-dagger', 'venom-blade',
  'oak-mace', 'holy-scepter',
  'leather-armor', 'iron-shield', 'vitality-charm',
  'forged-blade', 'forged-staff', 'forged-pistol', 'forged-knuckles',
  'forged-dagger', 'forged-scepter', 'forged-armor', 'forged-charm',
  'wolf-fang', 'arcane-core', 'golem-core', 'abyss-heart',
  'gale-fang-charm', 'wisp-orb', 'golem-plate', 'abyss-crest',
  'core-forged-armor', 'gold'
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
  'experience-potion': {
    id: 'experience-potion', name: '經驗值藥水', description: '30 秒內獲得雙倍 EXP，冷卻時間 45 秒。',
    color: 0x00d9ff, shape: 'potion', rarity: 'rare', category: 'consumable', sellPrice: 35, hotkey: '5',
    consumable: { kind: 'experience', expMultiplier: 2, expDuration: 30000, cooldown: 45000 }
  },
  'enhance-stone': {
    id: 'enhance-stone', name: '強化石', description: '可至工匠消耗金幣強化裝備，亦可出售。',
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
  'apprentice-staff': {
    id: 'apprentice-staff', name: '學徒法杖', description: '攻擊 +6｜適合法師凝聚魔力。',
    color: 0x9b59b6, shape: 'weapon', rarity: 'common', category: 'equipment', sellPrice: 40,
    equipmentSlot: 'weapon', equipmentStats: { attack: 6 }
  },
  'arcane-staff': {
    id: 'arcane-staff', name: '秘法魔杖', description: '攻擊 +14｜強化法師元素爆發。',
    color: 0xbb8fce, shape: 'weapon', rarity: 'rare', category: 'equipment', sellPrice: 110,
    equipmentSlot: 'weapon', equipmentStats: { attack: 14 }
  },
  'hunter-pistol': {
    id: 'hunter-pistol', name: '獵人手槍', description: '攻擊 +6｜槍手慣用的輕巧火器。',
    color: 0xf7dc6f, shape: 'weapon', rarity: 'common', category: 'equipment', sellPrice: 40,
    equipmentSlot: 'weapon', equipmentStats: { attack: 6 }
  },
  'precision-rifle': {
    id: 'precision-rifle', name: '精準步槍', description: '攻擊 +14｜大幅提升槍手遠距火力。',
    color: 0xf39c12, shape: 'weapon', rarity: 'rare', category: 'equipment', sellPrice: 110,
    equipmentSlot: 'weapon', equipmentStats: { attack: 14 }
  },
  'leather-knuckles': {
    id: 'leather-knuckles', name: '皮製指虎', description: '攻擊 +6｜格鬥家入門拳套。',
    color: 0xe67e22, shape: 'weapon', rarity: 'common', category: 'equipment', sellPrice: 40,
    equipmentSlot: 'weapon', equipmentStats: { attack: 6 }
  },
  'iron-gauntlets': {
    id: 'iron-gauntlets', name: '鋼鐵拳套', description: '攻擊 +14｜強化格鬥家近戰重擊。',
    color: 0xe74c3c, shape: 'weapon', rarity: 'rare', category: 'equipment', sellPrice: 110,
    equipmentSlot: 'weapon', equipmentStats: { attack: 14 }
  },
  'shadow-dagger': {
    id: 'shadow-dagger', name: '暗影匕首', description: '攻擊 +6｜暗夜者專用的輕便短刃。',
    color: 0x58d68d, shape: 'weapon', rarity: 'common', category: 'equipment', sellPrice: 40,
    equipmentSlot: 'weapon', equipmentStats: { attack: 6 }
  },
  'venom-blade': {
    id: 'venom-blade', name: '劇毒短刃', description: '攻擊 +14｜淬鍊劇毒的暗夜者利刃。',
    color: 0x2ecc71, shape: 'weapon', rarity: 'rare', category: 'equipment', sellPrice: 110,
    equipmentSlot: 'weapon', equipmentStats: { attack: 14 }
  },
  'oak-mace': {
    id: 'oak-mace', name: '橡木權杖', description: '攻擊 +5、最大 HP +15｜聖職者基礎法器。',
    color: 0xf9e79f, shape: 'weapon', rarity: 'common', category: 'equipment', sellPrice: 42,
    equipmentSlot: 'weapon', equipmentStats: { attack: 5, maxHp: 15 }
  },
  'holy-scepter': {
    id: 'holy-scepter', name: '聖光權杖', description: '攻擊 +12、最大 HP +35｜聖職者高階聖器。',
    color: 0xf1c40f, shape: 'weapon', rarity: 'rare', category: 'equipment', sellPrice: 115,
    equipmentSlot: 'weapon', equipmentStats: { attack: 12, maxHp: 35 }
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
  'forged-blade': {
    id: 'forged-blade', name: '鍛造長劍', description: '工匠打造的劍士專屬長劍。',
    color: 0x5dade2, shape: 'weapon', rarity: 'rare', category: 'equipment', sellPrice: 160,
    equipmentSlot: 'weapon', equipmentStats: { attack: 20 }, classIds: ['swordsman'], craftOnly: true
  },
  'forged-staff': {
    id: 'forged-staff', name: '鍛造法杖', description: '工匠打造的法師專屬法杖。',
    color: 0xaf7ac5, shape: 'weapon', rarity: 'rare', category: 'equipment', sellPrice: 160,
    equipmentSlot: 'weapon', equipmentStats: { attack: 22 }, classIds: ['mage'], craftOnly: true
  },
  'forged-pistol': {
    id: 'forged-pistol', name: '鍛造手槍', description: '工匠打造的槍手專屬火器。',
    color: 0xf5b041, shape: 'weapon', rarity: 'rare', category: 'equipment', sellPrice: 160,
    equipmentSlot: 'weapon', equipmentStats: { attack: 22 }, classIds: ['gunner'], craftOnly: true
  },
  'forged-knuckles': {
    id: 'forged-knuckles', name: '鍛造拳套', description: '工匠打造的格鬥家專屬拳套。',
    color: 0xec7063, shape: 'weapon', rarity: 'rare', category: 'equipment', sellPrice: 160,
    equipmentSlot: 'weapon', equipmentStats: { attack: 22 }, classIds: ['fighter'], craftOnly: true
  },
  'forged-dagger': {
    id: 'forged-dagger', name: '鍛造短刃', description: '工匠打造的暗夜者專屬短刃。',
    color: 0x52be80, shape: 'weapon', rarity: 'rare', category: 'equipment', sellPrice: 160,
    equipmentSlot: 'weapon', equipmentStats: { attack: 22 }, classIds: ['nightblade'], craftOnly: true
  },
  'forged-scepter': {
    id: 'forged-scepter', name: '鍛造權杖', description: '工匠打造的聖職者專屬權杖。',
    color: 0xf7dc6f, shape: 'weapon', rarity: 'rare', category: 'equipment', sellPrice: 160,
    equipmentSlot: 'weapon', equipmentStats: { attack: 18, maxHp: 30 }, classIds: ['cleric'], craftOnly: true
  },
  'forged-armor': {
    id: 'forged-armor', name: '鍛造鎧甲', description: '工匠打造的堅固鎧甲。',
    color: 0x85929e, shape: 'armor', rarity: 'rare', category: 'equipment', sellPrice: 180,
    equipmentSlot: 'armor', equipmentStats: { defense: 14 }, craftOnly: true
  },
  'forged-charm': {
    id: 'forged-charm', name: '鍛造護符', description: '工匠打造的精良護符。',
    color: 0x76d7c4, shape: 'charm', rarity: 'rare', category: 'equipment', sellPrice: 140,
    equipmentSlot: 'accessory', equipmentStats: { maxHp: 40, defense: 3 }, craftOnly: true
  },
  'wolf-fang': {
    id: 'wolf-fang', name: '迅牙', description: '迅牙狼掉落的鋒利獠牙，可出售或用於工匠打造。',
    color: 0xe67e22, shape: 'stone', rarity: 'uncommon', category: 'loot', sellPrice: 35
  },
  'arcane-core': {
    id: 'arcane-core', name: '奧術核心', description: '凝聚奧術魔力的核心，可出售或用於工匠打造。',
    color: 0xb084f0, shape: 'stone', rarity: 'rare', category: 'loot', sellPrice: 90
  },
  'golem-core': {
    id: 'golem-core', name: '岩魔核心', description: '岩甲魔像的堅硬核心，可高價出售或用於工匠打造。',
    color: 0xf39c12, shape: 'stone', rarity: 'rare', category: 'loot', sellPrice: 150
  },
  'abyss-heart': {
    id: 'abyss-heart', name: '深淵之心', description: '深淵 Boss 掉落的珍稀心臟，可高價出售換取金幣。',
    color: 0xd94f5c, shape: 'stone', rarity: 'rare', category: 'loot', sellPrice: 400
  },
  'gale-fang-charm': {
    id: 'gale-fang-charm', name: '疾風狼牙墜飾', description: '攻速 +8%、暴擊率 +4%、最大 HP +20｜迅牙狼的專屬戰利品。',
    color: 0xe67e22, shape: 'charm', rarity: 'rare', category: 'equipment', sellPrice: 220,
    equipmentSlot: 'accessory', equipmentStats: { attackSpeed: 8, critRate: 4, maxHp: 20 }
  },
  'wisp-orb': {
    id: 'wisp-orb', name: '奧術靈珠', description: '攻擊 +8、暴擊率 +6%｜奧術幽靈的專屬戰利品。',
    color: 0xb084f0, shape: 'charm', rarity: 'rare', category: 'equipment', sellPrice: 260,
    equipmentSlot: 'offhand', equipmentStats: { attack: 8, critRate: 6 }
  },
  'golem-plate': {
    id: 'golem-plate', name: '岩魔重甲', description: '防禦 +20、最大 HP +60｜岩甲魔像的專屬戰利品。',
    color: 0x7f8c8d, shape: 'armor', rarity: 'rare', category: 'equipment', sellPrice: 380,
    equipmentSlot: 'armor', equipmentStats: { defense: 20, maxHp: 60 }
  },
  'abyss-crest': {
    id: 'abyss-crest', name: '深淵王徽', description: '攻擊 +10、防禦 +6、最大 HP +50、暴擊率 +5%、攻速 +6%｜Boss 的專屬戰利品。',
    color: 0xd94f5c, shape: 'charm', rarity: 'rare', category: 'equipment', sellPrice: 600,
    equipmentSlot: 'accessory', equipmentStats: { attack: 10, defense: 6, maxHp: 50, critRate: 5, attackSpeed: 6 }
  },
  'core-forged-armor': {
    id: 'core-forged-armor', name: '核心鍛造鎧', description: '防禦 +24、最大 HP +40｜以岩魔核心與奧術核心打造的頂級鎧甲。',
    color: 0x5dade2, shape: 'armor', rarity: 'rare', category: 'equipment', sellPrice: 420,
    equipmentSlot: 'armor', equipmentStats: { defense: 24, maxHp: 40 }, craftOnly: true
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