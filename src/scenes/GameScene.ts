import Phaser from 'phaser';
import { CONSTANTS } from '../constants';
import { DEFAULT_CLASS_ID, isPlayableClassId, PLAYABLE_CLASSES, type PlayableClassId } from '../data/classes';
import type { AdvancedClassId } from '../data/classes';
import {
  DEFAULT_MAP_ID,
  getSpawnFor,
  isDungeonMap,
  isMapId,
  MAPS,
  type MapDefinition,
  type MapId,
  type PortalDefinition
} from '../data/maps';
import { Boss } from '../entities/Boss';
import { Monster } from '../entities/Monster';
import type { DropTableId } from '../data/drops';
import { Player } from '../entities/Player';
import type { InventorySnapshot } from '../systems/Inventory';
import type { EquipmentSnapshot } from '../entities/Player';
import type { GearState } from '../data/gear';
import type { CombatTarget } from '../systems/combat/types';
import { LootSystem } from '../systems/LootSystem';
import { createGameText } from '../ui/createGameText';
import { SummonerSystem } from '../systems/SummonerSystem';
import type { UIScene } from './UIScene';

interface GameSceneData {
  mapId?: unknown;
  spawnX?: number;
  spawnY?: number;
  characterId?: unknown;
  hp?: number;
  mp?: number;
  level?: number;
  exp?: number;
  inventory?: InventorySnapshot;
  equipment?: EquipmentSnapshot;
  gear?: GearState;
  skillThreeUnlocked?: boolean;
  branchId?: unknown;
}

interface PortalRuntime {
  definition: PortalDefinition;
  visual: Phaser.GameObjects.Container;
  aura: Phaser.GameObjects.Arc;
  ring: Phaser.GameObjects.Arc;
  core: Phaser.GameObjects.Arc;
  label: Phaser.GameObjects.Text;
  x: number;
  y: number;
}

export class GameScene extends Phaser.Scene {
  private player!: Player;
  private solidPlatforms!: Phaser.Physics.Arcade.StaticGroup;
  private oneWayPlatforms!: Phaser.Physics.Arcade.StaticGroup;
  private monsters?: Phaser.Physics.Arcade.Group;
  private monsterProjectiles?: Phaser.Physics.Arcade.Group;
  private bosses?: Phaser.Physics.Arcade.Group;
  private boss?: Boss;
  private currentMap!: MapDefinition;
  private currentCharacterId: PlayableClassId = DEFAULT_CLASS_ID;
  private savedSpawnX?: number;
  private savedSpawnY?: number;
  private savedHp?: number;
  private savedMp?: number;
  private savedLevel?: number;
  private savedExp?: number;
  private savedInventory?: InventorySnapshot;
  private savedEquipment?: EquipmentSnapshot;
  private savedGear?: GearState;
  private savedSkillThreeUnlocked = false;
  private savedBranchId?: unknown;
  private loot?: LootSystem;
  private portalKey?: Phaser.Input.Keyboard.Key;
  private portalPrompt?: Phaser.GameObjects.Text;
  private mapNameText?: Phaser.GameObjects.Text;
  private floorBanner?: Phaser.GameObjects.Text;
  private portals: PortalRuntime[] = [];
  private activePortal?: PortalRuntime;
  private isChangingMap = false;
  private dungeonCleared = false;
  private autoLockEnabled = false;
  private killCount = 0;
  private totalMonsters = 0;
  private unlockedPortalIds = new Set<string>();

  constructor() {
    super('GameScene');
  }

  public init(data: GameSceneData = {}) {
    this.currentMap = MAPS[isMapId(data.mapId) ? data.mapId : DEFAULT_MAP_ID];
    this.currentCharacterId = isPlayableClassId(data.characterId) ? data.characterId : DEFAULT_CLASS_ID;
    this.savedSpawnX = Number.isFinite(data.spawnX) ? data.spawnX : undefined;
    this.savedSpawnY = Number.isFinite(data.spawnY) ? data.spawnY : undefined;
    this.savedHp = Number.isFinite(data.hp) ? data.hp : undefined;
    this.savedMp = Number.isFinite(data.mp) ? data.mp : undefined;
    this.savedLevel = Number.isFinite(data.level) ? data.level : undefined;
    this.savedExp = Number.isFinite(data.exp) ? data.exp : undefined;
    this.savedInventory = data.inventory && typeof data.inventory === 'object' ? data.inventory : undefined;
    this.savedEquipment = data.equipment && typeof data.equipment === 'object' ? data.equipment : undefined;
    this.savedGear = data.gear && typeof data.gear === 'object' ? data.gear : undefined;
    this.savedSkillThreeUnlocked = data.skillThreeUnlocked === true;
    this.savedBranchId = data.branchId;
    this.portals = [];
    this.activePortal = undefined;
    this.isChangingMap = false;
    this.dungeonCleared = false;
    this.autoLockEnabled = false;
    this.killCount = 0;
    this.totalMonsters = 0;
    this.unlockedPortalIds.clear();
  }

  public create() {
    this.physics.world.setBounds(0, 0, this.currentMap.width, this.currentMap.height);
    this.createBackground();

    this.solidPlatforms = this.physics.add.staticGroup();
    this.oneWayPlatforms = this.physics.add.staticGroup();
    this.createMapPlatforms();

    const { x, y } = getSpawnFor(this.currentMap, this.savedSpawnX, this.savedSpawnY);
    this.player = new Player(this, x, y, PLAYABLE_CLASSES[this.currentCharacterId]);
    this.player.restoreBranch(this.savedBranchId);
    if (this.savedLevel !== undefined && this.savedExp !== undefined) {
      this.player.setProgressionState(this.savedLevel, this.savedExp);
    }
    if (this.savedInventory) {
      this.player.setInventoryState(this.savedInventory);
    }
    this.player.restoreGearState(this.savedGear);
    if (this.savedEquipment) this.player.restoreEquipment(this.savedEquipment);
    this.player.setSkillThreeUnlocked(this.savedSkillThreeUnlocked);
    if (this.savedHp !== undefined && this.savedMp !== undefined) {
      this.player.setVitalState(this.savedHp, this.savedMp);
    }
    this.loot = new LootSystem(this, this.player, this.solidPlatforms, this.oneWayPlatforms);

    this.monsters = this.physics.add.group({ runChildUpdate: true });
    this.monsterProjectiles = this.physics.add.group({ allowGravity: false });
    if (!this.textures.exists('monster_orb_tex')) {
      const orbG = this.make.graphics({ x: 0, y: 0 });
      orbG.fillStyle(0xffffff, 0.95);
      orbG.fillCircle(12, 12, 10);
      orbG.lineStyle(2, 0xffffff, 1);
      orbG.strokeCircle(12, 12, 10);
      orbG.generateTexture('monster_orb_tex', 24, 24);
      orbG.destroy();
    }
    this.bosses = this.physics.add.group({ runChildUpdate: false });
    this.createMonsters();
    this.createBoss();
    this.player.setCombatContext(
      () => this.getCombatTargets(),
      this.solidPlatforms,
      () => this.autoLockEnabled
    );
    if (this.currentCharacterId === 'summoner' && this.monsters && this.bosses) {
      this.player.setSummonerSystem(new SummonerSystem(
        this,
        this.player,
        () => this.getCombatTargets(),
        this.solidPlatforms,
        this.oneWayPlatforms,
        this.monsters,
        this.bosses
      ));
    }
    this.createPortals();
    this.createPhysics();

    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.currentMap.width, this.currentMap.height);
    cam.startFollow(this.player, true, 0.1, 0.1);

    this.createMapHud();
    this.createFloorBanner();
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
    this.resumeGame();
    this.changeMap(DEFAULT_MAP_ID, { x: 1090, y: 1090 });
  }

  /** 套用 UI 確認的進階職業，並確保後續換圖沿用新職業。 */
  public advancePlayer(classId: AdvancedClassId): boolean {
    if (!this.player?.changeClass(classId)) return false;
    this.currentCharacterId = classId;
    if (classId === 'summoner' && this.monsters && this.bosses) {
      this.player.setSummonerSystem(new SummonerSystem(
        this,
        this.player,
        () => this.getCombatTargets(),
        this.solidPlatforms,
        this.oneWayPlatforms,
        this.monsters,
        this.bosses
      ));
    }
    return true;
  }

  public update(time: number, delta: number) {
    if (this.isChangingMap) return;
    if (this.updatePortalInteraction()) return;
    this.player.update(time, delta);
    this.loot?.update();
    this.boss?.update(time, delta, this.player);
  }

  public setAutoLockEnabled(enabled: boolean) {
    const next = Boolean(enabled) && !this.isChangingMap && !this.dungeonCleared && !this.player?.getIsDead();
    if (this.autoLockEnabled === next) return;
    this.autoLockEnabled = next;
    this.events.emit('auto-lock-changed', next);
  }

  public getAutoLockEnabled(): boolean {
    return this.autoLockEnabled;
  }

  /** 玩家攻擊可命中的存活目標（場景關閉時群組可能已被銷毀，需防呆）。 */
  private getCombatTargets(): CombatTarget[] {
    const targets: CombatTarget[] = [];
    if (this.monsters?.children?.entries) {
      this.monsters.getChildren().forEach((child) => {
        const monster = child as Monster;
        const body = monster.body as Phaser.Physics.Arcade.Body | null;
        if (monster.active && monster.visible && monster.getIsAlive() && body?.enable) targets.push(monster);
      });
    }
    const bossBody = this.boss?.body as Phaser.Physics.Arcade.Body | null | undefined;
    if (this.boss?.active && this.boss.visible && this.boss.getIsAlive() && bossBody?.enable) targets.push(this.boss);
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
        this.player.takeDamage(monster.getContactDamage(), monster.x);
      }
    });

    if (this.monsterProjectiles) {
      this.physics.add.overlap(this.player, this.monsterProjectiles, (_playerObj, projectile) => {
        const projectileSprite = projectile as Phaser.Physics.Arcade.Sprite;
        const damage = Number(projectileSprite.getData('damage') ?? 0);
        if (damage > 0) this.player.takeDamage(damage, projectileSprite.x);
        projectileSprite.destroy();
      });
    }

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
    const isDungeon = isDungeonMap(this.currentMap);
    const mapWidth = this.currentMap.width;
    const mapHeight = this.currentMap.height;
    const accent = this.currentMap.accentColor ?? (isDungeon ? 0x9d82df : 0xf6c66b);
    const palette = this.currentMap.theme === 'safe'
      ? { sky: this.currentMap.backgroundColor, far: 0x31566e, mid: 0x274b55, near: 0x23443d, accent }
      : this.currentMap.theme === 'field'
        ? { sky: this.currentMap.backgroundColor, far: 0x303d59, mid: 0x26384a, near: 0x293b35, accent }
        : { sky: this.currentMap.backgroundColor, far: 0x493456, mid: 0x30233e, near: 0x201a30, accent };

    const sky = this.add.graphics().setScrollFactor(0).setDepth(-100);
    sky.fillStyle(palette.sky, 1);
    sky.fillRect(0, 0, CONSTANTS.GAME_WIDTH, CONSTANTS.GAME_HEIGHT);
    sky.fillStyle(palette.accent, isDungeon ? 0.32 : 0.8);
    sky.fillCircle(isDungeon ? 660 : 680, 112, isDungeon ? 42 : 32);
    sky.fillStyle(0xffffff, 0.3);
    for (let index = 0; index < 24; index++) {
      const x = (index * 137 + 41) % CONSTANTS.GAME_WIDTH;
      const y = 38 + ((index * 73 + 19) % 230);
      sky.fillCircle(x, y, index % 4 === 0 ? 2 : 1);
    }

    const farLayer = this.add.graphics().setScrollFactor(0.16, 0.3).setDepth(-90);
    farLayer.fillStyle(palette.far, 0.88);
    for (let x = -120; x < mapWidth + 180; x += 300) {
      const peak = 310 + ((x / 60) % 4) * 24;
      farLayer.fillTriangle(x, 610, x + 150, peak, x + 310, 610);
      farLayer.fillStyle(palette.sky, 0.5);
      farLayer.fillTriangle(x + 122, peak + 42, x + 150, peak, x + 178, peak + 43);
      farLayer.fillStyle(palette.far, 0.88);
    }

    const middleLayer = this.add.graphics().setScrollFactor(0.38, 0.58).setDepth(-80);
    middleLayer.fillStyle(palette.mid, 0.9);
    for (let x = 0; x < mapWidth; x += 260) {
      const baseY = 616 - ((x / 260) % 3) * 22;
      if (this.currentMap.theme === 'safe') {
        middleLayer.fillRect(x + 28, baseY - 112, 116, 112);
        middleLayer.fillTriangle(x + 16, baseY - 112, x + 86, baseY - 170, x + 156, baseY - 112);
        middleLayer.fillRect(x + 67, baseY - 72, 14, 30);
        middleLayer.fillRect(x + 105, baseY - 72, 14, 30);
      } else {
        middleLayer.fillTriangle(x, baseY, x + 130, baseY - 138, x + 260, baseY);
        if (isDungeon) {
          middleLayer.fillStyle(palette.accent, 0.35);
          middleLayer.fillTriangle(x + 120, baseY - 12, x + 144, baseY - 82, x + 168, baseY - 12);
          middleLayer.fillStyle(palette.mid, 0.9);
        }
      }
    }

    const nearLayer = this.add.graphics().setScrollFactor(0.68, 0.8).setDepth(-70);
    nearLayer.fillStyle(palette.near, 0.76);
    for (let x = 0; x < mapWidth; x += 180) {
      const hillY = mapHeight - 150 + ((x / 180) % 3) * 18;
      nearLayer.fillEllipse(x + 70, hillY, 230, 120);
      if (this.currentMap.theme === 'safe') {
        nearLayer.fillRect(x + 48, hillY - 108, 16, 90);
        nearLayer.fillCircle(x + 56, hillY - 124, 40);
      }
    }

    const groundDetails = this.add.graphics().setDepth(-1);
    for (let x = 24; x < mapWidth; x += 92) {
      const variation = (x * 17) % 23;
      const y = mapHeight - 74 + variation;
      if (isDungeon) {
        groundDetails.fillStyle(palette.accent, 0.58);
        groundDetails.fillTriangle(x, y + 20, x + 10, y - 20, x + 20, y + 20);
        groundDetails.fillStyle(0x141322, 0.8);
        groundDetails.fillCircle(x + 44, y + 8, 11 + (x % 5));
      } else {
        groundDetails.fillStyle(this.currentMap.theme === 'safe' ? 0x75ad65 : 0x769451, 0.78);
        groundDetails.fillTriangle(x, y + 16, x + 8, y - 10, x + 14, y + 16);
        groundDetails.fillTriangle(x + 9, y + 16, x + 20, y - 5, x + 24, y + 16);
        groundDetails.fillStyle(0x788078, 0.9);
        groundDetails.fillEllipse(x + 47, y + 11, 24, 15);
      }
    }

    // 動漫地下城裝飾（僅繪製，無物理體）：石柱、懸掛鎖鏈與發光水晶
    if (isDungeon) {
      for (let x = 220; x < mapWidth - 160; x += 420) {
        groundDetails.fillStyle(0x1b1124, 0.65);
        groundDetails.fillRect(x - 16, 0, 32, mapHeight - 64);
        groundDetails.fillStyle(palette.accent, 0.14);
        groundDetails.fillRect(x - 4, 0, 8, mapHeight - 64);
      }
      for (let x = 140; x < mapWidth - 120; x += 310) {
        const chainLen = 140 + ((x * 13) % 160);
        groundDetails.fillStyle(0x7f7890, 0.45);
        for (let cy = 0; cy < chainLen; cy += 18) {
          groundDetails.fillRect(x, cy, 3, 10);
        }
        groundDetails.fillStyle(palette.accent, 0.85);
        groundDetails.fillTriangle(x - 8, chainLen + 14, x + 1, chainLen, x + 10, chainLen + 14);
        groundDetails.fillTriangle(x - 8, chainLen + 14, x + 1, chainLen + 30, x + 10, chainLen + 14);
        groundDetails.fillStyle(palette.accent, 0.18);
        groundDetails.fillCircle(x + 1, chainLen + 14, 26);
      }
    }

    // Safe-zone street lamps and dungeon torches are drawn scenery only (no Arcade bodies).
    for (let x = 250; x < mapWidth - 100; x += this.currentMap.theme === 'safe' ? 430 : 520) {
      const lampY = mapHeight - 82;
      groundDetails.fillStyle(isDungeon ? 0x55415d : 0x52616b, 1);
      groundDetails.fillRect(x, lampY - 82, 8, 82);
      groundDetails.fillStyle(palette.accent, 0.96);
      groundDetails.fillCircle(x + 4, lampY - 88, 13);
      groundDetails.fillStyle(palette.accent, 0.13);
      groundDetails.fillCircle(x + 4, lampY - 88, 34);
      if (this.currentMap.theme === 'safe') {
        groundDetails.fillStyle(0x8b6b49, 1);
        groundDetails.fillRect(x - 18, lampY - 6, 44, 10);
        groundDetails.fillStyle(0x64a85b, 1);
        groundDetails.fillCircle(x - 7, lampY - 14, 12);
        groundDetails.fillCircle(x + 14, lampY - 14, 12);
      }
    }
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
    const textureKey = `platform_${this.currentMap.id}_${width}_${height}_${isOneWay ? 'oneway' : 'solid'}`;
    if (this.textures.exists(textureKey)) return textureKey;
    const graphics = this.make.graphics({ x: 0, y: 0 });
    const dungeon = isDungeonMap(this.currentMap);
    const baseColor = dungeon ? 0x403349 : isOneWay ? 0x87512d : 0x385b42;
    const tileColor = dungeon ? 0x51415b : isOneWay ? 0xa86b3b : 0x49724b;
    graphics.fillStyle(baseColor, 1);
    graphics.fillRect(0, 0, width, height);
    const tileWidth = 32;
    for (let x = 0; x < width; x += tileWidth) {
      const column = Math.floor(x / tileWidth);
      graphics.fillStyle(column % 2 === 0 ? tileColor : baseColor, 0.95);
      graphics.fillRect(x, Math.min(8, height), Math.min(tileWidth, width - x), Math.max(0, height - 8));
      if (x > 0) {
        graphics.fillStyle(dungeon ? 0x30243a : 0x263b30, 0.55);
        graphics.fillRect(x, Math.min(8, height), 2, Math.max(0, height - 8));
      }
    }
    graphics.fillStyle(dungeon ? 0x8c74a6 : isOneWay ? 0xd48a4d : 0x73a75b, 1);
    graphics.fillRect(0, 0, width, Math.min(8, height));
    graphics.generateTexture(textureKey, width, height);
    graphics.destroy();
    return textureKey;
  }

  private createMonsters() {
    if (!this.monsters) return;
    this.totalMonsters = this.currentMap.monsterSpawns.length;
    this.currentMap.monsterSpawns.forEach((spawn) => {
      const monster = new Monster(this, spawn.x, spawn.y, spawn.patrol, 30, {
        respawn: this.currentMap.monsterRespawn,
        elite: spawn.elite,
        type: spawn.type
      });
      monster.setTarget(this.player);
      if (this.monsterProjectiles) monster.setProjectileGroup(this.monsterProjectiles);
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

  private isPortalUnlocked(definition: PortalDefinition): boolean {
    if (!definition.requires) return true;
    if (definition.requires.mode === 'all') {
      return this.totalMonsters === 0 || this.killCount >= this.totalMonsters;
    }
    return this.killCount >= definition.requires.count;
  }

  private getLockText(definition: PortalDefinition): string {
    if (!definition.requires) return '';
    if (definition.requires.mode === 'all') {
      return `需清除全部怪物 ${this.killCount}/${this.totalMonsters}`;
    }
    return `需擊殺 ${this.killCount}/${definition.requires.count} 隻`;
  }

  private createPortals() {
    this.currentMap.portals.forEach((definition) => {
      const unlocked = this.isPortalUnlocked(definition);
      if (unlocked) this.unlockedPortalIds.add(definition.id);

      const aura = this.add.circle(definition.x, definition.y - 35, 48, unlocked ? 0x6c5ce7 : 0x555566, 0.25);
      const ring = this.add.circle(definition.x, definition.y - 35, 35, unlocked ? 0xa29bfe : 0x6c6c7a, 0.7);
      ring.setStrokeStyle(4, unlocked ? 0xffffff : 0xaaaaaa, 0.9);
      const core = this.add.circle(definition.x, definition.y - 35, 18, unlocked ? 0x74b9ff : 0x444452, 0.8);
      const labelLines = unlocked ? [definition.label] : [definition.label, '（未解鎖）'];
      const label = createGameText(this, definition.x, definition.y - 170, labelLines, {
        fontSize: '13px', color: unlocked ? '#e8daef' : '#f5b041', backgroundColor: '#000000aa', align: 'center',
        padding: { x: 7, y: 6 }, lineSpacing: 3, wordWrap: { width: 160 }
      }).setOrigin(0.5);
      label.setX(Phaser.Math.Clamp(
        definition.x,
        label.width / 2 + 8,
        this.currentMap.width - label.width / 2 - 8
      ));
      const visual = this.add.container(0, 0, [aura, ring, core, label]).setDepth(80);
      this.tweens.add({ targets: [aura, core], alpha: { from: 0.22, to: 0.8 }, scale: { from: 0.88, to: 1.12 }, duration: 720, yoyo: true, repeat: -1 });
      this.portals.push({ definition, visual, aura, ring, core, label, x: definition.x, y: definition.y - 35 });
    });
  }

  private refreshPortalStates() {
    this.portals.forEach((portal) => {
      const unlocked = this.isPortalUnlocked(portal.definition);
      const wasUnlocked = this.unlockedPortalIds.has(portal.definition.id);
      if (unlocked && !wasUnlocked) {
        this.unlockedPortalIds.add(portal.definition.id);
        portal.aura.setFillStyle(0x6c5ce7, 0.25);
        portal.ring.setFillStyle(0xa29bfe, 0.7).setStrokeStyle(4, 0xffffff, 0.9);
        portal.core.setFillStyle(0x74b9ff, 0.8);
        portal.label.setText([portal.definition.label]).setColor('#e8daef');
        this.player.emit('item-message', `傳送門已開啟：${portal.definition.label}`);
      }
      if (this.activePortal === portal && this.portalPrompt) {
        this.updatePortalPromptText(portal);
      }
    });
  }

  private createMapHud() {
    this.mapNameText = createGameText(this, 16, 280, `地圖：${this.currentMap.name}｜${this.player.getCharacter().name}`, {
      fontSize: '16px', color: '#f1c40f', backgroundColor: '#000000aa', padding: { x: 8, y: 5 }
    }).setScrollFactor(0).setDepth(1000);
    this.portalPrompt = createGameText(this, 290, 486, '', {
      fontSize: '16px', color: '#ffffff', backgroundColor: '#000000cc', align: 'center',
      padding: { x: 10, y: 7 }, wordWrap: { width: 420 }
    }).setOrigin(0.5).setScrollFactor(0).setDepth(1000).setVisible(false);
  }

  private createFloorBanner() {
    if (!this.currentMap.floorLabel) return;
    this.floorBanner = createGameText(this, CONSTANTS.GAME_WIDTH / 2, 92, this.currentMap.floorLabel, {
      fontSize: '26px', color: '#f5eef8', fontStyle: 'bold', stroke: '#1a0e24', strokeThickness: 5,
      padding: { x: 14, y: 8 }
    }).setOrigin(0.5).setScrollFactor(0).setDepth(1002).setAlpha(0);
    this.tweens.add({
      targets: this.floorBanner,
      alpha: 1,
      duration: 380,
      hold: 1600,
      yoyo: true,
      onComplete: () => {
        this.floorBanner?.destroy();
        this.floorBanner = undefined;
      }
    });
  }

  private updatePortalPromptText(portal: PortalRuntime) {
    if (!this.portalPrompt) return;
    const unlocked = this.isPortalUnlocked(portal.definition);
    const lines = unlocked
      ? [`按 F：前往 ${portal.definition.label}`]
      : [portal.definition.label, this.getLockText(portal.definition)];
    this.portalPrompt.setText(lines).setColor(unlocked ? '#ffffff' : '#f5b041').setVisible(true);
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
      if (!this.isPortalUnlocked(this.activePortal.definition)) {
        this.updatePortalPromptText(this.activePortal);
        this.player.emit('item-message', this.getLockText(this.activePortal.definition));
        return false;
      }
      this.changeMap(this.activePortal.definition.targetMapId, this.activePortal.definition.targetSpawn);
      return true;
    }
    return false;
  }

  private setActivePortal(portal: PortalRuntime | undefined) {
    if (this.activePortal === portal) return;
    this.activePortal = portal;
    if (!this.portalPrompt) return;
    if (portal) this.updatePortalPromptText(portal);
    else this.portalPrompt.setVisible(false);
  }

  private beginTransition() {
    this.isChangingMap = true;
    this.setAutoLockEnabled(false);
    this.activePortal = undefined;
    this.portalPrompt?.setVisible(false);
  }

  private changeMap(targetMapId: MapId, spawn?: { x: number; y: number }) {
    if (this.isChangingMap || this.player.getIsDead()) return;
    this.beginTransition();
    this.scene.restart({
      mapId: targetMapId,
      spawnX: spawn?.x,
      spawnY: spawn?.y,
      characterId: this.currentCharacterId,
      hp: this.player.getHp(),
      mp: this.player.getMp(),
      level: this.player.getLevel(),
      exp: this.player.getExp(),
      inventory: this.player.getInventory().snapshot(),
      equipment: this.player.getEquipment(),
      gear: this.player.getGearState(),
      skillThreeUnlocked: this.player.getSkillThreeUnlocked(),
      branchId: this.player.getBranchId()
    });
  }

  private restartAtSafeZone(preserveProgression = false) {
    this.setAutoLockEnabled(false);
    const progression = preserveProgression
      ? {
          level: this.player.getLevel(), exp: this.player.getExp(),
          inventory: this.player.getInventory().snapshot(), equipment: this.player.getEquipment(),
          gear: this.player.getGearState(),
          skillThreeUnlocked: this.player.getSkillThreeUnlocked(),
          branchId: this.player.getBranchId()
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
      if (ui.isPointerOverAutoLockButton(pointer)) return;
      if (ui.isPointerOverTooltip(pointer) || ui.input.hitTestPointer(pointer).length > 0) return;
    }

    pointer.updateWorldPoint(this.cameras.main);
    if (this.player.confirmSummonAt(pointer.worldX, pointer.worldY)) return;
    this.player.triggerAttackTowards();
  }

  private handlePlayerDied() {
    this.setAutoLockEnabled(false);
    this.events.emit('player-died');
  }

  private handleMonsterDefeated(expReward: number, x: number, y: number, dropTableId: DropTableId = 'monster') {
    if (this.isChangingMap) return;
    this.killCount++;
    this.player.gainExp(expReward);
    this.showExpGain(x, y, expReward);
    this.loot?.spawnFromTable(dropTableId, x, y);
    this.refreshPortalStates();
  }

  private handleBossDefeated(expReward: number, x: number, y: number) {
    if (this.isChangingMap || this.dungeonCleared) return;
    this.dungeonCleared = true;
    this.setAutoLockEnabled(false);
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
    this.isChangingMap = true;
    this.autoLockEnabled = false;
    this.setAutoLockEnabled(false);

    this.player?.off('died', this.handlePlayerDied, this);
    // 先安全銷毀投射物、刀光特效、讀條、召喚物與狀態效果（scene.restart() 前必須清除）
    this.player?.shutdownCombat?.();

    if (this.monsters?.children?.entries) {
      [...this.monsters.getChildren()].forEach((monster) => {
        (monster as Monster).off('defeated', this.handleMonsterDefeated, this);
      });
      this.monsters.clear(true, true);
    }
    this.monsters = undefined;

    if (this.monsterProjectiles?.children?.entries) {
      this.monsterProjectiles.clear(true, true);
    }
    this.monsterProjectiles = undefined;

    this.boss?.shutdown?.();
    this.boss?.off('defeated', this.handleBossDefeated, this);
    if (this.bosses?.children?.entries) {
      [...this.bosses.getChildren()].forEach((boss) => {
        (boss as Boss).shutdown?.();
        (boss as Boss).off('defeated', this.handleBossDefeated, this);
      });
      this.bosses.clear(true, true);
    }
    this.boss = undefined;
    this.bosses = undefined;

    this.loot?.destroy();
    this.loot = undefined;

    this.portals.forEach((portal) => {
      this.tweens?.killTweensOf(portal.visual.list);
      portal.visual?.destroy(true);
    });
    this.portals = [];
    this.activePortal = undefined;

    this.portalPrompt?.destroy();
    this.portalPrompt = undefined;
    this.mapNameText?.destroy();
    this.mapNameText = undefined;
    this.floorBanner?.destroy();
    this.floorBanner = undefined;

    this.input.keyboard?.off('keydown-R', this.handleRestartKey, this);
    this.input.off('pointerdown', this.handlePointerDown, this);
    if (this.portalKey) {
      this.input.keyboard?.removeKey(this.portalKey, true);
      this.portalKey = undefined;
    }

    this.tweens?.killAll();
    this.time?.removeAllEvents();

    this.events.off('dungeon-cleared');
    this.events.off('auto-lock-changed');

    this.killCount = 0;
    this.totalMonsters = 0;
    this.dungeonCleared = false;
    this.unlockedPortalIds.clear();
  }
}