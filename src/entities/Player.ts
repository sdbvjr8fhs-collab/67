import Phaser from 'phaser';
import { CONSTANTS } from '../constants';
import { CHARACTERS, type CharacterDefinition } from '../data/characters';
import { INITIAL_INVENTORY, ITEMS, type ItemId } from '../data/items';
import { Inventory, type InventorySnapshot } from '../systems/Inventory';

const HURT_STUN_DURATION = 250; // 受擊硬直時間 (毫秒)
const MP_REGEN_AMOUNT = 4;
const MP_REGEN_INTERVAL = 1000;
const ROLL_SPEED = 520;
const ROLL_DURATION = 180;
const ROLL_COOLDOWN = 650;
const SKILL_ONE_MP_COST = 20;
const SKILL_ONE_DAMAGE = 45;
const SKILL_ONE_DAMAGE_GROWTH_PER_LEVEL = 3;
const SKILL_ONE_DURATION = 240;
const SKILL_ONE_COOLDOWN = 450;
const SKILL_ONE_WIDTH = 110;
const SKILL_ONE_HEIGHT = 60;
const ULTIMATE_MP_COST = 55;
const ULTIMATE_DAMAGE = 90;
const ULTIMATE_DAMAGE_GROWTH_PER_LEVEL = 6;
const ULTIMATE_DURATION = 420;
const ULTIMATE_COOLDOWN = 1200;
const ULTIMATE_WIDTH = 190;
const ULTIMATE_HEIGHT = 110;
const INITIAL_MAX_EXP = 100;
const MAX_EXP_GROWTH_PER_LEVEL = 50;
const MAX_HP_GROWTH_PER_LEVEL = 15;
const MAX_MP_GROWTH_PER_LEVEL = 10;
const ATTACK_GROWTH_PER_LEVEL = 3;

export class Player extends Phaser.Physics.Arcade.Sprite {
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keyA!: Phaser.Input.Keyboard.Key;
  private keyD!: Phaser.Input.Keyboard.Key;
  private keyW!: Phaser.Input.Keyboard.Key;
  private keyS!: Phaser.Input.Keyboard.Key;
  private keySpace!: Phaser.Input.Keyboard.Key;
  private keyZ!: Phaser.Input.Keyboard.Key;
  private keyCtrl!: Phaser.Input.Keyboard.Key;
  private keyShift!: Phaser.Input.Keyboard.Key;
  private keyU!: Phaser.Input.Keyboard.Key;
  private keyI!: Phaser.Input.Keyboard.Key;
  private keyOne!: Phaser.Input.Keyboard.Key;
  private keyTwo!: Phaser.Input.Keyboard.Key;

  private canDoubleJump = false;
  private isAttacking = false;
  private attackCooldown = false;
  private isDroppingThrough = false;
  private isInvincible = false;
  private isDead = false;
  private hurtTimer = 0;
  private isDoubleJumpTinted = false;
  private isRolling = false;
  private rollCooldown = false;
  private isSkillOneActive = false;
  private skillOneCooldown = false;
  private skillOneCooldownRemaining = 0;
  private isUltimateActive = false;
  private ultimateCooldown = false;
  private ultimateCooldownRemaining = 0;
  private healthPotionCooldownRemaining = 0;
  private manaPotionCooldownRemaining = 0;
  private attackFacingRight = true;
  private skillOneFacingRight = true;
  private ultimateFacingRight = true;
  private hitTargetsThisSwing = new Set<object>();
  private hitTargetsThisSkillOne = new Set<object>();
  private hitTargetsThisUltimate = new Set<object>();
  private attackHitbox!: Phaser.Physics.Arcade.Sprite;
  private skillOneHitbox!: Phaser.Physics.Arcade.Sprite;
  private ultimateHitbox!: Phaser.Physics.Arcade.Sprite;
  private facingRight = true;
  private hp = 100;
  private maxHp = 100;
  private mp = 100;
  private maxMp = 100;
  private level = 1;
  private exp = 0;
  private maxExp = INITIAL_MAX_EXP;
  private mpRegenTimer = 0;
  private hpBar!: Phaser.GameObjects.Graphics;
  private invincibilityTimer?: Phaser.Time.TimerEvent;
  private levelUpText?: Phaser.GameObjects.Text;
  private stateVersion = 0;
  private readonly character: CharacterDefinition;
  private readonly inventory = new Inventory(INITIAL_INVENTORY);

  constructor(scene: Phaser.Scene, x: number, y: number, character: CharacterDefinition = CHARACTERS['player-one']) {
    const textureKey = `player_tex_${character.id}`;
    if (!scene.textures.exists(textureKey)) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(character.primaryColor, 1);
      g.fillRect(0, 0, CONSTANTS.PLAYER_WIDTH, CONSTANTS.PLAYER_HEIGHT);
      g.fillStyle(character.accentColor, 1);
      g.fillRect(10, 4, 20, 12);
      g.generateTexture(textureKey, CONSTANTS.PLAYER_WIDTH, CONSTANTS.PLAYER_HEIGHT);
      g.destroy();
    }

    super(scene, x, y, textureKey);
    this.character = character;
    this.hp = character.maxHp;
    this.maxHp = character.maxHp;
    this.mp = character.maxMp;
    this.maxMp = character.maxMp;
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
    this.attackHitbox = this.createCombatHitbox(x, y, 'attack_tex');

    this.createCombatTexture('skill_one_tex', SKILL_ONE_WIDTH, SKILL_ONE_HEIGHT, 0x9b59b6, 0.5);
    this.skillOneHitbox = this.createCombatHitbox(x, y, 'skill_one_tex');

    this.createCombatTexture('ultimate_tex', ULTIMATE_WIDTH, ULTIMATE_HEIGHT, 0x3498db, 0.55);
    this.ultimateHitbox = this.createCombatHitbox(x, y, 'ultimate_tex');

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
      this.keyShift = kb.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
      this.keyU = kb.addKey(Phaser.Input.Keyboard.KeyCodes.U);
      this.keyI = kb.addKey(Phaser.Input.Keyboard.KeyCodes.I);
      this.keyOne = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ONE);
      this.keyTwo = kb.addKey(Phaser.Input.Keyboard.KeyCodes.TWO);
    }
  }

  public update(_t: number, delta: number) {
    // 死亡後不再讀取輸入；重力保留，讓屍體自然落到平台上
    if (this.isDead) {
      this.setVelocityX(0);
      this.updateHpBar();
      return;
    }

    this.updateCooldowns(delta);
    this.regenerateMp(delta);

    const body = this.body as Phaser.Physics.Arcade.Body;
    const isGround = body.blocked.down;

    this.hurtTimer = Math.max(0, this.hurtTimer - delta);
    const isHurt = this.hurtTimer > 0;

    const moveLeft = this.cursors.left.isDown || this.keyA.isDown;
    const moveRight = this.cursors.right.isDown || this.keyD.isDown;

    if (isHurt || this.isRolling) {
      // 受擊硬直與翻滾期間：不覆蓋既有水平速度，也不改變面向
    } else if (moveLeft) {
      this.setVelocityX(-this.character.moveSpeed);
      this.facingRight = false;
      this.setFlipX(true);
    } else if (moveRight) {
      this.setVelocityX(this.character.moveSpeed);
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
    const rollPressed = Phaser.Input.Keyboard.JustDown(this.keyShift);
    const skillOnePressed = Phaser.Input.Keyboard.JustDown(this.keyU);
    const ultimatePressed = Phaser.Input.Keyboard.JustDown(this.keyI);
    const healthPotionPressed = Phaser.Input.Keyboard.JustDown(this.keyOne);
    const manaPotionPressed = Phaser.Input.Keyboard.JustDown(this.keyTwo);

    if (healthPotionPressed) this.useItem('health-potion');
    if (manaPotionPressed) this.useItem('mana-potion');

    if (rollPressed && !isHurt && this.canStartCombatAction() && !this.rollCooldown) {
      this.performRoll();
    }

    if (skillOnePressed && !isHurt && this.canStartCombatAction()) {
      this.performSkillOne();
    }

    if (ultimatePressed && !isHurt && this.canStartCombatAction()) {
      this.performUltimate();
    }

    if (jumpPressed && !isHurt && !this.isRolling) {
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
        const stateVersion = this.stateVersion;
        this.scene.time.delayedCall(150, () => {
          if (stateVersion !== this.stateVersion) return;
          this.isDoubleJumpTinted = false;
          this.updateTint();
        });
      }
    }

    const zJustDown = Phaser.Input.Keyboard.JustDown(this.keyZ);
    const ctrlJustDown = Phaser.Input.Keyboard.JustDown(this.keyCtrl);
    const attackPressed = zJustDown || ctrlJustDown;
    if (attackPressed && !this.attackCooldown && this.canStartCombatAction()) {
      this.performAttack();
    }

    if (this.isAttacking) {
      this.syncAttackHitboxPosition();
    }
    if (this.isSkillOneActive) {
      this.syncSkillOneHitboxPosition();
    }
    if (this.isUltimateActive) {
      this.syncUltimateHitboxPosition();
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

  private createCombatTexture(key: string, width: number, height: number, color: number, alpha: number) {
    if (this.scene.textures.exists(key)) return;

    const graphics = this.scene.make.graphics({ x: 0, y: 0 });
    graphics.fillStyle(color, alpha);
    graphics.fillRect(0, 0, width, height);
    graphics.generateTexture(key, width, height);
    graphics.destroy();
  }

  private createCombatHitbox(x: number, y: number, textureKey: string): Phaser.Physics.Arcade.Sprite {
    const hitbox = this.scene.physics.add.sprite(x, y, textureKey);
    hitbox.setActive(false);
    hitbox.setVisible(false);
    hitbox.setDepth(10);

    const body = hitbox.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.enable = false;
    return hitbox;
  }

  private canStartCombatAction(): boolean {
    return !this.isAttacking && !this.isSkillOneActive && !this.isUltimateActive && !this.isRolling;
  }

  private regenerateMp(delta: number) {
    this.mpRegenTimer += delta;
    while (this.mpRegenTimer >= MP_REGEN_INTERVAL) {
      this.mpRegenTimer -= MP_REGEN_INTERVAL;
      this.restoreMp(MP_REGEN_AMOUNT);
    }
  }

  private updateCooldowns(delta: number) {
    this.skillOneCooldownRemaining = Math.max(0, this.skillOneCooldownRemaining - delta);
    this.ultimateCooldownRemaining = Math.max(0, this.ultimateCooldownRemaining - delta);
    this.healthPotionCooldownRemaining = Math.max(0, this.healthPotionCooldownRemaining - delta);
    this.manaPotionCooldownRemaining = Math.max(0, this.manaPotionCooldownRemaining - delta);
  }

  public getInventory(): Inventory {
    return this.inventory;
  }

  public setInventoryState(snapshot: InventorySnapshot) {
    this.inventory.restore(snapshot);
  }

  /** 使用消耗品（快捷鍵與道具欄點擊共用）。成功回傳 true；失敗會發出 'item-message' 提示。 */
  public useItem(itemId: ItemId): boolean {
    if (this.isDead) return false;
    const item = ITEMS[itemId];
    const effect = item.consumable;
    if (!effect) return false;

    const isHealth = effect.hp !== undefined;
    const cooldownRemaining = isHealth ? this.healthPotionCooldownRemaining : this.manaPotionCooldownRemaining;
    if (!this.inventory.has(itemId)) {
      this.emit('item-message', `沒有${item.name}！`);
      return false;
    }
    if (cooldownRemaining > 0) {
      this.emit('item-message', `${item.name}冷卻中（${(cooldownRemaining / 1000).toFixed(1)} 秒）`);
      return false;
    }
    if (isHealth ? this.hp >= this.maxHp : this.mp >= this.maxMp) {
      this.emit('item-message', isHealth ? 'HP 已滿' : 'MP 已滿');
      return false;
    }

    this.inventory.remove(itemId);
    if (effect.hp) this.restoreHp(effect.hp);
    if (effect.mp) this.restoreMp(effect.mp);
    if (isHealth) this.healthPotionCooldownRemaining = effect.cooldown;
    else this.manaPotionCooldownRemaining = effect.cooldown;
    return true;
  }

  private restoreHp(amount: number) {
    const previousHp = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    if (this.hp !== previousHp) {
      this.emit('hp-changed', this.hp, this.maxHp);
    }
  }

  private restoreMp(amount: number) {
    const previousMp = this.mp;
    this.mp = Math.min(this.maxMp, this.mp + amount);
    if (this.mp !== previousMp) {
      this.emit('mp-changed', this.mp, this.maxMp);
    }
  }

  private spendMp(amount: number): boolean {
    if (this.mp < amount) return false;

    this.mp -= amount;
    this.emit('mp-changed', this.mp, this.maxMp);
    return true;
  }

  private triggerDropThrough() {
    this.isDroppingThrough = true;
    const stateVersion = this.stateVersion;
    this.scene.time.delayedCall(CONSTANTS.DROP_THROUGH_DURATION, () => {
      if (stateVersion !== this.stateVersion) return;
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

  private syncSkillOneHitboxPosition() {
    const offsetX = this.skillOneFacingRight
      ? CONSTANTS.PLAYER_WIDTH / 2 + SKILL_ONE_WIDTH / 2
      : -(CONSTANTS.PLAYER_WIDTH / 2 + SKILL_ONE_WIDTH / 2);
    this.skillOneHitbox.setPosition(this.x + offsetX, this.y);
  }

  private syncUltimateHitboxPosition() {
    const offsetX = this.ultimateFacingRight
      ? CONSTANTS.PLAYER_WIDTH / 2 + ULTIMATE_WIDTH / 2
      : -(CONSTANTS.PLAYER_WIDTH / 2 + ULTIMATE_WIDTH / 2);
    this.ultimateHitbox.setPosition(this.x + offsetX, this.y);
  }

  public triggerAttackTowards(targetWorldX: number): boolean {
    if (this.isDead || this.attackCooldown || !this.canStartCombatAction()) {
      return false;
    }

    const targetFacingRight = targetWorldX === this.x ? this.facingRight : targetWorldX > this.x;
    this.performAttack(targetFacingRight);
    return true;
  }

  private performAttack(facingRight?: boolean) {
    const stateVersion = this.stateVersion;
    this.isAttacking = true;
    this.attackCooldown = true;
    this.hitTargetsThisSwing.clear();
    if (facingRight !== undefined) {
      this.facingRight = facingRight;
      this.setFlipX(!facingRight);
    }
    this.attackFacingRight = this.facingRight;
    this.syncAttackHitboxPosition();

    const attackBody = this.attackHitbox.body as Phaser.Physics.Arcade.Body;
    this.attackHitbox.setActive(true);
    if (attackBody) attackBody.enable = true;
    this.attackHitbox.setVisible(true);
    this.updateTint();

    this.scene.time.delayedCall(CONSTANTS.ATTACK_DURATION, () => {
      if (stateVersion !== this.stateVersion) return;
      this.isAttacking = false;
      if (attackBody) attackBody.enable = false;
      this.attackHitbox.setActive(false);
      this.attackHitbox.setVisible(false);
      this.updateTint();
    });

    this.scene.time.delayedCall(CONSTANTS.ATTACK_COOLDOWN, () => {
      if (stateVersion !== this.stateVersion) return;
      this.attackCooldown = false;
    });
  }

  private performRoll() {
    const stateVersion = this.stateVersion;
    this.isRolling = true;
    this.rollCooldown = true;
    this.setVelocityX((this.facingRight ? 1 : -1) * ROLL_SPEED);

    this.scene.time.delayedCall(ROLL_DURATION, () => {
      if (stateVersion !== this.stateVersion) return;
      this.isRolling = false;
    });
    this.scene.time.delayedCall(ROLL_COOLDOWN, () => {
      if (stateVersion !== this.stateVersion) return;
      this.rollCooldown = false;
    });
  }

  private performSkillOne() {
    if (this.skillOneCooldown || !this.spendMp(SKILL_ONE_MP_COST)) return;

    const stateVersion = this.stateVersion;
    this.isSkillOneActive = true;
    this.skillOneCooldown = true;
    this.skillOneCooldownRemaining = SKILL_ONE_COOLDOWN;
    this.hitTargetsThisSkillOne.clear();
    this.skillOneFacingRight = this.facingRight;
    this.syncSkillOneHitboxPosition();

    const body = this.skillOneHitbox.body as Phaser.Physics.Arcade.Body;
    this.skillOneHitbox.setActive(true);
    body.enable = true;
    this.skillOneHitbox.setVisible(true);

    this.scene.time.delayedCall(SKILL_ONE_DURATION, () => {
      if (stateVersion !== this.stateVersion) return;
      this.isSkillOneActive = false;
      body.enable = false;
      this.skillOneHitbox.setActive(false);
      this.skillOneHitbox.setVisible(false);
    });
    this.scene.time.delayedCall(SKILL_ONE_COOLDOWN, () => {
      if (stateVersion !== this.stateVersion) return;
      this.skillOneCooldown = false;
    });
  }

  private performUltimate() {
    if (this.ultimateCooldown || !this.spendMp(ULTIMATE_MP_COST)) return;

    const stateVersion = this.stateVersion;
    this.isUltimateActive = true;
    this.ultimateCooldown = true;
    this.ultimateCooldownRemaining = ULTIMATE_COOLDOWN;
    this.hitTargetsThisUltimate.clear();
    this.ultimateFacingRight = this.facingRight;
    this.syncUltimateHitboxPosition();

    const body = this.ultimateHitbox.body as Phaser.Physics.Arcade.Body;
    this.ultimateHitbox.setActive(true);
    body.enable = true;
    this.ultimateHitbox.setVisible(true);

    this.scene.time.delayedCall(ULTIMATE_DURATION, () => {
      if (stateVersion !== this.stateVersion) return;
      this.isUltimateActive = false;
      body.enable = false;
      this.ultimateHitbox.setActive(false);
      this.ultimateHitbox.setVisible(false);
    });
    this.scene.time.delayedCall(ULTIMATE_COOLDOWN, () => {
      if (stateVersion !== this.stateVersion) return;
      this.ultimateCooldown = false;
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

  public getSkillOneHitbox(): Phaser.Physics.Arcade.Sprite {
    return this.skillOneHitbox;
  }

  public getUltimateHitbox(): Phaser.Physics.Arcade.Sprite {
    return this.ultimateHitbox;
  }

  public canHitSkillOneTarget(target: object): boolean {
    if (this.hitTargetsThisSkillOne.has(target)) return false;
    this.hitTargetsThisSkillOne.add(target);
    return true;
  }

  public canHitUltimateTarget(target: object): boolean {
    if (this.hitTargetsThisUltimate.has(target)) return false;
    this.hitTargetsThisUltimate.add(target);
    return true;
  }

  public getSkillOneDamage(): number {
    // 傷害公式：round((基礎傷害 + (角色等級 - 1) * 每級成長) * 職業倍率)。
    return Math.round(
      (SKILL_ONE_DAMAGE + (this.level - 1) * SKILL_ONE_DAMAGE_GROWTH_PER_LEVEL) *
        this.character.skillOneMultiplier
    );
  }

  public getUltimateDamage(): number {
    // 傷害公式：round((基礎傷害 + (角色等級 - 1) * 每級成長) * 職業倍率)。
    return Math.round(
      (ULTIMATE_DAMAGE + (this.level - 1) * ULTIMATE_DAMAGE_GROWTH_PER_LEVEL) *
        this.character.ultimateMultiplier
    );
  }

  public getCooldownRemaining(action: 'skill' | 'ultimate' | 'healthPotion' | 'manaPotion'): number {
    switch (action) {
      case 'skill':
        return this.skillOneCooldownRemaining;
      case 'ultimate':
        return this.ultimateCooldownRemaining;
      case 'healthPotion':
        return this.healthPotionCooldownRemaining;
      case 'manaPotion':
        return this.manaPotionCooldownRemaining;
    }
  }

  public getAttackDamage(): number {
    const baseAttack = CONSTANTS.ATTACK_DAMAGE + (this.level - 1) * ATTACK_GROWTH_PER_LEVEL;
    return Math.round(baseAttack * this.character.attackMultiplier);
  }

  public getCharacter(): CharacterDefinition {
    return this.character;
  }

  public takeDamage(amount: number, attackerX: number) {
    if (this.isDead || this.isInvincible || this.isRolling) return;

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

    this.invincibilityTimer?.remove(false);
    this.invincibilityTimer = this.scene.time.delayedCall(CONSTANTS.PLAYER_INVINCIBLE_DURATION, () => {
      this.isInvincible = false;
      this.invincibilityTimer = undefined;
      this.updateTint();
    });
  }

  private die() {
    this.stateVersion++;
    this.isDead = true;
    this.isAttacking = false;
    this.isRolling = false;
    this.isSkillOneActive = false;
    this.isUltimateActive = false;
    this.isInvincible = false;
    this.hurtTimer = 0;
    this.setVelocity(0, 0);

    const attackBody = this.attackHitbox.body as Phaser.Physics.Arcade.Body;
    if (attackBody) attackBody.enable = false;
    const skillOneBody = this.skillOneHitbox.body as Phaser.Physics.Arcade.Body;
    if (skillOneBody) skillOneBody.enable = false;
    const ultimateBody = this.ultimateHitbox.body as Phaser.Physics.Arcade.Body;
    if (ultimateBody) ultimateBody.enable = false;
    this.attackHitbox.setActive(false);
    this.skillOneHitbox.setActive(false);
    this.ultimateHitbox.setActive(false);
    this.attackHitbox.setVisible(false);
    this.skillOneHitbox.setVisible(false);
    this.ultimateHitbox.setVisible(false);

    // 死亡表現：停掉受擊閃爍，變灰並半透明
    this.scene.tweens.killTweensOf(this);
    this.setScale(1);
    this.setAlpha(0.6);
    this.updateTint();
    this.updateHpBar();

    this.emit('died');
  }

  public revive(x: number, y: number) {
    this.stateVersion++;
    this.invincibilityTimer?.remove(false);
    this.scene.tweens.killTweensOf(this);
    this.setScale(1);

    this.isDead = false;
    this.isAttacking = false;
    this.attackCooldown = false;
    this.isDroppingThrough = false;
    this.hurtTimer = 0;
    this.isDoubleJumpTinted = false;
    this.isRolling = false;
    this.rollCooldown = false;
    this.isSkillOneActive = false;
    this.skillOneCooldown = false;
    this.skillOneCooldownRemaining = 0;
    this.isUltimateActive = false;
    this.ultimateCooldown = false;
    this.ultimateCooldownRemaining = 0;
    this.healthPotionCooldownRemaining = 0;
    this.manaPotionCooldownRemaining = 0;
    this.hitTargetsThisSwing.clear();
    this.hitTargetsThisSkillOne.clear();
    this.hitTargetsThisUltimate.clear();
    this.mpRegenTimer = 0;
    this.hp = this.maxHp;
    this.mp = this.maxMp;

    this.setPosition(x, y);
    this.setVelocity(0, 0);
    this.setActive(true);
    this.setVisible(true);
    this.setAlpha(1);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.enable = true;
    const attackBody = this.attackHitbox.body as Phaser.Physics.Arcade.Body;
    const skillOneBody = this.skillOneHitbox.body as Phaser.Physics.Arcade.Body;
    const ultimateBody = this.ultimateHitbox.body as Phaser.Physics.Arcade.Body;
    attackBody.enable = false;
    skillOneBody.enable = false;
    ultimateBody.enable = false;
    this.attackHitbox.setActive(false).setVisible(false);
    this.skillOneHitbox.setActive(false).setVisible(false);
    this.ultimateHitbox.setActive(false).setVisible(false);

    this.isInvincible = true;
    this.invincibilityTimer = this.scene.time.delayedCall(CONSTANTS.PLAYER_INVINCIBLE_DURATION, () => {
      this.isInvincible = false;
      this.invincibilityTimer = undefined;
      this.updateTint();
    });
    this.updateTint();
    this.updateHpBar();
    this.emit('hp-changed', this.hp, this.maxHp);
    this.emit('mp-changed', this.mp, this.maxMp);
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

  public getMp(): number {
    return this.mp;
  }

  public getMaxMp(): number {
    return this.maxMp;
  }

  public getLevel(): number {
    return this.level;
  }

  public getExp(): number {
    return this.exp;
  }

  public getMaxExp(): number {
    return this.maxExp;
  }

  public gainExp(amount: number) {
    const gainedExp = Math.floor(amount);
    if (!Number.isFinite(gainedExp) || gainedExp <= 0) return;

    this.exp += gainedExp;
    while (this.exp >= this.maxExp) {
      this.exp -= this.maxExp;
      this.level++;
      this.applyLevelStats();
      this.hp = this.maxHp;
      this.mp = this.maxMp;
      this.playLevelUpFeedback();
      this.emit('hp-changed', this.hp, this.maxHp);
      this.emit('mp-changed', this.mp, this.maxMp);
      this.emit('level-up', this.level);
    }

    this.emit('exp-changed', this.exp, this.maxExp, this.level);
  }

  public setProgressionState(level: number, exp: number) {
    this.level = Math.max(1, Math.floor(level));
    this.applyLevelStats();
    this.exp = Math.max(0, Math.floor(exp));

    while (this.exp >= this.maxExp) {
      this.exp -= this.maxExp;
      this.level++;
      this.applyLevelStats();
    }

    this.hp = this.maxHp;
    this.mp = this.maxMp;
    this.emit('hp-changed', this.hp, this.maxHp);
    this.emit('mp-changed', this.mp, this.maxMp);
    this.emit('exp-changed', this.exp, this.maxExp, this.level);
  }

  public setVitalState(hp: number, mp: number) {
    this.hp = Phaser.Math.Clamp(hp, 0, this.maxHp);
    this.mp = Phaser.Math.Clamp(mp, 0, this.maxMp);
    this.updateHpBar();
    this.emit('hp-changed', this.hp, this.maxHp);
    this.emit('mp-changed', this.mp, this.maxMp);
  }

  public override destroy(fromScene?: boolean) {
    this.invincibilityTimer?.remove(false);
    this.inventory.removeAllListeners();
    if (this.levelUpText) {
      this.scene.tweens.killTweensOf(this.levelUpText);
      this.levelUpText.destroy();
      this.levelUpText = undefined;
    }
    if (this.hpBar) this.hpBar.destroy();
    if (this.attackHitbox) this.attackHitbox.destroy();
    if (this.skillOneHitbox) this.skillOneHitbox.destroy();
    if (this.ultimateHitbox) this.ultimateHitbox.destroy();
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

  private applyLevelStats() {
    const levelBonus = this.level - 1;
    this.maxHp = this.character.maxHp + levelBonus * MAX_HP_GROWTH_PER_LEVEL;
    this.maxMp = this.character.maxMp + levelBonus * MAX_MP_GROWTH_PER_LEVEL;
    this.maxExp = INITIAL_MAX_EXP + levelBonus * MAX_EXP_GROWTH_PER_LEVEL;
  }

  private playLevelUpFeedback() {
    if (this.levelUpText) {
      this.scene.tweens.killTweensOf(this.levelUpText);
      this.levelUpText.destroy();
    }

    this.levelUpText = this.scene.add.text(this.x, this.y - CONSTANTS.PLAYER_HEIGHT / 2 - 38, 'LEVEL UP!', {
      fontSize: '24px',
      color: '#f1c40f',
      fontStyle: 'bold',
      stroke: '#ffffff',
      strokeThickness: 3
    }).setOrigin(0.5).setDepth(150);

    this.scene.tweens.add({
      targets: this,
      scaleX: 1.14,
      scaleY: 1.14,
      duration: 130,
      yoyo: true,
      repeat: 1
    });
    this.scene.tweens.add({
      targets: this.levelUpText,
      y: this.levelUpText.y - 42,
      alpha: 0,
      scaleX: 1.24,
      scaleY: 1.24,
      duration: 800,
      ease: 'Cubic.Out',
      onComplete: () => {
        this.levelUpText?.destroy();
        this.levelUpText = undefined;
      }
    });
  }
}
