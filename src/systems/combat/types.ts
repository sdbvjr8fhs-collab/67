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

export interface CombatTargetBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
  centerX: number;
  centerY: number;
}

/** 優先採用 Arcade 實際碰撞箱，避免透明貼圖區域被誤判為可命中目標。 */
export function getCombatTargetBounds(target: CombatTarget): CombatTargetBounds {
  const body = target.body as Phaser.Physics.Arcade.Body | null;
  if (body?.enable) {
    return {
      left: body.left,
      right: body.right,
      top: body.top,
      bottom: body.bottom,
      centerX: body.center.x,
      centerY: body.center.y
    };
  }
  const halfWidth = target.displayWidth / 2;
  const halfHeight = target.displayHeight / 2;
  return {
    left: target.x - halfWidth,
    right: target.x + halfWidth,
    top: target.y - halfHeight,
    bottom: target.y + halfHeight,
    centerX: target.x,
    centerY: target.y
  };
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
