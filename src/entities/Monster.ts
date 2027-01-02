import Phaser from 'phaser';
import { CONSTANTS } from '../constants';
import { createGameText } from '../ui/createGameText';
import { StatusEffectManager, type StatusEffectDef } from '../systems/StatusEffects';
import type { DamageOptions } from '../systems/combat/types';
import { MONSTER_TYPES, type MonsterTypeDef, type MonsterTypeId } from '../data/monsters';

export interface MonsterOptions {
  respawn?: boolean;
  elite?: boolean;
  type?: MonsterTypeId;
}

export class Monster extends Phaser.Physics.Arcade.Sprite {
  private hp: number;
  private maxHp: number;
  private patrolMinX: number;
  private patrolMaxX: number;
  private direction: number = 1; // 1: right, -1: left
  private isAlive: boolean = true;
  private isHitStunned: boolean = false;
  private hpBar!: Phaser.GameObjects.Graphics;
  private spawnX: number;
  private spawnY: number;
  private hitStunTimer?: Phaser.Time.TimerEvent;
  private tintTimer?: Phaser.Time.TimerEvent;
  private respawnTimer?: Phaser.Time.TimerEvent;
  private rangedCooldown: number = 0;
  private target?: Phaser.Physics.Arcade.Sprite;
  private projectileGroup?: Phaser.Physics.Arcade.Group;
  private readonly def: MonsterTypeDef;
  private readonly baseTint?: number;
  private readonly expReward: number;
  private readonly canRespawn: boolean;
  private readonly isElite: boolean;
  private readonly status = new StatusEffectManager((type, potency) => {
    if (type === 'poison') this.takeDamage(potency, this.x, { knockback: 0, color: '#58d68d' });
    else if (type === 'burn') this.takeDamage(potency, this.x, { knockback: 0, color: '#ff6b35' });
  });

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    patrolDistance: number = 150,
    expReward: number = 30,
    options: MonsterOptions = {}
  ) {
    const typeId: MonsterTypeId = options.type ?? (options.elite ? 'elite-slime' : 'slime');
    const def = MONSTER_TYPES[typeId];
    const textureKey = Monster.ensureTexture(scene, def);

    super(scene, x, y, textureKey);
    this.def = def;
    this.baseTint = def.tint;
    this.isElite = def.isElite === true || options.elite === true;
    this.canRespawn = options.respawn ?? true;
    this.maxHp = def.maxHp;
    this.hp = this.maxHp;
    this.spawnX = x;
    this.spawnY = y;
    this.patrolMinX = x - patrolDistance;
    this.patrolMaxX = x + patrolDistance;
    this.expReward = options.type || options.elite ? def.exp : expReward;
    this.rangedCooldown = def.ranged ? def.ranged.cooldown * 0.5 : 0;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setCollideWorldBounds(true);
    this.setBounce(0.1);
    if (def.scale !== 1) {
      this.setScale(def.scale);
    }
    this.applyBaseTint();

    const body = this.body as Phaser.Physics.Arcade.Body;
    if (def.id === 'slime' || def.id === 'elite-slime') {
      // 史萊姆圖形從貼圖 y=10 開始；碰撞箱避開透明區並與可見形狀對齊。
      body.setSize(def.width, def.height - 10).setOffset(0, 10);
    } else {
      body.setSize(def.width, def.height).setOffset(0, 0);
    }

    this.hpBar = scene.add.graphics();
  }

  private static ensureTexture(scene: Phaser.Scene, def: MonsterTypeDef): string {
    const textureKey = `monster_${def.id}_tex`;
    if (scene.textures.exists(textureKey)) return textureKey;

    const g = scene.make.graphics({ x: 0, y: 0 });
    const w = def.width;
    const h = def.height;

    if (def.id === 'razor-wolf') {
      g.fillStyle(def.color, 1);
      g.fillRoundedRect(2, 10, w - 6, h - 14, 8);
      g.fillStyle(0xd35400, 1);
      g.fillTriangle(12, 10, 18, 1, 24, 10);
      g.fillTriangle(24, 10, 30, 2, 36, 10);
      g.fillStyle(0xb94700, 1);
      g.fillRect(8, h - 6, 8, 6);
      g.fillRect(w - 18, h - 6, 8, 6);
      g.fillStyle(0xff2e2e, 1);
      g.fillRect(w - 16, 15, 7, 5);
      g.fillStyle(0xffffff, 1);
      g.fillRect(w - 13, 16, 2, 2);
      g.fillTriangle(w - 12, 24, w - 9, 29, w - 6, 24);
    } else if (def.id === 'arcane-wisp') {
      g.fillStyle(def.color, 0.85);
      g.fillCircle(w / 2, 16, 16);
      g.fillStyle(0xd7a1ff, 0.75);
      g.fillTriangle(w / 2 - 12, 24, w / 2 - 6, h - 2, w / 2 - 2, 26);
      g.fillTriangle(w / 2 + 2, 26, w / 2 + 8, h - 2, w / 2 + 12, 24);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(w / 2 - 6, 15, 3.5);
      g.fillCircle(w / 2 + 6, 15, 3.5);
      g.fillStyle(0x5b2c6f, 1);
      g.fillRect(w / 2 - 7, 14, 2, 2);
      g.fillRect(w / 2 + 5, 14, 2, 2);
    } else if (def.id === 'stone-golem') {
      g.fillStyle(def.color, 1);
      g.fillRoundedRect(2, 2, w - 4, h - 4, 4);
      g.lineStyle(2, 0x34495e, 1);
      g.strokeRoundedRect(2, 2, w - 4, h - 4, 4);
      g.lineStyle(2, 0xf39c12, 1);
      g.lineBetween(10, 22, 18, 28);
      g.lineBetween(18, 28, 14, 36);
      g.lineBetween(34, 20, 28, 30);
      g.lineBetween(28, 30, 36, 36);
      g.fillStyle(0xf39c12, 1);
      g.fillRect(11, 10, 9, 6);
      g.fillRect(28, 10, 9, 6);
    } else {
      g.fillStyle(def.color, 1);
      g.fillRoundedRect(0, 10, w, h - 10, 12);
      g.fillStyle(0xffffff, 1);
      g.fillRect(10, 16, 8, 8);
      g.fillRect(30, 16, 8, 8);
      g.fillStyle(0x000000, 1);
      g.fillRect(14, 18, 3, 3);
      g.fillRect(34, 18, 3, 3);
    }

    g.generateTexture(textureKey, w, h);
    g.destroy();
    return textureKey;
  }

  public setTarget(target: Phaser.Physics.Arcade.Sprite) {
    this.target = target;
  }

  public setProjectileGroup(group: Phaser.Physics.Arcade.Group) {
    this.projectileGroup = group;
  }

  public getContactDamage(): number {
    return this.def.contactDamage;
  }

  public update(_time: number, delta: number) {
    if (!this.isAlive) {
      this.hpBar.clear();
      return;
    }

    this.status.update(delta);
    if (!this.isAlive) return;
    this.updateStatusTint();

    const body = this.body as Phaser.Physics.Arcade.Body;
    const speedMult = this.status.getSpeedMultiplier();

    // 僵直：無法移動與攻擊（保留垂直速度讓重力正常作用）
    if (this.status.isStunned()) {
      this.setVelocityX(0);
    } else if (!this.isHitStunned) {
      const target = this.target;
      const targetValid = Boolean(target && target.active && target.visible);

      if (this.def.ranged && target && targetValid && this.projectileGroup) {
        this.rangedCooldown -= delta;
        const dist = Phaser.Math.Distance.Between(this.x, this.y, target.x, target.y);
        if (dist <= this.def.ranged.range && this.rangedCooldown <= 0) {
          this.fireRangedProjectile(target);
          this.rangedCooldown = this.def.ranged.cooldown;
        }
      }

      let chasing = false;
      if (this.def.chase && target && targetValid) {
        const dx = target.x - this.x;
        const dy = Math.abs(target.y - this.y);
        if (dy < 80 && Math.abs(dx) <= this.def.chase.range) {
          chasing = true;
          this.direction = dx >= 0 ? 1 : -1;
          this.setFlipX(this.direction < 0);
          const atLeftEdge = this.x <= this.patrolMinX && this.direction < 0;
          const atRightEdge = this.x >= this.patrolMaxX && this.direction > 0;
          if (atLeftEdge || atRightEdge || (this.direction < 0 && body.blocked.left) || (this.direction > 0 && body.blocked.right)) {
            this.setVelocityX(0);
          } else {
            this.setVelocityX(this.direction * this.def.chase.speed * speedMult);
          }
        }
      }

      if (!chasing) {
        this.setVelocityX(this.direction * this.def.speed * speedMult);

        if (this.x <= this.patrolMinX) {
          this.direction = 1;
          this.setFlipX(false);
        } else if (this.x >= this.patrolMaxX) {
          this.direction = -1;
          this.setFlipX(true);
        } else if (body.blocked.left) {
          this.direction = 1;
          this.setFlipX(false);
        } else if (body.blocked.right) {
          this.direction = -1;
          this.setFlipX(true);
        }
      }
    }

    this.updateHpBar();
  }

  private fireRangedProjectile(target: Phaser.Physics.Arcade.Sprite) {
    const ranged = this.def.ranged;
    if (!ranged || !this.projectileGroup) return;

    const orb = this.projectileGroup.create(this.x, this.y - 4, 'monster_orb_tex') as Phaser.Physics.Arcade.Sprite;
    orb.setDepth(95);
    orb.setTint(ranged.color);
    orb.setCircle(10);
    orb.setData('damage', ranged.damage);
    (orb.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    orb.setCollideWorldBounds(false);

    const angle = Phaser.Math.Angle.Between(this.x, this.y, target.x, target.y);
    orb.setVelocity(Math.cos(angle) * ranged.projectileSpeed, Math.sin(angle) * ranged.projectileSpeed);

    this.scene.time.delayedCall(ranged.lifetime, () => {
      if (orb.active) orb.destroy();
    });
  }

  public applyStatus(def: StatusEffectDef) {
    if (this.isAlive) this.status.apply(def);
  }

  public takeDamage(rawAmount: number, attackerX: number, options: DamageOptions = {}) {
    if (!this.isAlive) return;

    const dmgTakenMult = this.def.damageTakenMultiplier ?? 1;
    const amount = Math.max(1, Math.round(rawAmount * dmgTakenMult * this.status.getDamageTakenMultiplier()));
    const rawKnockback = options.knockback ?? 1;
    const knockback = this.def.hitStunResist ? rawKnockback * 0.3 : rawKnockback;
    this.hp = Math.max(0, this.hp - amount);

    if (rawKnockback > 0) {
      this.setTintFill(0xffffff);
      this.tintTimer?.remove(false);
      this.tintTimer = this.scene.time.delayedCall(100, () => {
        this.tintTimer = undefined;
        if (!this.isAlive) return;
        this.applyBaseTint();
      });

      // 擊退效果與受擊硬直（knockback 為倍率）
      this.isHitStunned = true;
      const knockbackDir = this.x >= attackerX ? 1 : -1;
      this.setVelocity(
        knockbackDir * CONSTANTS.MONSTER_KNOCKBACK_X * knockback,
        CONSTANTS.MONSTER_KNOCKBACK_Y * Math.min(1, 0.4 + knockback * 0.3)
      );
      this.hitStunTimer?.remove(false);
      this.hitStunTimer = this.scene.time.delayedCall(CONSTANTS.MONSTER_HIT_STUN, () => {
        this.hitStunTimer = undefined;
        this.isHitStunned = false;
      });
    }

    // 傷害跳字 (Floating text)
    const floatText = createGameText(this.scene, this.x, this.y - 20, `-${amount}`, {
      fontSize: '16px',
      color: options.color ?? '#ff3333',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 3,
      padding: { x: 4, y: 7 }
    }).setOrigin(0.5);

    this.scene.tweens.add({
      targets: floatText,
      y: floatText.y - 35,
      alpha: 0,
      duration: 600,
      onComplete: () => floatText.destroy()
    });

    if (this.hp <= 0) {
      this.die();
    }
  }

  private die() {
    this.isAlive = false;
    this.status.clear();
    this.isHitStunned = false;
    this.hitStunTimer?.remove(false);
    this.hitStunTimer = undefined;
    this.tintTimer?.remove(false);
    this.tintTimer = undefined;
    this.clearTint();
    this.setVelocity(0, 0);
    this.setActive(false);
    this.setVisible(false);
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (body) {
      body.stop();
      body.enable = false;
    }
    this.hpBar.clear();
    this.hpBar.setVisible(false);
    this.emit('defeated', this.expReward, this.x, this.y, this.def.dropTable);

    // 副本不重生怪物
    this.respawnTimer?.remove(false);
    this.respawnTimer = undefined;
    if (this.canRespawn) {
      this.respawnTimer = this.scene.time.delayedCall(CONSTANTS.MONSTER_RESPAWN_TIME, () => {
        this.respawnTimer = undefined;
        this.respawn();
      });
    }
  }

  private respawn() {
    this.tintTimer?.remove(false);
    this.tintTimer = undefined;
    this.applyBaseTint();
    this.isAlive = true;
    this.isHitStunned = false;
    this.status.clear();
    this.hp = this.maxHp;
    this.rangedCooldown = this.def.ranged ? this.def.ranged.cooldown * 0.5 : 0;
    this.setPosition(this.spawnX, this.spawnY);
    this.setVelocity(0, 0);
    this.setAlpha(1);
    this.setActive(true);
    this.setVisible(true);
    this.hpBar.setVisible(true);
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (body) body.enable = true;
  }

  public override destroy(fromScene?: boolean) {
    this.status.clear();
    this.hitStunTimer?.remove(false);
    this.tintTimer?.remove(false);
    this.respawnTimer?.remove(false);
    this.hitStunTimer = undefined;
    this.tintTimer = undefined;
    this.respawnTimer = undefined;
    if (this.hpBar) {
      this.hpBar.destroy();
    }
    super.destroy(fromScene);
  }

  public getIsAlive(): boolean {
    return this.isAlive;
  }

  public getIsElite(): boolean {
    return this.isElite;
  }

  public getIsHitStunned(): boolean {
    return this.isHitStunned;
  }

  /** 僵直中的怪物無法攻擊（GameScene 用來略過接觸傷害）。 */
  public getIsStunned(): boolean {
    return this.isAlive && this.status.isStunned();
  }

  private applyBaseTint() {
    if (this.baseTint !== undefined) this.setTint(this.baseTint);
    else this.clearTint();
  }

  /** 有 Debuff 時以顏色提示（受擊閃白期間不覆蓋）。 */
  private updateStatusTint() {
    if (this.tintTimer) return;
    if (this.status.has('stun')) this.setTint(0xf9e79f);
    else if (this.status.has('burn')) this.setTint(0xff6b35);
    else if (this.status.has('poison')) this.setTint(0x58d68d);
    else if (this.status.has('weaken')) this.setTint(0xa569bd);
    else if (this.status.has('slow')) this.setTint(0x85c1e9);
    else if (this.status.has('defense-down')) this.setTint(0xf0b27a);
    else this.applyBaseTint();
  }

  private updateHpBar() {
    this.hpBar.clear();
    const bw = this.isElite ? 48 : 36;
    const bh = 5;
    const x = this.x - bw / 2;
    const y = this.y - (this.def.height * this.def.scale) / 2 - 10;

    this.hpBar.fillStyle(0x000000, 0.7);
    this.hpBar.fillRect(x, y, bw, bh);

    const pct = this.hp / this.maxHp;
    this.hpBar.fillStyle(0xe74c3c, 1);
    this.hpBar.fillRect(x, y, bw * pct, bh);
  }
}
