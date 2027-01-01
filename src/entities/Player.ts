import Phaser from 'phaser';
import { CONSTANTS } from '../constants';

const HURT_STUN_DURATION = 250; // 受擊硬直時間 (毫秒)

export class Player extends Phaser.Physics.Arcade.Sprite {
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keyA!: Phaser.Input.Keyboard.Key;
  private keyD!: Phaser.Input.Keyboard.Key;
  private keyW!: Phaser.Input.Keyboard.Key;
  private keyS!: Phaser.Input.Keyboard.Key;
  private keySpace!: Phaser.Input.Keyboard.Key;
  private keyZ!: Phaser.Input.Keyboard.Key;
  private keyCtrl!: Phaser.Input.Keyboard.Key;

  private canDoubleJump = false;
  private isAttacking = false;
  private attackCooldown = false;
  private isDroppingThrough = false;
  private isInvincible = false;
  private isDead = false;
  private hurtTimer = 0;
  private isDoubleJumpTinted = false;
  private attackFacingRight = true;
  private hitTargetsThisSwing = new Set<object>();
  private attackHitbox!: Phaser.Physics.Arcade.Sprite;
  private facingRight = true;
  private hp = 100;
  private maxHp = 100;
  private hpBar!: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    if (!scene.textures.exists('player_tex')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x3498db, 1);
      g.fillRect(0, 0, CONSTANTS.PLAYER_WIDTH, CONSTANTS.PLAYER_HEIGHT);
      g.fillStyle(0xf1c40f, 1);
      g.fillRect(10, 4, 20, 12);
      g.generateTexture('player_tex', CONSTANTS.PLAYER_WIDTH, CONSTANTS.PLAYER_HEIGHT);
      g.destroy();
    }

    super(scene, x, y, 'player_tex');
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setCollideWorldBounds(true);
    this.setBounce(0);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(CONSTANTS.PLAYER_WIDTH, CONSTANTS.PLAYER_HEIGHT);

    this.hpBar = scene.add.graphics();

    if (!scene.textures.exists('attack_tex')) {
      const ag = scene.make.graphics({ x: 0, y: 0 });
      ag.fillStyle(0xffffff, 0.4);
      ag.fillRect(0, 0, CONSTANTS.ATTACK_WIDTH, CONSTANTS.ATTACK_HEIGHT);
      ag.generateTexture('attack_tex', CONSTANTS.ATTACK_WIDTH, CONSTANTS.ATTACK_HEIGHT);
      ag.destroy();
    }
    this.attackHitbox = scene.physics.add.sprite(x, y, 'attack_tex');
    this.attackHitbox.setActive(false);
    this.attackHitbox.setVisible(false);
    const attackBody = this.attackHitbox.body as Phaser.Physics.Arcade.Body;
    if (attackBody) {
      attackBody.setAllowGravity(false);
      attackBody.enable = false;
    }

    const kb = scene.input.keyboard;
    if (kb) {
      this.cursors = kb.createCursorKeys();
      this.keyA = kb.addKey(Phaser.Input.Keyboard.KeyCodes.A);
      this.keyD = kb.addKey(Phaser.Input.Keyboard.KeyCodes.D);
      this.keyW = kb.addKey(Phaser.Input.Keyboard.KeyCodes.W);
      this.keyS = kb.addKey(Phaser.Input.Keyboard.KeyCodes.S);
      this.keySpace = kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
      this.keyZ = kb.addKey(Phaser.Input.Keyboard.KeyCodes.Z);
      this.keyCtrl = kb.addKey(Phaser.Input.Keyboard.KeyCodes.CTRL);
    }
  }

  public update(_t: number, delta: number) {
    // 死亡後不再讀取輸入；重力保留，讓屍體自然落到平台上
    if (this.isDead) {
      this.setVelocityX(0);
      this.updateHpBar();
      return;
    }

    const body = this.body as Phaser.Physics.Arcade.Body;
    const isGround = body.blocked.down;

    this.hurtTimer = Math.max(0, this.hurtTimer - delta);
    const isHurt = this.hurtTimer > 0;

    const moveLeft = this.cursors.left.isDown || this.keyA.isDown;
    const moveRight = this.cursors.right.isDown || this.keyD.isDown;

    if (isHurt) {
      // 受擊硬直：不覆蓋水平擊退速度，也不改變面向
    } else if (moveLeft) {
      this.setVelocityX(-CONSTANTS.PLAYER_SPEED);
      this.facingRight = false;
      this.setFlipX(true);
    } else if (moveRight) {
      this.setVelocityX(CONSTANTS.PLAYER_SPEED);
      this.facingRight = true;
      this.setFlipX(false);
    } else {
      this.setVelocityX(0);
    }

    if (isGround) this.canDoubleJump = true;

    // 每個鍵都要先讀取一次，避免 || 短路讓 JustDown 殘留到下一幀
    const spaceJustDown = Phaser.Input.Keyboard.JustDown(this.keySpace);
    const upJustDown = Phaser.Input.Keyboard.JustDown(this.cursors.up);
    const wJustDown = Phaser.Input.Keyboard.JustDown(this.keyW);
    const jumpPressed = spaceJustDown || upJustDown || wJustDown;
    const downPressed = this.cursors.down.isDown || this.keyS.isDown;

    if (jumpPressed && !isHurt) {
      if (isGround) {
        if (downPressed && this.isOnOneWayPlatform()) {
          this.triggerDropThrough();
        } else {
          this.setVelocityY(CONSTANTS.PLAYER_JUMP_FORCE);
        }
      } else if (this.canDoubleJump) {
        this.setVelocityY(CONSTANTS.PLAYER_DOUBLE_JUMP_FORCE);
        this.canDoubleJump = false;
        this.isDoubleJumpTinted = true;
        this.updateTint();
        this.scene.time.delayedCall(150, () => {
          this.isDoubleJumpTinted = false;
          this.updateTint();
        });
      }
    }

    const attackPressed =
      Phaser.Input.Keyboard.JustDown(this.keyZ) ||
      Phaser.Input.Keyboard.JustDown(this.keyCtrl);
    if (attackPressed && !this.attackCooldown) {
      this.performAttack();
    }

    if (this.isAttacking) {
      this.syncAttackHitboxPosition();
    }

    this.updateHpBar();
  }

  // 腳下有支撐且全部都是單向平台 (下方不碰撞) 時才回傳 true
  private isOnOneWayPlatform(): boolean {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const supports = Array.from(this.scene.physics.world.staticBodies.entries).filter(
      (platform) =>
        platform.enable &&
        Math.abs(body.bottom - platform.top) <= 2 &&
        body.right > platform.left &&
        body.left < platform.right
    );
    return supports.length > 0 && supports.every((platform) => !platform.checkCollision.down);
  }

  // 依目前狀態決定顏色：受擊 > 攻擊 > 二段跳
  private updateTint() {
    if (this.isDead) {
      this.setTint(0x555555);
    } else if (this.isInvincible) {
      this.setTint(0xff0000);
    } else if (this.isAttacking) {
      this.setTint(0xe74c3c);
    } else if (this.isDoubleJumpTinted) {
      this.setTint(0x00ffcc);
    } else {
      this.clearTint();
    }
  }

  private triggerDropThrough() {
    this.isDroppingThrough = true;
    this.scene.time.delayedCall(CONSTANTS.DROP_THROUGH_DURATION, () => {
      this.isDroppingThrough = false;
    });
  }

  public getIsDroppingThrough(): boolean {
    return this.isDroppingThrough;
  }

  private syncAttackHitboxPosition() {
    const offsetX = this.attackFacingRight
      ? CONSTANTS.PLAYER_WIDTH / 2 + CONSTANTS.ATTACK_WIDTH / 2
      : -(CONSTANTS.PLAYER_WIDTH / 2 + CONSTANTS.ATTACK_WIDTH / 2);
    this.attackHitbox.setPosition(this.x + offsetX, this.y);
  }

  private performAttack() {
    this.isAttacking = true;
    this.attackCooldown = true;
    this.hitTargetsThisSwing.clear();
    this.attackFacingRight = this.facingRight;
    this.syncAttackHitboxPosition();

    const attackBody = this.attackHitbox.body as Phaser.Physics.Arcade.Body;
    if (attackBody) attackBody.enable = true;
    this.attackHitbox.setVisible(true);
    this.updateTint();

    this.scene.time.delayedCall(CONSTANTS.ATTACK_DURATION, () => {
      this.isAttacking = false;
      if (attackBody) attackBody.enable = false;
      this.attackHitbox.setVisible(false);
      this.updateTint();
    });

    this.scene.time.delayedCall(CONSTANTS.ATTACK_COOLDOWN, () => {
      this.attackCooldown = false;
    });
  }

  public canHitTarget(target: object): boolean {
    if (this.hitTargetsThisSwing.has(target)) return false;
    this.hitTargetsThisSwing.add(target);
    return true;
  }

  public getAttackHitbox(): Phaser.Physics.Arcade.Sprite {
    return this.attackHitbox;
  }

  public takeDamage(amount: number, attackerX: number) {
    if (this.isDead || this.isInvincible) return;

    this.hp = Math.max(0, this.hp - amount);
    this.emit('hp-changed', this.hp, this.maxHp);
    if (this.hp <= 0) {
      this.die();
      return;
    }

    this.isInvincible = true;
    this.hurtTimer = HURT_STUN_DURATION;

    const knockbackDir = this.x >= attackerX ? 1 : -1;
    this.setVelocity(knockbackDir * CONSTANTS.PLAYER_KNOCKBACK_X, CONSTANTS.PLAYER_KNOCKBACK_Y);
    this.updateTint();

    this.scene.tweens.add({
      targets: this,
      alpha: 0.4,
      duration: 100,
      yoyo: true,
      repeat: Math.floor(CONSTANTS.PLAYER_INVINCIBLE_DURATION / 200) - 1,
      onComplete: () => {
        this.setAlpha(1);
      }
    });

    this.scene.time.delayedCall(CONSTANTS.PLAYER_INVINCIBLE_DURATION, () => {
      this.isInvincible = false;
      this.updateTint();
    });
  }

  private die() {
    this.isDead = true;
    this.isAttacking = false;
    this.hurtTimer = 0;
    this.setVelocity(0, 0);

    const attackBody = this.attackHitbox.body as Phaser.Physics.Arcade.Body;
    if (attackBody) attackBody.enable = false;
    this.attackHitbox.setVisible(false);

    // 死亡表現：停掉受擊閃爍，變灰並半透明
    this.scene.tweens.killTweensOf(this);
    this.setAlpha(0.6);
    this.updateTint();
    this.updateHpBar();

    this.emit('died');
  }

  public getIsDead(): boolean {
    return this.isDead;
  }

  public getHp(): number {
    return this.hp;
  }

  public getMaxHp(): number {
    return this.maxHp;
  }

  public override destroy(fromScene?: boolean) {
    if (this.hpBar) this.hpBar.destroy();
    if (this.attackHitbox) this.attackHitbox.destroy();
    super.destroy(fromScene);
  }

  private updateHpBar() {
    this.hpBar.clear();
    const bw = 40;
    const bh = 6;
    const x = this.x - bw / 2;
    const y = this.y - CONSTANTS.PLAYER_HEIGHT / 2 - 12;

    this.hpBar.fillStyle(0x000000, 0.7);
    this.hpBar.fillRect(x, y, bw, bh);

    const pct = this.hp / this.maxHp;
    this.hpBar.fillStyle(0x2ecc71, 1);
    this.hpBar.fillRect(x, y, bw * pct, bh);
  }
}
