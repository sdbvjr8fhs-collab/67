import type { ProjectileTexture } from '../systems/combat/ProjectileSystem';
import type { StatusEffectDef } from '../systems/StatusEffects';

/**
 * 職業設定檔：所有前期職業的數值都集中在這裡調整。
 * 傷害一律以「倍率」表示：實際傷害 = (基礎攻擊 + 等級成長) × 職業 attackPower × 技能 damage × 動作 damage。
 * 基礎攻擊見 CONSTANTS.ATTACK_DAMAGE（25），每級成長見 Player.ts。
 */

export type ClassId = 'nightblade' | 'mage' | 'gunner' | 'cleric' | 'fighter' | 'swordsman';
export type ClassTier = 'basic' | 'advanced';
export type SkillSlot = 'basic' | 'skillOne' | 'skillTwo' | 'ultimate';

/** 近戰弧形判定（以角色為圓心，朝滑鼠方向）。arcDeg = 360 即為全周範圍。 */
export interface ArcAction {
  kind: 'arc';
  range: number;
  arcDeg: number;
  knockback: number;
  color: number;
  /** 刀光放大倍率 */
  slashScale?: number;
  /** 沿滑鼠水平方向前衝的速度 */
  dash?: number;
  damage?: number;
  /** 額外重複次數（連擊 / 多段） */
  repeat?: number;
  repeatInterval?: number;
  onHit?: StatusEffectDef[];
}

/** 投射物：子彈、法術、劍氣波。 */
export interface ProjectileAction {
  kind: 'projectile';
  count: number;
  /** 多發時的總扇形角度 */
  spreadDeg: number;
  jitterDeg?: number;
  speed: number;
  range: number;
  radius: number;
  pierce: number;
  texture: ProjectileTexture;
  color: number;
  size: number;
  knockback: number;
  damage?: number;
  repeat?: number;
  repeatInterval?: number;
  onHit?: StatusEffectDef[];
}

/** 範圍爆發：落在滑鼠方向 maxDistance 內（0 = 以角色為中心）。 */
export interface AreaAction {
  kind: 'area';
  radius: number;
  maxDistance: number;
  knockback: number;
  color: number;
  damage?: number;
  onHit?: StatusEffectDef[];
}

export type SkillAction = ArcAction | ProjectileAction | AreaAction;

/** 對自身的效果（Buff / 回復）。 */
export interface SelfEffect {
  heal?: number;
  statuses?: StatusEffectDef[];
  /** 施放時的特效顏色 */
  color: number;
}

export interface AttackDef {
  name: string;
  mpCost: number;
  cooldown: number;
  /** 讀條時間（毫秒），0 = 立即施放 */
  castTime: number;
  damage: number;
  actions: SkillAction[];
  self?: SelfEffect;
  /** 連擊：連續命中段數與終結技加成（格鬥家使用） */
  combo?: { steps: number; window: number; finisherDamage: number; finisherKnockback: number };
}

export interface ClassDefinition {
  id: ClassId;
  name: string;
  /** 選角畫面顯示的簡短特色 */
  tagline: string;
  primaryColor: number;
  accentColor: number;
  maxHp: number;
  maxMp: number;
  moveSpeed: number;
  attackPower: number;
  basicAttack: AttackDef;
  skillOne: AttackDef;
  skillTwo: AttackDef;
  ultimate: AttackDef;

  // ── 後期轉職預留欄位 ──
  tier: ClassTier;
  /** 後期職業：從哪個前期職業轉職而來 */
  advancesFrom?: ClassId;
  /** 此職業可轉職的後期職業（目前為空） */
  advancements: ClassId[];
  /** 可轉職所需等級 */
  advancementLevel?: number;
}

export const DEFAULT_CLASS_ID: ClassId = 'swordsman';

export const SKILL_SLOTS: readonly SkillSlot[] = ['basic', 'skillOne', 'skillTwo', 'ultimate'];

const POISON_COLOR = 0x58d68d;

export const CLASSES: Record<ClassId, ClassDefinition> = {
  nightblade: {
    id: 'nightblade',
    name: '暗夜者',
    tagline: '毒、減速、降防：以負面效果慢慢磨死敵人',
    primaryColor: 0x4a235a,
    accentColor: 0x58d68d,
    maxHp: 90,
    maxMp: 100,
    moveSpeed: 290,
    attackPower: 1,
    tier: 'basic',
    advancements: [],
    basicAttack: {
      name: '毒刃',
      mpCost: 0,
      cooldown: 380,
      castTime: 0,
      damage: 0.8,
      actions: [{
        kind: 'projectile', count: 1, spreadDeg: 0, speed: 640, range: 280, radius: 8, pierce: 0,
        texture: 'bullet', color: POISON_COLOR, size: 1, knockback: 0.3,
        onHit: [{ type: 'poison', duration: 3000, potency: 3, tickInterval: 1000 }]
      }]
    },
    skillOne: {
      name: '毒刃飛擲',
      mpCost: 12,
      cooldown: 2500,
      castTime: 0,
      damage: 1.1,
      actions: [{
        kind: 'projectile', count: 3, spreadDeg: 24, speed: 620, range: 340, radius: 8, pierce: 0,
        texture: 'bullet', color: POISON_COLOR, size: 1.2, knockback: 0.3,
        onHit: [{ type: 'poison', duration: 5000, potency: 6, tickInterval: 1000 }]
      }]
    },
    skillTwo: {
      name: '暗影纏縛',
      mpCost: 18,
      cooldown: 6000,
      castTime: 0,
      damage: 0.8,
      actions: [{
        kind: 'area', radius: 120, maxDistance: 240, knockback: 0, color: 0x6c3483,
        onHit: [
          { type: 'slow', duration: 3500, potency: 0.5 },
          { type: 'defense-down', duration: 4000, potency: 0.3 }
        ]
      }]
    },
    ultimate: {
      name: '死亡印記',
      mpCost: 45,
      cooldown: 16000,
      castTime: 0,
      damage: 2.5,
      actions: [{
        kind: 'area', radius: 210, maxDistance: 280, knockback: 0.4, color: 0x1e8449,
        onHit: [
          { type: 'poison', duration: 7000, potency: 10, tickInterval: 1000 },
          { type: 'slow', duration: 5000, potency: 0.5 },
          { type: 'defense-down', duration: 7000, potency: 0.4 }
        ]
      }]
    }
  },

  mage: {
    id: 'mage',
    name: '法師',
    tagline: '施法需讀條，被攻擊會中斷；爆發與範圍最強',
    primaryColor: 0x5b2c6f,
    accentColor: 0x85c1e9,
    maxHp: 75,
    maxMp: 160,
    moveSpeed: 250,
    attackPower: 1,
    tier: 'basic',
    advancements: [],
    basicAttack: {
      name: '奧術彈',
      mpCost: 0,
      cooldown: 250,
      castTime: 300,
      damage: 1.3,
      actions: [{
        kind: 'projectile', count: 1, spreadDeg: 0, speed: 540, range: 400, radius: 10, pierce: 0,
        texture: 'dot', color: 0x85c1e9, size: 0.7, knockback: 0.4
      }]
    },
    skillOne: {
      name: '火球術',
      mpCost: 16,
      cooldown: 1500,
      castTime: 600,
      damage: 3,
      actions: [{
        kind: 'projectile', count: 1, spreadDeg: 0, speed: 480, range: 560, radius: 18, pierce: 0,
        texture: 'dot', color: 0xe67e22, size: 1.5, knockback: 1
      }]
    },
    skillTwo: {
      name: '冰霜新星',
      mpCost: 22,
      cooldown: 5000,
      castTime: 800,
      damage: 1.6,
      actions: [{
        kind: 'area', radius: 180, maxDistance: 0, knockback: 0.6, color: 0x5dade2,
        onHit: [{ type: 'slow', duration: 3500, potency: 0.55 }]
      }]
    },
    ultimate: {
      name: '隕石術',
      mpCost: 50,
      cooldown: 15000,
      castTime: 1600,
      damage: 6,
      actions: [{ kind: 'area', radius: 200, maxDistance: 420, knockback: 1.6, color: 0xe74c3c }]
    }
  },

  gunner: {
    id: 'gunner',
    name: '槍手',
    tagline: '攻擊距離最遠、單發傷害高的遠程射擊',
    primaryColor: 0x1f618d,
    accentColor: 0xf7dc6f,
    maxHp: 85,
    maxMp: 80,
    moveSpeed: 270,
    attackPower: 1,
    tier: 'basic',
    advancements: [],
    basicAttack: {
      name: '精準射擊',
      mpCost: 0,
      cooldown: 480,
      castTime: 0,
      damage: 1.7,
      actions: [{
        kind: 'projectile', count: 1, spreadDeg: 0, speed: 1150, range: 950, radius: 5, pierce: 0,
        texture: 'bullet', color: 0xf7dc6f, size: 1, knockback: 0.5
      }]
    },
    skillOne: {
      name: '穿透射擊',
      mpCost: 14,
      cooldown: 3000,
      castTime: 0,
      damage: 3,
      actions: [{
        kind: 'projectile', count: 1, spreadDeg: 0, speed: 1350, range: 1100, radius: 6, pierce: 4,
        texture: 'bullet', color: 0xf39c12, size: 1.5, knockback: 0.6
      }]
    },
    skillTwo: {
      name: '三連發',
      mpCost: 16,
      cooldown: 4000,
      castTime: 0,
      damage: 1.6,
      actions: [{
        kind: 'projectile', count: 3, spreadDeg: 22, speed: 1100, range: 800, radius: 5, pierce: 0,
        texture: 'bullet', color: 0xf7dc6f, size: 1.1, knockback: 0.5
      }]
    },
    ultimate: {
      name: '彈幕掃射',
      mpCost: 40,
      cooldown: 14000,
      castTime: 0,
      damage: 1.5,
      actions: [{
        kind: 'projectile', count: 1, spreadDeg: 0, jitterDeg: 6, speed: 1200, range: 900, radius: 5, pierce: 0,
        texture: 'bullet', color: 0xf5b041, size: 1.1, knockback: 0.3, repeat: 11, repeatInterval: 90
      }]
    }
  },

  cleric: {
    id: 'cleric',
    name: '聖職者',
    tagline: '護盾、減傷與自我回復，生存力極高',
    primaryColor: 0xd4ac0d,
    accentColor: 0xfdfefe,
    maxHp: 130,
    maxMp: 120,
    moveSpeed: 240,
    attackPower: 0.8,
    tier: 'basic',
    advancements: [],
    basicAttack: {
      name: '聖光彈',
      mpCost: 0,
      cooldown: 600,
      castTime: 0,
      damage: 1.1,
      actions: [{
        kind: 'projectile', count: 1, spreadDeg: 0, speed: 560, range: 340, radius: 10, pierce: 0,
        texture: 'dot', color: 0xfcf3cf, size: 0.7, knockback: 0.4
      }]
    },
    skillOne: {
      name: '聖盾',
      mpCost: 18,
      cooldown: 9000,
      castTime: 0,
      damage: 0,
      actions: [],
      self: { color: 0x85c1e9, statuses: [{ type: 'shield', duration: 8000, potency: 60 }] }
    },
    skillTwo: {
      name: '聖癒',
      mpCost: 22,
      cooldown: 7000,
      castTime: 0,
      damage: 0,
      actions: [],
      self: {
        color: 0x82e0aa,
        heal: 45,
        statuses: [{ type: 'regen', duration: 5000, potency: 5, tickInterval: 1000 }]
      }
    },
    ultimate: {
      name: '神聖領域',
      mpCost: 50,
      cooldown: 25000,
      castTime: 0,
      damage: 2,
      actions: [{ kind: 'area', radius: 170, maxDistance: 0, knockback: 1.2, color: 0xf9e79f }],
      self: {
        color: 0xf9e79f,
        statuses: [
          { type: 'damage-reduction', duration: 10000, potency: 0.4 },
          { type: 'regen', duration: 10000, potency: 8, tickInterval: 1000 },
          { type: 'attack-up', duration: 10000, potency: 0.4 },
          { type: 'shield', duration: 10000, potency: 80 }
        ]
      }
    }
  },

  fighter: {
    id: 'fighter',
    name: '格鬥家',
    tagline: '攻擊距離最短、攻速最快，連擊附帶擊退',
    primaryColor: 0xc0392b,
    accentColor: 0xf5b041,
    maxHp: 140,
    maxMp: 70,
    moveSpeed: 300,
    attackPower: 1,
    tier: 'basic',
    advancements: [],
    basicAttack: {
      name: '連環拳',
      mpCost: 0,
      cooldown: 170,
      castTime: 0,
      damage: 0.7,
      actions: [{ kind: 'arc', range: 55, arcDeg: 100, knockback: 0.5, color: 0xf5b041, slashScale: 0.8 }],
      combo: { steps: 3, window: 600, finisherDamage: 1.8, finisherKnockback: 2.4 }
    },
    skillOne: {
      name: '衝拳',
      mpCost: 10,
      cooldown: 2500,
      castTime: 0,
      damage: 2.2,
      actions: [{ kind: 'arc', range: 95, arcDeg: 70, knockback: 2.6, color: 0xe74c3c, dash: 420 }]
    },
    skillTwo: {
      name: '三連打',
      mpCost: 14,
      cooldown: 4000,
      castTime: 0,
      damage: 1.1,
      actions: [{
        kind: 'arc', range: 70, arcDeg: 110, knockback: 0.7, color: 0xf5b041, repeat: 2, repeatInterval: 110
      }]
    },
    ultimate: {
      name: '旋風亂舞',
      mpCost: 35,
      cooldown: 14000,
      castTime: 0,
      damage: 1.4,
      actions: [{
        kind: 'arc', range: 125, arcDeg: 360, knockback: 1.2, color: 0xe67e22, repeat: 4, repeatInterval: 120
      }]
    }
  },

  swordsman: {
    id: 'swordsman',
    name: '劍士',
    tagline: '均衡的近戰揮劍，弧形斬擊與刀光',
    primaryColor: 0x2e86c1,
    accentColor: 0xecf0f1,
    maxHp: 120,
    maxMp: 90,
    moveSpeed: 265,
    attackPower: 1.1,
    tier: 'basic',
    advancements: [],
    basicAttack: {
      name: '揮砍',
      mpCost: 0,
      cooldown: 380,
      castTime: 0,
      damage: 1.2,
      actions: [{ kind: 'arc', range: 95, arcDeg: 110, knockback: 1, color: 0xd6eaf8 }]
    },
    skillOne: {
      name: '強力斬',
      mpCost: 12,
      cooldown: 3000,
      castTime: 0,
      damage: 2.8,
      actions: [{ kind: 'arc', range: 130, arcDeg: 130, knockback: 1.6, color: 0x5dade2, slashScale: 1.15 }]
    },
    skillTwo: {
      name: '劍氣波',
      mpCost: 16,
      cooldown: 4500,
      castTime: 0,
      damage: 2,
      actions: [{
        kind: 'projectile', count: 1, spreadDeg: 0, speed: 640, range: 520, radius: 16, pierce: 2,
        texture: 'wave', color: 0x85c1e9, size: 1.2, knockback: 0.8
      }]
    },
    ultimate: {
      name: '裂空斬',
      mpCost: 40,
      cooldown: 14000,
      castTime: 0,
      damage: 4.5,
      actions: [
        { kind: 'arc', range: 190, arcDeg: 160, knockback: 2, color: 0xf7dc6f, slashScale: 1.1 },
        {
          kind: 'projectile', count: 1, spreadDeg: 0, speed: 720, range: 700, radius: 22, pierce: 5,
          texture: 'wave', color: 0xf7dc6f, size: 1.8, knockback: 1, damage: 0.7
        }
      ]
    }
  }
};

export const CLASS_IDS = Object.keys(CLASSES) as ClassId[];

export function isClassId(value: unknown): value is ClassId {
  return typeof value === 'string' && value in CLASSES;
}

export function getSkill(def: ClassDefinition, slot: SkillSlot): AttackDef {
  return slot === 'basic' ? def.basicAttack : def[slot];
}

/** 後期轉職入口：回傳目前等級可轉職的職業（目前沒有後期職業，恆為空陣列）。 */
export function getAdvancementOptions(classId: ClassId, level: number): ClassDefinition[] {
  const def = CLASSES[classId];
  if (!def) return [];
  return def.advancements
    .map((id) => CLASSES[id])
    .filter((option): option is ClassDefinition => Boolean(option) && level >= (option.advancementLevel ?? 0));
}
