import Phaser from 'phaser';
import { CONSTANTS } from '../constants';
import { createGameText } from '../ui/createGameText';
import { StatusEffectManager, type StatusEffectDef } from '../systems/StatusEffects';
import type { DamageOptions } from '../systems/combat/types';

export interface MonsterOptions {
  respawn?: boolean;
  elite?: boolean;
}

const ELITE_MAX_HP = 320;
const ELITE_EXP_REWARD = 120;
const ELITE_SCALE = 1.35;
const ELITE_BASE_TINT = 0xff7b7b;

export class Monster extends Phaser.Physics.Arcade.Sprite {
  private hp: number = CONSTANTS.MONSTER_MAX_HP;
  private maxHp: number = CONSTANTS.MONSTER_MAX_HP;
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
    if (!scene.textures.exists('slime_tex')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // 史萊姆色塊 (綠色半圓或圓角矩形)
      g.fillStyle(0x2ecc71, 1);
      g.fillRoundedRect(0, 10, CONSTANTS.MONSTER_WIDTH, CONSTANTS.MONSTER_HEIGHT - 10, 12);
      // 眼睛
      g.fillStyle(0xffffff, 1);
      g.fillRect(10, 16, 8, 8);
      g.fillRect(30, 16, 8, 8);
      g.fillStyle(0x000000, 1);
      g.fillRect(14, 18, 3, 3);
      g.fillRect(34, 18, 3, 3);
      g.generateTexture('slime_tex', CONSTANTS.MONSTER_WIDTH, CONSTANTS.MONSTER_HEIGHT);
      g.destroy();
    }

    super(scene, x, y, 'slime_tex');
    this.isElite = options.elite === true;
    this.canRespawn = options.respawn ?? true;
    this.maxHp = this.isElite ? ELITE_MAX_HP : CONSTANTS.MONSTER_MAX_HP;
    this.hp = this.maxHp;
    this.spawnX = x;
    this.spawnY = y;
    this.patrolMinX = x - patrolDistance;
    this.patrolMaxX = x + patrolDistance;
    this.expReward = this.isElite ? ELITE_EXP_REWARD : expReward;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setCollideWorldBounds(true);
    this.setBounce(0.1);
    if (this.isElite) {
      this.setScale(ELITE_SCALE);
      this.setTint(ELITE_BASE_TINT);
    }

    const body = this.body as Phaser.Physics.Arcade.Body;
    // 史萊姆圖形從貼圖 y=10 開始；碰撞箱避開透明區並與可見形狀對齊。
    body.setSize(CONSTANTS.MONSTER_WIDTH, CONSTANTS.MONSTER_HEIGHT - 10).setOffset(0, 10);

    this.hpBar = scene.add.graphics();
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

    // 僵直：無法移動與攻擊（保留垂直速度讓重力正常作用）
    if (this.status.isStunned()) {
      this.setVelocityX(0);
    } else if (!this.isHitStunned) {
      this.setVelocityX(this.direction * CONSTANTS.MONSTER_SPEED * this.status.getSpeedMultiplier());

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

    this.updateHpBar();
  }

  public applyStatus(def: StatusEffectDef) {
    if (this.isAlive) this.status.apply(def);
  }

  public takeDamage(rawAmount: number, attackerX: number, options: DamageOptions = {}) {
    if (!this.isAlive) return;

    const amount = Math.max(1, Math.round(rawAmount * this.status.getDamageTakenMultiplier()));
    const knockback = options.knockback ?? 1;
    this.hp = Math.max(0, this.hp - amount);

    if (knockback > 0) {
      this.setTintFill(0xffffff);
      this.tintTimer?.remove(false);
      this.tintTimer = this.scene.time.delayedCall(100, () => {
        this.tintTimer = undefined;
        if (!this.isAlive) return;
        if (this.isElite) this.setTint(ELITE_BASE_TINT);
        else this.clearTint();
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
    this.emit('defeated', this.expReward, this.x, this.y);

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
    if (this.isElite) this.setTint(ELITE_BASE_TINT);
    else this.clearTint();
    this.isAlive = true;
    this.isHitStunned = false;
    this.status.clear();
    this.hp = this.maxHp;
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

  /** 有 Debuff 時以顏色提示（受擊閃白期間不覆蓋）。 */
  private updateStatusTint() {
    if (this.tintTimer) return;
    if (this.status.has('stun')) this.setTint(0xf9e79f);
    else if (this.status.has('burn')) this.setTint(0xff6b35);
    else if (this.status.has('poison')) this.setTint(0x58d68d);
    else if (this.status.has('weaken')) this.setTint(0xa569bd);
    else if (this.status.has('slow')) this.setTint(0x85c1e9);
    else if (this.status.has('defense-down')) this.setTint(0xf0b27a);
    else if (this.isElite) this.setTint(ELITE_BASE_TINT);
    else this.clearTint();
  }

  private updateHpBar() {
    this.hpBar.clear();
    const bw = this.isElite ? 48 : 36;
    const bh = 5;
    const x = this.x - bw / 2;
    const y = this.y - (CONSTANTS.MONSTER_HEIGHT * (this.isElite ? ELITE_SCALE : 1)) / 2 - 10;

    this.hpBar.fillStyle(0x000000, 0.7);
    this.hpBar.fillRect(x, y, bw, bh);

    const pct = this.hp / this.maxHp;
    this.hpBar.fillStyle(0xe74c3c, 1);
    this.hpBar.fillRect(x, y, bw * pct, bh);
  }
}
