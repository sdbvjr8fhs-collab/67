import Phaser from 'phaser';
import type {
  ArcAction, AreaAction, AttackDef, ClassDefinition, ProjectileAction, SkillSlot
} from '../../data/classes';
import { getSkill } from '../../data/classes';
import { CRIT_DAMAGE_MULTIPLIER, MIN_BASIC_COOLDOWN } from '../../data/gear';
import type { StatusEffectDef } from '../StatusEffects';
import { CastBar } from './CastBar';
import { ProjectileSystem } from './ProjectileSystem';
import { EffectLayer } from './SlashEffect';
import { getCombatTargetBounds, type AimInfo, type AimProvider, type CombatTarget } from './types';

/** 戰鬥控制器需要從玩家取得/操作的能力。 */
export interface CombatOwner extends Phaser.GameObjects.Sprite {
  /** 已含等級成長、職業攻擊力與攻擊提升 Buff 的基礎傷害 */
  getAttackBase(): number;
  getMp(): number;
  spendMp(amount: number): boolean;
  healSelf(amount: number): void;
  applySelfStatus(def: StatusEffectDef): void;
  dashAlong(dirX: number, speed: number): void;
  getCritRate?(): number;
  getAttackSpeedBonus?(): number;
}

type AnyAction = ArcAction | AreaAction | ProjectileAction;

interface Pending {
  remaining: number;
  run: () => void;
}

const ALL_SLOTS: SkillSlot[] = ['basic', 'skillOne', 'skillTwo', 'skillThree', 'ultimate'];

/**
 * 職業戰鬥執行器：讀取 ClassDefinition，負責冷卻、讀條、弧形/投射物/範圍判定、自身 Buff。
 * 不使用 Phaser 計時器，延遲動作一律放在 pending 佇列由 update(delta) 推進，
 * 因此 shutdown() 後不會有殘留回呼，scene.restart() 時安全。
 */
export class ClassCombat {
  public readonly effects: EffectLayer;
  private readonly projectiles: ProjectileSystem;
  private readonly castBar: CastBar;
  private readonly cooldowns: Record<SkillSlot, number> = { basic: 0, skillOne: 0, skillTwo: 0, skillThree: 0, ultimate: 0 };
  private pending: Pending[] = [];
  private classDef: ClassDefinition;
  private comboCount = 0;
  private comboTimer = 0;
  private isShutdown = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly owner: CombatOwner,
    classDef: ClassDefinition,
    getTargets: () => CombatTarget[],
    private readonly getAim: AimProvider,
    solidPlatforms?: Phaser.Physics.Arcade.StaticGroup
  ) {
    this.classDef = classDef;
    this.getTargets = getTargets;
    this.effects = new EffectLayer(scene);
    this.projectiles = new ProjectileSystem(scene, getTargets, solidPlatforms);
    this.castBar = new CastBar(scene, owner, this.effects);
  }

  private readonly getTargets: () => CombatTarget[];

  public setClass(classDef: ClassDefinition) {
    this.classDef = classDef;
    this.resetState();
  }

  public isCasting(): boolean {
    return this.castBar.isActive();
  }

  public getCooldownRemaining(slot: SkillSlot): number {
    return this.cooldowns[slot];
  }

  public update(delta: number) {
    if (this.isShutdown) return;
    ALL_SLOTS.forEach((slot) => {
      this.cooldowns[slot] = Math.max(0, this.cooldowns[slot] - delta);
    });
    if (this.comboCount > 0) {
      this.comboTimer -= delta;
      if (this.comboTimer <= 0) this.comboCount = 0;
    }

    this.castBar.update(delta);
    this.projectiles.update(delta);

    if (this.pending.length > 0) {
      const due: Pending[] = [];
      this.pending = this.pending.filter((item) => {
        item.remaining -= delta;
        if (item.remaining <= 0) {
          due.push(item);
          return false;
        }
        return true;
      });
      due.forEach((item) => {
        if (!this.isShutdown) item.run();
      });
    }
  }

  /** 嘗試使用指定欄位。成功（含開始讀條）回傳 true。 */
  public tryUse(slot: SkillSlot, aim: AimInfo = this.getAim()): boolean {
    if (this.isShutdown || this.castBar.isActive()) return false;
    const skill = getSkill(this.classDef, slot);
    if (this.cooldowns[slot] > 0) return false;
    if (this.owner.getMp() < skill.mpCost) return false;

    if (skill.castTime > 0) {
      this.castBar.start(skill.castTime, skill.name, () => this.finishCast(slot, aim));
      return true;
    }
    return this.execute(slot, skill, aim);
  }

  /** 被攻擊時呼叫：若正在讀條則打斷。 */
  public interrupt(): boolean {
    return this.castBar.interrupt();
  }

  /** 靜默取消所有進行中的動作（死亡、復活、切換職業）。 */
  public resetState() {
    this.castBar.cancel();
    this.pending = [];
    this.comboCount = 0;
    this.comboTimer = 0;
  }

  public resetCooldowns() {
    ALL_SLOTS.forEach((slot) => { this.cooldowns[slot] = 0; });
  }

  /** 場景清理：銷毀所有投射物、特效、讀條。可重複呼叫。 */
  public shutdown() {
    this.isShutdown = true;
    this.pending = [];
    this.castBar.destroy();
    this.projectiles.shutdown();
    this.effects.clear();
  }

  private finishCast(slot: SkillSlot, aim: AimInfo) {
    this.execute(slot, getSkill(this.classDef, slot), aim);
  }

  private execute(slot: SkillSlot, skill: AttackDef, aim: AimInfo): boolean {
    if (!this.owner.spendMp(skill.mpCost)) return false;
    const speedBonus = slot === 'basic' ? (this.owner.getAttackSpeedBonus?.() ?? 0) : 0;
    this.cooldowns[slot] = slot === 'basic'
      ? Math.max(MIN_BASIC_COOLDOWN, Math.round(skill.cooldown / (1 + speedBonus / 100)))
      : skill.cooldown;

    let damageScale = skill.damage;
    let knockbackScale = 1;
    if (skill.combo) {
      this.comboCount = this.comboTimer > 0 ? this.comboCount + 1 : 1;
      this.comboTimer = skill.combo.window;
      if (this.comboCount >= skill.combo.steps) {
        damageScale = skill.combo.finisherDamage;
        knockbackScale = skill.combo.finisherKnockback;
        this.comboCount = 0;
        this.comboTimer = 0;
        this.effects.floatText(this.owner.x, this.owner.y - 52, 'COMBO!', '#f5b041', 16);
      }
    }

    if (skill.self) this.applySelf(skill);
    skill.actions.forEach((action) => this.runAction(action, damageScale, knockbackScale, aim));
    return true;
  }

  private applySelf(skill: AttackDef) {
    const self = skill.self;
    if (!self) return;
    if (self.heal) this.owner.healSelf(self.heal);
    self.statuses?.forEach((def) => this.owner.applySelfStatus(def));
    this.effects.burst(this.owner.x, this.owner.y, 60, self.color, 420);
    this.effects.floatText(this.owner.x, this.owner.y - 54, skill.name, '#fdfefe', 15);
  }

  private runAction(action: AnyAction, damageScale: number, knockbackScale: number, aim: AimInfo) {
    const repeats = action.kind === 'area' ? 0 : action.repeat ?? 0;
    const interval = action.kind === 'area' ? 0 : action.repeatInterval ?? 100;
    this.runActionOnce(action, damageScale, knockbackScale, aim);
    for (let i = 1; i <= repeats; i++) {
      this.pending.push({
        remaining: interval * i,
        // 連射沿用本次施放時的瞄準方向，確保子彈平行射出。
        run: () => this.runActionOnce(action, damageScale, knockbackScale, aim)
      });
    }
  }

  private runActionOnce(action: AnyAction, damageScale: number, knockbackScale: number, aim: AimInfo) {
    if (!this.owner.active || !this.scene?.sys?.isActive()) return;
    const damage = Math.max(0, Math.round(this.owner.getAttackBase() * damageScale * (action.damage ?? 1)));
    switch (action.kind) {
      case 'arc':
        this.doArc(action, damage, knockbackScale, aim);
        break;
      case 'area':
        this.doArea(action, damage, knockbackScale, aim);
        break;
      case 'projectile':
        this.doProjectile(action, damage, knockbackScale, aim);
        break;
    }
  }

  private doArc(action: ArcAction, damage: number, knockbackScale: number, aim: AimInfo) {
    const { x, y } = this.owner;
    const half = Phaser.Math.DegToRad(action.arcDeg) / 2;
    const full = action.arcDeg >= 360;
    this.effects.slash(x, y, aim.angle, action.range, Math.min(action.arcDeg, 359), action.color, action.slashScale ?? 1);
    if (action.dash) this.owner.dashAlong(Math.cos(aim.angle) >= 0 ? 1 : -1, action.dash);

    this.getTargets().forEach((target) => {
      if (!target.active || !target.getIsAlive()) return;
      const bounds = getCombatTargetBounds(target);
      const dx = Math.max(bounds.left - x, 0, x - bounds.right);
      const dy = Math.max(bounds.top - y, 0, y - bounds.bottom);
      const dist = Math.hypot(dx, dy);
      if (dist > action.range) return;
      if (!full && dist > 24) {
        const diff = Phaser.Math.Angle.Wrap(Phaser.Math.Angle.Between(x, y, bounds.centerX, bounds.centerY) - aim.angle);
        if (Math.abs(diff) > half) return;
      }
      this.hit(target, damage, action.knockback * knockbackScale, action.onHit);
    });
  }

  private doArea(action: AreaAction, damage: number, knockbackScale: number, aim: AimInfo) {
    const reach = Math.min(aim.distance, action.maxDistance);
    const cx = this.owner.x + Math.cos(aim.angle) * reach;
    const cy = action.maxDistance > 0 ? this.owner.y + Math.sin(aim.angle) * reach : this.owner.y;
    this.effects.burst(cx, cy, action.radius, action.color, 420);

    this.getTargets().forEach((target) => {
      if (!target.active || !target.getIsAlive()) return;
      const bounds = getCombatTargetBounds(target);
      const dx = Math.max(bounds.left - cx, 0, cx - bounds.right);
      const dy = Math.max(bounds.top - cy, 0, cy - bounds.bottom);
      if (Math.hypot(dx, dy) > action.radius) return;
      this.hit(target, damage, action.knockback * knockbackScale, action.onHit);
    });
  }

  private doProjectile(action: ProjectileAction, damage: number, knockbackScale: number, aim: AimInfo) {
    const spread = Phaser.Math.DegToRad(action.spreadDeg);
    const jitter = Phaser.Math.DegToRad(action.jitterDeg ?? 0);
    for (let i = 0; i < action.count; i++) {
      const offset = action.count > 1 ? -spread / 2 + (spread * i) / (action.count - 1) : 0;
      const angle = aim.angle + offset + (jitter ? Phaser.Math.FloatBetween(-jitter, jitter) : 0);
      this.projectiles.fire({
        x: this.owner.x + Math.cos(angle) * 24,
        y: this.owner.y + Math.sin(angle) * 24 - 4,
        angle,
        speed: action.speed,
        range: action.range,
        radius: action.radius,
        pierce: action.pierce,
        texture: action.texture,
        color: action.color,
        size: action.size,
        onHit: (target) => this.hit(target, damage, action.knockback * knockbackScale, action.onHit)
      });
    }
  }

  private hit(target: CombatTarget, damage: number, knockback: number, statuses?: StatusEffectDef[]) {
    if (!target.active || !target.getIsAlive()) return;
    if (damage > 0) {
      const critRate = this.owner.getCritRate?.() ?? 0;
      const isCrit = critRate > 0 && Math.random() * 100 < critRate;
      const finalDamage = isCrit ? Math.round(damage * CRIT_DAMAGE_MULTIPLIER) : damage;
      target.takeDamage(finalDamage, this.owner.x, { knockback, ...(isCrit ? { color: '#ff5555' } : {}) });
      if (isCrit && target.active) {
        this.effects.floatText(target.x, target.y - 40, 'CRIT!', '#ff5555', 14);
      }
    }
    if (!target.active || !target.getIsAlive()) return;
    statuses?.forEach((def) => target.applyStatus(def));
  }
}
