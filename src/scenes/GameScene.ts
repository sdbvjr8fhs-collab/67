import Phaser from 'phaser';
import { CONSTANTS } from '../constants';
import { DEFAULT_MAP_ID, isMapId, MAPS, type MapDefinition, type MapId, type PortalDefinition } from '../data/maps';
import { Monster } from '../entities/Monster';
import { Player } from '../entities/Player';

interface GameSceneData {
  mapId?: unknown;
  hp?: number;
  mp?: number;
}

interface PortalRuntime {
  definition: PortalDefinition;
  sprite: Phaser.GameObjects.Sprite;
}

export class GameScene extends Phaser.Scene {
  private player!: Player;
  private solidPlatforms!: Phaser.Physics.Arcade.StaticGroup;
  private oneWayPlatforms!: Phaser.Physics.Arcade.StaticGroup;
  private monsters!: Phaser.Physics.Arcade.Group;
  private currentMap!: MapDefinition;
  private savedHp?: number;
  private savedMp?: number;
  private portalKey?: Phaser.Input.Keyboard.Key;
  private upKey?: Phaser.Input.Keyboard.Key;
  private portalPrompt?: Phaser.GameObjects.Text;
  private portals: PortalRuntime[] = [];
  private activePortal?: PortalRuntime;
  private isChangingMap = false;

  constructor() {
    super('GameScene');
  }

  public init(data: GameSceneData = {}) {
    const mapId = isMapId(data.mapId) ? data.mapId : DEFAULT_MAP_ID;
    this.currentMap = MAPS[mapId];
    this.savedHp = Number.isFinite(data.hp) ? data.hp : undefined;
    this.savedMp = Number.isFinite(data.mp) ? data.mp : undefined;
    this.portals = [];
    this.activePortal = undefined;
    this.isChangingMap = false;
  }

  public create() {
    this.physics.world.setBounds(0, 0, CONSTANTS.WORLD_WIDTH, CONSTANTS.WORLD_HEIGHT);
    this.createBackground();

    this.solidPlatforms = this.physics.add.staticGroup();
    this.oneWayPlatforms = this.physics.add.staticGroup();
    this.createMapPlatforms();

    const { x, y } = this.currentMap.playerSpawn;
    this.player = new Player(this, x, y);
    if (this.savedHp !== undefined && this.savedMp !== undefined) {
      this.player.setVitalState(this.savedHp, this.savedMp);
    }

    this.monsters = this.physics.add.group({ runChildUpdate: true });
    this.createMonsters();
    this.createPortals();

    this.physics.add.collider(this.player, this.solidPlatforms);
    this.physics.add.collider(
      this.player,
      this.oneWayPlatforms,
      undefined,
      () => !this.player.getIsDroppingThrough(),
      this
    );
    this.physics.add.collider(this.monsters, this.solidPlatforms);
    this.physics.add.collider(this.monsters, this.oneWayPlatforms);

    this.physics.add.overlap(
      this.player.getAttackHitbox(),
      this.monsters,
      (_attackBox, monsterObj) => {
        const monster = monsterObj as Monster;
        if (monster.getIsAlive() && this.player.canHitTarget(monster)) {
          monster.takeDamage(CONSTANTS.ATTACK_DAMAGE, this.player.x);
        }
      },
      undefined,
      this
    );
    this.physics.add.overlap(
      this.player.getSkillOneHitbox(),
      this.monsters,
      (_attackBox, monsterObj) => {
        const monster = monsterObj as Monster;
        if (monster.getIsAlive() && this.player.canHitSkillOneTarget(monster)) {
          monster.takeDamage(this.player.getSkillOneDamage(), this.player.x);
        }
      },
      undefined,
      this
    );
    this.physics.add.overlap(
      this.player.getUltimateHitbox(),
      this.monsters,
      (_attackBox, monsterObj) => {
        const monster = monsterObj as Monster;
        if (monster.getIsAlive() && this.player.canHitUltimateTarget(monster)) {
          monster.takeDamage(this.player.getUltimateDamage(), this.player.x);
        }
      },
      undefined,
      this
    );
    this.physics.add.overlap(
      this.player,
      this.monsters,
      (_playerObj, monsterObj) => {
        const monster = monsterObj as Monster;
        if (monster.getIsAlive()) {
          this.player.takeDamage(10, monster.x);
        }
      },
      undefined,
      this
    );

    const cam = this.cameras.main;
    cam.setBounds(0, 0, CONSTANTS.WORLD_WIDTH, CONSTANTS.WORLD_HEIGHT);
    cam.startFollow(this.player, true, 0.1, 0.1);

    this.createMapHud();
    this.portalKey = this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.E);
    this.upKey = this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.UP);

    this.scene.launch('UIScene', { player: this.player });
    this.player.on('died', this.handlePlayerDied, this);
    this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.R).on('down', this.handleRestartKey, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
  }

  public pauseGame() {
    if (!this.scene.isPaused()) {
      this.scene.pause();
    }
  }

  public resumeGame() {
    if (this.scene.isPaused()) {
      this.scene.resume();
    }
  }

  public revivePlayer() {
    if (!this.player.getIsDead()) return;

    this.restartAtSafeZone();
  }

  public restartLevel() {
    this.restartAtSafeZone();
  }

  public quitToTitle() {
    this.scene.stop('UIScene');
    this.scene.start('TitleScene');
  }

  public update(time: number, delta: number) {
    if (this.updatePortalInteraction()) return;
    this.player.update(time, delta);
  }

  private handleRestartKey() {
    if (this.player.getIsDead()) this.restartAtSafeZone();
  }

  private restartAtSafeZone() {
    this.scene.restart({ mapId: DEFAULT_MAP_ID });
  }

  private changeMap(targetMapId: MapId) {
    if (this.isChangingMap || this.player.getIsDead()) return;

    this.isChangingMap = true;
    this.scene.restart({
      mapId: targetMapId,
      hp: this.player.getHp(),
      mp: this.player.getMp()
    });
  }

  private handlePlayerDied() {
    this.events.emit('player-died');
  }

  private cleanup() {
    this.player?.off('died', this.handlePlayerDied, this);
    this.input.keyboard?.removeKey(Phaser.Input.Keyboard.KeyCodes.E);
    this.input.keyboard?.removeKey(Phaser.Input.Keyboard.KeyCodes.UP);
    this.input.keyboard?.off('keydown-R', this.handleRestartKey, this);
    this.scene.stop('UIScene');
  }

  private createBackground() {
    const bgGraphics = this.add.graphics();
    bgGraphics.fillStyle(this.currentMap.backgroundColor, 1);
    bgGraphics.fillRect(0, 0, CONSTANTS.WORLD_WIDTH, CONSTANTS.WORLD_HEIGHT);

    bgGraphics.fillStyle(this.currentMap.landscapeColor, 1);
    for (let x = 0; x < CONSTANTS.WORLD_WIDTH; x += 400) {
      bgGraphics.fillRect(x, CONSTANTS.WORLD_HEIGHT - 350, 300, 350);
    }
  }

  private createMapPlatforms() {
    this.currentMap.platforms.forEach((data) => {
      const texKey = this.getPlatformTextureKey(data.width, data.height, data.isOneWay);
      const targetGroup = data.isOneWay ? this.oneWayPlatforms : this.solidPlatforms;
      const platform = targetGroup.create(data.x, data.y, texKey) as Phaser.Physics.Arcade.Sprite;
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
    const texKey = `platform_${width}_${height}_${isOneWay ? 'oneway' : 'solid'}`;
    if (this.textures.exists(texKey)) return texKey;

    const graphics = this.make.graphics({ x: 0, y: 0 });
    graphics.fillStyle(isOneWay ? 0xd35400 : 0x27ae60, 1);
    graphics.fillRect(0, 0, width, height);
    graphics.fillStyle(isOneWay ? 0xe67e22 : 0x2ecc71, 1);
    graphics.fillRect(0, 0, width, Math.min(8, height));
    graphics.generateTexture(texKey, width, height);
    graphics.destroy();
    return texKey;
  }

  private createMonsters() {
    this.currentMap.monsterSpawns.forEach((spawn) => {
      const monster = new Monster(this, spawn.x, spawn.y, spawn.patrol);
      this.monsters.add(monster);

      // 加入群組時會套用群組預設值，需在此重新設定，避免物理屬性被覆蓋。
      monster.setCollideWorldBounds(true);
      monster.setBounce(0.1);
      (monster.body as Phaser.Physics.Arcade.Body).setAllowGravity(true);
    });
  }

  private createPortals() {
    this.createPortalTexture();
    this.currentMap.portals.forEach((definition) => {
      const sprite = this.add.sprite(definition.x, definition.y, 'portal_tex');
      sprite.setDepth(2);

      const label = this.add.text(definition.x, definition.y - 68, definition.label, {
        fontSize: '14px',
        color: '#ffffff',
        backgroundColor: '#000000aa',
        padding: { x: 8, y: 5 },
        align: 'center'
      });
      label.setOrigin(0.5);
      label.setDepth(3);

      this.portals.push({ definition, sprite });
    });

    if (this.currentMap.bossSpawn) {
      const { x, y } = this.currentMap.bossSpawn;
      const marker = this.add.text(x, y, 'BOSS\n預留生成點', {
        fontSize: '18px',
        color: '#ff7675',
        fontStyle: 'bold',
        backgroundColor: '#000000aa',
        align: 'center',
        padding: { x: 8, y: 6 }
      });
      marker.setOrigin(0.5);
      marker.setDepth(3);
    }
  }

  private createPortalTexture() {
    if (this.textures.exists('portal_tex')) return;

    const graphics = this.make.graphics({ x: 0, y: 0 });
    graphics.fillStyle(0x6c5ce7, 0.25);
    graphics.fillEllipse(32, 48, 58, 92);
    graphics.lineStyle(5, 0xa29bfe, 1);
    graphics.strokeEllipse(32, 48, 54, 88);
    graphics.lineStyle(2, 0xffffff, 0.8);
    graphics.strokeEllipse(32, 48, 40, 72);
    graphics.generateTexture('portal_tex', 64, 96);
    graphics.destroy();
  }

  private createMapHud() {
    const mapName = this.add.text(16, 224, `地圖：${this.currentMap.name}`, {
      fontSize: '16px',
      color: '#f1c40f',
      backgroundColor: '#000000aa',
      padding: { x: 8, y: 5 }
    });
    mapName.setScrollFactor(0);
    mapName.setDepth(1000);

    this.portalPrompt = this.add.text(CONSTANTS.GAME_WIDTH / 2, CONSTANTS.GAME_HEIGHT - 42, '', {
      fontSize: '18px',
      color: '#ffffff',
      backgroundColor: '#000000cc',
      padding: { x: 12, y: 8 }
    });
    this.portalPrompt.setOrigin(0.5);
    this.portalPrompt.setScrollFactor(0);
    this.portalPrompt.setDepth(1000);
    this.portalPrompt.setVisible(false);
  }

  private updatePortalInteraction(): boolean {
    if (this.player.getIsDead() || this.isChangingMap) {
      this.setActivePortal(undefined);
      return false;
    }

    const nextPortal = this.portals.find(({ sprite }) =>
      Math.abs(this.player.x - sprite.x) <= 52 && Math.abs(this.player.y - sprite.y) <= 82
    );
    this.setActivePortal(nextPortal);

    if (!this.activePortal) return false;

    const portalPressed = Boolean(this.portalKey && Phaser.Input.Keyboard.JustDown(this.portalKey));
    const upPressed = Boolean(this.upKey && Phaser.Input.Keyboard.JustDown(this.upKey));
    if (portalPressed || upPressed) {
      this.changeMap(this.activePortal.definition.targetMapId);
      return true;
    }

    return false;
  }

  private setActivePortal(portal: PortalRuntime | undefined) {
    if (this.activePortal === portal) return;

    this.activePortal = portal;
    if (!this.portalPrompt) return;

    if (portal) {
      this.portalPrompt.setText(`按 E 或 ↑：${portal.definition.label}`);
      this.portalPrompt.setVisible(true);
    } else {
      this.portalPrompt.setVisible(false);
    }
  }
}