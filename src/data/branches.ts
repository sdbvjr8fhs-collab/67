import {
  ADVANCED_CLASSES,
  CLASSES,
  type AdvancedClassId,
  type AttackDef,
  type ClassDefinition,
  type ClassId,
  type PlayableClassId,
  type SkillAction
} from './classes';
import type { StatusEffectDef } from '../systems/StatusEffects';

/** 分支解鎖等級，與轉職等級一致。 */
export const BRANCH_UNLOCK_LEVEL = 10;

export type BranchId =
  | 'swordsman-breaker' | 'swordsman-guardian'
  | 'fighter-asura' | 'fighter-ironwall'
  | 'gunner-deadeye' | 'gunner-tactician'
  | 'mage-pyro' | 'mage-frost'
  | 'nightblade-shadow' | 'nightblade-plague'
  | 'cleric-inquisitor' | 'cleric-warden';

/** 分支被動加成；乘數欄位預設為 1，百分點欄位預設為 0。 */
export interface BranchPassives {
  attackPower?: number;
  attackSpeedPct?: number;
  critRatePct?: number;
  damageTaken?: number;
  maxHpMul?: number;
  maxMpMul?: number;
  healPowerMul?: number;
  moveSpeedMul?: number;
  skillCooldownMul?: number;
  mpCostMul?: number;
  dotPotencyMul?: number;
}

/** 單一技能的分支強化設定。 */
export interface SkillUpgrade {
  name?: string;
  damageMul?: number;
  cooldownMul?: number;
  mpCostMul?: number;
  radiusMul?: number;
  rangeMul?: number;
  pierceAdd?: number;
  repeatAdd?: number;
  addOnHit?: StatusEffectDef[];
  selfHeal?: number;
  selfStatuses?: StatusEffectDef[];
}

export interface BranchDefinition {
  id: BranchId;
  baseClass: ClassId;
  archetype: 'burst' | 'control';
  name: string;
  tagline: string;
  passives: BranchPassives;
  skills: {
    skillThree?: SkillUpgrade;
    ultimate?: SkillUpgrade;
  };
}

export const BRANCHES: Record<BranchId, BranchDefinition> = {
  'swordsman-breaker': {
    id: 'swordsman-breaker',
    baseClass: 'swordsman',
    archetype: 'burst',
    name: '破軍劍豪',
    tagline: '強化爆發與暴擊，換取些許承傷風險。',
    passives: { attackPower: 1.08, critRatePct: 5, damageTaken: 1.05 },
    skills: {
      skillThree: { name: '焚天斬', damageMul: 1.25, rangeMul: 1.15 },
      ultimate: { name: '斷空絕斬', damageMul: 1.3, pierceAdd: 2, mpCostMul: 1.1 }
    }
  },
  'swordsman-guardian': {
    id: 'swordsman-guardian',
    baseClass: 'swordsman',
    archetype: 'control',
    name: '鋼壁劍衛',
    tagline: '大幅提升生存與控場能力，穩守前線。',
    passives: { damageTaken: 0.88, maxHpMul: 1.1, attackPower: 1.02 },
    skills: {
      skillThree: {
        name: '炎牆斬',
        cooldownMul: 0.9,
        addOnHit: [{ type: 'slow', duration: 2500, potency: 0.35 }],
        selfStatuses: [{ type: 'shield', duration: 6000, potency: 30 }]
      },
      ultimate: {
        name: '鎮壓裂空',
        damageMul: 0.9,
        addOnHit: [{ type: 'stun', duration: 1200, potency: 1 }],
        selfStatuses: [{ type: 'damage-reduction', duration: 6000, potency: 0.2 }]
      }
    }
  },
  'fighter-asura': {
    id: 'fighter-asura',
    baseClass: 'fighter',
    archetype: 'burst',
    name: '修羅連擊',
    tagline: '追求極致連段與攻速的高風險輸出。',
    passives: { attackPower: 1.06, attackSpeedPct: 8, damageTaken: 1.05 },
    skills: {
      skillThree: { name: '修羅震擊', damageMul: 1.2, radiusMul: 1.15 },
      ultimate: { name: '修羅亂舞', repeatAdd: 2, damageMul: 0.85, mpCostMul: 1.15 }
    }
  },
  'fighter-ironwall': {
    id: 'fighter-ironwall',
    baseClass: 'fighter',
    archetype: 'control',
    name: '鐵壁鬥士',
    tagline: '強化血量與減傷，以緩速牽制敵人。',
    passives: { maxHpMul: 1.12, damageTaken: 0.9 },
    skills: {
      skillThree: {
        name: '鎮岳掌',
        cooldownMul: 0.85,
        damageMul: 0.95,
        radiusMul: 1.2,
        addOnHit: [{ type: 'slow', duration: 3000, potency: 0.4 }]
      },
      ultimate: {
        name: '不動旋風',
        damageMul: 0.95,
        addOnHit: [{ type: 'slow', duration: 2500, potency: 0.3 }],
        selfStatuses: [{ type: 'damage-reduction', duration: 5000, potency: 0.25 }]
      }
    }
  },
  'gunner-deadeye': {
    id: 'gunner-deadeye',
    baseClass: 'gunner',
    archetype: 'burst',
    name: '神射手',
    tagline: '犧牲少許機動性，換取高暴擊與穿透火力。',
    passives: { attackPower: 1.06, critRatePct: 8, moveSpeedMul: 0.95 },
    skills: {
      skillThree: { name: '爆裂榴彈', damageMul: 2.0, radiusMul: 1.1 },
      ultimate: { name: '貫穿彈幕', damageMul: 1.15, pierceAdd: 1, rangeMul: 1.1 }
    }
  },
  'gunner-tactician': {
    id: 'gunner-tactician',
    baseClass: 'gunner',
    archetype: 'control',
    name: '戰術支援',
    tagline: '靈活走位搭配減速與虛弱效果壓制戰場。',
    passives: { damageTaken: 0.92, moveSpeedMul: 1.08, skillCooldownMul: 0.92, mpCostMul: 0.9 },
    skills: {
      skillThree: {
        name: '凍結煙幕彈',
        radiusMul: 1.25,
        addOnHit: [
          { type: 'slow', duration: 3500, potency: 0.45 },
          { type: 'weaken', duration: 4000, potency: 0.25, mode: 'attack' }
        ]
      },
      ultimate: {
        name: '壓制掃射',
        repeatAdd: 2,
        damageMul: 0.85,
        addOnHit: [{ type: 'slow', duration: 2000, potency: 0.35 }]
      }
    }
  },
  'mage-pyro': {
    id: 'mage-pyro',
    baseClass: 'mage',
    archetype: 'burst',
    name: '炎爆術士',
    tagline: '提高法術爆發與範圍，耗魔略高。',
    passives: { attackPower: 1.08, critRatePct: 5, mpCostMul: 1.1 },
    skills: {
      skillThree: { name: '天雷轟擊', damageMul: 1.25, radiusMul: 1.15 },
      ultimate: {
        name: '熾焰隕落',
        damageMul: 1.2,
        radiusMul: 1.15,
        cooldownMul: 1.05,
        addOnHit: [{ type: 'burn', duration: 4000, potency: 8, tickInterval: 1000 }]
      }
    }
  },
  'mage-frost': {
    id: 'mage-frost',
    baseClass: 'mage',
    archetype: 'control',
    name: '冰霜賢者',
    tagline: '強化魔力續航與技能循環，附加凍結控場。',
    passives: { maxMpMul: 1.15, skillCooldownMul: 0.92, damageTaken: 0.95, mpCostMul: 0.9 },
    skills: {
      skillThree: {
        name: '凍雷陣',
        damageMul: 0.9,
        cooldownMul: 0.9,
        addOnHit: [{ type: 'slow', duration: 3000, potency: 0.5 }]
      },
      ultimate: {
        name: '絕對零度',
        damageMul: 0.8,
        radiusMul: 1.25,
        cooldownMul: 0.9,
        addOnHit: [
          { type: 'slow', duration: 4000, potency: 0.6 },
          { type: 'stun', duration: 1200, potency: 1 }
        ]
      }
    }
  },
  'nightblade-shadow': {
    id: 'nightblade-shadow',
    baseClass: 'nightblade',
    archetype: 'burst',
    name: '影殺者',
    tagline: '提升直傷、暴擊與攻速，迅速收割敵人。',
    passives: { attackPower: 1.08, critRatePct: 8, attackSpeedPct: 5, damageTaken: 1.05 },
    skills: {
      skillThree: { name: '蝕骨毒霧', damageMul: 1.8 },
      ultimate: { name: '處刑印記', damageMul: 1.35, cooldownMul: 0.9 }
    }
  },
  'nightblade-plague': {
    id: 'nightblade-plague',
    baseClass: 'nightblade',
    archetype: 'control',
    name: '瘟疫術士',
    tagline: '強化持續傷害與減益覆蓋範圍，穩健生存。',
    passives: { dotPotencyMul: 1.5, damageTaken: 0.92, maxHpMul: 1.08, skillCooldownMul: 0.95 },
    skills: {
      skillThree: {
        name: '瘟疫迷霧',
        radiusMul: 1.25,
        cooldownMul: 0.9,
        addOnHit: [{ type: 'slow', duration: 3000, potency: 0.35 }]
      },
      ultimate: {
        name: '萬毒之主',
        radiusMul: 1.2,
        addOnHit: [{ type: 'weaken', duration: 6000, potency: 0.25, mode: 'attack' }]
      }
    }
  },
  'cleric-inquisitor': {
    id: 'cleric-inquisitor',
    baseClass: 'cleric',
    archetype: 'burst',
    name: '審判者',
    tagline: '以治療量換取更強的聖光輸出與暴擊。',
    passives: { attackPower: 1.15, critRatePct: 5, healPowerMul: 0.85 },
    skills: {
      skillThree: { name: '裁決聖光', damageMul: 1.4, radiusMul: 1.1 },
      ultimate: {
        name: '聖罰領域',
        damageMul: 1.4,
        radiusMul: 1.15,
        cooldownMul: 0.9,
        addOnHit: [{ type: 'weaken', duration: 6000, potency: 0.3, mode: 'attack' }]
      }
    }
  },
  'cleric-warden': {
    id: 'cleric-warden',
    baseClass: 'cleric',
    archetype: 'control',
    name: '守護者',
    tagline: '極致治療、護盾與減傷，打造最強防線。',
    passives: { healPowerMul: 1.3, damageTaken: 0.88, maxHpMul: 1.1 },
    skills: {
      skillThree: {
        name: '庇護之光',
        cooldownMul: 0.9,
        selfHeal: 25,
        selfStatuses: [{ type: 'shield', duration: 6000, potency: 30 }]
      },
      ultimate: {
        name: '聖域庇護',
        selfStatuses: [
          { type: 'damage-reduction', duration: 12000, potency: 0.4 },
          { type: 'shield', duration: 12000, potency: 100 },
          { type: 'regen', duration: 12000, potency: 9, tickInterval: 1000 }
        ]
      }
    }
  }
};
const resolvedClassCache = new Map<string, ClassDefinition>();

export function isBranchId(value: unknown): value is BranchId {
  return typeof value === 'string' && value in BRANCHES;
}

export function resolveBaseClassId(classId: PlayableClassId): ClassId {
  if (classId in CLASSES) return classId as ClassId;
  return ADVANCED_CLASSES[classId as AdvancedClassId].advancesFrom;
}

export function getBranchOptions(classId: PlayableClassId): BranchDefinition[] {
  const baseClass = resolveBaseClassId(classId);
  return Object.values(BRANCHES).filter((branch) => branch.baseClass === baseClass);
}

export function isBranchValidFor(branchId: BranchId, classId: PlayableClassId): boolean {
  return BRANCHES[branchId].baseClass === resolveBaseClassId(classId);
}

export function getBranchPassives(branchId?: BranchId): BranchPassives {
  return branchId ? BRANCHES[branchId].passives : {};
}

function mergeStatuses(base: StatusEffectDef[] | undefined, extra: StatusEffectDef[]): StatusEffectDef[] {
  const result = base ? base.map((status) => ({ ...status })) : [];
  extra.forEach((incoming) => {
    const idx = result.findIndex((status) => status.type === incoming.type);
    if (idx >= 0) result[idx] = { ...incoming };
    else result.push({ ...incoming });
  });
  return result;
}

function applyDotPotency(statuses: StatusEffectDef[] | undefined, dotPotencyMul: number): StatusEffectDef[] | undefined {
  if (!statuses) return undefined;
  return statuses.map((status) => (
    (status.type === 'poison' || status.type === 'burn') && dotPotencyMul !== 1
      ? { ...status, potency: Math.round(status.potency * dotPotencyMul * 10) / 10 }
      : { ...status }
  ));
}

function applyActionPassives(action: SkillAction, dotPotencyMul: number): SkillAction {
  const onHit = applyDotPotency(action.onHit, dotPotencyMul);
  return {
    ...action,
    ...(onHit ? { onHit } : {})
  };
}

function applyActionUpgrade(action: SkillAction, upgrade: SkillUpgrade): SkillAction {
  const nextOnHit = upgrade.addOnHit && upgrade.addOnHit.length > 0
    ? mergeStatuses(action.onHit, upgrade.addOnHit)
    : action.onHit;

  if (action.kind === 'area') {
    return {
      ...action,
      radius: upgrade.radiusMul !== undefined ? Math.round(action.radius * upgrade.radiusMul) : action.radius,
      maxDistance: upgrade.rangeMul !== undefined && action.maxDistance > 0
        ? Math.round(action.maxDistance * upgrade.rangeMul)
        : action.maxDistance,
      ...(nextOnHit ? { onHit: nextOnHit } : {})
    };
  }

  if (action.kind === 'projectile') {
    return {
      ...action,
      range: upgrade.rangeMul !== undefined ? Math.round(action.range * upgrade.rangeMul) : action.range,
      pierce: upgrade.pierceAdd !== undefined ? action.pierce + upgrade.pierceAdd : action.pierce,
      repeat: upgrade.repeatAdd !== undefined ? (action.repeat ?? 0) + upgrade.repeatAdd : action.repeat,
      ...(nextOnHit ? { onHit: nextOnHit } : {})
    };
  }

  return {
    ...action,
    range: upgrade.rangeMul !== undefined ? Math.round(action.range * upgrade.rangeMul) : action.range,
    repeat: upgrade.repeatAdd !== undefined ? (action.repeat ?? 0) + upgrade.repeatAdd : action.repeat,
    ...(nextOnHit ? { onHit: nextOnHit } : {})
  };
}
function resolveSkill(attack: AttackDef, passives: BranchPassives, upgrade?: SkillUpgrade): AttackDef {
  if (attack.summon) return attack;
  const dotPotencyMul = passives.dotPotencyMul ?? 1;
  const passiveCooldownMul = passives.skillCooldownMul ?? 1;
  const passiveMpCostMul = passives.mpCostMul ?? 1;

  let next: AttackDef = {
    ...attack,
    cooldown: Math.max(1, Math.round(attack.cooldown * passiveCooldownMul)),
    mpCost: Math.max(0, Math.round(attack.mpCost * passiveMpCostMul)),
    actions: attack.actions.map((action) => applyActionPassives(action, dotPotencyMul)),
    ...(attack.self ? {
      self: {
        ...attack.self,
        ...(attack.self.statuses ? { statuses: attack.self.statuses.map((status) => ({ ...status })) } : {})
      }
    } : {})
  };

  if (!upgrade) return next;

  next = {
    ...next,
    name: upgrade.name ?? next.name,
    damage: upgrade.damageMul !== undefined ? Math.round(next.damage * upgrade.damageMul * 100) / 100 : next.damage,
    cooldown: upgrade.cooldownMul !== undefined ? Math.max(1, Math.round(next.cooldown * upgrade.cooldownMul)) : next.cooldown,
    mpCost: upgrade.mpCostMul !== undefined ? Math.max(0, Math.round(next.mpCost * upgrade.mpCostMul)) : next.mpCost,
    actions: next.actions.map((action) => applyActionUpgrade(action, upgrade))
  };

  if (upgrade.selfHeal !== undefined || (upgrade.selfStatuses && upgrade.selfStatuses.length > 0)) {
    const baseSelf = next.self ?? { color: 0xf9e79f };
    next.self = {
      ...baseSelf,
      ...(upgrade.selfHeal !== undefined ? { heal: (baseSelf.heal ?? 0) + upgrade.selfHeal } : {}),
      ...(upgrade.selfStatuses && upgrade.selfStatuses.length > 0
        ? { statuses: mergeStatuses(baseSelf.statuses, upgrade.selfStatuses) }
        : {})
    };
  }

  return next;
}

/** 依基礎／進階職業與分支解析出最終 ClassDefinition（會快取且不修改原物件）。 */
export function resolveBranchClass(base: ClassDefinition, branchId?: BranchId): ClassDefinition {
  if (!branchId || !isBranchValidFor(branchId, base.id)) return base;
  const cacheKey = `${base.id}:${branchId}`;
  const cached = resolvedClassCache.get(cacheKey);
  if (cached) return cached;

  const branch = BRANCHES[branchId];
  const passives = branch.passives;
  const moveSpeedMul = passives.moveSpeedMul ?? 1;

  const resolved: ClassDefinition = {
    ...base,
    moveSpeed: Math.round(base.moveSpeed * moveSpeedMul),
    basicAttack: {
      ...base.basicAttack,
      actions: base.basicAttack.actions.map((action) => applyActionPassives(action, passives.dotPotencyMul ?? 1))
    },
    skillOne: resolveSkill(base.skillOne, passives),
    skillTwo: resolveSkill(base.skillTwo, passives),
    skillThree: resolveSkill(base.skillThree, passives, branch.skills.skillThree),
    ultimate: resolveSkill(base.ultimate, passives, branch.skills.ultimate)
  };

  resolvedClassCache.set(cacheKey, resolved);
  return resolved;
}

export function describeBranchPassives(branch: BranchDefinition): string {
  const passives = branch.passives;
  const labels: string[] = [];
  if (passives.attackPower !== undefined) labels.push(`攻擊 ${passives.attackPower}×`);
  if (passives.attackSpeedPct !== undefined) labels.push(`攻速 +${passives.attackSpeedPct}%`);
  if (passives.critRatePct !== undefined) labels.push(`暴擊 +${passives.critRatePct}%`);
  if (passives.damageTaken !== undefined) labels.push(`承傷 ${passives.damageTaken}×`);
  if (passives.maxHpMul !== undefined) labels.push(`HP ${passives.maxHpMul}×`);
  if (passives.maxMpMul !== undefined) labels.push(`MP ${passives.maxMpMul}×`);
  if (passives.healPowerMul !== undefined) labels.push(`治療 ${passives.healPowerMul}×`);
  if (passives.moveSpeedMul !== undefined) labels.push(`移速 ${passives.moveSpeedMul}×`);
  if (passives.skillCooldownMul !== undefined) labels.push(`技能冷卻 ${passives.skillCooldownMul}×`);
  if (passives.mpCostMul !== undefined) labels.push(`魔耗 ${passives.mpCostMul}×`);
  if (passives.dotPotencyMul !== undefined) labels.push(`持續傷 ${passives.dotPotencyMul}×`);
  return labels.join('・');
}
