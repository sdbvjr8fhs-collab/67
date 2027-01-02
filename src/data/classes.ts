import type { ProjectileTexture } from '../systems/combat/ProjectileSystem';
import type { StatusEffectDef } from '../systems/StatusEffects';

/**
 * 職業設定檔：所有前期職業的數值都集中在這裡調整。
 * 傷害一律以「倍率」表示：實際傷害 = (基礎攻擊 + 等級成長) × 職業 attackPower × 技能 damage × 動作 damage。
 * 基礎攻擊見 CONSTANTS.ATTACK_DAMAGE（25），每級成長見 Player.ts。
 */

/** 六大前期職業 ID。 */
export type ClassId = 'nightblade' | 'mage' | 'gunner' | 'cleric' | 'fighter' | 'swordsman';
export type AdvancedClassId =
  | 'warlock' | 'assassin' | 'thief' | 'ninja'
  | 'battlemage' | 'elementalist' | 'scholar' | 'summoner'
  | 'mechanic' | 'artillerist' | 'sniper' | 'ammunition-expert'
  | 'knight' | 'priest' | 'exorcist' | 'guardian-angel'
  | 'martial-artist' | 'chi-master' | 'judo' | 'rogue'
  | 'swordmaster' | 'ghost-swordsman' | 'berserker' | 'magic-swordsman';
export type PlayableClassId = ClassId | AdvancedClassId;
export type ClassTier = 'basic' | 'advanced';
export type SkillSlot = 'basic' | 'skillOne' | 'skillTwo' | 'skillThree' | 'ultimate';

/** 可調整的職業進化倍率；1 代表不變，0.9 冷卻／承傷代表減少 10%。 */
export interface AdvancementBonuses {
  attackPower?: number;
  attackSpeed?: number;
  range?: number;
  defense?: number;
  skillCooldown?: number;
  moveSpeed?: number;
}

export interface AdvancedClassProfile {
  id: AdvancedClassId;
  name: string;
  advancesFrom: ClassId;
  tagline: string;
  bonuses: AdvancementBonuses;
}

/** 轉職所需等級，集中於此方便日後調整。 */
export const ADVANCEMENT_LEVEL = 10;

/** 第二技能（特色進階技能，C 鍵）解鎖條件，集中於此方便調整。 */
export const SECOND_SKILL_UNLOCK_LEVEL = 10;
export const SECOND_SKILL_GOLD_COST = 1000;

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
  /** 進階召喚師專用：技能施放後進入選點狀態並生成召喚物。 */
  summon?: SummonDefinition;
  self?: SelfEffect;
  /** 連擊：連續命中段數與終結技加成（格鬥家使用） */
  combo?: { steps: number; window: number; finisherDamage: number; finisherKnockback: number };
}

export type SummonPassive =
  | { kind: 'heal-on-hit'; chance: number; healRatio: number }
  | { kind: 'stun-on-attack'; chance: number; duration: number }
  | { kind: 'low-health-frenzy'; threshold: number; damageBonus: number; speedBonus: number }
  | { kind: 'burn-on-attack'; duration: number; damageRatio: number; tickInterval: number };

export interface SummonDefinition {
  id: 'steel-guardian' | 'thunder-spirit' | 'black-cat' | 'fire-dragon';
  name: string;
  damageMultiplier: number;
  speedMultiplier: number;
  defenseMultiplier: number;
  healthMultiplier: number;
  passive: SummonPassive;
}

export interface ClassDefinition {
  id: PlayableClassId;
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
  /** 特色進階技能：達到 SECOND_SKILL_UNLOCK_LEVEL 並支付金幣後解鎖 */
  skillThree: AttackDef;
  ultimate: AttackDef;

  // ── 後期轉職預留欄位 ──
  tier: ClassTier;
  /** 此前期職業可轉職的後期職業；進階職業自身為空陣列。 */
  advancements: AdvancedClassId[];
  /** 可轉職所需等級 */
  advancementLevel?: number;
  /** 進階職業套用的屬性倍率。 */
  advancementBonuses?: AdvancementBonuses;
  /** 進階職業所屬的前期職業。 */
  advancesFrom?: ClassId;
}

export const DEFAULT_CLASS_ID: ClassId = 'swordsman';

export const SKILL_SLOTS: readonly SkillSlot[] = ['basic', 'skillOne', 'skillTwo', 'skillThree', 'ultimate'];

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
    advancements: ['warlock', 'assassin', 'thief', 'ninja'],
    basicAttack: {
      name: '毒刃',
      mpCost: 0,
      cooldown: 380,
      castTime: 0,
      damage: 0.95,
      actions: [{
        kind: 'projectile', count: 1, spreadDeg: 0, speed: 640, range: 340, radius: 8, pierce: 0,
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
        kind: 'projectile', count: 1, spreadDeg: 0, speed: 620, range: 340, radius: 8, pierce: 0,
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
    skillThree: {
      name: '腐蝕迷霧',
      mpCost: 26,
      cooldown: 9000,
      castTime: 0,
      damage: 0.6,
      actions: [{
        kind: 'area', radius: 150, maxDistance: 260, knockback: 0, color: 0x52be80,
        onHit: [
          { type: 'poison', duration: 6000, potency: 5, tickInterval: 1000 },
          { type: 'weaken', duration: 5000, potency: 0.3, mode: 'defense' }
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
    maxHp: 85,
    maxMp: 160,
    moveSpeed: 250,
    attackPower: 1,
    tier: 'basic',
    advancements: ['battlemage', 'elementalist', 'scholar', 'summoner'],
    basicAttack: {
      name: '奧術彈',
      mpCost: 0,
      cooldown: 250,
      castTime: 220,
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
      castTime: 0,
      damage: 2,
      actions: [{
        kind: 'projectile', count: 1, spreadDeg: 0, speed: 620, range: 560, radius: 18, pierce: 0,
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
    skillThree: {
      name: '雷霆一擊',
      mpCost: 30,
      cooldown: 10000,
      castTime: 0,
      damage: 2.5,
      actions: [{
        kind: 'area', radius: 110, maxDistance: 320, knockback: 0.3, color: 0xf7dc6f,
        onHit: [{ type: 'stun', duration: 1600, potency: 1 }]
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
    advancements: ['mechanic', 'artillerist', 'sniper', 'ammunition-expert'],
    basicAttack: {
      name: '精準射擊',
      mpCost: 0,
      cooldown: 480,
      castTime: 0,
      damage: 1.5,
      actions: [{
        kind: 'projectile', count: 1, spreadDeg: 0, speed: 1150, range: 800, radius: 5, pierce: 0,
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
        kind: 'projectile', count: 1, spreadDeg: 0, speed: 1350, range: 1100, radius: 6, pierce: 2,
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
        kind: 'projectile', count: 1, spreadDeg: 0, speed: 1100, range: 800, radius: 5, pierce: 0,
        texture: 'bullet', color: 0xf7dc6f, size: 1.1, knockback: 0.5, repeat: 2, repeatInterval: 100
      }]
    },
    skillThree: {
      name: '毒氣彈',
      mpCost: 24,
      cooldown: 9000,
      castTime: 0,
      damage: 0.9,
      actions: [{
        kind: 'area', radius: 140, maxDistance: 340, knockback: 0.2, color: 0x7dcea0,
        onHit: [{ type: 'poison', duration: 6000, potency: 6, tickInterval: 1000 }]
      }]
    },
    ultimate: {
      name: '彈幕掃射',
      mpCost: 40,
      cooldown: 14000,
      castTime: 0,
      damage: 1.3,
      actions: [{
        kind: 'projectile', count: 1, spreadDeg: 0, jitterDeg: 6, speed: 1200, range: 900, radius: 5, pierce: 0,
        texture: 'bullet', color: 0xf5b041, size: 1.1, knockback: 0.3, repeat: 7, repeatInterval: 90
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
    attackPower: 0.9,
    tier: 'basic',
    advancements: ['knight', 'priest', 'exorcist', 'guardian-angel'],
    basicAttack: {
      name: '聖光彈',
      mpCost: 0,
      cooldown: 500,
      castTime: 0,
      damage: 1.25,
      actions: [{
        kind: 'projectile', count: 1, spreadDeg: 0, speed: 560, range: 340, radius: 10, pierce: 0,
        texture: 'dot', color: 0xfcf3cf, size: 0.7, knockback: 0.4
      }]
    },
    skillOne: {
      name: '聖盾',
      mpCost: 18,
      cooldown: 10000,
      castTime: 0,
      damage: 0,
      actions: [],
      self: { color: 0x85c1e9, statuses: [{ type: 'shield', duration: 8000, potency: 45 }] }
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
    skillThree: {
      name: '審判之光',
      mpCost: 28,
      cooldown: 11000,
      castTime: 0,
      damage: 1.6,
      actions: [{
        kind: 'area', radius: 130, maxDistance: 280, knockback: 0.5, color: 0xfcf3cf,
        onHit: [{ type: 'weaken', duration: 6000, potency: 0.35, mode: 'attack' }]
      }],
      self: { color: 0xfcf3cf, heal: 25 }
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
          { type: 'damage-reduction', duration: 10000, potency: 0.3 },
          { type: 'regen', duration: 10000, potency: 6, tickInterval: 1000 },
          { type: 'attack-up', duration: 10000, potency: 0.4 },
          { type: 'shield', duration: 10000, potency: 60 }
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
    maxHp: 165,
    maxMp: 70,
    moveSpeed: 300,
    attackPower: 1.12,
    tier: 'basic',
    advancements: ['martial-artist', 'chi-master', 'judo', 'rogue'],
    basicAttack: {
      name: '連環拳',
      mpCost: 0,
      cooldown: 170,
      castTime: 0,
      damage: 0.75,
      actions: [{ kind: 'arc', range: 70, arcDeg: 100, knockback: 0.5, color: 0xf5b041, slashScale: 0.85 }],
      combo: { steps: 3, window: 600, finisherDamage: 1.5, finisherKnockback: 2.4 }
    },
    skillOne: {
      name: '衝拳',
      mpCost: 10,
      cooldown: 2500,
      castTime: 0,
      damage: 2.6,
      actions: [{ kind: 'arc', range: 110, arcDeg: 70, knockback: 2.6, color: 0xe74c3c, dash: 420 }]
    },
    skillTwo: {
      name: '三連打',
      mpCost: 14,
      cooldown: 4000,
      castTime: 0,
      damage: 1.3,
      actions: [{
        kind: 'arc', range: 85, arcDeg: 110, knockback: 0.7, color: 0xf5b041, repeat: 2, repeatInterval: 110
      }]
    },
    skillThree: {
      name: '震地掌',
      mpCost: 24,
      cooldown: 9500,
      castTime: 0,
      damage: 2.3,
      actions: [{
        kind: 'area', radius: 120, maxDistance: 0, knockback: 0.6, color: 0xdc7633,
        onHit: [{ type: 'stun', duration: 1400, potency: 1 }]
      }]
    },
    ultimate: {
      name: '旋風亂舞',
      mpCost: 35,
      cooldown: 14000,
      castTime: 0,
      damage: 1.6,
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
    attackPower: 1.05,
    tier: 'basic',
    advancements: ['swordmaster', 'ghost-swordsman', 'berserker', 'magic-swordsman'],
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
    skillThree: {
      name: '烈焰斬',
      mpCost: 24,
      cooldown: 8000,
      castTime: 0,
      damage: 2.2,
      actions: [{
        kind: 'arc', range: 140, arcDeg: 140, knockback: 1.2, color: 0xff6b35, slashScale: 1.2,
        onHit: [{ type: 'burn', duration: 5000, potency: 6, tickInterval: 1000 }]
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

function scaleAttack(attack: AttackDef, cooldownMultiplier: number, rangeMultiplier: number): AttackDef {
  return {
    ...attack,
    cooldown: Math.max(1, Math.round(attack.cooldown * cooldownMultiplier)),
    actions: attack.actions.map((action) => ({
      ...action,
      ...('range' in action && action.range !== undefined ? { range: Math.round(action.range * rangeMultiplier) } : {}),
      ...('maxDistance' in action ? { maxDistance: Math.round(action.maxDistance * rangeMultiplier) } : {})
    }))
  };
}

const SUMMONER_CLASS: ClassDefinition = {
  id: 'summoner',
  name: '召喚師',
  tagline: '讀條後以滑鼠左鍵指定位置，召喚四種各具特色的夥伴。',
  primaryColor: 0x5b2c6f,
  accentColor: 0x85c1e9,
  maxHp: 85,
  maxMp: 160,
  moveSpeed: 250,
  attackPower: 1.05,
  tier: 'advanced',
  advancements: [],
  advancementLevel: ADVANCEMENT_LEVEL,
  advancesFrom: 'mage',
  advancementBonuses: { attackPower: 1.05, range: 1.22, defense: 0.95 },
  basicAttack: scaleAttack(CLASSES.mage.basicAttack, 1, 1.22),
  skillOne: {
    name: '鋼鐵守衛', mpCost: 16, cooldown: 1500, castTime: 5000, damage: 0, actions: [],
    summon: { id: 'steel-guardian', name: '鋼鐵守衛', damageMultiplier: 0.8, speedMultiplier: 1, defenseMultiplier: 1.2, healthMultiplier: 1.2,
      passive: { kind: 'heal-on-hit', chance: 0.02, healRatio: 0.3 } }
  },
  skillTwo: {
    name: '雷精靈', mpCost: 22, cooldown: 5000, castTime: 3000, damage: 0, actions: [],
    summon: { id: 'thunder-spirit', name: '雷精靈', damageMultiplier: 0.7, speedMultiplier: 1, defenseMultiplier: 0.8, healthMultiplier: 0.8,
      passive: { kind: 'stun-on-attack', chance: 0.7, duration: 2000 } }
  },
  skillThree: {
    name: '黑貓', mpCost: 30, cooldown: 10000, castTime: 3000, damage: 0, actions: [],
    summon: { id: 'black-cat', name: '黑貓', damageMultiplier: 0.8, speedMultiplier: 3, defenseMultiplier: 0.7, healthMultiplier: 0.6,
      passive: { kind: 'low-health-frenzy', threshold: 0.2, damageBonus: 0.2, speedBonus: 0.07 } }
  },
  ultimate: {
    name: '火飛龍', mpCost: 50, cooldown: 15000, castTime: 9000, damage: 0, actions: [],
    summon: { id: 'fire-dragon', name: '火飛龍', damageMultiplier: 2, speedMultiplier: 0.8, defenseMultiplier: 1, healthMultiplier: 1,
      passive: { kind: 'burn-on-attack', duration: 5000, damageRatio: 0.2, tickInterval: 1000 } }
  }
};

export const CLASS_IDS = Object.keys(CLASSES) as ClassId[];

/** 24 個後期職業的定位與數值倍率；技能組承襲其母系，方便之後逐職客製化。 */
export const ADVANCED_CLASSES: Record<AdvancedClassId, AdvancedClassProfile> = {
  warlock: { id: 'warlock', name: '術士', advancesFrom: 'nightblade', tagline: '強化暗影與持續傷害，擅長削弱敵人。', bonuses: { attackPower: 1.12, skillCooldown: 0.94, range: 1.08 } },
  assassin: { id: 'assassin', name: '刺客', advancesFrom: 'nightblade', tagline: '迅捷爆發的近身獵手，擅長暴擊與突襲。', bonuses: { attackPower: 1.1, attackSpeed: 1.2, moveSpeed: 1.08 } },
  thief: { id: 'thief', name: '盜賊', advancesFrom: 'nightblade', tagline: '靈活多變，兼具機動性與持續輸出。', bonuses: { attackSpeed: 1.12, moveSpeed: 1.12, defense: 0.94 } },
  ninja: { id: 'ninja', name: '忍者', advancesFrom: 'nightblade', tagline: '擅長遠距離暗器與高速連續攻擊。', bonuses: { attackPower: 1.06, attackSpeed: 1.1, range: 1.18 } },

  battlemage: { id: 'battlemage', name: '戰鬥法師', advancesFrom: 'mage', tagline: '縮短施法冷卻，以魔法支援近身作戰。', bonuses: { attackPower: 1.08, skillCooldown: 0.88, defense: 0.94 } },
  elementalist: { id: 'elementalist', name: '元素法師', advancesFrom: 'mage', tagline: '專精元素爆發，擁有更廣的法術覆蓋。', bonuses: { attackPower: 1.16, range: 1.16, skillCooldown: 1.08 } },
  scholar: { id: 'scholar', name: '魔道學者', advancesFrom: 'mage', tagline: '精研魔道技巧，技能施放更加頻繁。', bonuses: { attackPower: 1.08, skillCooldown: 0.82, range: 1.06 } },
  summoner: { id: 'summoner', name: '召喚師', advancesFrom: 'mage', tagline: '讀條後以滑鼠左鍵指定位置，召喚四種各具特色的夥伴。', bonuses: { attackPower: 1.05, range: 1.22, defense: 0.95 } },

  mechanic: { id: 'mechanic', name: '機械師', advancesFrom: 'gunner', tagline: '強化連射節奏，以機械火力持續壓制。', bonuses: { attackPower: 1.08, attackSpeed: 1.15, skillCooldown: 0.94 } },
  artillerist: { id: 'artillerist', name: '槍炮師', advancesFrom: 'gunner', tagline: '重火力遠程專家，攻擊範圍與威力兼備。', bonuses: { attackPower: 1.18, range: 1.18, attackSpeed: 0.9 } },
  sniper: { id: 'sniper', name: '神槍手', advancesFrom: 'gunner', tagline: '追求精準與暴擊，專攻遠距高傷害。', bonuses: { attackPower: 1.2, range: 1.2, moveSpeed: 0.96 } },
  'ammunition-expert': { id: 'ammunition-expert', name: '彈藥家', advancesFrom: 'gunner', tagline: '熟練彈藥技巧，兼具攻速與技能爆發。', bonuses: { attackPower: 1.1, attackSpeed: 1.1, skillCooldown: 0.92 } },

  knight: { id: 'knight', name: '騎士', advancesFrom: 'cleric', tagline: '堅實的前線守護者，大幅提升防禦能力。', bonuses: { attackPower: 1.08, defense: 0.78, moveSpeed: 1.04 } },
  priest: { id: 'priest', name: '牧師', advancesFrom: 'cleric', tagline: '專精治癒與支援，技能冷卻更加迅速。', bonuses: { attackPower: 1.04, defense: 0.9, skillCooldown: 0.86 } },
  exorcist: { id: 'exorcist', name: '驅魔師', advancesFrom: 'cleric', tagline: '以聖力強化攻勢，擁有更遠的打擊距離。', bonuses: { attackPower: 1.16, range: 1.15, defense: 0.92 } },
  'guardian-angel': { id: 'guardian-angel', name: '守護天使', advancesFrom: 'cleric', tagline: '極致防護與穩定恢復，適合承受大量傷害。', bonuses: { attackPower: 1.02, defense: 0.7, moveSpeed: 1.03 } },

  'martial-artist': { id: 'martial-artist', name: '拳法家', advancesFrom: 'fighter', tagline: '以迅猛拳法連擊敵人，攻速與威力俱佳。', bonuses: { attackPower: 1.12, attackSpeed: 1.15, moveSpeed: 1.06 } },
  'chi-master': { id: 'chi-master', name: '氣功師', advancesFrom: 'fighter', tagline: '將格鬥氣勁延伸至遠方，提升攻擊距離。', bonuses: { attackPower: 1.1, range: 1.22, skillCooldown: 0.96 } },
  judo: { id: 'judo', name: '柔道', advancesFrom: 'fighter', tagline: '擅長穩健近身制敵，防禦與控制兼備。', bonuses: { attackPower: 1.08, defense: 0.82, attackSpeed: 1.05 } },
  rogue: { id: 'rogue', name: '流氓', advancesFrom: 'fighter', tagline: '不按常理出招，以高機動性搶攻制勝。', bonuses: { attackPower: 1.1, attackSpeed: 1.18, defense: 0.92 } },

  swordmaster: { id: 'swordmaster', name: '劍客', advancesFrom: 'swordsman', tagline: '精進劍術，攻擊力與斬擊範圍全面提升。', bonuses: { attackPower: 1.14, range: 1.1, attackSpeed: 1.06 } },
  'ghost-swordsman': { id: 'ghost-swordsman', name: '鬼劍士', advancesFrom: 'swordsman', tagline: '以詭譎劍勢牽制對手，技能冷卻更短。', bonuses: { attackPower: 1.08, skillCooldown: 0.88, range: 1.08 } },
  berserker: { id: 'berserker', name: '狂劍士', advancesFrom: 'swordsman', tagline: '以猛烈攻勢換取高爆發傷害。', bonuses: { attackPower: 1.24, attackSpeed: 1.08, defense: 1.08 } },
  'magic-swordsman': { id: 'magic-swordsman', name: '魔劍士', advancesFrom: 'swordsman', tagline: '融合魔力與劍技，攻擊距離和技能效率兼備。', bonuses: { attackPower: 1.12, range: 1.12, skillCooldown: 0.94 } }
};

/** 可遊玩的完整職業資料：進階職業沿用母系技能並套用設定倍率。 */
export const PLAYABLE_CLASSES = { ...CLASSES } as Record<PlayableClassId, ClassDefinition>;

for (const profile of Object.values(ADVANCED_CLASSES)) {
  const parent = CLASSES[profile.advancesFrom];
  const bonuses = profile.bonuses;
  const attackSpeed = bonuses.attackSpeed ?? 1;
  const skillCooldown = bonuses.skillCooldown ?? 1;
  const range = bonuses.range ?? 1;
  PLAYABLE_CLASSES[profile.id] = profile.id === 'summoner' ? SUMMONER_CLASS : {
    ...parent,
    id: profile.id,
    name: profile.name,
    tagline: profile.tagline,
    maxHp: parent.maxHp,
    moveSpeed: Math.round(parent.moveSpeed * (bonuses.moveSpeed ?? 1)),
    attackPower: parent.attackPower * (bonuses.attackPower ?? 1),
    basicAttack: scaleAttack(parent.basicAttack, skillCooldown / attackSpeed, range),
    skillOne: scaleAttack(parent.skillOne, skillCooldown, range),
    skillTwo: scaleAttack(parent.skillTwo, skillCooldown, range),
    skillThree: scaleAttack(parent.skillThree, skillCooldown, range),
    ultimate: scaleAttack(parent.ultimate, skillCooldown, range),
    tier: 'advanced',
    advancements: [],
    advancementLevel: ADVANCEMENT_LEVEL,
    advancementBonuses: bonuses,
    advancesFrom: profile.advancesFrom
  };
}

export function isClassId(value: unknown): value is ClassId {
  return typeof value === 'string' && value in CLASSES;
}

export function isPlayableClassId(value: unknown): value is PlayableClassId {
  return typeof value === 'string' && value in PLAYABLE_CLASSES;
}

export function getClassDefinition(classId: PlayableClassId): ClassDefinition {
  return PLAYABLE_CLASSES[classId];
}

export function getSkill(def: ClassDefinition, slot: SkillSlot): AttackDef {
  return slot === 'basic' ? def.basicAttack : def[slot];
}

/** 回傳母系目前可選的進階職業；已轉職角色不會再次取得轉職選項。 */
export function getAdvancementOptions(classId: PlayableClassId, level: number): ClassDefinition[] {
  const def = PLAYABLE_CLASSES[classId];
  if (!def || def.tier !== 'basic' || level < ADVANCEMENT_LEVEL) return [];
  return def.advancements
    .map((id) => PLAYABLE_CLASSES[id])
    .filter((option): option is ClassDefinition => Boolean(option) && level >= (option.advancementLevel ?? 0));
}
