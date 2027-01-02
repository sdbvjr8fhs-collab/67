import Phaser from 'phaser';
import { CONSTANTS } from '../constants';
import {
  BRANCH_UNLOCK_LEVEL, BRANCHES, getBranchOptions, getBranchPassives, isBranchId, isBranchValidFor, resolveBranchClass,
  type BranchDefinition, type BranchId
} from '../data/branches';
import {
  ADVANCEMENT_LEVEL, ADVANCED_CLASSES, DEFAULT_CLASS_ID, getAdvancementOptions, getSkill, isPlayableClassId, PLAYABLE_CLASSES,
  SECOND_SKILL_GOLD_COST, SECOND_SKILL_UNLOCK_LEVEL,
  type AdvancedClassId, type ClassDefinition, type ClassId, type SkillSlot
} from '../data/classes';
import {
  ATTACK_SPEED_CAP, computeGearStats, CRAFT_RECIPES, CRIT_RATE_CAP, ENHANCE_MAX, gearSellPrice,
  getNextEnhanceStep, isEnhanceableItem, isGearKey, rollAffixes,
  type EquipKey, type GearInstance, type GearKey, type GearState, type StatBlock
} from '../data/gear';
import { INITIAL_INVENTORY, ITEMS, ITEM_IDS, type EquipmentSlot, type ItemId } from '../data/items';
import { GearBag } from '../systems/GearBag';
import { Inventory, type InventorySnapshot } from '../systems/Inventory';
import { StatusEffectManager, type StatusEffectDef } from '../systems/StatusEffects';
import { ClassCombat, type CombatOwner } from '../systems/combat/ClassCombat';
import { getCombatTargetBounds, type AimInfo, type CombatTarget } from '../systems/combat/types';
import type { SummonerSystem } from '../systems/SummonerSystem';
import { createGameText } from '../ui/createGameText';

const HURT_STUN_DURATION = 250; // 受擊硬直時間 (毫秒)
const MP_REGEN_AMOUNT = 4;
const MP_REGEN_INTERVAL = 1000;
const ROLL_SPEED = 520;
const ROLL_DURATION = 180;
const ROLL_COOLDOWN = 650;
const DASH_DURATION = 160;
const INITIAL_MAX_EXP = 100;
const MAX_EXP_GROWTH_PER_LEVEL = 50;
const MAX_HP_GROWTH_PER_LEVEL = 15;
const MAX_MP_GROWTH_PER_LEVEL = 10;
const ATTACK_GROWTH_PER_LEVEL = 3;
const PLAYER_GROUND_ACCELERATION = 2600;
const PLAYER_AIR_ACCELERATION = 1700;
const PLAYER_GROUND_DRAG = 2400;
const PLAYER_AIR_DRAG = 180;

/** 技能按鍵設定：想改按鍵只要改這裡。 */
export const SKILL_KEYS = {
  skillOne: 'Q',
  skillTwo: 'E',
  skillThree: 'C',
  ultimate: 'R'
} as const;

export type CooldownAction = 'skillOne' | 'skillTwo' | 'skillThree' | 'ultimate' | 'healthPotion' | 'manaPotion';
export type EquipmentSnapshot = Partial<Record<EquipmentSlot, EquipKey>>;

export interface EnhanceResult {
  ok: boolean;
  success: boolean;
  newLevel: number;
  reason?: string;
}

export interface CraftResult {
  ok: boolean;
  gear?: GearInstance;
  reason?: string;
}

export class Player extends Phaser.Physics.Arcade.Sprite implements CombatOwner {
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keyA!: Phaser.Input.Keyboard.Key;
  private keyD!: Phaser.Input.Keyboard.Key;
  private keyW!: Phaser.Input.Keyboard.Key;
  private keyS!: Phaser.Input.Keyboard.Key;
  private keySpace!: Phaser.Input.Keyboard.Key;
  private keyZ!: Phaser.Input.Keyboard.Key;
  private keyShift!: Phaser.Input.Keyboard.Key;
  private keySkillOne!: Phaser.Input.Keyboard.Key;
  private keySkillTwo!: Phaser.Input.Keyboard.Key;
  private keySkillThree!: Phaser.Input.Keyboard.Key;
  private keyUltimate!: Phaser.Input.Keyboard.Key;
  private keyOne!: Phaser.Input.Keyboard.Key;
  private keyTwo!: Phaser.Input.Keyboard.Key;
  private keyThree!: Phaser.Input.Keyboard.Key;
  private keyFour!: Phaser.Input.Keyboard.Key;
  private keyFive!: Phaser.Input.Keyboard.Key;
  private getCombatTargets: () => CombatTarget[] = () => [];
  private isAutoLockEnabled: () => boolean = () => false;

  private canDoubleJump = false;
  private isDroppingThrough = false;
  private isInvincible = false;
  private isDead = false;
  private skillThreeUnlocked = false;
  private hurtTimer = 0;
  private dashTimer = 0;
  private isDoubleJumpTinted = false;
  private isRolling = false;
  private rollCooldownRemaining = 0;
  private aimOverride?: { x: number; y: number };
  private healthPotionCooldownRemaining = 0;
  private manaPotionCooldownRemaining = 0;
  private expMultiplier = 1;
  private expBoostRemaining = 0;
  private readonly itemCooldowns: Partial<Record<ItemId, number>> = {};
  private readonly equipment: EquipmentSnapshot = {};
  private readonly gearBag = new GearBag();
  private enhanceLevels: Partial<Record<ItemId, number>> = {};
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
  private classDef: ClassDefinition;
  private branchId?: BranchId;
  private combat?: ClassCombat;
  private summonerSystem?: SummonerSystem;
  private readonly status = new StatusEffectManager((type, potency) => {
    if (type === 'regen') this.healSelf(potency);
    else if (type === 'poison' || type === 'burn') this.takeDotDamage(potency);
  });
  private readonly inventory = new Inventory(INITIAL_INVENTORY);

  constructor(scene: Phaser.Scene, x: number, y: number, classDef: ClassDefinition = PLAYABLE_CLASSES[DEFAULT_CLASS_ID]) {
    super(scene, x, y, Player.ensureTexture(scene, classDef));
    this.classDef = classDef;
    this.hp = classDef.maxHp;
    this.maxHp = classDef.maxHp;
    this.mp = classDef.maxMp;
    this.maxMp = classDef.maxMp;
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setCollideWorldBounds(true);
    this.setBounce(0);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(CONSTANTS.PLAYER_WIDTH, CONSTANTS.PLAYER_HEIGHT);
    body.setMaxVelocity(classDef.moveSpeed, 10000);

    this.hpBar = scene.add.graphics();

    const kb = scene.input.keyboard;
    if (kb) {
      const codes = Phaser.Input.Keyboard.KeyCodes;
      this.cursors = kb.createCursorKeys();
      this.keyA = kb.addKey(codes.A);
      this.keyD = kb.addKey(codes.D);
      this.keyW = kb.addKey(codes.W);
      this.keyS = kb.addKey(codes.S);
      this.keySpace = kb.addKey(codes.SPACE);
      this.keyZ = kb.addKey(codes.Z);
      this.keyShift = kb.addKey(codes.SHIFT);
      this.keySkillOne = kb.addKey(codes[SKILL_KEYS.skillOne]);
      this.keySkillTwo = kb.addKey(codes[SKILL_KEYS.skillTwo]);
      this.keySkillThree = kb.addKey(codes[SKILL_KEYS.skillThree]);
      this.keyUltimate = kb.addKey(codes[SKILL_KEYS.ultimate]);
      this.keyOne = kb.addKey(codes.ONE);
      this.keyTwo = kb.addKey(codes.TWO);
      this.keyThree = kb.addKey(codes.THREE);
      this.keyFour = kb.addKey(codes.FOUR);
      this.keyFive = kb.addKey(codes.FIVE);
    }
  }

  private static ensureTexture(scene: Phaser.Scene, classDef: ClassDefinition): string {
    const textureKey = `player_tex_${classDef.id}`;
    if (!scene.textures.exists(textureKey)) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(classDef.primaryColor, 1);
      g.fillRect(0, 0, CONSTANTS.PLAYER_WIDTH, CONSTANTS.PLAYER_HEIGHT);
      g.fillStyle(classDef.accentColor, 1);
      g.fillRect(10, 4, 20, 12);
      g.generateTexture(textureKey, CONSTANTS.PLAYER_WIDTH, CONSTANTS.PLAYER_HEIGHT);
      g.destroy();
    }
    return textureKey;
  }

  /**
   * 由 GameScene 在建立完怪物後呼叫，提供可攻擊目標與實心平台（投射物撞牆用）。
   * 重複呼叫會先安全銷毀舊的戰鬥控制器。
   */
  public setCombatContext(
    getTargets: () => CombatTarget[],
    solidPlatforms?: Phaser.Physics.Arcade.StaticGroup,
    isAutoLockEnabled: () => boolean = () => false
  ) {
    this.combat?.shutdown();
    this.getCombatTargets = getTargets;
    this.isAutoLockEnabled = isAutoLockEnabled;
    this.combat = new ClassCombat(this.scene, this, this.classDef, getTargets, () => this.getAim(), solidPlatforms);
  }

  public setSummonerSystem(system: SummonerSystem | undefined) {
    this.summonerSystem = system;
  }

  /** 朝滑鼠世界座標的瞄準資訊；滑鼠尚未啟用時退回面向方向。 */
  private getAim(): AimInfo {
    if (this.aimOverride) {
      return {
        angle: Phaser.Math.Angle.Between(this.x, this.y, this.aimOverride.x, this.aimOverride.y),
        distance: Phaser.Math.Distance.Between(this.x, this.y, this.aimOverride.x, this.aimOverride.y)
      };
    }
    const pointer = this.scene?.input?.activePointer;
    const camera = this.scene?.cameras?.main;
    if (!pointer || !camera || !pointer.active) {
      return { angle: this.facingRight ? 0 : Math.PI, distance: 200 };
    }
    pointer.updateWorldPoint(camera);
    const angle = Phaser.Math.Angle.Between(this.x, this.y, pointer.worldX, pointer.worldY);
    const distance = Phaser.Math.Distance.Between(this.x, this.y, pointer.worldX, pointer.worldY);
    return { angle, distance };
  }

  private faceAim() {
    const right = Math.cos(this.getAim().angle) >= 0;
    this.facingRight = right;
    this.setFlipX(!right);
  }

  // ── 職業 ────────────────────────────────────────────

  public getClassDefinition(): ClassDefinition {
    return this.classDef;
  }

  /** 相容舊 API：HUD 等處取得職業資料。 */
  public getCharacter(): ClassDefinition {
    return this.classDef;
  }

  /** 目前等級可選的進階職業；已轉職後不會再次出現選項。 */
  public getAvailableAdvancements(): ClassDefinition[] {
    return getAdvancementOptions(this.classDef.id, this.level);
  }

  /** 轉職時保留等級、經驗、道具與現有 HP/MP（超出新上限時才截斷）。 */
  public changeClass(classId: AdvancedClassId): boolean {
    if (!isPlayableClassId(classId)) return false;
    const option = this.getAvailableAdvancements().find((candidate) => candidate.id === classId);
    if (!option || this.level < ADVANCEMENT_LEVEL) return false;
    this.classDef = PLAYABLE_CLASSES[classId];
    this.rebuildClassDef();
    this.setTexture(Player.ensureTexture(this.scene, this.classDef));
    const slots: EquipmentSlot[] = ['weapon', 'armor', 'offhand', 'accessory'];
    slots.forEach((slot) => {
      const key = this.equipment[slot];
      if (!key) return;
      const resolved = this.resolveEquipped(key);
      if (!resolved || !this.canUseEquipment(resolved.itemId)) {
        delete this.equipment[slot];
        if (resolved) this.emit('item-message', `轉職後已自動卸下：${ITEMS[resolved.itemId].name}`);
      }
    });
    this.applyLevelStats();
    this.hp = Math.min(this.hp, this.maxHp);
    this.mp = Math.min(this.mp, this.maxMp);
    this.combat?.setClass(this.classDef);
    this.combat?.resetCooldowns();
    this.emit('hp-changed', this.hp, this.maxHp);
    this.emit('mp-changed', this.mp, this.maxMp);
    return true;
  }

  // ── 職業分支 ────────────────────────────────────────

  public getBranchId(): BranchId | undefined {
    return this.branchId;
  }

  public getBranch(): BranchDefinition | undefined {
    return this.branchId ? BRANCHES[this.branchId] : undefined;
  }

  public getAvailableBranches(): BranchDefinition[] {
    if (this.branchId || this.level < BRANCH_UNLOCK_LEVEL) return [];
    return getBranchOptions(this.classDef.id);
  }

  public selectBranch(id: BranchId): boolean {
    if (this.isDead) return false;
    const option = this.getAvailableBranches().find((candidate) => candidate.id === id);
    if (!option) return false;
    const previousMaxHp = this.maxHp;
    this.branchId = id;
    this.rebuildClassDef();
    this.applyLevelStats();
    this.hp = Math.min(this.maxHp, this.hp + Math.max(0, this.maxHp - previousMaxHp));
    this.mp = Math.min(this.mp, this.maxMp);
    this.combat?.setClass(this.classDef);
    this.emit('hp-changed', this.hp, this.maxHp);
    this.emit('mp-changed', this.mp, this.maxMp);
    this.emit('item-message', `職業分支：${option.name}`);
    this.emit('branch-selected', id);
    return true;
  }

  /** 換圖／復活還原用：僅在合法且與目前職業系相符時套用，不發事件也不補血。 */
  public restoreBranch(id: unknown): void {
    if (!isBranchId(id) || !isBranchValidFor(id, this.classDef.id)) return;
    this.branchId = id;
    this.rebuildClassDef();
  }

  private rebuildClassDef(): void {
    this.classDef = resolveBranchClass(PLAYABLE_CLASSES[this.classDef.id], this.branchId);
    (this.body as Phaser.Physics.Arcade.Body).setMaxVelocity(this.classDef.moveSpeed, 10000);
  }

  // ── 第二技能（C 鍵）解鎖 ─────────────────────────────

  public isSkillUnlocked(slot: SkillSlot): boolean {
    return this.classDef.id === 'summoner' || slot !== 'skillThree' || this.skillThreeUnlocked;
  }

  /** 還原跨地圖保存的解鎖狀態（不扣金幣）。 */
  public setSkillThreeUnlocked(unlocked: boolean) {
    this.skillThreeUnlocked = Boolean(unlocked);
  }

  public getSkillThreeUnlocked(): boolean {
    return this.skillThreeUnlocked;
  }

  public getGold(): number {
    return this.inventory.getCount('gold');
  }

  /** 回傳尚無法學習的原因；已可學習時回傳 undefined。 */
  public getSkillThreeBlockReason(): string | undefined {
    if (this.skillThreeUnlocked) return '已學習';
    if (this.level < SECOND_SKILL_UNLOCK_LEVEL) return `等級不足（需要 Lv.${SECOND_SKILL_UNLOCK_LEVEL}）`;
    if (this.getGold() < SECOND_SKILL_GOLD_COST) return `金幣不足（需要 ${SECOND_SKILL_GOLD_COST}）`;
    return undefined;
  }

  /** 達成等級並支付金幣後解鎖。 */
  public learnSkillThree(): boolean {
    if (this.isDead || this.getSkillThreeBlockReason() !== undefined) return false;
    if (!this.inventory.remove('gold', SECOND_SKILL_GOLD_COST)) return false;
    this.skillThreeUnlocked = true;
    this.emit('skill-unlocked', 'skillThree');
    this.emit('item-message', `學會了 ${this.getSkillName('skillThree')}！按 ${SKILL_KEYS.skillThree} 施放`);
    return true;
  }

  public getSkillName(slot: SkillSlot): string {
    return getSkill(this.classDef, slot).name;
  }

  public getSkillMpCost(slot: SkillSlot): number {
    return getSkill(this.classDef, slot).mpCost;
  }

  // ── 主迴圈 ──────────────────────────────────────────

  public update(_t: number, delta: number) {
    // 死亡後不再讀取輸入；重力保留，讓屍體自然落到平台上
    if (this.isDead) {
      this.setVelocityX(0);
      this.updateHpBar();
      return;
    }

    this.updateCooldowns(delta);
    this.regenerateMp(delta);
    this.status.update(delta);
    this.updateExpBoost(delta);
    this.combat?.update(delta);
    this.summonerSystem?.update(delta);

    const body = this.body as Phaser.Physics.Arcade.Body;
    const isGround = body.blocked.down || body.touching.down;

    if (this.status.isStunned()) {
      this.combat?.interrupt();
      this.hurtTimer = Math.max(0, this.hurtTimer - delta);
      this.dashTimer = 0;
      body.setAccelerationX(0);
      if (isGround) {
        this.setVelocityX(0);
      }
      Phaser.Input.Keyboard.JustDown(this.keySpace);
      Phaser.Input.Keyboard.JustDown(this.cursors.up);
      Phaser.Input.Keyboard.JustDown(this.keyW);
      Phaser.Input.Keyboard.JustDown(this.keyShift);
      Phaser.Input.Keyboard.JustDown(this.keySkillOne);
      Phaser.Input.Keyboard.JustDown(this.keySkillTwo);
      Phaser.Input.Keyboard.JustDown(this.keySkillThree);
      Phaser.Input.Keyboard.JustDown(this.keyUltimate);
      Phaser.Input.Keyboard.JustDown(this.keyOne);
      Phaser.Input.Keyboard.JustDown(this.keyTwo);
      Phaser.Input.Keyboard.JustDown(this.keyThree);
      Phaser.Input.Keyboard.JustDown(this.keyFour);
      Phaser.Input.Keyboard.JustDown(this.keyFive);
      this.updateHpBar();
      return;
    }

    this.hurtTimer = Math.max(0, this.hurtTimer - delta);
    this.dashTimer = Math.max(0, this.dashTimer - delta);
    const isHurt = this.hurtTimer > 0;
    const isCasting = this.getIsCasting();
    const isDashing = this.dashTimer > 0;

    const moveLeft = this.cursors.left.isDown || this.keyA.isDown;
    const moveRight = this.cursors.right.isDown || this.keyD.isDown;
    if (isHurt || this.isRolling || isDashing) {
      // 保留受擊、翻滾與衝刺速度，不讓一般阻尼干擾動作。
      body.setAccelerationX(0).setDragX(0);
    } else if (isCasting) {
      // 讀條期間無法移動
      body.setAccelerationX(0).setDragX(PLAYER_GROUND_DRAG);
      this.setVelocityX(0);
    } else {
      const direction = Number(moveRight) - Number(moveLeft);
      body.setMaxVelocity(this.classDef.moveSpeed, 10000);
      body.setDragX(isGround ? PLAYER_GROUND_DRAG : PLAYER_AIR_DRAG);
      body.setAccelerationX(direction * (isGround ? PLAYER_GROUND_ACCELERATION : PLAYER_AIR_ACCELERATION));
      if (direction !== 0) {
        this.facingRight = direction > 0;
        this.setFlipX(!this.facingRight);
      }
    }

    if (isGround) this.canDoubleJump = true;

    // 每個鍵都要先讀取一次，避免 || 短路讓 JustDown 殘留到下一幀
    const spaceJustDown = Phaser.Input.Keyboard.JustDown(this.keySpace);
    const upJustDown = Phaser.Input.Keyboard.JustDown(this.cursors.up);
    const wJustDown = Phaser.Input.Keyboard.JustDown(this.keyW);
    const jumpPressed = spaceJustDown || upJustDown || wJustDown;
    const downPressed = this.cursors.down.isDown || this.keyS.isDown;
    const rollPressed = Phaser.Input.Keyboard.JustDown(this.keyShift);
    const skillOnePressed = Phaser.Input.Keyboard.JustDown(this.keySkillOne);
    const skillTwoPressed = Phaser.Input.Keyboard.JustDown(this.keySkillTwo);
    const skillThreePressed = Phaser.Input.Keyboard.JustDown(this.keySkillThree);
    const ultimatePressed = Phaser.Input.Keyboard.JustDown(this.keyUltimate);
    const healthPotionPressed = Phaser.Input.Keyboard.JustDown(this.keyOne);
    const manaPotionPressed = Phaser.Input.Keyboard.JustDown(this.keyTwo);
    const instantHealthPotionPressed = Phaser.Input.Keyboard.JustDown(this.keyThree);
    const berserkPotionPressed = Phaser.Input.Keyboard.JustDown(this.keyFour);
    const experiencePotionPressed = Phaser.Input.Keyboard.JustDown(this.keyFive);

    if (healthPotionPressed) this.useItem('health-potion');
    if (manaPotionPressed) this.useItem('instant-health-potion');
    if (instantHealthPotionPressed) this.useItem('mana-potion');
    if (berserkPotionPressed) this.useItem('berserk-potion');
    if (experiencePotionPressed) this.useItem('experience-potion');

    if (rollPressed && !isHurt && !isCasting && !this.isRolling && this.rollCooldownRemaining <= 0) {
      this.performRoll();
    }

    if (!isHurt && !this.isRolling) {
      if (skillOnePressed) this.useSkill('skillOne');
      else if (skillTwoPressed) this.useSkill('skillTwo');
      else if (skillThreePressed) this.useSkill('skillThree');
      else if (ultimatePressed) this.useSkill('ultimate');
    }

    if (jumpPressed && !isHurt && !this.isRolling && !isCasting) {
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

    // 普攻：Z 可按住連打；Ctrl 僅用於切換自動鎖敵。
    const attackHeld = this.keyZ.isDown;
    if (attackHeld && !isHurt && !this.isRolling) this.useSkill('basic');

    this.updateHpBar();
  }

  /** 滑鼠左鍵攻擊：朝滑鼠方向。回傳是否成功出招。 */
  public triggerAttackTowards(): boolean {
    if (this.isDead || this.isRolling || this.hurtTimer > 0 || this.status.isStunned()) return false;
    return this.useSkill('basic');
  }

  /** UI 技能按鈕使用與鍵盤相同的施放路徑。 */
  public activateSkill(slot: SkillSlot): boolean {
    if (this.isDead || this.isRolling || this.hurtTimer > 0 || this.status.isStunned()) return false;
    return this.useSkill(slot);
  }

  public triggerRoll(): boolean {
    if (this.isDead || this.isRolling || this.rollCooldownRemaining > 0 || this.hurtTimer > 0 || this.getIsCasting() || this.status.isStunned()) {
      return false;
    }
    this.performRoll();
    return true;
  }

  public getRollCooldownRemaining(): number {
    return this.rollCooldownRemaining;
  }

  public getRollCooldownDuration(): number {
    return ROLL_COOLDOWN;
  }

  public getSkillCooldownRemaining(slot: SkillSlot): number {
    return this.summonerSystem?.getCooldownRemaining(slot) ?? this.combat?.getCooldownRemaining(slot) ?? 0;
  }

  public getSkillCooldownDuration(slot: SkillSlot): number {
    return getSkill(this.classDef, slot).cooldown;
  }

  public getBasicAttackRange(): number {
    const action = getSkill(this.classDef, 'basic').actions[0];
    if (!action) return 0;
    if (action.kind === 'arc') return action.range;
    if (action.kind === 'projectile') return action.range;
    return action.maxDistance === 0 ? action.radius : action.maxDistance + action.radius;
  }

  private useSkill(slot: SkillSlot): boolean {
    if (this.isDead || !this.combat || this.getIsCasting()) return false;
    if (!this.isSkillUnlocked(slot)) {
      this.emit('item-message', `${getSkill(this.classDef, slot).name} 尚未學習（Lv.${SECOND_SKILL_UNLOCK_LEVEL} 可於技能面板解鎖）`);
      return false;
    }
    const skill = getSkill(this.classDef, slot);
    if (this.getSkillCooldownRemaining(slot) > 0) return false;
    if (this.mp < skill.mpCost) {
      this.emit('item-message', `MP 不足（${skill.name} 需要 ${skill.mpCost}）`);
      return false;
    }
    if (skill.summon && this.classDef.id === 'summoner') {
      const started = this.summonerSystem?.request(slot, skill) ?? false;
      if (started) this.faceAim();
      return started;
    }
    const autoLockEnabled = this.isAutoLockEnabled();
    const target = autoLockEnabled ? this.findAutoLockTarget() : undefined;
    this.aimOverride = target ? { x: target.x, y: target.y } : undefined;
    try {
      const aim = this.getAim();
      this.faceAim();
      // ClassCombat captures aim when a cast begins, preserving this key press's lock target.
      return this.combat.tryUse(slot, aim);
    } finally {
      this.aimOverride = undefined;
    }
  }

  /** Choose the nearest valid target inside half of the current camera view. */
  private findAutoLockTarget(): CombatTarget | undefined {
    const camera = this.scene?.cameras?.main;
    if (!camera || !Number.isFinite(this.x) || !Number.isFinite(this.y)) return undefined;

    const view = camera.worldView;
    if (!Number.isFinite(view.x) || !Number.isFinite(view.y) || view.width <= 0 || view.height <= 0) return undefined;

    let nearest: CombatTarget | undefined;
    let nearestDistanceSquared = Infinity;
    this.getCombatTargets().forEach((target) => {
      const body = target.body as Phaser.Physics.Arcade.Body | null;
      if (
        !target.active || !target.visible || !target.getIsAlive() || !body?.enable ||
        !Number.isFinite(target.x) || !Number.isFinite(target.y)
      ) return;

      const bounds = getCombatTargetBounds(target);
      if (bounds.right < view.x || bounds.left > view.right || bounds.bottom < view.y || bounds.top > view.bottom) return;

      const dx = bounds.centerX - this.x;
      const dy = bounds.centerY - this.y;
      const distanceSquared = dx * dx + dy * dy;
      if (distanceSquared < nearestDistanceSquared) {
        nearest = target;
        nearestDistanceSquared = distanceSquared;
      }
    });
    return nearest;
  }

  // ── CombatOwner 介面 ────────────────────────────────

  /** 基礎傷害：(基礎攻擊 + 等級成長) × 職業攻擊力 × 分支倍率 × 攻擊提升 Buff。 */
  public getAttackBase(): number {
    const base = CONSTANTS.ATTACK_DAMAGE + (this.level - 1) * ATTACK_GROWTH_PER_LEVEL;
    const branchAtk = getBranchPassives(this.branchId).attackPower ?? 1;
    return (base * this.classDef.attackPower * branchAtk + this.getEquipmentStats().attack) * this.status.getDamageDealtMultiplier();
  }

  public getAttackPower(): number {
    return this.getAttackBase();
  }

  public getDefense(): number {
    return this.getEquipmentStats().defense;
  }

  public getEquipment(): EquipmentSnapshot {
    return { ...this.equipment };
  }

  public getGearList(): GearInstance[] {
    return this.gearBag.list();
  }

  public getGear(uid: GearKey): GearInstance | undefined {
    return this.gearBag.get(uid);
  }

  public getGearState(): GearState {
    return {
      instances: this.gearBag.snapshot(),
      nextUid: this.gearBag.getNextUid(),
      levels: { ...this.enhanceLevels }
    };
  }

  public restoreGearState(state?: GearState) {
    if (!state || typeof state !== 'object') {
      this.gearBag.restore([], 1);
      this.enhanceLevels = {};
      return;
    }
    this.gearBag.restore(Array.isArray(state.instances) ? state.instances : [], state.nextUid);
    const levels: Partial<Record<ItemId, number>> = {};
    if (state.levels && typeof state.levels === 'object') {
      ITEM_IDS.forEach((id) => {
        const value = state.levels[id];
        if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
          levels[id] = Math.min(ENHANCE_MAX, Math.floor(value));
        }
      });
    }
    this.enhanceLevels = levels;
  }

  public getEnhanceLevel(key: EquipKey): number {
    if (isGearKey(key)) return this.gearBag.get(key)?.enhanceLevel ?? 0;
    return this.enhanceLevels[key] ?? 0;
  }

  public canUseEquipment(itemId: ItemId): boolean {
    const classIds = ITEMS[itemId]?.classIds;
    if (!classIds || classIds.length === 0) return true;
    const baseClassId: ClassId = this.classDef.tier === 'advanced'
      ? ADVANCED_CLASSES[this.classDef.id as AdvancedClassId].advancesFrom
      : (this.classDef.id as ClassId);
    return classIds.includes(baseClassId);
  }

  public getCritRate(): number {
    const bonus = getBranchPassives(this.branchId).critRatePct ?? 0;
    return Math.min(CRIT_RATE_CAP, this.getEquipmentStats().critRate + bonus);
  }

  public getAttackSpeedBonus(): number {
    const bonus = getBranchPassives(this.branchId).attackSpeedPct ?? 0;
    return Math.min(ATTACK_SPEED_CAP, this.getEquipmentStats().attackSpeed + bonus);
  }

  public restoreEquipment(snapshot: EquipmentSnapshot) {
    const slots: EquipmentSlot[] = ['weapon', 'armor', 'offhand', 'accessory'];
    slots.forEach((slot) => delete this.equipment[slot]);
    slots.forEach((slot) => {
      const key = snapshot[slot];
      if (!key) return;
      if (isGearKey(key)) {
        const gear = this.gearBag.get(key);
        if (gear && ITEMS[gear.itemId]?.equipmentSlot === slot && this.canUseEquipment(gear.itemId)) {
          this.equipment[slot] = key;
        }
      } else if (ITEMS[key]?.equipmentSlot === slot && this.inventory.has(key) && this.canUseEquipment(key)) {
        this.equipment[slot] = key;
      }
    });
    this.refreshEquipmentStats();
  }

  public equipItem(itemId: ItemId): boolean {
    const item = ITEMS[itemId];
    if (!item.equipmentSlot || !item.equipmentStats || !this.inventory.has(itemId)) return false;
    if (!this.canUseEquipment(itemId)) {
      this.emit('item-message', '此裝備不適用於目前職業');
      return false;
    }
    if (this.equipment[item.equipmentSlot] === itemId) return true;
    const previousMaxHp = this.maxHp;
    this.equipment[item.equipmentSlot] = itemId;
    this.applyLevelStats();
    this.hp = Math.min(this.maxHp, this.hp + Math.max(0, this.maxHp - previousMaxHp));
    this.emit('hp-changed', this.hp, this.maxHp);
    return true;
  }

  public equipGear(uid: GearKey): boolean {
    const gear = this.gearBag.get(uid);
    if (!gear) return false;
    const item = ITEMS[gear.itemId];
    if (!item.equipmentSlot || !item.equipmentStats) return false;
    if (!this.canUseEquipment(gear.itemId)) {
      this.emit('item-message', '此裝備不適用於目前職業');
      return false;
    }
    if (this.equipment[item.equipmentSlot] === uid) return true;
    const previousMaxHp = this.maxHp;
    this.equipment[item.equipmentSlot] = uid;
    this.applyLevelStats();
    this.hp = Math.min(this.maxHp, this.hp + Math.max(0, this.maxHp - previousMaxHp));
    this.emit('hp-changed', this.hp, this.maxHp);
    return true;
  }

  public unequipItem(slot: EquipmentSlot): boolean {
    if (!this.equipment[slot]) return false;
    const previousMaxHp = this.maxHp;
    delete this.equipment[slot];
    this.applyLevelStats();
    this.hp = Math.min(this.hp, this.maxHp);
    if (this.maxHp !== previousMaxHp) this.emit('hp-changed', this.hp, this.maxHp);
    return true;
  }

  public isEquipped(itemId: ItemId): boolean {
    return (Object.values(this.equipment) as Array<EquipKey | undefined>).includes(itemId);
  }

  public isGearEquipped(uid: GearKey): boolean {
    return (Object.values(this.equipment) as Array<EquipKey | undefined>).includes(uid);
  }

  public sellItem(itemId: ItemId, amount = 1): boolean {
    if (itemId === 'gold' || !Number.isInteger(amount) || amount <= 0) return false;
    const inventory = this.getInventory();
    const equippedCopiesToKeep = this.isEquipped(itemId) ? 1 : 0;
    if (inventory.getCount(itemId) - amount < equippedCopiesToKeep) return false;
    if (!inventory.remove(itemId, amount)) return false;
    if (inventory.getCount(itemId) === 0) delete this.enhanceLevels[itemId];
    inventory.add('gold', ITEMS[itemId].sellPrice * amount);
    return true;
  }

  public sellGear(uid: GearKey): boolean {
    if (this.isGearEquipped(uid)) return false;
    const gear = this.gearBag.get(uid);
    if (!gear) return false;
    if (!this.gearBag.remove(uid)) return false;
    this.inventory.add('gold', gearSellPrice(gear.itemId, gear.enhanceLevel, gear.affixes));
    return true;
  }

  public enhanceEquipment(key: EquipKey): EnhanceResult {
    const resolved = this.resolveEquipped(key);
    if (!resolved) return { ok: false, success: false, newLevel: 0, reason: '找不到裝備' };
    if (!isEnhanceableItem(resolved.itemId)) {
      return { ok: false, success: false, newLevel: resolved.level, reason: '此裝備不可強化' };
    }
    const step = getNextEnhanceStep(resolved.level);
    if (!step) return { ok: false, success: false, newLevel: resolved.level, reason: '已達強化上限 +5' };
    if (!this.inventory.has('enhance-stone', step.stones)) {
      return { ok: false, success: false, newLevel: resolved.level, reason: `強化石不足（需要 ${step.stones}）` };
    }
    if (!this.inventory.has('gold', step.gold)) {
      return { ok: false, success: false, newLevel: resolved.level, reason: `金幣不足（需要 ${step.gold}）` };
    }
    this.inventory.remove('enhance-stone', step.stones);
    this.inventory.remove('gold', step.gold);
    const success = Math.random() < step.successRate;
    let newLevel = resolved.level;
    if (success) {
      newLevel = resolved.level + 1;
      if (isGearKey(key)) {
        const gear = this.gearBag.get(key);
        if (gear) gear.enhanceLevel = newLevel;
      } else {
        this.enhanceLevels[key] = newLevel;
      }
    }
    this.refreshEquipmentStats();
    return { ok: true, success, newLevel };
  }

  public craftEquipment(recipeId: string): CraftResult {
    const recipe = CRAFT_RECIPES.find((candidate) => candidate.id === recipeId);
    if (!recipe) return { ok: false, reason: '找不到配方' };
    if (!this.canUseEquipment(recipe.resultId)) return { ok: false, reason: '目前職業無法使用此裝備' };
    for (const mat of recipe.materials) {
      if (!this.inventory.has(mat.itemId, mat.amount)) {
        return { ok: false, reason: `${ITEMS[mat.itemId].name}不足（需要 ${mat.amount}）` };
      }
    }
    if (!this.inventory.has('gold', recipe.gold)) {
      return { ok: false, reason: `金幣不足（需要 ${recipe.gold}）` };
    }
    for (const mat of recipe.materials) {
      this.inventory.remove(mat.itemId, mat.amount);
    }
    this.inventory.remove('gold', recipe.gold);
    const gear = this.gearBag.add(recipe.resultId, rollAffixes());
    return { ok: true, gear };
  }

  private refreshEquipmentStats() {
    this.applyLevelStats();
    this.hp = Math.min(this.hp, this.maxHp);
    this.emit('hp-changed', this.hp, this.maxHp);
  }

  private resolveEquipped(key: EquipKey): { itemId: ItemId; level: number; affixes: Array<{ type: 'attack' | 'defense' | 'maxHp' | 'critRate' | 'attackSpeed'; value: number }> } | undefined {
    if (isGearKey(key)) {
      const gear = this.gearBag.get(key);
      if (!gear) return undefined;
      return { itemId: gear.itemId, level: gear.enhanceLevel, affixes: gear.affixes };
    }
    return { itemId: key, level: this.enhanceLevels[key] ?? 0, affixes: [] };
  }

  private getEquipmentStats(): StatBlock {
    return Object.values(this.equipment).reduce<StatBlock>((total, key) => {
      if (!key) return total;
      const resolved = this.resolveEquipped(key);
      if (!resolved) return total;
      const stats = computeGearStats(resolved.itemId, resolved.level, resolved.affixes);
      total.attack += stats.attack;
      total.defense += stats.defense;
      total.maxHp += stats.maxHp;
      total.critRate += stats.critRate;
      total.attackSpeed += stats.attackSpeed;
      return total;
    }, { attack: 0, defense: 0, maxHp: 0, critRate: 0, attackSpeed: 0 });
  }

  public getMp(): number {
    return this.mp;
  }

  public spendMp(amount: number): boolean {
    if (this.mp < amount) return false;
    if (amount <= 0) return true;
    this.mp -= amount;
    this.emit('mp-changed', this.mp, this.maxMp);
    return true;
  }

  public healSelf(amount: number) {
    if (this.isDead || amount <= 0) return;
    const healPowerMul = getBranchPassives(this.branchId).healPowerMul ?? 1;
    const scaledAmount = Math.round(amount * healPowerMul);
    if (scaledAmount <= 0) return;
    const before = this.hp;
    this.restoreHp(scaledAmount);
    const healed = this.hp - before;
    if (healed > 0) this.combat?.effects.floatText(this.x, this.y - 46, `+${Math.round(healed)}`, '#82e0aa', 16);
  }

  public applySelfStatus(def: StatusEffectDef) {
    if (!this.isDead) this.status.apply(def);
  }

  /** 技能衝刺：短時間內以指定速度水平移動。 */
  public dashAlong(dirX: number, speed: number) {
    if (this.isDead) return;
    this.dashTimer = DASH_DURATION;
    this.setVelocityX(dirX * speed);
  }

  // ── 狀態查詢 ────────────────────────────────────────

  public getCooldownRemaining(action: CooldownAction): number {
    switch (action) {
      case 'skillOne':
      case 'skillTwo':
      case 'skillThree':
      case 'ultimate':
        return this.combat?.getCooldownRemaining(action) ?? 0;
      case 'healthPotion':
        return this.healthPotionCooldownRemaining;
      case 'manaPotion':
        return this.manaPotionCooldownRemaining;
    }
  }

  public getItemCooldownRemaining(itemId: ItemId): number {
    const effect = ITEMS[itemId].consumable;
    if (effect?.kind === 'health') return this.healthPotionCooldownRemaining;
    if (effect?.kind === 'mana') return this.manaPotionCooldownRemaining;
    return this.itemCooldowns[itemId] ?? 0;
  }

  public getStatusSummary(): string {
    const shield = this.status.getShield();
    const statusSummary = this.status.getSummary();
    const parts = statusSummary === '無' ? [] : [statusSummary];
    if (shield > 0) parts.push(`護盾 ${Math.ceil(shield)}`);
    if (this.expBoostRemaining > 0) parts.push(`雙倍 EXP ${(this.expBoostRemaining / 1000).toFixed(0)}s`);
    return parts.join(' ') || '無';
  }

  public getIsCasting(): boolean {
    return (this.combat?.isCasting() ?? false) || (this.summonerSystem?.isCasting() ?? false);
  }

  public confirmSummonAt(x: number, y: number): boolean {
    return this.classDef.id === 'summoner' && (this.summonerSystem?.confirmAt(x, y) ?? false);
  }

  public getIsDroppingThrough(): boolean {
    return this.isDroppingThrough;
  }

  // ── 內部工具 ────────────────────────────────────────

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

  // 依目前狀態決定顏色：死亡 > 受擊 > 護盾 > 二段跳
  private updateTint() {
    if (this.isDead) {
      this.setTint(0x555555);
    } else if (this.isInvincible) {
      this.setTint(0xff0000);
    } else if (this.status.getShield() > 0) {
      this.setTint(0xaed6f1);
    } else if (this.isDoubleJumpTinted) {
      this.setTint(0x00ffcc);
    } else {
      this.clearTint();
    }
  }

  private regenerateMp(delta: number) {
    this.mpRegenTimer += delta;
    while (this.mpRegenTimer >= MP_REGEN_INTERVAL) {
      this.mpRegenTimer -= MP_REGEN_INTERVAL;
      this.restoreMp(MP_REGEN_AMOUNT);
    }
  }

  private updateCooldowns(delta: number) {
    this.healthPotionCooldownRemaining = Math.max(0, this.healthPotionCooldownRemaining - delta);
    this.manaPotionCooldownRemaining = Math.max(0, this.manaPotionCooldownRemaining - delta);
    for (const itemId of ITEM_IDS) {
      this.itemCooldowns[itemId] = Math.max(0, (this.itemCooldowns[itemId] ?? 0) - delta);
    }
    this.rollCooldownRemaining = Math.max(0, this.rollCooldownRemaining - delta);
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

    const isHealth = effect.kind === 'health';
    const isMana = effect.kind === 'mana';
    const cooldownRemaining = this.getItemCooldownRemaining(itemId);
    if (!this.inventory.has(itemId)) {
      this.emit('item-message', `沒有${item.name}！`);
      return false;
    }
    if (cooldownRemaining > 0) {
      this.emit('item-message', `${item.name}冷卻中（${(cooldownRemaining / 1000).toFixed(1)} 秒）`);
      return false;
    }
    if ((isHealth && this.hp >= this.maxHp) || (isMana && this.mp >= this.maxMp)) {
      this.emit('item-message', isHealth ? 'HP 已滿' : 'MP 已滿');
      return false;
    }

    this.inventory.remove(itemId);
    if (effect.hp) this.restoreHp(effect.hp);
    if (effect.mp) this.restoreMp(effect.mp);
    if (effect.regen) this.status.apply({ type: 'regen', ...effect.regen });
    effect.statuses?.forEach((status) => this.status.apply(status));
    if (effect.kind === 'experience' && effect.expMultiplier && effect.expDuration) {
      this.expMultiplier = effect.expMultiplier;
      this.expBoostRemaining = effect.expDuration;
      this.emit('item-message', `${item.name}生效：30 秒內獲得雙倍 EXP`);
    }
    this.itemCooldowns[itemId] = effect.cooldown;
    if (isHealth) this.healthPotionCooldownRemaining = effect.cooldown;
    if (isMana) this.manaPotionCooldownRemaining = effect.cooldown;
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

  private updateExpBoost(delta: number) {
    if (this.expBoostRemaining <= 0) return;
    this.expBoostRemaining = Math.max(0, this.expBoostRemaining - delta);
    if (this.expBoostRemaining === 0) this.expMultiplier = 1;
  }

  private triggerDropThrough() {
    this.isDroppingThrough = true;
    const stateVersion = this.stateVersion;
    this.scene.time.delayedCall(CONSTANTS.DROP_THROUGH_DURATION, () => {
      if (stateVersion !== this.stateVersion) return;
      this.isDroppingThrough = false;
    });
  }

  private performRoll() {
    const stateVersion = this.stateVersion;
    this.isRolling = true;
    this.rollCooldownRemaining = ROLL_COOLDOWN;
    this.setVelocityX((this.facingRight ? 1 : -1) * ROLL_SPEED);

    this.scene.time.delayedCall(ROLL_DURATION, () => {
      if (stateVersion !== this.stateVersion) return;
      this.isRolling = false;
    });
  }

  // ── 受傷 / 死亡 / 復活 ──────────────────────────────

  public takeDamage(rawAmount: number, attackerX: number) {
    if (this.isDead || this.isInvincible || this.isRolling) return;

    const safeRawAmount = Number.isFinite(rawAmount) ? Math.max(0, rawAmount) : 0;
    if (safeRawAmount <= 0) return;

    // 受到攻擊（即使被護盾吸收）都會打斷讀條
    this.combat?.interrupt();
    this.summonerSystem?.interrupt();

    const defenseMultiplier = 100 / (100 + this.getDefense());
    const branchDamageTaken = getBranchPassives(this.branchId).damageTaken ?? 1;
    const reduced = safeRawAmount * defenseMultiplier * this.status.getDamageTakenMultiplier() * (this.classDef.advancementBonuses?.defense ?? 1) * branchDamageTaken;
    const actualDamage = Number.isFinite(reduced) ? Math.max(0, reduced) : 0;
    if (actualDamage <= 0) return;

    // 先計算減傷後的傷害，再由護盾吸收；HP 只承受護盾未吸收的溢出量。
    const overflowDamage = this.status.absorb(actualDamage);
    const amount = Math.max(0, Math.round(overflowDamage));
    if (this.status.getShield() <= 0) this.updateTint();
    if (amount <= 0) {
      this.combat?.effects.floatText(this.x, this.y - 46, '吸收', '#85c1e9', 14);
      // 接觸重疊會每個物理步驟回呼；即使 HP 傷害為 0，也要用無敵時間避免同次命中重複扣盾。
      this.startInvincibility();
      return;
    }

    this.hp = Math.max(0, this.hp - amount);
    this.emit('hp-changed', this.hp, this.maxHp);
    if (this.hp <= 0) {
      this.die();
      return;
    }

    this.hurtTimer = HURT_STUN_DURATION;

    const knockbackDir = this.x >= attackerX ? 1 : -1;
    this.setVelocity(knockbackDir * CONSTANTS.PLAYER_KNOCKBACK_X, CONSTANTS.PLAYER_KNOCKBACK_Y);
    this.updateTint();

    this.startInvincibility();
  }

  private startInvincibility() {
    this.isInvincible = true;
    this.updateTint();
    this.scene.tweens.add({
      targets: this,
      alpha: 0.4,
      duration: 100,
      yoyo: true,
      repeat: Math.floor(CONSTANTS.PLAYER_INVINCIBLE_DURATION / 200) - 1,
      onComplete: () => {
        if (this.scene) this.setAlpha(1);
      }
    });

    this.invincibilityTimer?.remove(false);
    this.invincibilityTimer = this.scene.time.delayedCall(CONSTANTS.PLAYER_INVINCIBLE_DURATION, () => {
      this.isInvincible = false;
      this.invincibilityTimer = undefined;
      this.updateTint();
    });
  }

  /** 持續傷害（毒氣／灼燒）：不觸發無敵、擊退或打斷。 */
  private takeDotDamage(amount: number) {
    if (this.isDead || amount <= 0) return;
    this.hp = Math.max(0, this.hp - Math.round(amount));
    this.emit('hp-changed', this.hp, this.maxHp);
    if (this.hp <= 0) this.die();
  }

  private die() {
    this.stateVersion++;
    this.isDead = true;
    this.isRolling = false;
    this.isInvincible = false;
    this.hurtTimer = 0;
    this.dashTimer = 0;
    this.setVelocity(0, 0);
    this.combat?.resetState();
    this.summonerSystem?.interrupt();
    this.status.clear();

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
    this.isDroppingThrough = false;
    this.hurtTimer = 0;
    this.dashTimer = 0;
    this.isDoubleJumpTinted = false;
    this.isRolling = false;
    this.rollCooldownRemaining = 0;
    this.healthPotionCooldownRemaining = 0;
    this.manaPotionCooldownRemaining = 0;
    this.expMultiplier = 1;
    this.expBoostRemaining = 0;
    this.mpRegenTimer = 0;
    this.hp = this.maxHp;
    this.mp = this.maxMp;
    this.status.clear();
    this.combat?.resetState();
    this.combat?.resetCooldowns();

    this.setPosition(x, y);
    this.setVelocity(0, 0);
    this.setActive(true);
    this.setVisible(true);
    this.setAlpha(1);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.enable = true;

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

  // ── 數值 getter / 成長 ──────────────────────────────

  public getIsDead(): boolean {
    return this.isDead;
  }

  public getHp(): number {
    return this.hp;
  }

  public getMaxHp(): number {
    return this.maxHp;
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

  /** 復活時只扣當前等級的經驗，不影響等級；回傳實際扣除量。 */
  public applyReviveExperiencePenalty(): number {
    const lost = Math.min(this.exp, Math.floor(this.exp * 0.1));
    this.exp -= lost;
    this.emit('exp-changed', this.exp, this.maxExp, this.level);
    this.emit('item-message', lost > 0 ? `復活懲罰：失去 ${lost} EXP（10%）` : '復活懲罰：目前經驗不足 10，未扣除 EXP');
    return lost;
  }

  public getMaxExp(): number {
    return this.maxExp;
  }

  public gainExp(amount: number) {
    const gainedExp = Math.floor(amount * this.expMultiplier);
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

  /**
   * 安全銷毀所有戰鬥相關物件（投射物、刀光特效、讀條、狀態效果）。
   * GameScene.cleanup() 與 destroy() 都會呼叫，可重複呼叫。
   */
  public shutdownCombat() {
    this.stateVersion++;
    this.aimOverride = undefined;
    this.combat?.shutdown();
    this.combat = undefined;
    this.summonerSystem?.destroy();
    this.summonerSystem = undefined;
    this.status.clear();
  }

  public override destroy(fromScene?: boolean) {
    this.shutdownCombat();
    this.invincibilityTimer?.remove(false);
    this.inventory.removeAllListeners();
    if (this.levelUpText) {
      this.scene?.tweens?.killTweensOf(this.levelUpText);
      this.levelUpText.destroy();
      this.levelUpText = undefined;
    }
    if (this.hpBar) this.hpBar.destroy();
    super.destroy(fromScene);
  }

  private updateHpBar() {
    if (!this.hpBar?.scene) return;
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

    const shield = this.status.getShield();
    if (shield > 0) {
      this.hpBar.fillStyle(0x85c1e9, 1);
      this.hpBar.fillRect(x, y - 4, Math.min(1, shield / this.maxHp) * bw, 3);
    }
  }

  private applyLevelStats() {
    const levelBonus = this.level - 1;
    const passives = getBranchPassives(this.branchId);
    const maxHpMul = passives.maxHpMul ?? 1;
    const maxMpMul = passives.maxMpMul ?? 1;
    this.maxHp = Math.round((this.classDef.maxHp + levelBonus * MAX_HP_GROWTH_PER_LEVEL) * maxHpMul) + this.getEquipmentStats().maxHp;
    this.maxMp = Math.round((this.classDef.maxMp + levelBonus * MAX_MP_GROWTH_PER_LEVEL) * maxMpMul);
    this.maxExp = INITIAL_MAX_EXP + levelBonus * MAX_EXP_GROWTH_PER_LEVEL;
  }

  private playLevelUpFeedback() {
    if (this.levelUpText) {
      this.scene.tweens.killTweensOf(this.levelUpText);
      this.levelUpText.destroy();
    }

    this.levelUpText = createGameText(this.scene, this.x, this.y - CONSTANTS.PLAYER_HEIGHT / 2 - 38, 'LEVEL UP!', {
      fontSize: '24px',
      color: '#f1c40f',
      fontStyle: 'bold',
      stroke: '#ffffff',
      strokeThickness: 3,
      padding: { x: 5, y: 8 }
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
      duration: 800,
      ease: 'Cubic.Out',
      onComplete: () => {
        this.levelUpText?.destroy();
        this.levelUpText = undefined;
      }
    });
  }
}
