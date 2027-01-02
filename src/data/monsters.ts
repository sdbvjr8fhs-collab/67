import { CONSTANTS } from '../constants';
import type { DropTableId } from './drops';

export type MonsterTypeId =
  | 'slime'
  | 'elite-slime'
  | 'razor-wolf'
  | 'arcane-wisp'
  | 'stone-golem';

export interface MonsterChaseConfig {
  range: number;
  speed: number;
}

export interface MonsterRangedConfig {
  range: number;
  cooldown: number;
  damage: number;
  projectileSpeed: number;
  color: number;
  lifetime: number;
}

export interface MonsterTypeDef {
  id: MonsterTypeId;
  name: string;
  color: number;
  width: number;
  height: number;
  scale: number;
  maxHp: number;
  contactDamage: number;
  speed: number;
  exp: number;
  dropTable: DropTableId;
  tint?: number;
  isElite?: boolean;
  damageTakenMultiplier?: number;
  hitStunResist?: boolean;
  chase?: MonsterChaseConfig;
  ranged?: MonsterRangedConfig;
}

export const MONSTER_TYPES: Record<MonsterTypeId, MonsterTypeDef> = {
  slime: {
    id: 'slime',
    name: '史萊姆',
    color: 0x2ecc71,
    width: CONSTANTS.MONSTER_WIDTH,
    height: CONSTANTS.MONSTER_HEIGHT,
    scale: 1,
    maxHp: CONSTANTS.MONSTER_MAX_HP,
    contactDamage: CONSTANTS.MONSTER_ATTACK,
    speed: CONSTANTS.MONSTER_SPEED,
    exp: 30,
    dropTable: 'monster'
  },
  'elite-slime': {
    id: 'elite-slime',
    name: '菁英史萊姆',
    color: 0x2ecc71,
    width: CONSTANTS.MONSTER_WIDTH,
    height: CONSTANTS.MONSTER_HEIGHT,
    scale: 1.35,
    maxHp: 320,
    contactDamage: CONSTANTS.MONSTER_ATTACK,
    speed: CONSTANTS.MONSTER_SPEED,
    exp: 120,
    dropTable: 'elite-slime',
    tint: 0xff7b7b,
    isElite: true
  },
  'razor-wolf': {
    id: 'razor-wolf',
    name: '迅牙狼',
    color: 0xe67e22,
    width: 56,
    height: 34,
    scale: 1,
    maxHp: 70,
    contactDamage: 16,
    speed: 120,
    exp: 45,
    dropTable: 'razor-wolf',
    chase: { range: 280, speed: 260 }
  },
  'arcane-wisp': {
    id: 'arcane-wisp',
    name: '奧術幽靈',
    color: 0x9b59b6,
    width: 40,
    height: 44,
    scale: 1,
    maxHp: 60,
    contactDamage: 12,
    speed: 55,
    exp: 55,
    dropTable: 'arcane-wisp',
    ranged: {
      range: 420,
      cooldown: 2200,
      damage: 18,
      projectileSpeed: 260,
      color: 0xd7a1ff,
      lifetime: 2500
    }
  },
  'stone-golem': {
    id: 'stone-golem',
    name: '岩甲魔像',
    color: 0x7f8c8d,
    width: 48,
    height: 40,
    scale: 1.5,
    maxHp: 480,
    contactDamage: 30,
    speed: 45,
    exp: 160,
    dropTable: 'stone-golem',
    isElite: true,
    damageTakenMultiplier: 0.6,
    hitStunResist: true
  }
};
