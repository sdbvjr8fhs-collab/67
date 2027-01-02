import Phaser from 'phaser';
import { getCombatTargetBounds, type CombatTarget } from './types';

export type ProjectileTexture = 'dot' | 'bullet' | 'wave';

export interface ProjectileSpec {
  x: number;
  y: number;
  angle: number;
  speed: number;
  range: number;
  radius: number;
  /** 額外可穿透的目標數（0 = 命中第一個目標就消失） */
  pierce: number;
  texture: ProjectileTexture;
  color: number;
  size: number;
  onHit: (target: CombatTarget, x: number, y: number) => void;
}

interface ProjectileState {
  spec: ProjectileSpec;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  pierceLeft: number;
  lifeLeft: number;
  hit: Set<CombatTarget>;
}

const TEXTURE_KEYS: Record<ProjectileTexture, string> = {
  dot: 'player_proj_dot',
  bullet: 'player_proj_bullet',
  wave: 'player_proj_wave'
};

/**
 * 玩家投射物。銷毀時機：命中、超過射程/時間、撞到實心平台、場景清理。
 * 命中以「上一幀到本幀的線段」檢測，避免高速子彈穿透目標。
 */
export class ProjectileSystem {
  private group?: Phaser.Physics.Arcade.Group;
  private collider?: Phaser.Physics.Arcade.Collider;
  private readonly states = new WeakMap<Phaser.GameObjects.GameObject, ProjectileState>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly getTargets: () => CombatTarget[],
    solidPlatforms?: Phaser.Physics.Arcade.StaticGroup
  ) {
    ProjectileSystem.createTextures(scene);
    this.group = scene.physics.add.group({ allowGravity: false });
    if (solidPlatforms) {
      this.collider = scene.physics.add.collider(this.group, solidPlatforms, (projectile) => {
        this.destroyProjectile(projectile as Phaser.Physics.Arcade.Sprite);
      });
    }
  }

  public fire(spec: ProjectileSpec) {
    if (!this.group?.children || !this.scene?.sys?.isActive()) return;
    const sprite = this.group.create(spec.x, spec.y, TEXTURE_KEYS[spec.texture]) as Phaser.Physics.Arcade.Sprite;
    sprite.setDepth(70).setTint(spec.color).setScale(spec.size).setRotation(spec.angle);
    const body = sprite.body as Phaser.Physics.Arcade.Body | null;
    if (!body) {
      sprite.destroy();
      return;
    }
    body.setAllowGravity(false);
    sprite.setVelocity(Math.cos(spec.angle) * spec.speed, Math.sin(spec.angle) * spec.speed);
    this.states.set(sprite, {
      spec,
      startX: spec.x,
      startY: spec.y,
      lastX: spec.x,
      lastY: spec.y,
      pierceLeft: spec.pierce,
      lifeLeft: (spec.range / Math.max(1, spec.speed)) * 1000 + 150,
      hit: new Set()
    });
  }

  public update(delta: number) {
    if (!this.group?.children?.entries?.length) return;
    const children = this.group.getChildren();
    const targets = this.getTargets();
    for (let index = children.length - 1; index >= 0; index--) {
      const sprite = children[index] as Phaser.Physics.Arcade.Sprite;
      const state = this.states.get(sprite);
      if (!state || !sprite.active) continue;

      state.lifeLeft -= delta;
      const traveled = Phaser.Math.Distance.Between(state.startX, state.startY, sprite.x, sprite.y);
      if (state.lifeLeft <= 0 || traveled >= state.spec.range) {
        this.destroyProjectile(sprite);
        continue;
      }

      let destroyed = false;
      for (const target of targets) {
        if (state.hit.has(target) || !target.active || !target.getIsAlive()) continue;
        if (!this.segmentHitsTarget(state, sprite.x, sprite.y, target)) continue;
        state.hit.add(target);
        state.spec.onHit(target, sprite.x, sprite.y);
        if (state.pierceLeft <= 0) {
          this.destroyProjectile(sprite);
          destroyed = true;
          break;
        }
        state.pierceLeft--;
      }
      if (!destroyed) {
        state.lastX = sprite.x;
        state.lastY = sprite.y;
      }
    }
  }

  public destroyProjectile(sprite: Phaser.Physics.Arcade.Sprite | undefined) {
    if (!sprite) return;
    this.states.delete(sprite);
    if (sprite.scene) sprite.destroy();
  }

  public clear() {
    if (this.group?.children?.entries) {
      this.group.clear(true, true);
    }
  }

  public shutdown() {
    this.clear();
    if (this.collider && this.scene?.physics?.world) this.collider.destroy();
    this.collider = undefined;
    // 場景關閉時 group 可能已被物理系統銷毀（children 為 undefined），此時不需再銷毀
    if (this.group?.children) this.group.destroy(true);
    this.group = undefined;
  }

  private segmentHitsTarget(state: ProjectileState, x: number, y: number, target: CombatTarget): boolean {
    const bounds = getCombatTargetBounds(target);
    const length = Phaser.Math.Distance.Between(state.lastX, state.lastY, x, y);
    const steps = Math.max(1, Math.ceil(length / Math.max(4, state.spec.radius)));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const px = state.lastX + (x - state.lastX) * t;
      const py = state.lastY + (y - state.lastY) * t;
      if (
        px >= bounds.left - state.spec.radius && px <= bounds.right + state.spec.radius &&
        py >= bounds.top - state.spec.radius && py <= bounds.bottom + state.spec.radius
      ) return true;
    }
    return false;
  }

  private static createTextures(scene: Phaser.Scene) {
    if (!scene.textures.exists(TEXTURE_KEYS.dot)) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xffffff, 1);
      g.fillCircle(10, 10, 10);
      g.generateTexture(TEXTURE_KEYS.dot, 20, 20);
      g.destroy();
    }
    if (!scene.textures.exists(TEXTURE_KEYS.bullet)) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xffffff, 1);
      g.fillRoundedRect(0, 0, 22, 6, 3);
      g.generateTexture(TEXTURE_KEYS.bullet, 22, 6);
      g.destroy();
    }
    if (!scene.textures.exists(TEXTURE_KEYS.wave)) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.lineStyle(6, 0xffffff, 1);
      g.beginPath();
      g.arc(-6, 20, 28, -0.9, 0.9, false);
      g.strokePath();
      g.generateTexture(TEXTURE_KEYS.wave, 30, 40);
      g.destroy();
    }
  }
}
