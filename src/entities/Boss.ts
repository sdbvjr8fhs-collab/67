import Phaser from 'phaser';
import { StatusEffectManager, type StatusEffectDef } from '../systems/StatusEffects';
import type { DamageOptions } from '../systems/combat/types';
import { createGameText } from '../ui/createGameText';

const BOSS_WIDTH = 104;
const BOSS_HEIGHT = 96;
const BOSS_MAX_HP = 1200;
const CONTACT_DAMAGE = 18;
const CHARGE_DAMAGE = 32;
const SLAM_DAMAGE = 38;
const PROJECTILE_DAMAGE = 24;
const BOSS_EXP_REWARD = 300;

export class Boss extends Phaser.Physics.Arcade.Sprite {
  private hp = BOSS_MAX_HP;
  private isAlive = true;
  private isAttacking = false;
  private attackIndex = 0;
  private attackCooldown = 1100;
  private stateToken = 0;
  private hpBar: Phaser.GameObjects.Graphics;
  private telegraph?: Phaser.GameObjects.GameObject;
  private attackHitbox: Phaser.Physics.Arcade.Sprite;
  private projectiles: Phaser.Physics.Arcade.Group;
  private readonly status = new StatusEffectManager((type, potency) => {
    if (type === 'poison') this.takeDamage(potency, this.x, { knockback: 0, color: '#58d68d' });
    else if (type === 'burn') this.takeDamage(potency, this.x, { knockback: 0, color: '#ff6b35' });
  });

  constructor(scene: Phaser.Scene, x: number, y: number) {
    Boss.createTextures(scene);
    super(scene, x, y, 'boss_tex');

    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setCollideWorldBounds(true);
    this.setBounce(0.08);

    const body = this.body as Phaser.Physics.Arcade.Body;
    // 對齊貼圖中的身體與頭角外緣，讓碰撞箱中心與 104×96 視覺模型一致。
    body.setSize(BOSS_WIDTH - 8, BOSS_HEIGHT - 8).setOffset(4, 4);

    this.hpBar = scene.add.graphics();
    this.attackHitbox = scene.physics.add.sprite(x, y, 'boss_slam_tex');
    this.attackHitbox.setActive(false).setVisible(false);
    const attackBody = this.attackHitbox.body as Phaser.Physics.Arcade.Body;
    attackBody.setAllowGravity(false);
    attackBody.enable = false;

    this.projectiles = scene.physics.add.group();
  }

  public update(_time: number, delta: number, player: Phaser.Physics.Arcade.Sprite) {
    if (!this.isAlive) {
      this.hpBar.clear();
      return;
    }

    this.status.update(delta);
    if (!this.isAlive) return;
    this.updateHpBar();
    this.updateStatusTint();
    if (this.isAttacking) return;

    // 減速 Debuff 會讓 BOSS 的攻擊準備時間變長
    this.attackCooldown -= delta * this.status.getSpeedMultiplier();
    if (this.attackCooldown <= 0 && !this.status.isStunned()) {
      this.beginAttack(player);
    }
  }

  public getIsAlive(): boolean {
    return this.isAlive;
  }

  public getContactDamage(): number {
    return this.isAttacking ? CHARGE_DAMAGE : CONTACT_DAMAGE;
  }

  public getAttackHitbox(): Phaser.Physics.Arcade.Sprite {
    return this.attackHitbox;
  }

  public getProjectiles(): Phaser.Physics.Arcade.Group {
    return this.projectiles;
  }

  public getProjectileDamage(): number {
    return PROJECTILE_DAMAGE;
  }

  public getSlamDamage(): number {
    return SLAM_DAMAGE;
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
      this.scene.time.delayedCall(90, () => {
        if (this.isAlive && this.active && !this.isAttacking) this.clearTint();
      });
    }

    const floatText = createGameText(this.scene, this.x, this.y - 70, `-${amount}`, {
      fontSize: '22px',
      color: options.color ?? '#ff7675',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
      padding: { x: 5, y: 8 }
    }).setOrigin(0.5).setDepth(120);
    this.scene.tweens.add({
      targets: floatText,
      y: floatText.y - 42,
      alpha: 0,
      duration: 650,
      onComplete: () => floatText.destroy()
    });

    if (this.hp <= 0) {
      this.die();
      return;
    }

    if (knockback > 0 && !this.isAttacking) {
      const direction = this.x >= attackerX ? 1 : -1;
      this.setVelocityX(direction * 70 * Math.min(knockback, 1.5));
    }
  }

  public consumeProjectile(projectile: Phaser.GameObjects.GameObject) {
    projectile.destroy();
  }

  public shutdown() {
    this.stateToken++;
    this.isAttacking = false;
    this.status.clear();
    this.telegraph?.destroy();
    this.telegraph = undefined;
    if (this.attackHitbox?.body) {
      (this.attackHitbox.body as Phaser.Physics.Arcade.Body).enable = false;
    }
    if (this.attackHitbox?.active) {
      this.attackHitbox.setActive(false).setVisible(false);
    }
    if (this.projectiles?.children) {
      this.projectiles.clear(true, true);
    }
    this.hpBar?.clear();
  }

  public override destroy(fromScene?: boolean) {
    this.shutdown();
    this.hpBar?.destroy();
    this.attackHitbox?.destroy();
    super.destroy(fromScene);
  }

  private beginAttack(player: Phaser.Physics.Arcade.Sprite) {
    this.isAttacking = true;
    this.attackIndex = (this.attackIndex + 1) % 3;
    if (this.attackIndex === 0) {
      this.beginCharge(player);
    } else if (this.attackIndex === 1) {
      this.beginSlam();
    } else {
      this.beginProjectileVolley(player);
    }
  }

  private beginCharge(player: Phaser.Physics.Arcade.Sprite) {
    const direction = player.x >= this.x ? 1 : -1;
    this.setTint(0xf39c12);
    this.flashTelegraph(0xf39c12, 62, 0.38);
    const token = this.stateToken;
    this.scene.time.delayedCall(700, () => {
      if (!this.isCurrentAttack(token)) return;
      this.clearTint();
      this.telegraph?.destroy();
      this.telegraph = undefined;
      this.setVelocityX(direction * 480);
      this.scene.time.delayedCall(620, () => {
        if (!this.isCurrentAttack(token)) return;
        this.setVelocityX(0);
        this.finishAttack(1300);
      });
    });
  }

  private beginSlam() {
    this.setTint(0xe74c3c);
    const zoneY = this.y + BOSS_HEIGHT / 2 + 10;
    const warning = this.scene.add.ellipse(this.x, zoneY, 280, 82, 0xe74c3c, 0.35).setDepth(90);
    this.telegraph = warning;
    this.scene.tweens.add({ targets: warning, alpha: 0.75, duration: 180, yoyo: true, repeat: 3 });
    const token = this.stateToken;
    this.scene.time.delayedCall(900, () => {
      if (!this.isCurrentAttack(token)) return;
      this.clearTint();
      this.telegraph?.destroy();
      this.telegraph = undefined;
      this.attackHitbox.setPosition(this.x, zoneY);
      this.attackHitbox.setActive(true).setVisible(true);
      const body = this.attackHitbox.body as Phaser.Physics.Arcade.Body;
      body.enable = true;
      this.scene.time.delayedCall(220, () => {
        if (!this.isCurrentAttack(token)) return;
        body.enable = false;
        this.attackHitbox.setActive(false).setVisible(false);
        this.finishAttack(1300);
      });
    });
  }

  private beginProjectileVolley(player: Phaser.Physics.Arcade.Sprite) {
    this.setTint(0x9b59b6);
    this.flashTelegraph(0x9b59b6, 68, 0.42);
    const token = this.stateToken;
    this.scene.time.delayedCall(700, () => {
      if (!this.isCurrentAttack(token)) return;
      this.clearTint();
      this.telegraph?.destroy();
      this.telegraph = undefined;
      [-0.22, 0, 0.22].forEach((verticalOffset) => this.fireProjectile(player, verticalOffset));
      this.finishAttack(1450);
    });
  }

  private flashTelegraph(color: number, radius: number, alpha: number) {
    const warning = this.scene.add.circle(this.x, this.y, radius, color, alpha).setDepth(90);
    this.telegraph = warning;
    this.scene.tweens.add({ targets: warning, alpha: 0.08, duration: 130, yoyo: true, repeat: 4 });
  }

  private fireProjectile(player: Phaser.Physics.Arcade.Sprite, verticalOffset: number) {
    const projectile = this.projectiles.create(this.x, this.y - 8, 'boss_projectile_tex') as Phaser.Physics.Arcade.Sprite;
    projectile.setDepth(100);
    projectile.setCircle(12);
    (projectile.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    const direction = player.x >= this.x ? 1 : -1;
    projectile.setVelocity(direction * 360, verticalOffset * 360);
    projectile.setCollideWorldBounds(false);
    this.scene.time.delayedCall(2500, () => {
      if (projectile.active) projectile.destroy();
    });
  }

  /** 狀態色提示：僅在未處於攻擊預警（自帶 tint）且未被受擊閃白時套用。 */
  private updateStatusTint() {
    if (this.isAttacking) return;
    if (this.status.has('stun')) this.setTint(0xf9e79f);
    else if (this.status.has('burn')) this.setTint(0xff6b35);
    else if (this.status.has('poison')) this.setTint(0x58d68d);
    else if (this.status.has('weaken')) this.setTint(0xa569bd);
    else this.clearTint();
  }

  private finishAttack(cooldown: number) {
    this.isAttacking = false;
    this.attackCooldown = cooldown;
    this.clearTint();
  }

  private isCurrentAttack(token: number): boolean {
    return this.isAlive && token === this.stateToken;
  }

  private die() {
    this.stateToken++;
    this.status.clear();
    this.clearTint();
    this.isAlive = false;
    this.isAttacking = false;
    this.setVelocity(0, 0);
    this.setActive(false).setVisible(false);
    (this.body as Phaser.Physics.Arcade.Body).enable = false;
    this.telegraph?.destroy();
    this.telegraph = undefined;
    const attackBody = this.attackHitbox.body as Phaser.Physics.Arcade.Body;
    attackBody.enable = false;
    this.attackHitbox.setActive(false).setVisible(false);
    this.projectiles.clear(true, true);
    this.hpBar.clear();
    this.emit('defeated', BOSS_EXP_REWARD, this.x, this.y);
  }

  private updateHpBar() {
    this.hpBar.clear();
    const width = 132;
    const height = 10;
    const x = this.x - width / 2;
    const y = this.y - BOSS_HEIGHT / 2 - 22;
    this.hpBar.fillStyle(0x000000, 0.8);
    this.hpBar.fillRect(x, y, width, height);
    this.hpBar.fillStyle(0xc0392b, 1);
    this.hpBar.fillRect(x, y, width * (this.hp / BOSS_MAX_HP), height);
    this.hpBar.lineStyle(1, 0xffffff, 0.9);
    this.hpBar.strokeRect(x, y, width, height);
  }

  private static createTextures(scene: Phaser.Scene) {
    if (!scene.textures.exists('boss_tex')) {
      const graphics = scene.make.graphics({ x: 0, y: 0 });
      graphics.fillStyle(0x4a235a, 1);
      graphics.fillRoundedRect(0, 18, BOSS_WIDTH, BOSS_HEIGHT - 18, 22);
      graphics.fillStyle(0x8e44ad, 1);
      graphics.fillTriangle(14, 26, 28, 0, 42, 26);
      graphics.fillTriangle(62, 26, 76, 0, 90, 26);
      graphics.fillStyle(0xff7675, 1);
      graphics.fillCircle(31, 46, 8);
      graphics.fillCircle(73, 46, 8);
      graphics.fillStyle(0xffffff, 1);
      graphics.fillRect(26, 42, 8, 6);
      graphics.fillRect(68, 42, 8, 6);
      graphics.generateTexture('boss_tex', BOSS_WIDTH, BOSS_HEIGHT);
      graphics.destroy();
    }
    if (!scene.textures.exists('boss_slam_tex')) {
      const graphics = scene.make.graphics({ x: 0, y: 0 });
      graphics.fillStyle(0xe74c3c, 0.5);
      graphics.fillEllipse(140, 41, 280, 82);
      graphics.generateTexture('boss_slam_tex', 280, 82);
      graphics.destroy();
    }
    if (!scene.textures.exists('boss_projectile_tex')) {
      const graphics = scene.make.graphics({ x: 0, y: 0 });
      graphics.fillStyle(0xc39bd3, 1);
      graphics.fillCircle(12, 12, 12);
      graphics.lineStyle(2, 0xffffff, 0.9);
      graphics.strokeCircle(12, 12, 10);
      graphics.generateTexture('boss_projectile_tex', 24, 24);
      graphics.destroy();
    }
  }
}