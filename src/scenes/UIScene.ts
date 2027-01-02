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
  private levelText?: Phaser.GameObjects.Text;
  private expText?: Phaser.GameObjects.Text;
  private cooldownText?: Phaser.GameObjects.Text;
  private expBar?: Phaser.GameObjects.Graphics;
  private levelUpText?: Phaser.GameObjects.Text;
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

  public update() {
    this.updateCooldownHud();
  }

  public setPlayer(player: Player) {
    this.unbindGameEvents();
    this.clearLevelUpFeedback();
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
    this.player.on('exp-changed', this.updateHud, this);
    this.player.on('level-up', this.showLevelUp, this);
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

    this.levelText = this.add.text(CONSTANTS.GAME_WIDTH - 16, 148, '', {
      fontSize: '20px',
      color: '#f1c40f',
      fontStyle: 'bold',
      backgroundColor: '#000000aa',
      padding: { x: 10, y: 6 }
    }).setOrigin(1, 0).setScrollFactor(0).setDepth(1000);

    this.expText = this.add.text(CONSTANTS.GAME_WIDTH - 16, 187, '', {
      fontSize: '14px',
      color: '#ffffff',
      fontStyle: 'bold'
    }).setOrigin(1, 0.5).setScrollFactor(0).setDepth(1002);
    this.expBar = this.add.graphics().setScrollFactor(0).setDepth(1001);

    this.cooldownText = this.add.text(16, 256, '', {
      fontSize: '13px',
      color: '#ffffff',
      backgroundColor: '#000000aa',
      padding: { x: 8, y: 6 },
      lineSpacing: 3
    }).setOrigin(0, 0).setScrollFactor(0).setDepth(1000);
  }

  private updateHud() {
    if (!this.player) return;

    this.hpText?.setText(`HP: ${this.player.getHp()} / ${this.player.getMaxHp()}`);
    this.mpText?.setText(`MP: ${this.player.getMp()} / ${this.player.getMaxMp()}`);
    this.levelText?.setText(`LV.${this.player.getLevel()}`);
    this.expText?.setText(`EXP: ${this.player.getExp()} / ${this.player.getMaxExp()}`);
    this.updateExpBar();
    this.updateCooldownHud();
  }

  private updateCooldownHud() {
    if (!this.player || !this.cooldownText) return;

    const formatCooldown = (action: 'skill' | 'ultimate' | 'healthPotion' | 'manaPotion') => {
      const remaining = this.player!.getCooldownRemaining(action);
      return remaining > 0 ? `${(remaining / 1000).toFixed(1)}秒` : '就緒';
    };

    this.cooldownText.setText([
      `冷卻｜U 技能：${formatCooldown('skill')}　I 大招：${formatCooldown('ultimate')}`,
      `1 補血：${formatCooldown('healthPotion')}　2 補藍：${formatCooldown('manaPotion')}`,
      `技能傷害：${this.player.getSkillOneDamage()}｜大招傷害：${this.player.getUltimateDamage()}`
    ]);
  }

  private updateExpBar() {
    if (!this.player || !this.expBar) return;

    const width = 224;
    const height = 18;
    const x = CONSTANTS.GAME_WIDTH - 16 - width;
    const y = 178;
    const progress = this.player.getExp() / this.player.getMaxExp();
    this.expBar.clear();
    this.expBar.fillStyle(0x000000, 0.78);
    this.expBar.fillRect(x, y, width, height);
    this.expBar.fillStyle(0xf1c40f, 1);
    this.expBar.fillRect(x + 2, y + 2, (width - 4) * progress, height - 4);
    this.expBar.lineStyle(1, 0xffffff, 0.8);
    this.expBar.strokeRect(x, y, width, height);
  }

  private showLevelUp(level: number) {
    this.clearLevelUpFeedback();

    this.levelUpText = this.add.text(CONSTANTS.GAME_WIDTH / 2, 86, `LEVEL UP!  LV.${level}`, {
      fontSize: '32px',
      color: '#f1c40f',
      fontStyle: 'bold',
      stroke: '#ffffff',
      strokeThickness: 4
    }).setOrigin(0.5).setScrollFactor(0).setDepth(2100).setScale(0.65);
    this.tweens.add({
      targets: this.levelUpText,
      scaleX: 1.16,
      scaleY: 1.16,
      alpha: { from: 0, to: 1 },
      duration: 180,
      yoyo: true,
      hold: 520,
      ease: 'Back.Out',
      onComplete: () => {
        this.levelUpText?.destroy();
        this.levelUpText = undefined;
      }
    });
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
    this.clearLevelUpFeedback();

    this.player = undefined;
    this.gameScene = undefined;
    this.hpText = undefined;
    this.mpText = undefined;
    this.levelText = undefined;
    this.expText = undefined;
    this.cooldownText = undefined;
    this.expBar = undefined;
    this.levelUpText = undefined;
    this.pauseMenu = undefined;
    this.gameOverMenu = undefined;
    this.clearMenu = undefined;
    this.isPauseMenuOpen = false;
  }

  private unbindGameEvents() {
    this.player?.off('hp-changed', this.updateHud, this);
    this.player?.off('mp-changed', this.updateHud, this);
    this.player?.off('exp-changed', this.updateHud, this);
    this.player?.off('level-up', this.showLevelUp, this);
    this.gameScene?.events.off('player-died', this.showGameOver, this);
    this.gameScene?.events.off('dungeon-cleared', this.showDungeonClear, this);
  }

  private clearLevelUpFeedback() {
    if (!this.levelUpText) return;
    this.tweens.killTweensOf(this.levelUpText);
    this.levelUpText.destroy();
    this.levelUpText = undefined;
  }
}