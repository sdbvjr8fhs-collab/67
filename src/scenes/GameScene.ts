import Phaser from 'phaser';
import { CONSTANTS } from '../constants';
import { Player } from '../entities/Player';
import { Monster } from '../entities/Monster';

export class GameScene extends Phaser.Scene {
  private player!: Player;
  private solidPlatforms!: Phaser.Physics.Arcade.StaticGroup;
  private oneWayPlatforms!: Phaser.Physics.Arcade.StaticGroup;
  private monsters!: Phaser.Physics.Arcade.Group;

  constructor() {
    super('GameScene');
  }

  public create() {
    // 1. 設定世界邊界
    this.physics.world.setBounds(0, 0, CONSTANTS.WORLD_WIDTH, CONSTANTS.WORLD_HEIGHT);

    // 2. 建立背景裝飾 (色彩漸層或幾何背景)
    this.createBackground();

    // 3. 建立地圖平台與單向平台 (拆分為實心與單向兩個群組)
    this.solidPlatforms = this.physics.add.staticGroup();
    this.oneWayPlatforms = this.physics.add.staticGroup();
    this.createMapPlatforms();

    // 4. 建立玩家
    this.player = new Player(this, CONSTANTS.PLAYER_REVIVE_X, CONSTANTS.PLAYER_REVIVE_Y);

    // 5. 建立怪物群
    this.monsters = this.physics.add.group({
      runChildUpdate: true
    });
    this.createMonsters();

    // 6. 設定碰撞與重疊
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

    // 玩家攻擊與怪物重疊判定 (單次揮擊僅命中同一隻怪物一次)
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

    // 玩家與怪物碰撞 (受傷 + 無敵幀 + 擊退)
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

    // 7. 攝影機跟隨
    const cam = this.cameras.main;
    cam.setBounds(0, 0, CONSTANTS.WORLD_WIDTH, CONSTANTS.WORLD_HEIGHT);
    cam.startFollow(this.player, true, 0.1, 0.1);

    // 8. HUD 與選單由獨立的 UIScene 管理
    this.scene.launch('UIScene', { player: this.player });

    // 9. 死亡與重新開始 (R 鍵僅在死亡後生效)
    this.player.on('died', this.handlePlayerDied, this);
    this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.R).on('down', () => {
      if (this.player.getIsDead()) this.restartLevel();
    });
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

    this.player.revive(CONSTANTS.PLAYER_REVIVE_X, CONSTANTS.PLAYER_REVIVE_Y);
    this.cameras.main.startFollow(this.player, true, 0.1, 0.1);
    this.events.emit('player-revived');
  }

  public restartLevel() {
    this.scene.restart();
  }

  public quitToTitle() {
    this.scene.stop('UIScene');
    this.scene.start('TitleScene');
  }

  private handlePlayerDied() {
    this.events.emit('player-died');
  }

  private cleanup() {
    this.player?.off('died', this.handlePlayerDied, this);
    this.scene.stop('UIScene');
  }

  private createBackground() {
    // 天空背景色塊
    const bgGraphics = this.add.graphics();
    bgGraphics.fillStyle(0x1a1a2e, 1);
    bgGraphics.fillRect(0, 0, CONSTANTS.WORLD_WIDTH, CONSTANTS.WORLD_HEIGHT);

    // 畫一些遠景裝飾色塊 (仿楓之谷遠山/雲朵)
    bgGraphics.fillStyle(0x16213e, 1);
    for (let x = 0; x < CONSTANTS.WORLD_WIDTH; x += 400) {
      bgGraphics.fillRect(x, CONSTANTS.WORLD_HEIGHT - 350, 300, 350);
    }
  }

  private createMapPlatforms() {
    // 產生貼圖
    if (!this.textures.exists('platform_tex')) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x27ae60, 1);
      g.fillRect(0, 0, 200, 32);
      // 土壤表面草地裝飾
      g.fillStyle(0x2ecc71, 1);
      g.fillRect(0, 0, 200, 8);
      g.generateTexture('platform_tex', 200, 32);
      g.destroy();
    }

    // 主地面 (橫跨整個世界寬度，實心不可穿透)
    for (let x = 0; x < CONSTANTS.WORLD_WIDTH; x += 200) {
      const ground = this.solidPlatforms.create(x + 100, CONSTANTS.WORLD_HEIGHT - 48, 'platform_tex') as Phaser.Physics.Arcade.Sprite;
      ground.refreshBody();
    }

    // 空中平台 (包含單向平台)
    const platformData = [
      { x: 500, y: 600, width: 400, isOneWay: false },
      { x: 1000, y: 520, width: 300, isOneWay: true },
      { x: 1450, y: 440, width: 350, isOneWay: true },
      { x: 1900, y: 560, width: 300, isOneWay: false },
      { x: 800, y: 380, width: 250, isOneWay: true },
      { x: 1300, y: 300, width: 300, isOneWay: true },
    ];

    platformData.forEach(data => {
      // 根據寬度與類型生成對應尺寸與顏色的平台貼圖
      const texKey = `plat_${data.width}_${data.isOneWay ? 'oneway' : 'solid'}`;
      if (!this.textures.exists(texKey)) {
        const g = this.make.graphics({ x: 0, y: 0 });
        g.fillStyle(data.isOneWay ? 0xd35400 : 0x27ae60, 1);
        g.fillRect(0, 0, data.width, 24);
        g.fillStyle(data.isOneWay ? 0xe67e22 : 0x2ecc71, 1);
        g.fillRect(0, 0, data.width, 6);
        g.generateTexture(texKey, data.width, 24);
        g.destroy();
      }

      const targetGroup = data.isOneWay ? this.oneWayPlatforms : this.solidPlatforms;
      const plat = targetGroup.create(data.x, data.y, texKey) as Phaser.Physics.Arcade.Sprite;
      const body = plat.body as Phaser.Physics.Arcade.StaticBody;

      if (data.isOneWay) {
        // 設定單向平台：只能從上方落下碰撞
        body.checkCollision.down = false;
        body.checkCollision.left = false;
        body.checkCollision.right = false;
        body.checkCollision.up = true;
      }
      plat.refreshBody();
    });
  }

  private createMonsters() {
    const monsterSpawns = [
      { x: 600, y: 500, patrol: 75 },
      { x: 1000, y: 400, patrol: 100 },
      { x: 1450, y: 350, patrol: 140 },
      { x: 1900, y: 500, patrol: 100 },
    ];

    monsterSpawns.forEach(spawn => {
      const monster = new Monster(this, spawn.x, spawn.y, spawn.patrol);
      this.monsters.add(monster);
      // 加入群組時會套用群組預設值，需在此重新設定
      monster.setCollideWorldBounds(true);
      monster.setBounce(0.1);
      (monster.body as Phaser.Physics.Arcade.Body).setAllowGravity(true);
    });
  }

  public update(time: number, delta: number) {
    this.player.update(time, delta);
  }
}
