import Phaser from 'phaser';
import { CONSTANTS } from '../constants';
import { ADVANCEMENT_LEVEL, type AdvancedClassId } from '../data/classes';
import { ITEMS, ITEM_IDS, type ItemId } from '../data/items';
import { Player, SKILL_KEYS, type CooldownAction } from '../entities/Player';
import { createMenuButton } from '../ui/createMenuButton';
import { createGameText } from '../ui/createGameText';
import { drawItemIcon } from '../ui/drawItemIcon';
import type { GameScene } from './GameScene';

interface UISceneData {
  player: Player;
}

interface InventorySlotView {
  itemId: ItemId;
  container: Phaser.GameObjects.Container;
  background: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Graphics;
  countText: Phaser.GameObjects.Text;
}

const SLOT_SIZE = 56;
const SLOT_GAP = 8;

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
  private advancementMenu?: Phaser.GameObjects.Container;
  private advancementButton?: Phaser.GameObjects.Container;
  private isPauseMenuOpen = false;
  private inventorySlots: InventorySlotView[] = [];
  private messageText?: Phaser.GameObjects.Text;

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
    this.advancementMenu = undefined;
    this.advancementButton = undefined;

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
    this.advancementMenu?.destroy();
    this.advancementButton?.destroy();
    this.pauseMenu = undefined;
    this.gameOverMenu = undefined;
    this.clearMenu = undefined;
    this.advancementMenu = undefined;
    this.advancementButton = undefined;
    this.isPauseMenuOpen = false;
    this.player = player;
    this.gameScene = this.scene.get('GameScene') as GameScene;
    this.player.on('hp-changed', this.updateHud, this);
    this.player.on('mp-changed', this.updateHud, this);
    this.player.on('exp-changed', this.updateHud, this);
    this.player.on('level-up', this.showLevelUp, this);
    this.player.on('item-message', this.showMessage, this);
    this.player.getInventory().on('changed', this.updateInventoryHud, this);
    this.gameScene.events.on('player-died', this.showGameOver, this);
    this.gameScene.events.on('dungeon-cleared', this.showDungeonClear, this);
    this.updateHud();
    this.scene.bringToTop();
  }

  private createHud() {
    const instructionText = createGameText(this, 16, 16, [
      '【 楓之谷風格 2D 橫向捲軸 MVP 原型 】',
      '移動: A / D 或 左右方向鍵',
      '跳躍: W / 空白鍵 / 上方向鍵 (可二段跳)',
      '下跳: 下方向鍵 + 空白鍵 (穿透橘色單向平台)',
      '攻擊: 滑鼠左鍵 / Z / Ctrl（朝滑鼠方向）',
      '翻滾: Shift｜技能一: U｜技能二: O｜大招: I',
      '補給: 1 生命藥水｜2 魔力藥水（消耗道具，可點擊道具欄）',
      '傳送門: 站在傳送門前按 E 或上方向鍵',
      '暫停: ESC 或右上角按鈕'
    ], {
      fontSize: '14px',
      color: '#ffffff',
      backgroundColor: '#000000aa',
      padding: { x: 10, y: 8 },
      lineSpacing: 4,
      wordWrap: { width: 490 }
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

    this.hpText = createGameText(this, CONSTANTS.GAME_WIDTH - 16, 68, '', {
      fontSize: '18px',
      color: '#2ecc71',
      fontStyle: 'bold',
      backgroundColor: '#000000aa',
      padding: { x: 10, y: 8 }
    });
    this.hpText.setOrigin(1, 0);
    this.hpText.setScrollFactor(0);
    this.hpText.setDepth(1000);

    this.mpText = createGameText(this, CONSTANTS.GAME_WIDTH - 16, 108, '', {
      fontSize: '18px',
      color: '#3498db',
      fontStyle: 'bold',
      backgroundColor: '#000000aa',
      padding: { x: 10, y: 8 }
    });
    this.mpText.setOrigin(1, 0);
    this.mpText.setScrollFactor(0);
    this.mpText.setDepth(1000);

    this.levelText = createGameText(this, CONSTANTS.GAME_WIDTH - 16, 148, '', {
      fontSize: '20px',
      color: '#f1c40f',
      fontStyle: 'bold',
      backgroundColor: '#000000aa',
      padding: { x: 10, y: 6 }
    }).setOrigin(1, 0).setScrollFactor(0).setDepth(1000);

    this.expText = createGameText(this, CONSTANTS.GAME_WIDTH - 16, 187, '', {
      fontSize: '14px',
      color: '#ffffff',
      fontStyle: 'bold'
    }).setOrigin(1, 0.5).setScrollFactor(0).setDepth(1002);
    this.expBar = this.add.graphics().setScrollFactor(0).setDepth(1001);

    this.cooldownText = createGameText(this, 16, 256, '', {
      fontSize: '13px',
      color: '#ffffff',
      backgroundColor: '#000000aa',
      padding: { x: 8, y: 6 },
      lineSpacing: 3
    }).setOrigin(0, 0).setScrollFactor(0).setDepth(1000);

    this.createInventoryHud();
  }

  private createInventoryHud() {
    const baseX = 16;
    const baseY = CONSTANTS.GAME_HEIGHT - 16 - SLOT_SIZE;
    this.inventorySlots = ITEM_IDS.map((itemId, index) => {
      const item = ITEMS[itemId];
      const x = baseX + index * (SLOT_SIZE + SLOT_GAP);
      const background = this.add.rectangle(0, 0, SLOT_SIZE, SLOT_SIZE, 0x000000, 0.7).setOrigin(0, 0);
      background.setStrokeStyle(2, item.color, 0.9);
      const icon = this.add.graphics();
      drawItemIcon(icon, itemId, SLOT_SIZE / 2, SLOT_SIZE / 2 - 6, 28);
      const countText = createGameText(this, SLOT_SIZE - 4, SLOT_SIZE - 3, '0', {
        fontSize: '14px', color: '#ffffff', fontStyle: 'bold', stroke: '#000000', strokeThickness: 3,
        padding: { x: 2, y: 3 }
      }).setOrigin(1, 1);
      const children: Phaser.GameObjects.GameObject[] = [background, icon, countText];
      if (item.hotkey) {
        children.push(createGameText(this, 4, 2, item.hotkey, {
          fontSize: '13px', color: '#f1c40f', fontStyle: 'bold', stroke: '#000000', strokeThickness: 3,
          padding: { x: 2, y: 3 }
        }));
      }
      const container = this.add.container(x, baseY, children).setScrollFactor(0).setDepth(1000);
      if (item.consumable) {
        background.setInteractive({ useHandCursor: true });
        background.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
          if (pointer.button === 0) this.player?.useItem(itemId);
        });
      }
      return { itemId, container, background, icon, countText };
    });

    this.messageText = createGameText(this, baseX, baseY - 8, '', {
      fontSize: '15px', color: '#ffeaa7', fontStyle: 'bold', backgroundColor: '#000000cc', padding: { x: 8, y: 4 }
    }).setOrigin(0, 1).setScrollFactor(0).setDepth(1003).setVisible(false);
  }

  private updateInventoryHud() {
    const inventory = this.player?.getInventory();
    if (!inventory) return;
    this.inventorySlots.forEach((slot) => {
      const count = inventory.getCount(slot.itemId);
      slot.countText.setText(String(count));
      slot.container.setAlpha(count > 0 ? 1 : 0.45);
    });
  }

  private showMessage(message: string) {
    if (!this.messageText) return;
    this.messageText.setText(message).setVisible(true).setAlpha(1);
    this.tweens.killTweensOf(this.messageText);
    this.tweens.add({
      targets: this.messageText,
      alpha: 0,
      delay: 1200,
      duration: 400,
      onComplete: () => this.messageText?.setVisible(false)
    });
  }

  private clearInventoryHud() {
    if (this.messageText) this.tweens.killTweensOf(this.messageText);
    this.inventorySlots = [];
    this.messageText = undefined;
  }

  private updateHud() {
    if (!this.player) return;
    this.updateInventoryHud();

    this.hpText?.setText(`HP: ${this.player.getHp()} / ${this.player.getMaxHp()}`);
    this.mpText?.setText(`MP: ${this.player.getMp()} / ${this.player.getMaxMp()}`);
    this.levelText?.setText(`LV.${this.player.getLevel()}`);
    this.expText?.setText(`EXP: ${this.player.getExp()} / ${this.player.getMaxExp()}`);
    this.updateExpBar();
    this.updateCooldownHud();
    this.updateAdvancementPrompt();
  }

  private updateAdvancementPrompt() {
    if (!this.player) return;
    const options = this.player.getAvailableAdvancements();
    if (options.length === 0) {
      this.advancementButton?.destroy();
      this.advancementButton = undefined;
      return;
    }
    if (this.advancementButton) return;

    this.advancementButton = createMenuButton(
      this,
      CONSTANTS.GAME_WIDTH - 205,
      226,
      `Lv.${ADVANCEMENT_LEVEL} 轉職解鎖｜選擇進階職業`,
      () => this.showAdvancementMenu(),
      370,
      { fontSize: '13px', padding: { x: 5, y: 7 } },
      48
    ).setScrollFactor(0).setDepth(1500);
  }

  private showAdvancementMenu() {
    if (this.advancementMenu || !this.player || this.isPauseMenuOpen || this.gameOverMenu || this.clearMenu) return;
    const options = this.player.getAvailableAdvancements();
    if (options.length === 0) return;

    const actions = options.map((option) => ({
      label: `${option.name}\n${option.tagline}\n加成：${this.formatAdvancementBonuses(option)}`,
      action: () => this.selectAdvancement(option.id as AdvancedClassId)
    }));
    actions.push({ label: '稍後再決定', action: () => this.closeAdvancementMenu() });
    this.gameScene?.pauseGame();
    this.advancementMenu = this.createModal('選擇進階職業', actions, 760, 700, 13);
  }

  private formatAdvancementBonuses(option: NonNullable<ReturnType<Player['getAvailableAdvancements']>[number]>) {
    const bonuses = option.advancementBonuses ?? {};
    const labels: string[] = [];
    if (bonuses.attackPower !== undefined) labels.push(`攻擊 ${bonuses.attackPower}×`);
    if (bonuses.attackSpeed !== undefined) labels.push(`攻速 ${bonuses.attackSpeed}×`);
    if (bonuses.range !== undefined) labels.push(`距離 ${bonuses.range}×`);
    if (bonuses.defense !== undefined) labels.push(`承傷 ${bonuses.defense}×`);
    if (bonuses.skillCooldown !== undefined) labels.push(`技能冷卻 ${bonuses.skillCooldown}×`);
    if (bonuses.moveSpeed !== undefined) labels.push(`移速 ${bonuses.moveSpeed}×`);
    return labels.join('・');
  }

  private selectAdvancement(classId: AdvancedClassId) {
    if (!this.gameScene?.advancePlayer(classId)) return;
    this.advancementMenu?.destroy();
    this.advancementMenu = undefined;
    this.advancementButton?.destroy();
    this.advancementButton = undefined;
    this.updateHud();
    this.gameScene.resumeGame();
    this.showMessage(`轉職完成：${this.player?.getClassDefinition().name ?? ''}`);
  }

  private closeAdvancementMenu() {
    this.advancementMenu?.destroy();
    this.advancementMenu = undefined;
    this.gameScene?.resumeGame();
  }

  private updateCooldownHud() {
    if (!this.player || !this.cooldownText) return;

    const player = this.player;
    const formatCooldown = (action: CooldownAction) => {
      const remaining = player.getCooldownRemaining(action);
      return remaining > 0 ? `${(remaining / 1000).toFixed(1)}秒` : '就緒';
    };
    const skillLine = (action: 'skillOne' | 'skillTwo' | 'ultimate') =>
      `${SKILL_KEYS[action]} ${player.getSkillName(action)}(${player.getSkillMpCost(action)}MP)：${formatCooldown(action)}`;

    this.cooldownText.setText([
      `職業：${player.getClassDefinition().name}${player.getIsCasting() ? '（施法中…）' : ''}`,
      skillLine('skillOne'),
      skillLine('skillTwo'),
      skillLine('ultimate'),
      `1 補血：${formatCooldown('healthPotion')}　2 補藍：${formatCooldown('manaPotion')}`,
      `狀態：${player.getStatusSummary()}`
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

    this.levelUpText = createGameText(this, CONSTANTS.GAME_WIDTH / 2, 86, `LEVEL UP!  LV.${level}`, {
      fontSize: '32px',
      color: '#f1c40f',
      fontStyle: 'bold',
      stroke: '#ffffff',
      strokeThickness: 4,
      padding: { x: 8, y: 12 }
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

    if (this.advancementMenu) {
      this.closeAdvancementMenu();
      return;
    }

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
    this.advancementMenu?.destroy();
    this.advancementButton?.destroy();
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
    actions: Array<{ label: string; action: () => void }>,
    panelWidth = 360,
    buttonWidth = 220,
    buttonFontSize = 20
  ): Phaser.GameObjects.Container {
    const centerX = CONSTANTS.GAME_WIDTH / 2;
    const centerY = CONSTANTS.GAME_HEIGHT / 2;
    const isAdvancementMenu = title === '選擇進階職業';
    const buttonHeight = 46;
    const buttonSpacing = 58;
    const panelHeight = isAdvancementMenu ? 400 : 150 + actions.length * buttonSpacing;
    const overlay = this.add.rectangle(
      centerX,
      centerY,
      CONSTANTS.GAME_WIDTH,
      CONSTANTS.GAME_HEIGHT,
      0x000000,
      0.6
    );
    overlay.setInteractive();

    const panel = this.add.rectangle(centerX, centerY, panelWidth, panelHeight, 0x17202a, 0.96);
    panel.setStrokeStyle(3, 0xf1c40f, 1);

    const titleText = createGameText(this, centerX, centerY - panelHeight / 2 + 52, title, {
      fontSize: '30px',
      color: '#f1c40f',
      fontStyle: 'bold',
      align: 'center',
      lineSpacing: 8,
      padding: { x: 8, y: 10 }
    });
    titleText.setOrigin(0.5);

    const buttons = actions.map((item, index) => {
      const isDeferButton = isAdvancementMenu && index === actions.length - 1;
      const x = isAdvancementMenu && !isDeferButton
        ? centerX + (index % 2 === 0 ? -178 : 178)
        : centerX;
      const y = isAdvancementMenu && !isDeferButton
        ? centerY - 76 + Math.floor(index / 2) * 98
        : isAdvancementMenu
          ? centerY + 148
          : centerY - panelHeight / 2 + 118 + index * buttonSpacing;
      const width = isDeferButton ? 220 : isAdvancementMenu ? 350 : buttonWidth;
      const height = isAdvancementMenu && !isDeferButton ? 84 : buttonHeight;
      const button = createMenuButton(
        this,
        x,
        y,
        item.label,
        item.action,
        width,
        isAdvancementMenu
          ? { fontSize: isDeferButton ? '16px' : `${buttonFontSize}px`, lineSpacing: 2, align: 'center', padding: { x: 6, y: 7 } }
          : {},
        height
      );
      const label = button.list[1] as Phaser.GameObjects.Text;
      label.setWordWrapWidth(width - 24);
      label.setText(item.label);
      return button;
    });

    const modal = this.add.container(0, 0, [overlay, panel, titleText, ...buttons]);
    modal.setScrollFactor(0);
    modal.setDepth(2000);
    return modal;
  }

  private cleanup() {
    this.input.keyboard?.off('keydown-ESC', this.handleEscape, this);
    this.unbindGameEvents();
    this.clearLevelUpFeedback();
    this.clearInventoryHud();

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
    this.advancementMenu = undefined;
    this.advancementButton = undefined;
    this.isPauseMenuOpen = false;
  }

  private unbindGameEvents() {
    this.player?.off('hp-changed', this.updateHud, this);
    this.player?.off('mp-changed', this.updateHud, this);
    this.player?.off('exp-changed', this.updateHud, this);
    this.player?.off('level-up', this.showLevelUp, this);
    this.player?.off('item-message', this.showMessage, this);
    this.player?.getInventory?.().off('changed', this.updateInventoryHud, this);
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