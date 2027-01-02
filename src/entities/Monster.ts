import Phaser from 'phaser';
import { CONSTANTS } from '../constants';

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

  constructor(scene: Phaser.Scene, x: number, y: number, patrolDistance: number = 150, expReward: number = 30) {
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
    this.spawnX = x;
    this.spawnY = y;
    this.patrolMinX = x - patrolDistance;
    this.patrolMaxX = x + patrolDistance;
    this.expReward = expReward;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setCollideWorldBounds(true);
    this.setBounce(0.1);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(CONSTANTS.MONSTER_WIDTH, CONSTANTS.MONSTER_HEIGHT);

    this.hpBar = scene.add.graphics();
  }

  public update(_time: number, _delta: number) {
    if (!this.isAlive) {
      this.hpBar.clear();
      return;
    }

    const body = this.body as Phaser.Physics.Arcade.Body;

    // 受擊硬直期間不覆蓋水平擊退速度
    if (!this.isHitStunned) {
      this.setVelocityX(this.direction * CONSTANTS.MONSTER_SPEED);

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

  public takeDamage(amount: number, attackerX: number) {
    if (!this.isAlive) return;

    this.hp = Math.max(0, this.hp - amount);
    this.setTintFill(0xffffff);
    this.tintTimer?.remove(false);
    this.tintTimer = this.scene.time.delayedCall(100, () => {
      this.tintTimer = undefined;
      if (this.isAlive) this.clearTint();
    });

    // 擊退效果與受擊硬直
    this.isHitStunned = true;
    const knockbackDir = this.x >= attackerX ? 1 : -1;
    this.setVelocity(knockbackDir * CONSTANTS.MONSTER_KNOCKBACK_X, CONSTANTS.MONSTER_KNOCKBACK_Y);
    this.hitStunTimer?.remove(false);
    this.hitStunTimer = this.scene.time.delayedCall(CONSTANTS.MONSTER_HIT_STUN, () => {
      this.hitStunTimer = undefined;
      this.isHitStunned = false;
    });

    // 傷害跳字 (Floating text)
    const floatText = this.scene.add.text(this.x, this.y - 20, `-${amount}`, {
      fontSize: '16px',
      color: '#ff3333',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 3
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
    this.isHitStunned = false;
    this.hitStunTimer?.remove(false);
    this.hitStunTimer = undefined;
    this.tintTimer?.remove(false);
    this.tintTimer = undefined;
    this.clearTint();
    this.setActive(false);
    this.setVisible(false);
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (body) body.enable = false;
    this.hpBar.clear();
    this.emit('defeated', this.expReward, this.x, this.y);

    // 幾秒後重生
    this.respawnTimer?.remove(false);
    this.respawnTimer = this.scene.time.delayedCall(CONSTANTS.MONSTER_RESPAWN_TIME, () => {
      this.respawnTimer = undefined;
      this.respawn();
    });
  }

  private respawn() {
    this.tintTimer?.remove(false);
    this.tintTimer = undefined;
    this.clearTint();
    this.isAlive = true;
    this.isHitStunned = false;
    this.hp = this.maxHp;
    this.setPosition(this.spawnX, this.spawnY);
    this.setVelocity(0, 0);
    this.setAlpha(1);
    this.setActive(true);
    this.setVisible(true);
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (body) body.enable = true;
  }

  public override destroy(fromScene?: boolean) {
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

  private updateHpBar() {
    this.hpBar.clear();
    const bw = 36;
    const bh = 5;
    const x = this.x - bw / 2;
    const y = this.y - CONSTANTS.MONSTER_HEIGHT / 2 - 10;

    this.hpBar.fillStyle(0x000000, 0.7);
    this.hpBar.fillRect(x, y, bw, bh);

    const pct = this.hp / this.maxHp;
    this.hpBar.fillStyle(0xe74c3c, 1);
    this.hpBar.fillRect(x, y, bw * pct, bh);
  }
}
