import type Phaser from 'phaser';
import type { StatusEffectDef } from '../StatusEffects';

export interface DamageOptions {
  /** 擊退倍率：1 = 預設擊退，0 = 不擊退也不觸發硬直（例如持續傷害）。 */
  knockback?: number;
  /** 傷害跳字顏色（CSS 字串）。 */
  color?: string;
}

/** 玩家攻擊可命中的對象（Monster、Boss 皆實作）。 */
export interface CombatTarget extends Phaser.Physics.Arcade.Sprite {
  getIsAlive(): boolean;
  takeDamage(amount: number, attackerX: number, options?: DamageOptions): void;
  applyStatus(def: StatusEffectDef): void;
}

export interface AimInfo {
  /** 由角色指向滑鼠世界座標的弧度。 */
  angle: number;
  /** 角色與滑鼠世界座標的距離。 */
  distance: number;
}

export type AimProvider = () => AimInfo;

export interface CombatContext {
  getTargets: () => CombatTarget[];
  solidPlatforms?: Phaser.Physics.Arcade.StaticGroup;
}
