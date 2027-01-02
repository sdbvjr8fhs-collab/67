import Phaser from 'phaser';
import { CONSTANTS } from '../constants';
import { DEFAULT_CLASS_ID, isPlayableClassId, PLAYABLE_CLASSES, type PlayableClassId } from '../data/classes';
import type { AdvancedClassId } from '../data/classes';
import { DEFAULT_MAP_ID, isMapId, MAPS, type MapDefinition, type MapId, type PortalDefinition } from '../data/maps';
import { Boss } from '../entities/Boss';
import { Monster } from '../entities/Monster';
import { Player } from '../entities/Player';
import type { InventorySnapshot } from '../systems/Inventory';
import type { EquipmentSnapshot } from '../entities/Player';
import type { CombatTarget } from '../systems/combat/types';
import { LootSystem } from '../systems/LootSystem';
import { createGameText } from '../ui/createGameText';
import type { UIScene } from './UIScene';

interface GameSceneData {
  mapId?: unknown;
  characterId?: unknown;
  hp?: number;
  mp?: number;
  level?: number;
  exp?: number;
  inventory?: InventorySnapshot;
  equipment?: EquipmentSnapshot;
  skillThreeUnlocked?: boolean;
}

interface PortalRuntime {
  definition: PortalDefinition;
  visual: Phaser.GameObjects.Container;
  x: number;
  y: number;
}

export class GameScene extends Phaser.Scene {
  private player!: Player;
  private solidPlatforms!: Phaser.Physics.Arcade.StaticGroup;
  private oneWayPlatforms!: Phaser.Physics.Arcade.StaticGroup;
  private monsters?: Phaser.Physics.Arcade.Group;
  private bosses?: Phaser.Physics.Arcade.Group;
  private boss?: Boss;
  private currentMap!: MapDefinition;
  private currentCharacterId: PlayableClassId = DEFAULT_CLASS_ID;
  private savedHp?: number;
  private savedMp?: number;
  private savedLevel?: number;
  private savedExp?: number;
  private savedInventory?: InventorySnapshot;
  private savedEquipment?: EquipmentSnapshot;
  private savedSkillThreeUnlocked = false;
  private loot?: LootSystem;
  private portalKey?: Phaser.Input.Keyboard.Key;
  private portalPrompt?: Phaser.GameObjects.Text;
  private portals: PortalRuntime[] = [];
  private activePortal?: PortalRuntime;
  private isChangingMap = false;
  private dungeonCleared = false;
  private autoHuntEnabled = false;

  constructor() {
    super('GameScene');
  }

  public init(data: GameSceneData = {}) {
    this.currentMap = MAPS[isMapId(data.mapId) ? data.mapId : DEFAULT_MAP_ID];
    this.currentCharacterId = isPlayableClassId(data.characterId) ? data.characterId : DEFAULT_CLASS_ID;
    this.savedHp = Number.isFinite(data.hp) ? data.hp : undefined;
    this.savedMp = Number.isFinite(data.mp) ? data.mp : undefined;
    this.savedLevel = Number.isFinite(data.level) ? data.level : undefined;
    this.savedExp = Number.isFinite(data.exp) ? data.exp : undefined;
    this.savedInventory = data.inventory && typeof data.inventory === 'object' ? data.inventory : undefined;
    this.savedEquipment = data.equipment && typeof data.equipment === 'object' ? data.equipment : undefined;
    this.savedSkillThreeUnlocked = data.skillThreeUnlocked === true;
    this.portals = [];
    this.activePortal = undefined;
    this.isChangingMap = false;
    this.dungeonCleared = false;
    this.autoHuntEnabled = false;
  }

  public create() {
    this.physics.world.setBounds(0, 0, CONSTANTS.WORLD_WIDTH, CONSTANTS.WORLD_HEIGHT);
    this.createBackground();

    this.solidPlatforms = this.physics.add.staticGroup();
    this.oneWayPlatforms = this.physics.add.staticGroup();
    this.createMapPlatforms();

    const { x, y } = this.currentMap.playerSpawn;
    this.player = new Player(this, x, y, PLAYABLE_CLASSES[this.currentCharacterId]);
    if (this.savedLevel !== undefined && this.savedExp !== undefined) {
      this.player.setProgressionState(this.savedLevel, this.savedExp);
    }
    if (this.savedInventory) {
      this.player.setInventoryState(this.savedInventory);
    }
    if (this.savedEquipment) this.player.restoreEquipment(this.savedEquipment);
    this.player.setSkillThreeUnlocked(this.savedSkillThreeUnlocked);
    if (this.savedHp !== undefined && this.savedMp !== undefined) {
      this.player.setVitalState(this.savedHp, this.savedMp);
    }
    this.loot = new LootSystem(this, this.player, this.solidPlatforms, this.oneWayPlatforms);

    this.monsters = this.physics.add.group({ runChildUpdate: true });
    this.bosses = this.physics.add.group({ runChildUpdate: false });
    this.createMonsters();
    this.createBoss();
    this.player.setCombatContext(() => this.getCombatTargets(), this.solidPlatforms);
    this.createPortals();
    this.createPhysics();

    const cam = this.cameras.main;
    cam.setBounds(0, 0, CONSTANTS.WORLD_WIDTH, CONSTANTS.WORLD_HEIGHT);
    cam.startFollow(this.player, true, 0.1, 0.1);

    this.createMapHud();
    this.portalKey = this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.F);
    this.input.keyboard?.on('keydown-R', this.handleRestartKey, this);
    this.input.on('pointerdown', this.handlePointerDown, this);

    const uiScene = this.scene.get('UIScene');
    if (uiScene.scene.isActive()) {
      (uiScene as UIScene).setPlayer(this.player);
    } else {
      this.scene.launch('UIScene', { player: this.player });
    }
    this.scene.bringToTop('UIScene');

    this.player.on('died', this.handlePlayerDied, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
  }

  public pauseGame() {
    if (!this.scene.isPaused()) this.scene.pause();
  }

  public resumeGame() {
    if (this.scene.isPaused()) this.scene.resume();
  }

  public revivePlayer() {
    if (this.player.getIsDead()) this.reviveAtSafeZone();
  }

  public restartLevel() {
    this.restartAtSafeZone();
  }

  public quitToTitle() {
    this.scene.stop('UIScene');
    this.scene.start('TitleScene');
  }

  public returnToSafeZone() {
    this.changeMap(DEFAULT_MAP_ID);
  }

  /** 套用 UI 確認的進階職業，並確保後續換圖沿用新職業。 */
  public advancePlayer(classId: AdvancedClassId): boolean {
    if (!this.player?.changeClass(classId)) return false;
    this.currentCharacterId = classId;
    return true;
  }

  public update(time: number, delta: number) {
    if (this.updatePortalInteraction()) return;
    this.updateAutoHunt();
    this.player.update(time, delta);
    this.loot?.update();
    this.boss?.update(time, delta, this.player);
  }

  public setAutoHuntEnabled(enabled: boolean) {
    const next = Boolean(enabled) && !this.isChangingMap && !this.dungeonCleared && !this.player?.getIsDead();
    if (this.autoHuntEnabled === next) return;
    this.autoHuntEnabled = next;
    if (!next) this.player?.setAutoHuntDirection(0);
    this.events.emit('auto-hunt-changed', next);
  }

  public getAutoHuntEnabled(): boolean {
    return this.autoHuntEnabled;
  }

  private updateAutoHunt() {
    if (!this.autoHuntEnabled || !this.player || this.isChangingMap || this.dungeonCleared || this.player.getIsDead()) {
      this.player?.setAutoHuntDirection(0);
      return;
    }
    if (this.player.hasManualMovementInput()) {
      this.player.setAutoHuntDirection(0);
      return;
    }

    const targets = this.getCombatTargets();
    if (targets.length === 0) {
      this.setAutoHuntEnabled(false);
      return;
    }

    const target = targets.reduce((nearest, candidate) =>
      Phaser.Math.Distance.Between(this.player.x, this.player.y, candidate.x, candidate.y) <
      Phaser.Math.Distance.Between(this.player.x, this.player.y, nearest.x, nearest.y) ? candidate : nearest
    );
    const distance = Phaser.Math.Distance.Between(this.player.x, this.player.y, target.x, target.y);
    if (distance <= this.player.getBasicAttackRange()) {
      this.player.setAutoHuntDirection(0);
      this.player.triggerAttackAt(target.x, target.y);
    } else {
      this.player.setAutoHuntDirection(target.x < this.player.x ? -1 : 1);
    }
  }

  /** 玩家攻擊可命中的存活目標（場景關閉時群組可能已被銷毀，需防呆）。 */
  private getCombatTargets(): CombatTarget[] {
    const targets: CombatTarget[] = [];
    if (this.monsters?.children?.entries) {
      this.monsters.getChildren().forEach((child) => {
        const monster = child as Monster;
        if (monster.active && monster.getIsAlive()) targets.push(monster);
      });
    }
    if (this.boss?.active && this.boss.getIsAlive()) targets.push(this.boss);
    return targets;
  }

  private createPhysics() {
    const monsters = this.monsters;
    const bosses = this.bosses;
    if (!monsters || !bosses) return;

    this.physics.add.collider(this.player, this.solidPlatforms);
    this.physics.add.collider(this.player, this.oneWayPlatforms, undefined, () => !this.player.getIsDroppingThrough(), this);
    this.physics.add.collider(monsters, this.solidPlatforms);
    this.physics.add.collider(monsters, this.oneWayPlatforms);
    this.physics.add.collider(bosses, this.solidPlatforms);
    this.physics.add.collider(bosses, this.oneWayPlatforms);

    this.physics.add.overlap(this.player, monsters, (_playerObj, monsterObj) => {
      const monster = monsterObj as Monster;
      // 攻擊命中後的怪物硬直不能同時造成接觸傷害，避免普通攻擊反讓玩家受擊。
      if (monster.getIsAlive() && !monster.getIsHitStunned() && !monster.getIsStunned()) {
        this.player.takeDamage(CONSTANTS.MONSTER_ATTACK, monster.x);
      }
    });

    if (!this.boss) return;
    this.physics.add.overlap(this.player, bosses, (_playerObj, bossObj) => {
      const boss = bossObj as Boss;
      if (boss.getIsAlive()) this.player.takeDamage(boss.getContactDamage(), boss.x);
    });
    this.physics.add.overlap(this.player, this.boss.getAttackHitbox(), () => {
      this.player.takeDamage(this.boss?.getSlamDamage() ?? 0, this.boss?.x ?? this.player.x);
    });
    this.physics.add.overlap(this.player, this.boss.getProjectiles(), (_playerObj, projectile) => {
      const projectileSprite = projectile as Phaser.Physics.Arcade.Sprite;
      this.player.takeDamage(this.boss?.getProjectileDamage() ?? 0, projectileSprite.x);
      this.boss?.consumeProjectile(projectileSprite);
    });
  }

  private createBackground() {
    const bgGraphics = this.add.graphics();
    bgGraphics.fillStyle(this.currentMap.backgroundColor, 1);
    bgGraphics.fillRect(0, 0, CONSTANTS.WORLD_WIDTH, CONSTANTS.WORLD_HEIGHT);
    bgGraphics.fillStyle(this.currentMap.landscapeColor, 1);
    for (let x = 0; x < CONSTANTS.WORLD_WIDTH; x += 400) bgGraphics.fillRect(x, CONSTANTS.WORLD_HEIGHT - 350, 300, 350);
  }

  private createMapPlatforms() {
    this.currentMap.platforms.forEach((data) => {
      const textureKey = this.getPlatformTextureKey(data.width, data.height, data.isOneWay);
      const group = data.isOneWay ? this.oneWayPlatforms : this.solidPlatforms;
      const platform = group.create(data.x, data.y, textureKey) as Phaser.Physics.Arcade.Sprite;
      const body = platform.body as Phaser.Physics.Arcade.StaticBody;
      if (data.isOneWay) {
        body.checkCollision.down = false;
        body.checkCollision.left = false;
        body.checkCollision.right = false;
        body.checkCollision.up = true;
      }
      platform.refreshBody();
    });
  }

  private getPlatformTextureKey(width: number, height: number, isOneWay: boolean): string {
    const textureKey = `platform_${width}_${height}_${isOneWay ? 'oneway' : 'solid'}`;
    if (this.textures.exists(textureKey)) return textureKey;
    const graphics = this.make.graphics({ x: 0, y: 0 });
    graphics.fillStyle(isOneWay ? 0xd35400 : 0x27ae60, 1);
    graphics.fillRect(0, 0, width, height);
    graphics.fillStyle(isOneWay ? 0xe67e22 : 0x2ecc71, 1);
    graphics.fillRect(0, 0, width, Math.min(8, height));
    graphics.generateTexture(textureKey, width, height);
    graphics.destroy();
    return textureKey;
  }

  private createMonsters() {
    if (!this.monsters) return;
    this.currentMap.monsterSpawns.forEach((spawn) => {
      const monster = new Monster(this, spawn.x, spawn.y, spawn.patrol);
      this.monsters!.add(monster);
      monster.on('defeated', this.handleMonsterDefeated, this);
      // 加入群組會套用群組預設值：此處重設既有的物理屬性。
      monster.setCollideWorldBounds(true);
      monster.setBounce(0.1);
      (monster.body as Phaser.Physics.Arcade.Body).setAllowGravity(true);
    });
  }

  private createBoss() {
    if (!this.currentMap.bossSpawn || !this.bosses) return;
    const { x, y } = this.currentMap.bossSpawn;
    this.boss = new Boss(this, x, y);
    this.bosses.add(this.boss);
    // 加入群組會套用群組預設值：重新套用 BOSS 穩定物理設定。
    this.boss.setCollideWorldBounds(true);
    this.boss.setBounce(0.08);
    (this.boss.body as Phaser.Physics.Arcade.Body).setAllowGravity(true);
    this.boss.on('defeated', this.handleBossDefeated, this);
  }

  private createPortals() {
    this.currentMap.portals.forEach((definition) => {
      const aura = this.add.circle(definition.x, definition.y - 35, 48, 0x6c5ce7, 0.25);
      const ring = this.add.circle(definition.x, definition.y - 35, 35, 0xa29bfe, 0.7);
      ring.setStrokeStyle(4, 0xffffff, 0.9);
      const core = this.add.circle(definition.x, definition.y - 35, 18, 0x74b9ff, 0.8);
      const title = createGameText(this, definition.x, definition.y - 105, '傳送門', {
        fontSize: '18px', color: '#ffffff', fontStyle: 'bold', stroke: '#000000', strokeThickness: 4,
        padding: { x: 5, y: 7 }
      }).setOrigin(0.5);
      const label = createGameText(this, definition.x, definition.y - 80, `${definition.label}\\n按 F`, {
        fontSize: '13px', color: '#e8daef', backgroundColor: '#000000aa', align: 'center',
        padding: { x: 7, y: 6 }, lineSpacing: 3
      }).setOrigin(0.5);
      const visual = this.add.container(0, 0, [aura, ring, core, title, label]).setDepth(80);
      this.tweens.add({ targets: [aura, core], alpha: { from: 0.22, to: 0.8 }, scale: { from: 0.88, to: 1.12 }, duration: 720, yoyo: true, repeat: -1 });
      this.portals.push({ definition, visual, x: definition.x, y: definition.y - 35 });
    });
  }

  private createMapHud() {
    const mapName = createGameText(this, 16, 224, `地圖：${this.currentMap.name}｜${this.player.getCharacter().name}`, {
      fontSize: '16px', color: '#f1c40f', backgroundColor: '#000000aa', padding: { x: 8, y: 5 }
    }).setScrollFactor(0).setDepth(1000);
    mapName.setDepth(1000);
    this.portalPrompt = createGameText(this, CONSTANTS.GAME_WIDTH / 2, CONSTANTS.GAME_HEIGHT - 42, '', {
      fontSize: '18px', color: '#ffffff', backgroundColor: '#000000cc', padding: { x: 12, y: 8 }
    }).setOrigin(0.5).setScrollFactor(0).setDepth(1000).setVisible(false);
  }

  private updatePortalInteraction(): boolean {
    if (this.player.getIsDead() || this.isChangingMap || this.dungeonCleared) {
      this.setActivePortal(undefined);
      return false;
    }
    const portal = this.portals.find((candidate) => Math.abs(this.player.x - candidate.x) <= 58 && Math.abs(this.player.y - candidate.y) <= 90);
    this.setActivePortal(portal);
    if (!this.activePortal) return false;
    const portalKeyJustDown = Boolean(this.portalKey && Phaser.Input.Keyboard.JustDown(this.portalKey));
    if (portalKeyJustDown) {
      this.changeMap(this.activePortal.definition.targetMapId);
      return true;
    }
    return false;
  }

  private setActivePortal(portal: PortalRuntime | undefined) {
    if (this.activePortal === portal) return;
    this.activePortal = portal;
    if (!this.portalPrompt) return;
    if (portal) this.portalPrompt.setText(`按 F：${portal.definition.label}`).setVisible(true);
    else this.portalPrompt.setVisible(false);
  }

  private changeMap(targetMapId: MapId) {
    if (this.isChangingMap || this.player.getIsDead()) return;
    this.setAutoHuntEnabled(false);
    this.isChangingMap = true;
    this.scene.restart({
      mapId: targetMapId,
      characterId: this.currentCharacterId,
      hp: this.player.getHp(),
      mp: this.player.getMp(),
      level: this.player.getLevel(),
      exp: this.player.getExp(),
      inventory: this.player.getInventory().snapshot(),
      equipment: this.player.getEquipment(),
      skillThreeUnlocked: this.player.getSkillThreeUnlocked()
    });
  }

  private restartAtSafeZone(preserveProgression = false) {
    this.setAutoHuntEnabled(false);
    const progression = preserveProgression
      ? {
          level: this.player.getLevel(), exp: this.player.getExp(),
          inventory: this.player.getInventory().snapshot(), equipment: this.player.getEquipment(),
          skillThreeUnlocked: this.player.getSkillThreeUnlocked()
        }
      : {};
    this.scene.restart({ mapId: DEFAULT_MAP_ID, characterId: this.currentCharacterId, ...progression });
  }

  private handleRestartKey() {
    if (this.player.getIsDead()) this.reviveAtSafeZone();
  }

  private reviveAtSafeZone() {
    this.player.applyReviveExperiencePenalty();
    this.restartAtSafeZone(true);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]) {
    if (pointer.button !== 0) return;
    if (this.isChangingMap || this.dungeonCleared || this.player.getIsDead() || this.scene.isPaused()) return;
    if (currentlyOver.length > 0) return;

    const uiScene = this.scene.get('UIScene');
    if (uiScene?.scene.isActive()) {
      const ui = uiScene as UIScene;
      if (ui.isPointerOverTooltip(pointer) || ui.input.hitTestPointer(pointer).length > 0) return;
    }

    pointer.updateWorldPoint(this.cameras.main);
    this.player.triggerAttackTowards();
  }

  private handlePlayerDied() {
    this.setAutoHuntEnabled(false);
    this.events.emit('player-died');
  }

  private handleMonsterDefeated(expReward: number, x: number, y: number) {
    this.player.gainExp(expReward);
    this.showExpGain(x, y, expReward);
    this.loot?.spawnFromTable('monster', x, y);
  }

  private handleBossDefeated(expReward: number, x: number, y: number) {
    if (this.dungeonCleared) return;
    this.dungeonCleared = true;
    this.setAutoHuntEnabled(false);
    this.player.gainExp(expReward);
    this.showExpGain(x, y, expReward);
    this.loot?.spawnFromTable('boss', x, y);
    this.events.emit('dungeon-cleared');
  }

  private showExpGain(x: number, y: number, amount: number) {
    const expText = createGameText(this, x, y - 52, `+${amount} EXP`, {
      fontSize: '18px',
      color: '#f1c40f',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
      padding: { x: 5, y: 8 }
    }).setOrigin(0.5).setDepth(140);
    this.tweens.add({
      targets: expText,
      y: expText.y - 38,
      alpha: 0,
      duration: 800,
      ease: 'Cubic.Out',
      onComplete: () => expText.destroy()
    });
  }

  private cleanup() {
    this.autoHuntEnabled = false;
    this.player?.setAutoHuntDirection(0);
    this.player?.off('died', this.handlePlayerDied, this);
    // 先安全銷毀投射物、刀光特效、讀條與狀態效果（scene.restart() 前必須清除）
    this.player?.shutdownCombat?.();

    if (this.monsters?.children?.entries) {
      [...this.monsters.getChildren()].forEach((monster) => {
        (monster as Monster).off('defeated', this.handleMonsterDefeated, this);
      });
      this.monsters.clear(true, true);
    }
    this.monsters = undefined;

    this.boss?.off('defeated', this.handleBossDefeated, this);
    if (this.bosses?.children?.entries) {
      [...this.bosses.getChildren()].forEach((boss) => {
        (boss as Boss).off('defeated', this.handleBossDefeated, this);
      });
      this.bosses.clear(true, true);
    }
    this.boss = undefined;
    this.bosses = undefined;

    this.loot?.destroy();
    this.loot = undefined;

    this.input.keyboard?.off('keydown-R', this.handleRestartKey, this);
    this.input.off('pointerdown', this.handlePointerDown, this);
    this.portalKey = undefined;
    this.portalPrompt = undefined;
    this.portals = [];
    this.activePortal = undefined;
  }
}