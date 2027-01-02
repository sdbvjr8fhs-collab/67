import { ITEMS, type ItemId, type ItemRarity } from './items';

export const ENHANCE_MAX = 5;

export interface EnhanceStep {
  successRate: number;
  stones: number;
  gold: number;
  multiplier: number;
}

export const ENHANCE_TABLE: Record<1 | 2 | 3 | 4 | 5, EnhanceStep> = {
  1: { successRate: 1.0, stones: 1, gold: 100, multiplier: 1.1 },
  2: { successRate: 0.9, stones: 1, gold: 150, multiplier: 1.22 },
  3: { successRate: 0.75, stones: 2, gold: 250, multiplier: 1.36 },
  4: { successRate: 0.6, stones: 2, gold: 400, multiplier: 1.52 },
  5: { successRate: 0.45, stones: 3, gold: 600, multiplier: 1.7 }
};

export const CRIT_DAMAGE_MULTIPLIER = 1.5;
export const CRIT_RATE_CAP = 50;
export const ATTACK_SPEED_CAP = 60;
export const MIN_BASIC_COOLDOWN = 120;

export type AffixType = 'attack' | 'defense' | 'maxHp' | 'critRate' | 'attackSpeed';

export interface AffixDef {
  type: AffixType;
  label: string;
  unit: 'flat' | 'percent';
  min: number;
  max: number;
  weight: number;
}

export const AFFIX_DEFS: AffixDef[] = [
  { type: 'attack', label: '攻擊', unit: 'flat', min: 2, max: 6, weight: 25 },
  { type: 'defense', label: '防禦', unit: 'flat', min: 2, max: 5, weight: 20 },
  { type: 'maxHp', label: '最大 HP', unit: 'flat', min: 10, max: 30, weight: 20 },
  { type: 'critRate', label: '暴擊率', unit: 'percent', min: 2, max: 6, weight: 15 },
  { type: 'attackSpeed', label: '攻速', unit: 'percent', min: 3, max: 8, weight: 20 }
];

export interface AffixRoll {
  type: AffixType;
  value: number;
}

export type GearKey = `gear:${number}`;
export type EquipKey = ItemId | GearKey;

export interface GearInstance {
  uid: GearKey;
  itemId: ItemId;
  enhanceLevel: number;
  affixes: AffixRoll[];
}

export interface GearState {
  instances: GearInstance[];
  nextUid: number;
  levels: Partial<Record<ItemId, number>>;
}

export interface StatBlock {
  attack: number;
  defense: number;
  maxHp: number;
  critRate: number;
  attackSpeed: number;
}

export interface CraftRecipe {
  id: string;
  resultId: ItemId;
  materials: Array<{ itemId: ItemId; amount: number }>;
  gold: number;
}

export const CRAFT_RECIPES: CraftRecipe[] = [
  {
    id: 'forge-blade',
    resultId: 'forged-blade',
    materials: [{ itemId: 'monster-tooth', amount: 8 }, { itemId: 'enhance-stone', amount: 2 }],
    gold: 400
  },
  {
    id: 'forge-staff',
    resultId: 'forged-staff',
    materials: [{ itemId: 'monster-tooth', amount: 8 }, { itemId: 'enhance-stone', amount: 2 }],
    gold: 400
  },
  {
    id: 'forge-pistol',
    resultId: 'forged-pistol',
    materials: [{ itemId: 'monster-tooth', amount: 8 }, { itemId: 'enhance-stone', amount: 2 }],
    gold: 400
  },
  {
    id: 'forge-knuckles',
    resultId: 'forged-knuckles',
    materials: [{ itemId: 'monster-tooth', amount: 8 }, { itemId: 'enhance-stone', amount: 2 }],
    gold: 400
  },
  {
    id: 'forge-dagger',
    resultId: 'forged-dagger',
    materials: [{ itemId: 'monster-tooth', amount: 8 }, { itemId: 'enhance-stone', amount: 2 }],
    gold: 400
  },
  {
    id: 'forge-scepter',
    resultId: 'forged-scepter',
    materials: [{ itemId: 'monster-tooth', amount: 8 }, { itemId: 'enhance-stone', amount: 2 }],
    gold: 400
  },
  {
    id: 'forge-armor',
    resultId: 'forged-armor',
    materials: [{ itemId: 'monster-tooth', amount: 10 }, { itemId: 'enhance-stone', amount: 3 }],
    gold: 500
  },
  {
    id: 'forge-charm',
    resultId: 'forged-charm',
    materials: [{ itemId: 'monster-tooth', amount: 6 }, { itemId: 'enhance-stone', amount: 2 }],
    gold: 350
  },
  {
    id: 'forge-core-armor',
    resultId: 'core-forged-armor',
    materials: [
      { itemId: 'golem-core', amount: 3 },
      { itemId: 'arcane-core', amount: 2 },
      { itemId: 'wolf-fang', amount: 6 },
      { itemId: 'enhance-stone', amount: 3 }
    ],
    gold: 900
  }

];

export function isGearKey(key: EquipKey): key is GearKey {
  return key.startsWith('gear:');
}

export function isEnhanceableItem(itemId: ItemId): boolean {
  const stats = ITEMS[itemId]?.equipmentStats;
  return Boolean(stats && ((stats.attack ?? 0) > 0 || (stats.defense ?? 0) > 0));
}

export function getNextEnhanceStep(currentLevel: number): EnhanceStep | undefined {
  const next = currentLevel + 1;
  if (next < 1 || next > ENHANCE_MAX) return undefined;
  return ENHANCE_TABLE[next as 1 | 2 | 3 | 4 | 5];
}

export function enhancedValue(base: number, level: number): number {
  if (base <= 0 || level <= 0) return base;
  const clamped = Math.min(ENHANCE_MAX, Math.floor(level));
  const step = ENHANCE_TABLE[clamped as 1 | 2 | 3 | 4 | 5];
  if (!step) return base;
  return Math.max(base + clamped, Math.round(base * step.multiplier));
}

export function rollAffixes(rng: () => number = Math.random): AffixRoll[] {
  const count = rng() < 0.6 ? 1 : 2;
  const pool = [...AFFIX_DEFS];
  const result: AffixRoll[] = [];

  for (let i = 0; i < count && pool.length > 0; i++) {
    const totalWeight = pool.reduce((sum, def) => sum + def.weight, 0);
    let pick = rng() * totalWeight;
    let index = 0;
    for (let j = 0; j < pool.length; j++) {
      pick -= pool[j].weight;
      if (pick <= 0) {
        index = j;
        break;
      }
    }
    const [def] = pool.splice(index, 1);
    const value = def.min + Math.floor(rng() * (def.max - def.min + 1));
    result.push({ type: def.type, value });
  }

  return result;
}

export function computeGearStats(itemId: ItemId, enhanceLevel: number, affixes: AffixRoll[]): StatBlock {
  const base = ITEMS[itemId]?.equipmentStats;
  const stats: StatBlock = {
    attack: base?.attack ? enhancedValue(base.attack, enhanceLevel) : 0,
    defense: base?.defense ? enhancedValue(base.defense, enhanceLevel) : 0,
    maxHp: base?.maxHp ?? 0,
    critRate: base?.critRate ?? 0,
    attackSpeed: base?.attackSpeed ?? 0
  };

  for (const roll of affixes) {
    stats[roll.type] += roll.value;
  }

  return stats;
}

export function formatAffix(roll: AffixRoll): string {
  const def = AFFIX_DEFS.find((candidate) => candidate.type === roll.type);
  const label = def?.label ?? roll.type;
  const suffix = def?.unit === 'percent' ? '%' : '';
  return `${label} +${roll.value}${suffix}`;
}

export function describeGearLines(itemId: ItemId, level: number, affixes: AffixRoll[]): string[] {
  const item = ITEMS[itemId];
  const base = item.equipmentStats;
  const lines: string[] = [item.description];
  if (level > 0) lines.push(`強化：+${level}`);

  if (base?.attack !== undefined) {
    const current = enhancedValue(base.attack, level);
    lines.push(level > 0 ? `攻擊加成：+${current}（基礎 ${base.attack}）` : `攻擊加成：+${current}`);
  }
  if (base?.defense !== undefined) {
    const current = enhancedValue(base.defense, level);
    lines.push(level > 0 ? `防禦加成：+${current}（基礎 ${base.defense}）` : `防禦加成：+${current}`);
  }
  if (base?.maxHp !== undefined) lines.push(`最大 HP 加成：+${base.maxHp}`);
  if (base?.critRate !== undefined) lines.push(`暴擊率加成：+${base.critRate}%`);
  if (base?.attackSpeed !== undefined) lines.push(`攻速加成：+${base.attackSpeed}%`);

  for (const roll of affixes) {
    lines.push(`詞綴：${formatAffix(roll)}`);
  }

  return lines;
}

export function gearSellPrice(itemId: ItemId, level: number, affixes: AffixRoll[]): number {
  const base = ITEMS[itemId]?.sellPrice ?? 0;
  return base + level * 20 + affixes.length * 15;
}

export function gearDisplayName(itemId: ItemId, level: number): string {
  const name = ITEMS[itemId]?.name ?? itemId;
  return level > 0 ? `${name} +${level}` : name;
}

export function gearRarityOf(affixes: AffixRoll[]): ItemRarity {
  if (affixes.length >= 2) return 'rare';
  if (affixes.length === 1) return 'uncommon';
  return 'common';
}
