import Phaser from 'phaser';
import { CONSTANTS } from '../constants';
import { Player } from '../entities/Player';
import { createMenuButton } from '../ui/createMenuButton';
import type { GameScene } from './GameScene';

interface UISceneData {
  player: Player;
}

export class UIScene extends Phaser.Scene {
  private player?: Player;
  private gameScene?: GameScene;
  private hpText?: Phaser.GameObjects.Text;
  private mpText?: Phaser.GameObjects.Text;
  private pauseMenu?: Phaser.GameObjects.Container;
  private gameOverMenu?: Phaser.GameObjects.Container;
  private clearMenu?: Phaser.GameObjects.Container;
  private isPauseMenuOpen = false;

  constructor() {
    super('UIScene');
  }

  public init(data: UISceneData) {
    this.player = data.player;
  }

  public create() {
    if (!this.player) {
      throw new Error('UIScene requires a Player instance.');
    }

    this.isPauseMenuOpen = false;
    this.pauseMenu = undefined;
    this.gameOverMenu = undefined;
    this.clearMenu = undefined;

    this.createHud();
    this.setPlayer(this.player);

    this.input.keyboard?.on('keydown-ESC', this.handleEscape, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
  }

  public setPlayer(player: Player) {
    this.unbindGameEvents();
    this.pauseMenu?.destroy();
    this.gameOverMenu?.destroy();
    this.clearMenu?.destroy();
    this.pauseMenu = undefined;
    this.gameOverMenu = undefined;
    this.clearMenu = undefined;
    this.isPauseMenuOpen = false;
    this.player = player;
    this.gameScene = this.scene.get('GameScene') as GameScene;
    this.player.on('hp-changed', this.updateHud, this);
    this.player.on('mp-changed', this.updateHud, this);
    this.gameScene.events.on('player-died', this.showGameOver, this);
    this.gameScene.events.on('dungeon-cleared', this.showDungeonClear, this);
    this.updateHud();
    this.scene.bringToTop();
  }

  private createHud() {
    const instructionText = this.add.text(16, 16, [
      '【 楓之谷風格 2D 橫向捲軸 MVP 原型 】',
      '移動: A / D 或 左右方向鍵',
      '跳躍: W / 空白鍵 / 上方向鍵 (可二段跳)',
      '下跳: 下方向鍵 + 空白鍵 (穿透橘色單向平台)',
      '攻擊: Z 或 Ctrl',
      '翻滾: Shift｜技能一: U｜大招: I',
      '補給: 1 加血｜2 加藍',
      '傳送門: 站在傳送門前按 E 或上方向鍵',
      '暫停: ESC 或右上角按鈕'
    ], {
      fontSize: '14px',
      color: '#ffffff',
      backgroundColor: '#000000aa',
      padding: { x: 10, y: 8 },
      lineSpacing: 4
    });
    instructionText.setScrollFactor(0);
    instructionText.setDepth(1000);

    const pauseButton = createMenuButton(
      this,
      CONSTANTS.GAME_WIDTH - 64,
      34,
      '暫停（ESC）',
      () => this.showPauseMenu(),
      132
    );
    pauseButton.setScrollFactor(0);
    pauseButton.setDepth(1001);

    this.hpText = this.add.text(CONSTANTS.GAME_WIDTH - 16, 68, '', {
      fontSize: '18px',
      color: '#2ecc71',
      fontStyle: 'bold',
      backgroundColor: '#000000aa',
      padding: { x: 10, y: 8 }
    });
    this.hpText.setOrigin(1, 0);
    this.hpText.setScrollFactor(0);
    this.hpText.setDepth(1000);

    this.mpText = this.add.text(CONSTANTS.GAME_WIDTH - 16, 108, '', {
      fontSize: '18px',
      color: '#3498db',
      fontStyle: 'bold',
      backgroundColor: '#000000aa',
      padding: { x: 10, y: 8 }
    });
    this.mpText.setOrigin(1, 0);
    this.mpText.setScrollFactor(0);
    this.mpText.setDepth(1000);
  }

  private updateHud() {
    if (!this.player) return;

    this.hpText?.setText(`HP: ${this.player.getHp()} / ${this.player.getMaxHp()}`);
    this.mpText?.setText(`MP: ${this.player.getMp()} / ${this.player.getMaxMp()}`);
  }

  private handleEscape(event: KeyboardEvent) {
    if (event.repeat || this.gameOverMenu || this.clearMenu) return;

    if (this.isPauseMenuOpen) {
      this.hidePauseMenu();
    } else {
      this.showPauseMenu();
    }
  }

  private showPauseMenu() {
    if (this.isPauseMenuOpen || this.gameOverMenu || this.clearMenu) return;

    this.isPauseMenuOpen = true;
    this.gameScene?.pauseGame();
    this.pauseMenu = this.createModal('暫停', [
      { label: '繼續遊戲', action: () => this.hidePauseMenu() },
      { label: '重新開始', action: () => this.gameScene?.restartLevel() },
      { label: '退出回主畫面', action: () => this.gameScene?.quitToTitle() }
    ]);
  }

  private hidePauseMenu() {
    if (!this.isPauseMenuOpen) return;

    this.pauseMenu?.destroy();
    this.pauseMenu = undefined;
    this.isPauseMenuOpen = false;
    this.gameScene?.resumeGame();
  }

  private showGameOver() {
    if (this.gameOverMenu) return;

    if (this.isPauseMenuOpen) {
      this.pauseMenu?.destroy();
      this.pauseMenu = undefined;
      this.isPauseMenuOpen = false;
    }

    this.gameOverMenu = this.createModal('結束\nGame Over', [
      { label: '復活', action: () => this.gameScene?.revivePlayer() },
      { label: '重新開始', action: () => this.gameScene?.restartLevel() },
      { label: '退出回主畫面', action: () => this.gameScene?.quitToTitle() }
    ]);
  }

  private showDungeonClear() {
    if (this.clearMenu) return;
    this.isPauseMenuOpen = false;
    this.pauseMenu?.destroy();
    this.pauseMenu = undefined;
    this.gameScene?.pauseGame();
    this.clearMenu = this.createModal('副本通關！\nBOSS 已擊敗', [
      { label: '返回安全區', action: () => this.gameScene?.returnToSafeZone() },
      { label: '回主畫面', action: () => this.gameScene?.quitToTitle() }
    ]);
  }

  private createModal(
    title: string,
    actions: Array<{ label: string; action: () => void }>
  ): Phaser.GameObjects.Container {
    const centerX = CONSTANTS.GAME_WIDTH / 2;
    const centerY = CONSTANTS.GAME_HEIGHT / 2;
    const panelHeight = 150 + actions.length * 60;
    const overlay = this.add.rectangle(
      centerX,
      centerY,
      CONSTANTS.GAME_WIDTH,
      CONSTANTS.GAME_HEIGHT,
      0x000000,
      0.6
    );
    overlay.setInteractive();

    const panel = this.add.rectangle(centerX, centerY, 360, panelHeight, 0x17202a, 0.96);
    panel.setStrokeStyle(3, 0xf1c40f, 1);

    const titleText = this.add.text(centerX, centerY - panelHeight / 2 + 52, title, {
      fontSize: '30px',
      color: '#f1c40f',
      fontStyle: 'bold',
      align: 'center',
      lineSpacing: 8
    });
    titleText.setOrigin(0.5);

    const buttons = actions.map((item, index) =>
      createMenuButton(
        this,
        centerX,
        centerY - panelHeight / 2 + 118 + index * 58,
        item.label,
        item.action
      )
    );

    const modal = this.add.container(0, 0, [overlay, panel, titleText, ...buttons]);
    modal.setScrollFactor(0);
    modal.setDepth(2000);
    return modal;
  }

  private cleanup() {
    this.input.keyboard?.off('keydown-ESC', this.handleEscape, this);
    this.unbindGameEvents();

    this.player = undefined;
    this.gameScene = undefined;
    this.hpText = undefined;
    this.mpText = undefined;
    this.pauseMenu = undefined;
    this.gameOverMenu = undefined;
    this.clearMenu = undefined;
    this.isPauseMenuOpen = false;
  }

  private unbindGameEvents() {
    this.player?.off('hp-changed', this.updateHud, this);
    this.player?.off('mp-changed', this.updateHud, this);
    this.gameScene?.events.off('player-died', this.showGameOver, this);
    this.gameScene?.events.off('dungeon-cleared', this.showDungeonClear, this);
  }
}