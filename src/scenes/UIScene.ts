import Phaser from 'phaser';
import { CONSTANTS } from '../constants';
import {
  BRANCH_UNLOCK_LEVEL, describeBranchPassives, type BranchId
} from '../data/branches';
import {
  ADVANCEMENT_LEVEL, SECOND_SKILL_GOLD_COST, SECOND_SKILL_UNLOCK_LEVEL, getSkill,
  type AdvancedClassId, type SkillSlot
} from '../data/classes';
import {
  CRAFT_RECIPES, describeGearLines, ENHANCE_MAX, enhancedValue, formatAffix,
  gearDisplayName, gearRarityOf, gearSellPrice, getNextEnhanceStep, isEnhanceableItem,
  type EquipKey, type GearKey
} from '../data/gear';
import { ITEMS, ITEM_IDS, RARITY_COLORS, type ItemId } from '../data/items';
import { STATUS_META } from '../systems/StatusEffects';
import { Player, SKILL_KEYS } from '../entities/Player';
import { createMenuButton } from '../ui/createMenuButton';
import { createGameText } from '../ui/createGameText';
import { drawItemIcon } from '../ui/drawItemIcon';
import { createPortraitSlot, type PortraitSlot } from '../ui/createPortraitSlot';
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

interface InventoryActionView {
  button: Phaser.GameObjects.Container;
  background: Phaser.GameObjects.Rectangle;
}

interface SkillSlotView {
  slot: SkillSlot | 'roll';
  background: Phaser.GameObjects.Arc;
  cooldownMask: Phaser.GameObjects.Arc;
  keyText: Phaser.GameObjects.Text;
  nameText: Phaser.GameObjects.Text;
  cooldownText: Phaser.GameObjects.Text;
  x: number;
  y: number;
  radius: number;
}

const SLOT_SIZE = 56;
const SLOT_GAP = 8;
const INVENTORY_PANEL_DEPTH = 1600;
const SHOP_PANEL_DEPTH = 1700;
const ARTISAN_PANEL_DEPTH = 1750;
type ArtisanTab = 'enhance' | 'craft';
const ARTISAN_PAGE_SIZE = 4;
type InventoryEntry = { kind: 'item'; itemId: ItemId } | { kind: 'gear'; uid: GearKey };
type ShopCategory = 'consumables' | 'weapons' | 'armor' | 'materials';
type ShopItemId = Exclude<ItemId, 'gold'>;
const SHOP_CATEGORIES: Array<{ id: ShopCategory; label: string }> = [
  { id: 'consumables', label: '消耗品' }, { id: 'weapons', label: '武器' },
  { id: 'armor', label: '防具' }, { id: 'materials', label: '材料' }
];
const SHOP_ITEMS: Record<ShopCategory, ShopItemId[]> = {
  consumables: ['health-potion', 'instant-health-potion', 'mana-potion', 'berserk-potion', 'experience-potion'],
  weapons: [
    'beginner-sword', 'iron-sword',
    'apprentice-staff', 'arcane-staff',
    'hunter-pistol', 'precision-rifle',
    'leather-knuckles', 'iron-gauntlets',
    'shadow-dagger', 'venom-blade',
    'oak-mace', 'holy-scepter'
  ],
  armor: ['leather-armor', 'iron-shield', 'vitality-charm'],
  materials: ['enhance-stone']
};
const SHOP_SELLABLE_ITEMS = ITEM_IDS.filter((itemId): itemId is ShopItemId =>
  itemId !== 'gold' && !ITEMS[itemId].craftOnly && ITEMS[itemId].sellPrice > 0
);
const SHOP_PRICES: Partial<Record<ItemId, number>> = {
  'health-potion': 25, 'instant-health-potion': 30, 'mana-potion': 25, 'berserk-potion': 45, 'experience-potion': 75,
  'enhance-stone': 50,
  'beginner-sword': 80, 'iron-sword': 220,
  'apprentice-staff': 90, 'arcane-staff': 240,
  'hunter-pistol': 90, 'precision-rifle': 240,
  'leather-knuckles': 90, 'iron-gauntlets': 240,
  'shadow-dagger': 90, 'venom-blade': 240,
  'oak-mace': 95, 'holy-scepter': 250,
  'leather-armor': 90, 'iron-shield': 200, 'vitality-charm': 170
};
const SHOP_PAGE_SIZE = 4;
const INVENTORY_ITEMS = ITEM_IDS.filter((itemId) => itemId !== 'gold' && !ITEMS[itemId].craftOnly);
type InventoryFilter = 'all' | 'consumables' | 'equipment' | 'materials';
const INVENTORY_FILTERS: Array<{ id: InventoryFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'consumables', label: '消耗品' },
  { id: 'equipment', label: '裝備' },
  { id: 'materials', label: '材料' }
];
const INVENTORY_PAGE_SIZE = 8;
const UI_ITEM_COLORS: Partial<Record<ItemId, number>> = { 'berserk-potion': 0xb05cff, 'experience-potion': 0x00d9ff };
const UI_ITEM_STROKE_COLORS: Partial<Record<ItemId, number>> = { 'berserk-potion': 0xd7a1ff, 'experience-potion': 0x8df3ff };
const QUICK_SLOT_ITEMS: ItemId[] = [
  'health-potion', 'instant-health-potion', 'mana-potion', 'berserk-potion', 'experience-potion'
];

export class UIScene extends Phaser.Scene {
  private player?: Player;
  private gameScene?: GameScene;
  private hpText?: Phaser.GameObjects.Text;
  private mpText?: Phaser.GameObjects.Text;
  private goldHudText?: Phaser.GameObjects.Text;
  private levelText?: Phaser.GameObjects.Text;
  private expText?: Phaser.GameObjects.Text;
  private combatStatusText?: Phaser.GameObjects.Text;
  private instructionText?: Phaser.GameObjects.Text;
  private instructionToggleButton?: Phaser.GameObjects.Container;
  private hpBar?: Phaser.GameObjects.Graphics;
  private mpBar?: Phaser.GameObjects.Graphics;
  private expBar?: Phaser.GameObjects.Graphics;
  private portraitSlot?: PortraitSlot;
  private portraitNameText?: Phaser.GameObjects.Text;
  private levelUpText?: Phaser.GameObjects.Text;
  private pauseMenu?: Phaser.GameObjects.Container;
  private gameOverMenu?: Phaser.GameObjects.Container;
  private clearMenu?: Phaser.GameObjects.Container;
  private advancementMenu?: Phaser.GameObjects.Container;
  private advancementButton?: Phaser.GameObjects.Container;
  private branchMenu?: Phaser.GameObjects.Container;
  private branchConfirmMenu?: Phaser.GameObjects.Container;
  private branchButton?: Phaser.GameObjects.Container;
  private branchPromptShown = false;
  private isPauseMenuOpen = false;
  private inventorySlots: InventorySlotView[] = [];
  private messageText?: Phaser.GameObjects.Text;
  private inventoryToggleButton?: Phaser.GameObjects.Container;
  private inventoryPanel?: Phaser.GameObjects.Container;
  private inventoryPanelOpen = false;
  private inventoryGoldText?: Phaser.GameObjects.Text;
  private shopToggleButton?: Phaser.GameObjects.Container;
  private shopPanel?: Phaser.GameObjects.Container;
  private shopPanelOpen = false;
  private shopItemCounts: Partial<Record<ShopItemId, Phaser.GameObjects.Text>> = {};
  private shopSellButtons: Partial<Record<ShopItemId, Phaser.GameObjects.Container>> = {};
  private shopGoldText?: Phaser.GameObjects.Text;
  private shopContent?: Phaser.GameObjects.Container;
  private shopCategory: ShopCategory = 'consumables';
  private shopMode: 'buy' | 'sell' = 'buy';
  private shopPage = 0;
  private shopBuyModeButton?: Phaser.GameObjects.Container;
  private shopSellModeButton?: Phaser.GameObjects.Container;
  private shopCategoryButtons: Phaser.GameObjects.Container[] = [];
  private shopPreviousButton?: Phaser.GameObjects.Container;
  private shopNextButton?: Phaser.GameObjects.Container;
  private shopPageText?: Phaser.GameObjects.Text;
  private artisanToggleButton?: Phaser.GameObjects.Container;
  private artisanPanel?: Phaser.GameObjects.Container;
  private artisanPanelOpen = false;
  private artisanContent?: Phaser.GameObjects.Container;
  private artisanGoldText?: Phaser.GameObjects.Text;
  private artisanTabButtons: Partial<Record<ArtisanTab, Phaser.GameObjects.Container>> = {};
  private artisanTab: ArtisanTab = 'enhance';
  private artisanPage = 0;
  private artisanPageText?: Phaser.GameObjects.Text;
  private artisanPrevButton?: Phaser.GameObjects.Container;
  private artisanNextButton?: Phaser.GameObjects.Container;
  private inventoryGearActionTexts: Partial<Record<GearKey, Phaser.GameObjects.Text>> = {};
  private inventoryItemCounts: Partial<Record<ItemId, Phaser.GameObjects.Text>> = {};
  private inventoryActionTexts: Partial<Record<ItemId, Phaser.GameObjects.Text>> = {};
  private inventoryActionViews: Partial<Record<ItemId, InventoryActionView[]>> = {};
  private inventoryRows?: Phaser.GameObjects.Container;
  private inventoryPageText?: Phaser.GameObjects.Text;
  private inventoryPreviousButton?: Phaser.GameObjects.Container;
  private inventoryNextButton?: Phaser.GameObjects.Container;
  private inventoryInfoBackground?: Phaser.GameObjects.Rectangle;
  private inventoryInfoText?: Phaser.GameObjects.Text;
  private inventoryFilter: InventoryFilter = 'all';
  private inventoryPage = 0;
  private inventoryFilterButtons: Partial<Record<InventoryFilter, Phaser.GameObjects.Container>> = {};
  private hoverTooltip?: Phaser.GameObjects.Container;
  private skillSlots: SkillSlotView[] = [];
  private skillPanel?: Phaser.GameObjects.Container;
  private skillPanelStatus?: Phaser.GameObjects.Text;
  private skillPanelLearnButton?: Phaser.GameObjects.Container;
  private autoLockButton?: Phaser.GameObjects.Container;
  private autoLockEnabled = false;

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
    this.branchMenu = undefined;
    this.branchConfirmMenu = undefined;
    this.branchButton = undefined;
    this.branchPromptShown = false;
    this.inventoryPanel = undefined;
    this.inventoryToggleButton = undefined;
    this.inventoryPanelOpen = false;
    this.inventoryGoldText = undefined;
    this.goldHudText = undefined;
    this.instructionText = undefined;
    this.instructionToggleButton = undefined;
    this.hpBar = undefined;
    this.mpBar = undefined;
    this.shopPanel = undefined;
    this.shopToggleButton = undefined;
    this.shopPanelOpen = false;
    this.shopItemCounts = {};
    this.shopSellButtons = {};
    this.shopGoldText = undefined;
    this.shopBuyModeButton = undefined;
    this.shopSellModeButton = undefined;
    this.shopCategoryButtons = [];
    this.shopPreviousButton = undefined;
    this.shopNextButton = undefined;
    this.shopPageText = undefined;
    this.artisanToggleButton = undefined;
    this.artisanPanel = undefined;
    this.artisanPanelOpen = false;
    this.artisanContent = undefined;
    this.artisanGoldText = undefined;
    this.artisanTabButtons = {};
    this.artisanTab = 'enhance';
    this.artisanPage = 0;
    this.artisanPageText = undefined;
    this.artisanPrevButton = undefined;
    this.artisanNextButton = undefined;
    this.inventoryGearActionTexts = {};
    this.autoLockEnabled = false;
    this.skillPanel = undefined;
    this.skillPanelStatus = undefined;
    this.skillPanelLearnButton = undefined;
    this.hideTooltip();

    this.createHud();
    this.createSkillHud();
    this.setPlayer(this.player);

    this.input.keyboard?.on('keydown-ESC', this.handleEscape, this);
    this.input.keyboard?.on('keydown-B', this.handleInventoryKey, this);
    this.input.keyboard?.on('keydown-P', this.handleShopKey, this);
    this.input.keyboard?.on('keydown-K', this.handleArtisanKey, this);
    this.input.keyboard?.on('keydown', this.handleAutoLockKey, this);
    this.input.keyboard?.on('keydown-H', this.handleInstructionsKey, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
  }

  public update() {
    this.updateSkillHud();
    this.refreshSkillPanel();
    this.updateCombatStatusHud();
  }

  private toggleAutoLock() {
    if (
      this.isPauseMenuOpen || this.inventoryPanelOpen || this.shopPanelOpen || this.skillPanel ||
      this.advancementMenu || this.gameOverMenu || this.clearMenu
    ) return;
    this.gameScene?.setAutoLockEnabled(!this.gameScene.getAutoLockEnabled());
    this.updateAutoLockButton();
  }

  private updateAutoLockButton() {
    this.autoLockEnabled = this.gameScene?.getAutoLockEnabled() ?? false;
    const label = this.autoLockEnabled ? '自動鎖敵：開' : '自動鎖敵：關';
    const text = this.autoLockButton?.list[1] as Phaser.GameObjects.Text | undefined;
    text?.setText(label);
    const background = this.autoLockButton?.list[0] as Phaser.GameObjects.Rectangle | undefined;
    background?.setFillStyle(this.autoLockEnabled ? 0x117864 : 0x2c3e50);
  }

  private handleAutoLockChanged(enabled: boolean) {
    this.autoLockEnabled = enabled;
    const text = this.autoLockButton?.list[1] as Phaser.GameObjects.Text | undefined;
    const background = this.autoLockButton?.list[0] as Phaser.GameObjects.Rectangle | undefined;
    text?.setText(enabled ? '自動鎖敵：開' : '自動鎖敵：關');
    background?.setFillStyle(enabled ? 0x117864 : 0x2c3e50);
  }

  public isPointerOverAutoLockButton(pointer: Phaser.Input.Pointer): boolean {
    return this.autoLockButton?.getBounds().contains(pointer.x, pointer.y) ?? false;
  }

  public isPointerOverTooltip(pointer: Phaser.Input.Pointer): boolean {
    if (!this.hoverTooltip?.active || !this.hoverTooltip.visible) return false;
    const bounds = this.hoverTooltip.getBounds();
    return bounds.contains(pointer.x, pointer.y);
  }

  private addUiText(
    x: number,
    y: number,
    text: string | string[],
    style: Phaser.Types.GameObjects.Text.TextStyle = {}
  ): Phaser.GameObjects.Text {
    return createGameText(this, Math.round(x), Math.round(y), text, style);
  }

  private addUiButton(
    x: number,
    y: number,
    label: string,
    onClick: () => void,
    width = 220,
    textStyle: Phaser.Types.GameObjects.Text.TextStyle = {},
    height = 46
  ): Phaser.GameObjects.Container {
    return createMenuButton(this, Math.round(x), Math.round(y), label, onClick, width, textStyle, height);
  }

  public setPlayer(player: Player) {
    this.unbindGameEvents();
    this.clearLevelUpFeedback();
    this.pauseMenu?.destroy();
    this.gameOverMenu?.destroy();
    this.clearMenu?.destroy();
    this.advancementMenu?.destroy();
    this.advancementButton?.destroy();
    this.branchMenu?.destroy();
    this.branchConfirmMenu?.destroy();
    this.branchButton?.destroy();
    this.closeSkillPanel();
    this.hideInventoryPanelImmediately();
    this.closeShopPanel();
    this.hideTooltip();
    this.pauseMenu = undefined;
    this.gameOverMenu = undefined;
    this.clearMenu = undefined;
    this.advancementMenu = undefined;
    this.advancementButton = undefined;
    this.branchMenu = undefined;
    this.branchConfirmMenu = undefined;
    this.branchButton = undefined;
    this.branchPromptShown = false;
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
    this.gameScene.events.on('auto-lock-changed', this.handleAutoLockChanged, this);
    this.gameScene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.hideTooltip, this);
    this.updateHud();
    this.updateAutoLockButton();
    this.scene.bringToTop();
  }

  private createHud() {
    const pauseButton = this.addUiButton(
      CONSTANTS.GAME_WIDTH - 70,
      34,
      '暫停（ESC）',
      () => this.showPauseMenu(),
      132
    );
    pauseButton.setScrollFactor(0);
    pauseButton.setDepth(1001);

    this.autoLockButton = this.addUiButton(
      CONSTANTS.GAME_WIDTH - 230,
      34,
      '自動鎖敵：關',
      () => this.toggleAutoLock(),
      140,
      { fontSize: '14px', padding: { x: 4, y: 6 } },
      42
    ).setScrollFactor(0).setDepth(1001);

    this.artisanToggleButton = this.addUiButton(
      CONSTANTS.GAME_WIDTH - 550,
      34,
      '工匠 (K)',
      () => this.toggleArtisanPanel(),
      92,
      { fontSize: '14px', padding: { x: 5, y: 6 } },
      40
    ).setScrollFactor(0).setDepth(1001);

    this.inventoryToggleButton = this.addUiButton(
      CONSTANTS.GAME_WIDTH - 450,
      34,
      '背包 (B)',
      () => this.toggleInventoryPanel(),
      92,
      { fontSize: '14px', padding: { x: 5, y: 6 } },
      40
    ).setScrollFactor(0).setDepth(1001);

    this.instructionToggleButton = this.addUiButton(
      76, 34, '說明 (H)', () => this.toggleInstructions(), 112,
      { fontSize: '13px', padding: { x: 5, y: 6 } }, 34
    ).setScrollFactor(0).setDepth(1001);

    this.instructionText = this.addUiText(16, 136, [
      '【楓之谷風格 2D 橫向捲軸】',
      '移動：WASD / 方向鍵｜跳躍：W / 空白鍵 / ↑（可二段跳）',
      '下跳：S / ↓ + 跳躍｜攻擊：滑鼠左鍵 / Z',
      '自動鎖敵：Ctrl 切換，瞄準畫面內最近敵人（含 Boss）',
      `翻滾：Shift｜技能：Q ${this.player?.getSkillName('skillOne') ?? '技能一'}｜E ${this.player?.getSkillName('skillTwo') ?? '技能二'}｜C ${this.player?.getSkillName('skillThree') ?? '特色技能'}（Lv.${SECOND_SKILL_UNLOCK_LEVEL}）｜R ${this.player?.getSkillName('ultimate') ?? '大招'}`,
      ...(this.player?.getCharacter().id === 'summoner' ? ['召喚師：讀條完成前或完成後按滑鼠左鍵指定召喚位置'] : []),
      '補給：1 持續回血｜2 瞬間回血｜3 魔力藥水｜4 狂暴藥水｜5 雙倍 EXP 藥水',
      '商店：P｜工匠：K｜背包：B｜傳送門：站在門前按 F｜暫停：ESC'
    ], {
      fontSize: '12px', color: '#ffffff', backgroundColor: '#000000cc',
      padding: { x: 8, y: 6 }, lineSpacing: 2, wordWrap: { width: 470 }
    }).setScrollFactor(0).setDepth(1002).setVisible(false);

    this.shopToggleButton = this.addUiButton(
      CONSTANTS.GAME_WIDTH - 350,
      34,
      '商店 (P)',
      () => this.toggleShopPanel(),
      96,
      { fontSize: '16px', padding: { x: 8, y: 8 } },
      42
    ).setScrollFactor(0).setDepth(1001);

    this.hpText = this.addUiText(CONSTANTS.GAME_WIDTH - 240, 62, '', {
      fontSize: '15px', color: '#ffffff', fontStyle: 'bold',
      backgroundColor: '#000000aa', padding: { x: 6, y: 4 }
    }).setScrollFactor(0).setDepth(1002);
    this.hpBar = this.add.graphics().setScrollFactor(0).setDepth(1001);

    this.mpText = this.addUiText(CONSTANTS.GAME_WIDTH - 240, 103, '', {
      fontSize: '15px', color: '#ffffff', fontStyle: 'bold',
      backgroundColor: '#000000aa', padding: { x: 6, y: 4 }
    }).setScrollFactor(0).setDepth(1002);
    this.mpBar = this.add.graphics().setScrollFactor(0).setDepth(1001);

    this.portraitSlot = createPortraitSlot(
      this, CONSTANTS.GAME_WIDTH - 270, 176, 56,
      this.player!.getCharacter().id, this.player!.getCharacter().primaryColor
    );
    this.portraitSlot.container.setScrollFactor(0).setDepth(1000);
    const initialBranch = this.player!.getBranch();
    const initialClassName = initialBranch
      ? `${this.player!.getCharacter().name}・${initialBranch.name}`
      : this.player!.getCharacter().name;
    this.portraitNameText = this.addUiText(CONSTANTS.GAME_WIDTH - 270, 216, initialClassName, {
      fontSize: '12px', color: '#ffffff', fontStyle: 'bold', stroke: '#000000', strokeThickness: 3
    }).setOrigin(0.5).setScrollFactor(0).setDepth(1000);

    this.levelText = this.addUiText(CONSTANTS.GAME_WIDTH - 16, 148, '', {
      fontSize: '19px',
      color: '#f1c40f',
      fontStyle: 'bold',
      backgroundColor: '#000000aa',
      padding: { x: 10, y: 6 }
    }).setOrigin(1, 0).setScrollFactor(0).setDepth(1000);

    this.goldHudText = this.addUiText(16, 104, '', {
      fontSize: '14px', color: '#f1c40f', fontStyle: 'bold',
      backgroundColor: '#000000aa', padding: { x: 8, y: 5 }
    }).setOrigin(0, 0).setScrollFactor(0).setDepth(1000);

    this.expText = this.addUiText(CONSTANTS.GAME_WIDTH - 16, 200, '', {
      fontSize: '14px',
      color: '#ffffff',
      fontStyle: 'bold'
    }).setOrigin(1, 0.5).setScrollFactor(0).setDepth(1002);
    this.expBar = this.add.graphics().setScrollFactor(0).setDepth(1001);

    this.combatStatusText = this.addUiText(16, 62, '', {
      fontSize: '13px', color: '#ffffff', backgroundColor: '#000000aa',
      padding: { x: 6, y: 6 }
    }).setScrollFactor(0).setDepth(1000);

    this.createInventoryHud();
    this.createInventoryPanel();
    this.createShopPanel();
    this.createArtisanPanel();
  }

  private createInventoryHud() {
    const baseX = 16;
    const baseY = CONSTANTS.GAME_HEIGHT - 12 - SLOT_SIZE;
    this.inventorySlots = QUICK_SLOT_ITEMS.map((itemId, index) => {
      const item = ITEMS[itemId];
      const x = baseX + index * (SLOT_SIZE + SLOT_GAP);
      const background = this.add.rectangle(0, 0, SLOT_SIZE, SLOT_SIZE, 0x000000, 0.7).setOrigin(0, 0);
      const itemColor = UI_ITEM_COLORS[itemId] ?? item.color;
      background.setStrokeStyle(2, UI_ITEM_STROKE_COLORS[itemId] ?? itemColor, 0.9);
      const icon = this.add.graphics();
      drawItemIcon(icon, itemId, SLOT_SIZE / 2, SLOT_SIZE / 2 - 6, 28, itemColor);
      const countText = this.addUiText(SLOT_SIZE - 4, SLOT_SIZE - 3, '0', {
        fontSize: '14px', color: '#ffffff', fontStyle: 'bold', stroke: '#000000', strokeThickness: 3,
        padding: { x: 2, y: 3 }
      }).setOrigin(1, 1);
      const children: Phaser.GameObjects.GameObject[] = [background, icon, countText];
      if (item.hotkey) {
        children.push(this.addUiText(4, 2, item.hotkey, {
          fontSize: '13px', color: '#f1c40f', fontStyle: 'bold', stroke: '#000000', strokeThickness: 3,
          padding: { x: 2, y: 3 }
        }));
      }
      const container = this.add.container(Math.round(x), Math.round(baseY), children).setScrollFactor(0).setDepth(1000);
      background.setInteractive({ useHandCursor: true });
      background.on('pointerover', () => this.showItemTooltip(itemId));
      background.on('pointerout', () => this.hideTooltip());
      background.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        pointer.event.stopPropagation();
        if (pointer.button === 0 && item.consumable) this.player?.useItem(itemId);
      });
      return { itemId, container, background, icon, countText };
    });

    this.messageText = this.addUiText(baseX, baseY - 8, '', {
      fontSize: '15px', color: '#ffeaa7', fontStyle: 'bold', backgroundColor: '#000000cc', padding: { x: 8, y: 4 }
    }).setOrigin(0, 1).setScrollFactor(0).setDepth(1003).setVisible(false);
  }

  private createSkillHud() {
    const controls: Array<{ slot: SkillSlot | 'roll'; x: number; y: number; radius: number }> = [
      { slot: 'basic', x: 708, y: 516, radius: 38 },
      { slot: 'skillOne', x: 625, y: 455, radius: 29 },
      { slot: 'skillTwo', x: 687, y: 414, radius: 29 },
      { slot: 'skillThree', x: 558, y: 478, radius: 29 },
      { slot: 'ultimate', x: 756, y: 455, radius: 29 },
      { slot: 'roll', x: 622, y: 526, radius: 27 }
    ];

    this.skillSlots = controls.map(({ slot, x, y, radius }) => {
      const background = this.add.circle(x, y, radius, slot === 'basic' ? 0x2874a6 : 0x273746, 0.96)
        .setScrollFactor(0).setDepth(1004);
      background.setStrokeStyle(slot === 'basic' ? 3 : 2, slot === 'roll' ? 0xf5b041 : 0x85c1e9, 1);
      const cooldownMask = this.add.circle(x, y, radius - 2, 0x05080c, 0.7)
        .setScrollFactor(0).setDepth(1006).setVisible(false);
      const keyText = this.addUiText(x, y - 12, '', {
        fontSize: slot === 'basic' ? '13px' : '12px', color: '#f1c40f', fontStyle: 'bold'
      }).setOrigin(0.5).setScrollFactor(0).setDepth(1007);
      const nameText = this.addUiText(x, y + 7, '', {
        fontSize: slot === 'basic' ? '14px' : '12px', color: '#ffffff', fontStyle: 'bold'
      }).setOrigin(0.5).setScrollFactor(0).setDepth(1007);
      const cooldownText = this.addUiText(x, y, '', {
        fontSize: '14px', color: '#ffffff', fontStyle: 'bold', stroke: '#000000', strokeThickness: 3
      }).setOrigin(0.5).setScrollFactor(0).setDepth(1008).setVisible(false);

      background.setInteractive({ useHandCursor: true });
      background.on('pointerover', () => this.showSkillTooltip(slot));
      background.on('pointerout', () => this.hideTooltip());
      background.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        pointer.event.stopPropagation();
        if (pointer.button !== 0) return;
        if (slot === 'roll') this.player?.triggerRoll();
        else if (slot === 'basic') this.player?.triggerAttackTowards();
        else if (!this.player?.isSkillUnlocked(slot)) this.toggleSkillPanel();
        else this.player?.activateSkill(slot);
      });
      return { slot, background, cooldownMask, keyText, nameText, cooldownText, x, y, radius };
    });
    this.updateSkillHud();
    this.updateCombatStatusHud();
    this.updateAutoLockButton();
  }

  private updateSkillHud() {
    if (!this.player) return;
    this.skillSlots.forEach(({ slot, background, keyText, nameText, cooldownMask, cooldownText }) => {
      if (slot === 'roll') {
        keyText.setText('Shift');
        nameText.setText('翻滾');
        const remaining = this.player!.getRollCooldownRemaining();
        cooldownMask.setVisible(remaining > 0);
        cooldownText.setText(remaining > 0 ? `${(remaining / 1000).toFixed(1)}` : '').setVisible(remaining > 0);
        keyText.setVisible(remaining <= 0);
        nameText.setVisible(remaining <= 0);
        return;
      }
      const skill = getSkill(this.player!.getClassDefinition(), slot);
      keyText.setText(slot === 'basic' ? '普攻' : slot === 'ultimate' ? 'R' : SKILL_KEYS[slot]);
      const locked = !this.player!.isSkillUnlocked(slot);
      nameText.setText(locked ? `Lv.${SECOND_SKILL_UNLOCK_LEVEL}` : slot === 'basic' ? '攻擊' : skill.name);
      background.setFillStyle(locked ? 0x111820 : slot === 'basic' ? 0x2874a6 : 0x273746, locked ? 0.85 : 0.96);
      keyText.setColor(locked ? '#7f8c8d' : '#f1c40f');
      nameText.setColor(locked ? '#95a5a6' : '#ffffff');
      const remaining = this.player!.getSkillCooldownRemaining(slot);
      cooldownMask.setVisible(remaining > 0);
      cooldownText.setText(remaining > 0 ? `${(remaining / 1000).toFixed(1)}` : '').setVisible(remaining > 0);
      keyText.setVisible(remaining <= 0);
      nameText.setVisible(remaining <= 0);
    });
  }

  // ── 第二技能學習面板 ────────────────────────────────

  private toggleSkillPanel() {
    if (this.skillPanel) this.closeSkillPanel();
    else this.openSkillPanel();
  }

  private handleAutoLockKey(event: KeyboardEvent) {
    if (
      event.repeat || (event.key !== 'Control' && event.code !== 'ControlLeft' && event.code !== 'ControlRight') ||
      this.isUiTextInputFocused()
    ) return;
    this.toggleAutoLock();
  }

  private openSkillPanel() {
    if (!this.player || this.skillPanel) return;
    if (this.isPauseMenuOpen || this.gameOverMenu || this.clearMenu || this.advancementMenu) return;
    this.hideInventoryPanelImmediately();
    this.closeShopPanel();
    this.hideTooltip();

    const player = this.player;
    const skill = getSkill(player.getClassDefinition(), 'skillThree');
    const centerX = CONSTANTS.GAME_WIDTH / 2;
    const centerY = CONSTANTS.GAME_HEIGHT / 2;
    const width = 440;
    const height = 330;
    const top = centerY - height / 2;

    const overlay = this.add.rectangle(centerX, centerY, CONSTANTS.GAME_WIDTH, CONSTANTS.GAME_HEIGHT, 0x000000, 0.5);
    overlay.setInteractive();
    overlay.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
    const background = this.add.rectangle(centerX, centerY, width, height, 0x17202a, 0.98);
    background.setStrokeStyle(3, 0xf1c40f, 1);
    background.setInteractive();
    background.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());

    const title = this.addUiText(centerX, top + 34, `特色技能：${skill.name}`, {
      fontSize: '20px', color: '#f1c40f', fontStyle: 'bold', padding: { x: 8, y: 10 }
    }).setOrigin(0.5);
    const damage = skill.damage > 0 ? `${skill.damage}× 基礎攻擊` : '無直接傷害';
    const body = this.addUiText(centerX - width / 2 + 24, top + 66, [
      `效果：${this.describeSkill(skill)}`,
      `傷害：${damage}`,
      `冷卻：${(skill.cooldown / 1000).toFixed(1)} 秒｜MP ${skill.mpCost}（獨立計算冷卻）`,
      `施放：按 ${SKILL_KEYS.skillThree} 鍵，或點擊圓形技能欄`,
      `解鎖條件：Lv.${SECOND_SKILL_UNLOCK_LEVEL}，並支付 ${SECOND_SKILL_GOLD_COST} 金幣`
    ], {
      fontSize: '15px', color: '#ecf0f1', lineSpacing: 6, padding: { x: 4, y: 6 },
      wordWrap: { width: width - 48 }
    });
    const status = this.addUiText(centerX, top + height - 100, '', {
      fontSize: '16px', color: '#ffffff', fontStyle: 'bold', align: 'center', padding: { x: 6, y: 8 },
      wordWrap: { width: width - 48 }
    }).setOrigin(0.5);

    const learnButton = this.addUiButton(centerX - 100, top + height - 42, '學習技能', () => {
      if (!player.learnSkillThree()) {
        const reason = player.getSkillThreeBlockReason();
        if (reason) this.showMessage(reason);
      }
      this.refreshSkillPanel();
    }, 170, {}, 42);
    const closeButton = this.addUiButton(centerX + 100, top + height - 42, '關閉', () => this.closeSkillPanel(), 170, {}, 42);

    this.skillPanel = this.add.container(0, 0, [overlay, background, title, body, status, learnButton, closeButton])
      .setScrollFactor(0).setDepth(1650);
    this.skillPanelStatus = status;
    this.skillPanelLearnButton = learnButton;
    this.refreshSkillPanel();
  }

  private refreshSkillPanel() {
    if (!this.skillPanel?.active || !this.player || !this.skillPanelStatus?.active) return;
    const reason = this.player.getSkillThreeBlockReason();
    const unlocked = this.player.getSkillThreeUnlocked();
    const label = unlocked ? '目前狀態：已學習' : reason ? `目前狀態：未解鎖｜${reason}` : '目前狀態：可學習';
    this.skillPanelStatus.setText(`${label}\n持有金幣：${this.player.getGold()}`);
    this.skillPanelStatus.setColor(unlocked ? '#82e0aa' : reason ? '#f5b041' : '#f1c40f');
    const learnText = this.skillPanelLearnButton?.list[1] as Phaser.GameObjects.Text | undefined;
    learnText?.setText(unlocked ? '已學習' : '學習技能');
    this.skillPanelLearnButton?.setAlpha(!unlocked && !reason ? 1 : 0.55);
  }

  private closeSkillPanel() {
    this.skillPanel?.destroy();
    this.skillPanel = undefined;
    this.skillPanelStatus = undefined;
    this.skillPanelLearnButton = undefined;
  }

  private updateCombatStatusHud() {
    if (!this.player || !this.combatStatusText) return;
    this.combatStatusText.setText(
      `攻擊 ${Math.round(this.player.getAttackPower())}｜防禦 ${this.player.getDefense()}｜暴擊 ${this.player.getCritRate()}%｜攻速 +${this.player.getAttackSpeedBonus()}%｜狀態 ${this.player.getStatusSummary()}`
    );
  }

  private toggleInstructions() {
    if (this.isPauseMenuOpen || this.inventoryPanelOpen || this.shopPanelOpen || this.artisanPanelOpen || this.gameOverMenu || this.clearMenu) return;
    const visible = !(this.instructionText?.visible ?? false);
    this.instructionText?.setVisible(visible);
    const buttonText = this.instructionToggleButton?.list[1] as Phaser.GameObjects.Text | undefined;
    buttonText?.setText(visible ? '收合 (H)' : '說明 (H)');
  }

  private handleInstructionsKey(event: KeyboardEvent) {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || this.isUiTextInputFocused()) return;
    this.toggleInstructions();
  }

  private updateItemTooltip() {
    if (!this.hoverTooltip?.active) return;
    const itemId = this.hoverTooltip.getData('itemId') as ItemId | undefined;
    const titleText = this.hoverTooltip.getData('itemTitle') as Phaser.GameObjects.Text | undefined;
    if (!itemId || !titleText) return;
    titleText.setText(`${ITEMS[itemId].name} ×${this.player?.getInventory().getCount(itemId) ?? 0}`);
  }

  private showSkillTooltip(slot: SkillSlot | 'roll') {
    if (!this.player) return;
    if (slot === 'roll') {
      this.showTooltip('翻滾', '#f5b041', [
        '傷害：無',
        `冷卻：${(this.player.getRollCooldownDuration() / 1000).toFixed(2)} 秒`,
        '功能：向目前面向快速翻滾並短暫免疫傷害'
      ], { x: 462, y: 248 });
      return;
    }
    const skill = getSkill(this.player.getClassDefinition(), slot);
    const lockedLine = this.player.isSkillUnlocked(slot)
      ? []
      : [`未解鎖：Lv.${SECOND_SKILL_UNLOCK_LEVEL} ＋ ${SECOND_SKILL_GOLD_COST} 金幣（點擊開啟學習面板）`];
    const damage = skill.damage > 0 ? `${skill.damage}× 基礎攻擊` : '無直接傷害';
    const details = [
      `傷害：${damage}`,
      `冷卻：${(skill.cooldown / 1000).toFixed(1)} 秒｜MP ${skill.mpCost}`,
      ...(skill.summon ? [`讀條：${(skill.castTime / 1000).toFixed(1)} 秒｜讀條期間或完成後左鍵選召喚位置`, `召喚屬性：攻擊 ${skill.summon.damageMultiplier}×｜移速 ${skill.summon.speedMultiplier}×｜防禦 ${skill.summon.defenseMultiplier}×｜HP ${skill.summon.healthMultiplier}×`] : []),
      `功能：${this.describeSkill(skill)}`,
      ...lockedLine
    ];
    const tooltipWidth = 320;
    this.showTooltip(skill.name, '#f1c40f', details, {
      x: CONSTANTS.GAME_WIDTH - tooltipWidth - 12,
      y: 248
    });
  }

  private describeSkill(skill: ReturnType<typeof getSkill>): string {
    const descriptions: string[] = [];
    if (skill.summon) {
      const passive = skill.summon.passive;
      if (passive.kind === 'heal-on-hit') descriptions.push(`受擊時 ${(passive.chance * 100).toFixed(0)}% 機率恢復 ${Math.round(passive.healRatio * 100)}% 最大 HP`);
      else if (passive.kind === 'stun-on-attack') descriptions.push(`攻擊時 ${(passive.chance * 100).toFixed(0)}% 機率僵直敵人 ${(passive.duration / 1000).toFixed(1)} 秒`);
      else if (passive.kind === 'low-health-frenzy') descriptions.push(`HP 低於 ${Math.round(passive.threshold * 100)}% 時傷害 +${Math.round(passive.damageBonus * 100)}%、攻速與移速 +${Math.round(passive.speedBonus * 100)}%`);
      else descriptions.push(`攻擊附加灼傷 ${(passive.duration / 1000).toFixed(1)} 秒`);
      return descriptions.join('、');
    }
    if (skill.self?.heal) descriptions.push(`自身恢復 ${skill.self.heal} HP`);
    skill.self?.statuses?.forEach((status) => descriptions.push(`自身${STATUS_META[status.type].label}`));
    skill.actions.forEach((action) => {
      if (action.kind === 'projectile') descriptions.push(action.pierce > 0 ? '發射可穿透敵人的遠程攻擊' : '發射遠程投射物攻擊');
      else if (action.kind === 'arc') descriptions.push(action.dash ? '向前突進並進行近身扇形斬擊' : '進行近身扇形攻擊');
      else descriptions.push(action.maxDistance === 0 ? '以自身為中心施放範圍效果' : '朝瞄準方向施放遠距範圍效果');
      action.onHit?.forEach((status) => {
        const mode = status.type === 'weaken' ? (status.mode === 'defense' ? '（降防）' : '（降攻）') : '';
        descriptions.push(`附加${STATUS_META[status.type].label}${mode}`);
      });
    });
    return descriptions.length ? [...new Set(descriptions)].join('、') : '強化自身戰鬥能力';
  }

  private showItemTooltip(itemId: ItemId, shopItem = false) {
    if (this.inventoryPanelOpen && this.inventoryInfoText) {
      this.showInventoryItemInfo(itemId);
      return;
    }
    const item = ITEMS[itemId];
    const enhanceLevel = item.equipmentSlot ? (this.player?.getEnhanceLevel(itemId) ?? 0) : 0;
    const details = [item.description];
    const stats = item.equipmentStats;
    if (enhanceLevel > 0) details.push(`強化：+${enhanceLevel}`);
    if (stats?.attack !== undefined) {
      const value = enhancedValue(stats.attack, enhanceLevel);
      details.push(enhanceLevel > 0 ? `攻擊加成：+${value}（基礎 ${stats.attack}）` : `攻擊加成：+${value}`);
    }
    if (stats?.defense !== undefined) {
      const value = enhancedValue(stats.defense, enhanceLevel);
      details.push(enhanceLevel > 0 ? `防禦加成：+${value}（基礎 ${stats.defense}）` : `防禦加成：+${value}`);
    }
    if (stats?.maxHp !== undefined) details.push(`最大 HP 加成：+${stats.maxHp}`);
    if (stats?.critRate !== undefined) details.push(`暴擊率加成：+${stats.critRate}%`);
    if (stats?.attackSpeed !== undefined) details.push(`攻速加成：+${stats.attackSpeed}%`);
    const consumable = item.consumable;
    if (consumable?.hp !== undefined) details.push(`立即恢復：${consumable.hp} HP`);
    if (consumable?.mp !== undefined) details.push(`恢復魔力：${consumable.mp} MP`);
    if (consumable?.regen) {
      details.push(`持續恢復：每秒 ${consumable.regen.potency} HP，持續 ${(consumable.regen.duration / 1000).toFixed(1)} 秒`);
    }
    consumable?.statuses?.forEach((status) => {
      details.push(`${STATUS_META[status.type].label}：提升 ${Math.round(status.potency * 100)}%，持續 ${(status.duration / 1000).toFixed(1)} 秒`);
    });
    if (consumable) details.push(`冷卻時間：${(consumable.cooldown / 1000).toFixed(1)} 秒`);
    if (shopItem) details.push(`售價：${SHOP_PRICES[itemId as ShopItemId] ?? 0} 金幣`);
    details.push(`出售價格：${item.sellPrice} 金幣`);
    this.showTooltip(gearDisplayName(itemId, enhanceLevel), RARITY_COLORS[item.rarity], details, undefined, itemId);
  }

  private showTooltip(
    title: string,
    titleColor: string,
    details: string[],
    fixedPosition?: { x: number; y: number },
    itemId?: ItemId
  ) {
    this.hideTooltip();
    const width = 326;
    const titleText = this.addUiText(12, 8, title, {
      fontSize: '15px', color: titleColor, fontStyle: 'bold', padding: { x: 4, y: 6 }
    });
    const bodyText = this.addUiText(12, 34, details, {
      fontSize: '14px', color: '#ffffff', padding: { x: 4, y: 6 }, lineSpacing: 3,
      wordWrap: { width: width - 28 }
    });
    const height = Math.max(70, bodyText.y + bodyText.height + 8);
    const background = this.add.rectangle(0, 0, width, height, 0x17202a, 0.98).setOrigin(0, 0);
    background.setStrokeStyle(2, 0xf1c40f, 1);
    const pointer = this.input.activePointer;
    const x = fixedPosition?.x ?? (pointer.x + 18 + width <= CONSTANTS.GAME_WIDTH
      ? pointer.x + 18
      : pointer.x - width - 18);
    const y = fixedPosition?.y ?? (pointer.y + 18 + height <= CONSTANTS.GAME_HEIGHT
      ? pointer.y + 18
      : pointer.y - height - 18);
    const container = this.add.container(
      Phaser.Math.Clamp(x, 4, CONSTANTS.GAME_WIDTH - width - 4),
      Phaser.Math.Clamp(y, 4, CONSTANTS.GAME_HEIGHT - height - 4),
      [background, titleText, bodyText]
    ).setScrollFactor(0).setDepth(3000);
    container.setPosition(Math.round(container.x), Math.round(container.y));
    container.setSize(width, height);
    if (itemId) {
      container.setData('itemId', itemId);
      container.setData('itemTitle', titleText);
    }
    this.hoverTooltip = container;
  }

  private hideTooltip() {
    this.hoverTooltip?.destroy();
    this.hoverTooltip = undefined;
  }

  private updateInventoryHud() {
    const inventory = this.player?.getInventory();
    if (!inventory) return;
    this.inventorySlots.forEach((slot) => {
      const count = inventory.getCount(slot.itemId);
      slot.countText.setText(String(count));
      slot.container.setAlpha(count > 0 ? 1 : 0.45);
    });
    INVENTORY_ITEMS.forEach((itemId) => this.inventoryItemCounts[itemId]?.setText(String(inventory.getCount(itemId))));
    this.updateInventoryActionStates();
    this.goldHudText?.setText(`金幣：${inventory.getCount('gold')}`);
    this.inventoryGoldText?.setText(`金幣總數：${inventory.getCount('gold')}`);
    this.shopGoldText?.setText(`目前金幣：${inventory.getCount('gold')}`);
    Object.values(SHOP_ITEMS).flat().forEach((itemId: ShopItemId) =>
      this.shopItemCounts[itemId]?.setText(`持有：${inventory.getCount(itemId)}`)
    );
    this.refreshShopSellButtons();
    this.updateItemTooltip();
    this.artisanGoldText?.setText(`目前金幣：${inventory.getCount('gold')}｜強化石：${inventory.getCount('enhance-stone')}`);
    if (this.artisanPanelOpen) this.renderArtisanTab();
  }

  private createInventoryPanel() {
    const panelX = 12;
    const panelY = 12;
    const panelWidth = CONSTANTS.GAME_WIDTH - 24;
    const panelHeight = CONSTANTS.GAME_HEIGHT - 24;
    const centerX = CONSTANTS.GAME_WIDTH / 2;
    const panel = this.add.rectangle(
      panelX + panelWidth / 2,
      panelY + panelHeight / 2,
      panelWidth,
      panelHeight,
      0x17202a,
      0.94
    ).setInteractive();
    panel.setStrokeStyle(3, 0xf1c40f, 1);
    panel.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());

    const title = this.addUiText(centerX, 36, '背包', {
      fontSize: '20px', color: '#f1c40f', fontStyle: 'bold', padding: { x: 10, y: 10 }
    }).setOrigin(0.5);
    this.inventoryGoldText = this.addUiText(44, 82, '', {
      fontSize: '17px', color: '#f1c40f', fontStyle: 'bold', padding: { x: 8, y: 8 }
    }).setOrigin(0, 0.5);
    const closeButton = this.addUiButton(
      CONSTANTS.GAME_WIDTH - 56,
      82,
      '關閉',
      () => this.closeInventoryPanel(),
      74,
      { fontSize: '15px', padding: { x: 8, y: 8 } },
      38
    );
    const filterButtons: Phaser.GameObjects.Container[] = [];
    INVENTORY_FILTERS.forEach((filter, index) => {
      const button = this.addUiButton(centerX - 225 + index * 150, 124, filter.label, () => {
        this.inventoryFilter = filter.id;
        this.inventoryPage = 0;
        this.renderInventoryPage();
      }, 132, { fontSize: '14px', padding: { x: 7, y: 7 } }, 38);
      button.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
      button.on('pointerout', () => {
        (button.list[0] as Phaser.GameObjects.Rectangle).setFillStyle(
          this.inventoryFilter === filter.id ? 0x117864 : 0x2c3e50
        );
      });
      this.inventoryFilterButtons[filter.id] = button;
      filterButtons.push(button);
    });

    this.inventoryPreviousButton = this.addUiButton(326, 462, '上一頁', () => {
      this.inventoryPage = Math.max(0, this.inventoryPage - 1);
      this.renderInventoryPage();
    }, 94, { fontSize: '13px', padding: { x: 4, y: 5 } }, 32);
    this.inventoryNextButton = this.addUiButton(474, 462, '下一頁', () => {
      this.inventoryPage += 1;
      this.renderInventoryPage();
    }, 94, { fontSize: '13px', padding: { x: 4, y: 5 } }, 32);
    this.inventoryPreviousButton.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
    this.inventoryNextButton.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
    this.inventoryPageText = this.addUiText(centerX, 462, '', {
      fontSize: '13px', color: '#ffffff', fontStyle: 'bold', padding: { x: 4, y: 5 }
    }).setOrigin(0.5);

    this.inventoryInfoBackground = this.add.rectangle(centerX, 536, panelWidth - 36, 54, 0x101820, 0.98);
    this.inventoryInfoBackground.setStrokeStyle(1, 0x607d8b, 1);
    this.inventoryInfoText = this.addUiText(panelX + 36, 516, '將滑鼠移至物品可查看說明。', {
      fontSize: '13px', color: '#ecf0f1', padding: { x: 4, y: 4 },
      wordWrap: { width: panelWidth - 68 }, lineSpacing: 2
    });
    this.inventoryRows = this.add.container(0, 0);

    panel.setDepth(1);
    this.inventoryPanel = this.add.container(Math.round(panelX), Math.round(panelY), [
      panel, title, this.inventoryGoldText, closeButton, ...filterButtons,
      this.inventoryPreviousButton, this.inventoryPageText, this.inventoryNextButton,
      this.inventoryInfoBackground, this.inventoryInfoText, this.inventoryRows
    ]);
    this.inventoryPanel.setScrollFactor(0).setDepth(INVENTORY_PANEL_DEPTH).setY(this.inventoryDrawerY(true)).setVisible(false);
    this.inventoryFilter = 'all';
    this.inventoryPage = 0;
    this.renderInventoryPage();
    this.updateInventoryHud();
  }

  private getFilteredInventoryEntries(): InventoryEntry[] {
    const baseEntries: InventoryEntry[] = (this.inventoryFilter === 'all'
      ? INVENTORY_ITEMS
      : INVENTORY_ITEMS.filter((itemId) => {
          const item = ITEMS[itemId];
          if (this.inventoryFilter === 'consumables') return item.category === 'consumable';
          if (this.inventoryFilter === 'equipment') return item.category === 'equipment';
          return item.category === 'material' || item.category === 'loot';
        })
    ).map((itemId) => ({ kind: 'item', itemId }));

    if (this.inventoryFilter === 'all' || this.inventoryFilter === 'equipment') {
      const gearEntries: InventoryEntry[] = (this.player?.getGearList() ?? []).map((gear) => ({
        kind: 'gear',
        uid: gear.uid
      }));
      return [...baseEntries, ...gearEntries];
    }
    return baseEntries;
  }

  private renderInventoryPage() {
    const inventoryRows = this.inventoryRows;
    if (!inventoryRows) return;
    inventoryRows.removeAll(true);
    this.inventoryItemCounts = {};
    this.inventoryActionTexts = {};
    this.inventoryActionViews = {};
    this.inventoryGearActionTexts = {};

    const filteredEntries = this.getFilteredInventoryEntries();
    const pageCount = Math.max(1, Math.ceil(filteredEntries.length / INVENTORY_PAGE_SIZE));
    this.inventoryPage = Phaser.Math.Clamp(this.inventoryPage, 0, pageCount - 1);
    const pageEntries = filteredEntries.slice(
      this.inventoryPage * INVENTORY_PAGE_SIZE,
      (this.inventoryPage + 1) * INVENTORY_PAGE_SIZE
    );

    pageEntries.forEach((entry, index) => {
      const column = index % 2;
      const row = Math.floor(index / 2);
      const cardX = 210 + column * 380;
      const rowY = 184 + row * 54;
      if (entry.kind === 'gear') {
        this.renderGearRow(inventoryRows, entry.uid, cardX, rowY);
        return;
      }
      const itemId = entry.itemId;
      const item = ITEMS[itemId];
      const enhanceLevel = item.equipmentSlot ? (this.player?.getEnhanceLevel(itemId) ?? 0) : 0;
      const itemColor = UI_ITEM_COLORS[itemId] ?? item.color;
      const background = this.add.rectangle(cardX, rowY, 366, 48, 0x263746, 1);
      background.setStrokeStyle(1, UI_ITEM_STROKE_COLORS[itemId] ?? itemColor, 0.9);
      const icon = this.add.graphics();
      drawItemIcon(icon, itemId, cardX - 160, rowY, 24, itemColor);
      const name = this.addUiText(cardX - 140, rowY - 21, gearDisplayName(itemId, enhanceLevel), {
        fontSize: '14px', color: RARITY_COLORS[item.rarity], fontStyle: 'bold', padding: { x: 5, y: 5 }
      });
      const countText = this.addUiText(cardX + 22, rowY, '0', {
        fontSize: '14px', color: '#ffffff', fontStyle: 'bold', align: 'right', padding: { x: 4, y: 5 }
      }).setOrigin(1, 0.5);
      this.inventoryItemCounts[itemId] = countText;

      background.setInteractive({ useHandCursor: true });
      background.on('pointerover', () => this.showInventoryItemInfo(itemId));
      background.on('pointerout', () => this.inventoryInfoText?.setText('將滑鼠移至物品可查看說明。'));
      background.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());

      const actionViews: InventoryActionView[] = [];
      let useButton: Phaser.GameObjects.Container | undefined;
      if (item.consumable) {
        useButton = this.addUiButton(cardX + 72, rowY, '使用', () => {
          this.player?.useItem(itemId);
        }, 58, { fontSize: '13px', padding: { x: 3, y: 4 } }, 30);
        useButton.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
        actionViews.push({ button: useButton, background: useButton.list[0] as Phaser.GameObjects.Rectangle });
      }

      const actionLabel = item.equipmentSlot
        ? (this.player?.isEquipped(itemId) ? '卸下' : '裝備')
        : '全部出售';
      const actionButton = this.addUiButton(cardX + (item.consumable ? 143 : item.equipmentSlot ? 98 : 126), rowY, actionLabel, () => {
        if (!this.player) return;
        if (item.equipmentSlot) {
          const success = this.player.isEquipped(itemId)
            ? this.player.unequipItem(item.equipmentSlot)
            : this.player.equipItem(itemId);
          if (!success) this.showMessage('背包中沒有此裝備');
          else this.showMessage(`${this.player.isEquipped(itemId) ? '已裝備' : '已卸下'}：${item.name}`);
          this.refreshInventoryActions();
          this.updateHud();
        } else {
          const amount = this.player.getInventory().getCount(itemId);
          if (!this.player.sellItem(itemId, amount)) this.showMessage('沒有可出售的道具');
          else this.showMessage(`出售 ${item.name} ×${amount}，獲得 ${item.sellPrice * amount} 金幣`);
        }
      }, item.equipmentSlot ? 62 : 86, { fontSize: '13px', padding: { x: 3, y: 4 } }, 30);
      actionButton.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
      this.inventoryActionTexts[itemId] = actionButton.list[1] as Phaser.GameObjects.Text;
      actionViews.push({ button: actionButton, background: actionButton.list[0] as Phaser.GameObjects.Rectangle });

      let sellButton: Phaser.GameObjects.Container | undefined;
      if (item.equipmentSlot) {
        sellButton = this.addUiButton(cardX + 158, rowY, '出售', () => {
          if (this.player?.sellItem(itemId)) this.showMessage(`出售 ${item.name}，獲得 ${item.sellPrice} 金幣`);
          else this.showMessage('裝備中的物品不可出售');
        }, 54, { fontSize: '13px', padding: { x: 3, y: 4 } }, 30);
        sellButton.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
        actionViews.push({ button: sellButton, background: sellButton.list[0] as Phaser.GameObjects.Rectangle });
      }

      inventoryRows.add([
        background, icon, name, countText,
        ...(useButton ? [useButton] : []), actionButton,
        ...(sellButton ? [sellButton] : [])
      ]);
      this.inventoryActionViews[itemId] = actionViews;
    });

    this.inventoryPageText?.setText(`${this.inventoryPage + 1} / ${pageCount}`);
    this.setInventoryNavigationButton(this.inventoryPreviousButton, this.inventoryPage > 0);
    this.setInventoryNavigationButton(this.inventoryNextButton, this.inventoryPage < pageCount - 1);
    this.inventoryInfoText?.setText('將滑鼠移至物品可查看說明。');
    INVENTORY_FILTERS.forEach(({ id }) => {
      const button = this.inventoryFilterButtons[id];
      const buttonBackground = button?.list[0] as Phaser.GameObjects.Rectangle | undefined;
      buttonBackground?.setFillStyle(id === this.inventoryFilter ? 0x117864 : 0x2c3e50);
    });
    this.updateInventoryActionStates();
  }

  private renderGearRow(
    inventoryRows: Phaser.GameObjects.Container,
    uid: GearKey,
    cardX: number,
    rowY: number
  ) {
    const gear = this.player?.getGear(uid);
    if (!gear) return;
    const item = ITEMS[gear.itemId];
    const rarity = gearRarityOf(gear.affixes);
    const itemColor = item.color;
    const background = this.add.rectangle(cardX, rowY, 366, 48, 0x263746, 1);
    background.setStrokeStyle(1, itemColor, 0.95);
    const icon = this.add.graphics();
    drawItemIcon(icon, gear.itemId, cardX - 160, rowY, 24, itemColor);
    const displayName = gearDisplayName(gear.itemId, gear.enhanceLevel);
    const name = this.addUiText(cardX - 140, rowY - 21, displayName, {
      fontSize: '14px', color: RARITY_COLORS[rarity], fontStyle: 'bold', padding: { x: 5, y: 5 }
    });
    const affixSummary = gear.affixes.length > 0 ? gear.affixes.map(formatAffix).join('・') : '無詞綴';
    const subText = this.addUiText(cardX - 140, rowY + 3, affixSummary, {
      fontSize: '11px', color: '#82e0aa', padding: { x: 5, y: 1 }
    });

    background.setInteractive({ useHandCursor: true });
    background.on('pointerover', () => this.showInventoryGearInfo(uid));
    background.on('pointerout', () => this.inventoryInfoText?.setText('將滑鼠移至物品可查看說明。'));
    background.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());

    const equipped = this.player?.isGearEquipped(uid) ?? false;
    const actionButton = this.addUiButton(cardX + 98, rowY, equipped ? '卸下' : '裝備', () => {
      if (!this.player || !item.equipmentSlot) return;
      const success = this.player.isGearEquipped(uid)
        ? this.player.unequipItem(item.equipmentSlot)
        : this.player.equipGear(uid);
      if (success) this.showMessage(`${this.player.isGearEquipped(uid) ? '已裝備' : '已卸下'}：${displayName}`);
      this.refreshInventoryActions();
      this.updateHud();
    }, 62, { fontSize: '13px', padding: { x: 3, y: 4 } }, 30);
    actionButton.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
    this.inventoryGearActionTexts[uid] = actionButton.list[1] as Phaser.GameObjects.Text;

    const sellButton = this.addUiButton(cardX + 158, rowY, '出售', () => {
      if (!this.player) return;
      const price = gearSellPrice(gear.itemId, gear.enhanceLevel, gear.affixes);
      if (this.player.sellGear(uid)) {
        this.showMessage(`出售 ${displayName}，獲得 ${price} 金幣`);
        this.renderInventoryPage();
        this.updateHud();
      } else {
        this.showMessage('裝備中的物品不可出售');
      }
    }, 54, { fontSize: '13px', padding: { x: 3, y: 4 } }, 30);
    sellButton.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());

    inventoryRows.add([background, icon, name, subText, actionButton, sellButton]);
  }

  private showInventoryItemInfo(itemId: ItemId) {
    const item = ITEMS[itemId];
    const count = this.player?.getInventory().getCount(itemId) ?? 0;
    const enhanceLevel = item.equipmentSlot ? (this.player?.getEnhanceLevel(itemId) ?? 0) : 0;
    const stats = item.equipmentStats;
    const bonuses = [
      enhanceLevel > 0 ? `強化 +${enhanceLevel}` : '',
      stats?.attack !== undefined ? `攻擊 +${enhancedValue(stats.attack, enhanceLevel)}` : '',
      stats?.defense !== undefined ? `防禦 +${enhancedValue(stats.defense, enhanceLevel)}` : '',
      stats?.maxHp !== undefined ? `最大 HP +${stats.maxHp}` : '',
      stats?.critRate !== undefined ? `暴擊率 +${stats.critRate}%` : '',
      stats?.attackSpeed !== undefined ? `攻速 +${stats.attackSpeed}%` : ''
    ].filter(Boolean);
    this.inventoryInfoText?.setText(
      `${gearDisplayName(itemId, enhanceLevel)} ×${count}｜${item.description}${bonuses.length ? `｜${bonuses.join('、')}` : ''}｜出售 ${item.sellPrice} 金幣`
    );
  }

  private showInventoryGearInfo(uid: GearKey) {
    const gear = this.player?.getGear(uid);
    if (!gear) return;
    const lines = describeGearLines(gear.itemId, gear.enhanceLevel, gear.affixes);
    const price = gearSellPrice(gear.itemId, gear.enhanceLevel, gear.affixes);
    this.inventoryInfoText?.setText(
      `${gearDisplayName(gear.itemId, gear.enhanceLevel)}｜${lines.join('｜')}｜出售 ${price} 金幣`
    );
  }

  private showGearTooltip(uid: GearKey) {
    const gear = this.player?.getGear(uid);
    if (!gear) return;
    const lines = describeGearLines(gear.itemId, gear.enhanceLevel, gear.affixes);
    lines.push(`出售價格：${gearSellPrice(gear.itemId, gear.enhanceLevel, gear.affixes)} 金幣`);
    this.showTooltip(gearDisplayName(gear.itemId, gear.enhanceLevel), RARITY_COLORS[gearRarityOf(gear.affixes)], lines);
  }

  private updateInventoryActionStates() {
    const inventory = this.player?.getInventory();
    if (!inventory) return;
    Object.entries(this.inventoryActionViews).forEach(([itemId, views]) => {
      const enabled = inventory.getCount(itemId as ItemId) > 0;
      views?.forEach(({ button, background }) => {
        if (enabled) button.setInteractive({ useHandCursor: true });
        else button.disableInteractive();
        button.setAlpha(enabled ? 1 : 0.46);
        background.setFillStyle(enabled ? 0x2c3e50 : 0x55585b);
        const label = button.list[1] as Phaser.GameObjects.Text;
        label.setColor(enabled ? '#ffffff' : '#a0a0a0');
      });
    });
  }

  private setInventoryNavigationButton(button: Phaser.GameObjects.Container | undefined, enabled: boolean) {
    if (!button) return;
    if (enabled) button.setInteractive({ useHandCursor: true });
    else button.disableInteractive();
    button.setAlpha(enabled ? 1 : 0.45);
  }

  private toggleInventoryPanel() {
    if (this.shopPanelOpen || this.artisanPanelOpen || this.isPauseMenuOpen || this.advancementMenu || this.gameOverMenu || this.clearMenu) return;
    if (this.inventoryPanelOpen) {
      this.closeInventoryPanel();
      return;
    }
    this.closeShopPanel();
    this.closeArtisanPanel();
    this.gameScene?.pauseGame();
    this.inventoryPanelOpen = true;
    this.inventoryPanel?.setVisible(true);
    const panel = this.inventoryPanel;
    if (!panel) return;
    this.tweens.killTweensOf(panel);
    panel.setY(this.inventoryDrawerY(true));
    this.tweens.add({
      targets: panel,
      y: this.inventoryDrawerY(false),
      duration: 220,
      ease: 'Cubic.Out'
    });
    if (this.inventoryToggleButton) (this.inventoryToggleButton.list[1] as Phaser.GameObjects.Text).setText('背包 (B)');
    this.scene.bringToTop();
  }

  private closeInventoryPanel(animate = true) {
    const wasOpen = this.inventoryPanelOpen;
    this.inventoryPanelOpen = false;
    if (this.inventoryPanel) {
      this.tweens.killTweensOf(this.inventoryPanel);
      if (animate && wasOpen && this.scene.isActive()) {
        this.tweens.add({
          targets: this.inventoryPanel,
          y: this.inventoryDrawerY(true),
          duration: 180,
          ease: 'Cubic.In',
          onComplete: () => {
            if (!this.inventoryPanelOpen) {
              this.inventoryPanel?.setVisible(false);
              this.inventoryPanel?.setY(this.inventoryDrawerY(true));
            }
          }
        });
      } else {
        this.inventoryPanel.setY(this.inventoryDrawerY(true));
        this.inventoryPanel.setVisible(false);
      }
    }
    if (this.inventoryToggleButton) (this.inventoryToggleButton.list[1] as Phaser.GameObjects.Text).setText('背包 (B)');
    this.hideTooltip();
    if (wasOpen && !this.shopPanelOpen && !this.artisanPanelOpen && !this.isPauseMenuOpen && !this.advancementMenu && !this.gameOverMenu && !this.clearMenu) {
      this.gameScene?.resumeGame();
    }
  }

  private hideInventoryPanelImmediately() {
    this.inventoryPanelOpen = false;
    if (this.inventoryPanel) {
      this.tweens.killTweensOf(this.inventoryPanel);
      this.inventoryPanel.setY(this.inventoryDrawerY(true)).setVisible(false);
    }
    if (this.inventoryToggleButton) (this.inventoryToggleButton.list[1] as Phaser.GameObjects.Text).setText('背包 (B)');
    this.hideTooltip();
    if (!this.shopPanelOpen && !this.artisanPanelOpen && !this.isPauseMenuOpen && !this.advancementMenu && !this.gameOverMenu && !this.clearMenu) {
      this.gameScene?.resumeGame();
    }
  }

  private inventoryDrawerY(closed: boolean): number {
    return closed ? CONSTANTS.GAME_HEIGHT + 8 : 0;
  }

  private handleInventoryKey(event: KeyboardEvent) {
    if (event.repeat) return;
    this.closeSkillPanel();
    this.toggleInventoryPanel();
  }

  private handleShopKey(event: KeyboardEvent) {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || this.isUiTextInputFocused()) return;
    this.toggleShopPanel();
  }

  private isUiTextInputFocused(): boolean {
    const activeElement = document.activeElement;
    return activeElement instanceof HTMLInputElement || activeElement instanceof HTMLTextAreaElement ||
      activeElement instanceof HTMLSelectElement ||
      (activeElement instanceof HTMLElement && activeElement.isContentEditable);
  }

  private createShopPanel() {
    const centerX = CONSTANTS.GAME_WIDTH / 2;
    const centerY = CONSTANTS.GAME_HEIGHT / 2;
    const overlay = this.add.rectangle(centerX, centerY, CONSTANTS.GAME_WIDTH, CONSTANTS.GAME_HEIGHT, 0x000000, 0.6)
      .setInteractive();
    overlay.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
    const panel = this.add.rectangle(centerX, centerY, 650, 500, 0x17202a, 0.98);
    panel.setStrokeStyle(3, 0xf1c40f, 1);

    const title = this.addUiText(centerX, centerY - 224, '冒險商店', {
      fontSize: '20px', color: '#f1c40f', fontStyle: 'bold', padding: { x: 10, y: 10 }
    }).setOrigin(0.5);
    this.shopGoldText = this.addUiText(centerX - 294, centerY - 181, '', {
      fontSize: '17px', color: '#f1c40f', fontStyle: 'bold', padding: { x: 8, y: 8 }
    }).setOrigin(0, 0.5);
    const closeButton = this.addUiButton(
      centerX + 280,
      centerY - 224,
      '關閉',
      () => this.closeShopPanel(),
      76,
      { fontSize: '15px', padding: { x: 8, y: 8 } },
      38
    );
    const openArtisanButton = this.addUiButton(
      centerX - 240,
      centerY - 224,
      '前往工匠',
      () => {
        this.closeShopPanel();
        this.toggleArtisanPanel();
      },
      100,
      { fontSize: '14px', padding: { x: 6, y: 6 } },
      38
    );

    const categories = SHOP_CATEGORIES.map((category, index) => {
      const button = this.addUiButton(centerX - 225 + index * 150, centerY - 139, category.label, () => {
        this.shopCategory = category.id;
        this.shopPage = 0;
        this.updateShopCategoryButtons();
        this.renderShopCategory();
      }, 132, { fontSize: '14px', padding: { x: 7, y: 7 } }, 38);
      button.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
      return button;
    });
    this.shopCategoryButtons = categories;
    this.shopBuyModeButton = this.addUiButton(centerX - 74, centerY - 94, '購買', () => this.setShopMode('buy'), 132, {}, 36);
    this.shopSellModeButton = this.addUiButton(centerX + 74, centerY - 94, '售出', () => this.setShopMode('sell'), 132, {}, 36);
    this.shopBuyModeButton.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
    this.shopSellModeButton.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
    this.shopPreviousButton = this.addUiButton(centerX - 122, centerY + 207, '上一頁', () => {
      this.shopPage = Math.max(0, this.shopPage - 1);
      this.renderShopCategory();
    }, 96, { fontSize: '13px', padding: { x: 4, y: 5 } }, 32);
    this.shopNextButton = this.addUiButton(centerX + 122, centerY + 207, '下一頁', () => {
      this.shopPage += 1;
      this.renderShopCategory();
    }, 96, { fontSize: '13px', padding: { x: 4, y: 5 } }, 32);
    this.shopPreviousButton.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
    this.shopNextButton.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
    this.shopPageText = this.addUiText(centerX, centerY + 207, '', {
      fontSize: '13px', color: '#ffffff', fontStyle: 'bold', padding: { x: 4, y: 5 }
    }).setOrigin(0.5);
    this.shopContent = this.add.container(0, 0);
    this.shopCategory = 'consumables';
    this.shopMode = 'buy';
    this.shopPage = 0;
    this.shopPanel = this.add.container(0, 0, [
      overlay, panel, title, this.shopGoldText, closeButton, openArtisanButton, ...categories,
      this.shopBuyModeButton, this.shopSellModeButton,
      this.shopPreviousButton, this.shopPageText, this.shopNextButton, this.shopContent
    ]);
    this.shopPanel.setScrollFactor(0).setDepth(SHOP_PANEL_DEPTH).setVisible(false);
    this.updateShopCategoryButtons();
    (this.shopBuyModeButton.list[0] as Phaser.GameObjects.Rectangle).setFillStyle(0x117864);
    (this.shopSellModeButton.list[0] as Phaser.GameObjects.Rectangle).setFillStyle(0x2c3e50);
    this.renderShopCategory();
    this.updateInventoryHud();
  }

  private renderShopCategory() {
    if (!this.shopContent) return;
    this.hideTooltip();
    this.shopContent.removeAll(true);
    this.shopItemCounts = {};
    this.shopSellButtons = {};
    const centerX = CONSTANTS.GAME_WIDTH / 2;
    const centerY = CONSTANTS.GAME_HEIGHT / 2;
    const itemIds = this.shopMode === 'buy'
      ? SHOP_ITEMS[this.shopCategory]
      : SHOP_SELLABLE_ITEMS.filter((itemId) => {
          const item = ITEMS[itemId];
          if (this.shopCategory === 'consumables') return item.category === 'consumable';
          if (this.shopCategory === 'weapons') return item.equipmentSlot === 'weapon';
          if (this.shopCategory === 'armor') return item.category === 'equipment' && item.equipmentSlot !== 'weapon';
          return item.category === 'material' || item.category === 'loot';
        });
    const pageCount = Math.max(1, Math.ceil(itemIds.length / SHOP_PAGE_SIZE));
    this.shopPage = Phaser.Math.Clamp(this.shopPage, 0, pageCount - 1);
    const pageItems = itemIds.slice(this.shopPage * SHOP_PAGE_SIZE, (this.shopPage + 1) * SHOP_PAGE_SIZE);

    pageItems.forEach((itemId, index) => {
      const item = ITEMS[itemId];
      const rowY = centerY - 34 + index * 60;
      const background = this.add.rectangle(centerX, rowY, 606, 66, 0x263746, 1);
      background.setStrokeStyle(1, item.color, 0.9);
      const icon = this.add.graphics();
      drawItemIcon(icon, itemId, centerX - 274, rowY, 30);
      const name = this.addUiText(centerX - 248, rowY - 20, item.name, {
        fontSize: '15px', color: RARITY_COLORS[item.rarity], fontStyle: 'bold', padding: { x: 6, y: 6 }
      });
      const count = this.addUiText(centerX + 62, rowY, '', {
        fontSize: '14px', color: '#aed6f1', padding: { x: 6, y: 6 }
      }).setOrigin(0, 0.5);
      this.shopItemCounts[itemId] = count;
      count.setText(`持有：${this.player?.getInventory().getCount(itemId) ?? 0}`);
      background.setInteractive({ useHandCursor: true });
      background.on('pointerover', () => this.showItemTooltip(itemId, this.shopMode === 'buy'));
      background.on('pointerout', () => this.hideTooltip());
      background.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
      const actionButton = this.shopMode === 'buy'
        ? this.addUiButton(
            centerX + 222,
            rowY,
            `購買 ${SHOP_PRICES[itemId] ?? 0} 金幣`,
            () => this.buyShopItem(itemId),
            124,
            { fontSize: '14px', padding: { x: 7, y: 8 } },
            38
          )
        : this.addUiButton(
            centerX + 222,
            rowY,
            '全部出售',
            () => this.sellShopItem(itemId),
            124,
            { fontSize: '14px', padding: { x: 7, y: 8 } },
            38
          );
      actionButton.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
      if (this.shopMode === 'sell') this.shopSellButtons[itemId] = actionButton;
      this.shopContent?.add([background, icon, name, count, actionButton]);
    });

    this.shopPageText?.setText(`${this.shopPage + 1} / ${pageCount}`);
    this.setInventoryNavigationButton(this.shopPreviousButton, this.shopPage > 0);
    this.setInventoryNavigationButton(this.shopNextButton, this.shopPage < pageCount - 1);
    this.updateShopCategoryButtons();
    this.refreshShopSellButtons();
    this.updateInventoryHud();
  }

  private setShopMode(mode: 'buy' | 'sell') {
    if (this.shopMode === mode) return;
    this.shopMode = mode;
    this.shopPage = 0;
    const buyBackground = this.shopBuyModeButton?.list[0] as Phaser.GameObjects.Rectangle | undefined;
    const sellBackground = this.shopSellModeButton?.list[0] as Phaser.GameObjects.Rectangle | undefined;
    buyBackground?.setFillStyle(mode === 'buy' ? 0x117864 : 0x2c3e50);
    sellBackground?.setFillStyle(mode === 'sell' ? 0x117864 : 0x2c3e50);
    this.renderShopCategory();
  }

  private updateShopCategoryButtons() {
    this.shopCategoryButtons.forEach((button, index) => {
      const background = button.list[0] as Phaser.GameObjects.Rectangle;
      background.setFillStyle(SHOP_CATEGORIES[index]?.id === this.shopCategory ? 0x117864 : 0x2c3e50);
    });
  }

  private sellShopItem(itemId: ShopItemId) {
    const inventory = this.player?.getInventory();
    const owned = inventory?.getCount(itemId) ?? 0;
    const amount = Math.max(0, owned - (this.player?.isEquipped(itemId) ? 1 : 0));
    if (amount <= 0) {
      this.showMessage('沒有可出售的道具');
      return;
    }
    if (!this.player?.sellItem(itemId, amount)) {
      this.showMessage(this.player?.isEquipped(itemId) ? '裝備中的物品不可出售' : '出售失敗');
      return;
    }
    this.showMessage(`出售 ${ITEMS[itemId].name} ×${amount}，獲得 ${ITEMS[itemId].sellPrice * amount} 金幣`);
  }

  private refreshShopSellButtons() {
    const inventory = this.player?.getInventory();
    if (!inventory) return;
    Object.entries(this.shopSellButtons).forEach(([rawItemId, button]) => {
      const itemId = rawItemId as ShopItemId;
      const owned = inventory.getCount(itemId);
      const equipped = this.player?.isEquipped(itemId) ?? false;
      const sellableCount = Math.max(0, owned - (equipped ? 1 : 0));
      const enabled = sellableCount > 0;
      if (enabled) button?.setInteractive({ useHandCursor: true });
      else button?.disableInteractive();
      button?.setAlpha(enabled ? 1 : 0.46);
      const background = button?.list[0] as Phaser.GameObjects.Rectangle | undefined;
      background?.setFillStyle(enabled ? 0x2c3e50 : 0x55585b);
      const label = button?.list[1] as Phaser.GameObjects.Text | undefined;
      label?.setText(`售出 ×${sellableCount}`).setColor(enabled ? '#ffffff' : '#a0a0a0');
      if (this.shopItemCounts[itemId]) {
        this.shopItemCounts[itemId]?.setText(`持有：${owned}${equipped ? '（裝備中保留 1）' : ''}`);
      }
    });
  }

  private toggleShopPanel() {
    if (this.shopPanelOpen) {
      this.closeShopPanel();
      return;
    }
    if (this.isPauseMenuOpen || this.advancementMenu || this.gameOverMenu || this.clearMenu) return;
    this.hideInventoryPanelImmediately();
    this.closeArtisanPanel();
    this.gameScene?.pauseGame();
    this.shopPanelOpen = true;
    this.shopPanel?.setVisible(true);
    this.scene.bringToTop();
  }

  private closeShopPanel() {
    const wasOpen = this.shopPanelOpen;
    this.shopPanelOpen = false;
    this.shopPanel?.setVisible(false);
    this.hideTooltip();
    if (wasOpen && !this.inventoryPanelOpen && !this.artisanPanelOpen && !this.isPauseMenuOpen && !this.advancementMenu && !this.gameOverMenu && !this.clearMenu) {
      this.gameScene?.resumeGame();
    }
  }

  private buyShopItem(itemId: ItemId) {
    const inventory = this.player?.getInventory();
    const price = SHOP_PRICES[itemId];
    if (price === undefined || !inventory || !inventory.has('gold', price)) {
      this.showMessage('金幣不足');
      return;
    }
    if (!inventory.remove('gold', price)) {
      this.showMessage('金幣不足');
      return;
    }
    inventory.add(itemId, 1);
    this.showMessage(`購買成功：${ITEMS[itemId].name}`);
  }

  private handleArtisanKey(event: KeyboardEvent) {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || this.isUiTextInputFocused()) return;
    this.toggleArtisanPanel();
  }

  private createArtisanPanel() {
    const centerX = CONSTANTS.GAME_WIDTH / 2;
    const centerY = CONSTANTS.GAME_HEIGHT / 2;
    const overlay = this.add.rectangle(centerX, centerY, CONSTANTS.GAME_WIDTH, CONSTANTS.GAME_HEIGHT, 0x000000, 0.6)
      .setInteractive();
    overlay.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
    const panel = this.add.rectangle(centerX, centerY, 650, 500, 0x17202a, 0.98);
    panel.setStrokeStyle(3, 0xe67e22, 1);

    const title = this.addUiText(centerX, centerY - 224, '工匠工坊', {
      fontSize: '20px', color: '#f39c12', fontStyle: 'bold', padding: { x: 10, y: 10 }
    }).setOrigin(0.5);
    this.artisanGoldText = this.addUiText(centerX - 294, centerY - 181, '', {
      fontSize: '15px', color: '#f1c40f', fontStyle: 'bold', padding: { x: 8, y: 8 }
    }).setOrigin(0, 0.5);
    const closeButton = this.addUiButton(
      centerX + 280, centerY - 224, '關閉', () => this.closeArtisanPanel(),
      76, { fontSize: '15px', padding: { x: 8, y: 8 } }, 38
    );

    const tabs: Array<{ id: ArtisanTab; label: string }> = [
      { id: 'enhance', label: '強化裝備' },
      { id: 'craft', label: '打造新裝備' }
    ];
    this.artisanTabButtons = {};
    const tabButtons = tabs.map((tab, index) => {
      const button = this.addUiButton(centerX - 110 + index * 220, centerY - 139, tab.label, () => {
        this.artisanTab = tab.id;
        this.artisanPage = 0;
        this.renderArtisanTab();
      }, 190, { fontSize: '15px', padding: { x: 7, y: 7 } }, 38);
      button.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
      this.artisanTabButtons[tab.id] = button;
      return button;
    });

    this.artisanPrevButton = this.addUiButton(centerX - 122, centerY + 207, '上一頁', () => {
      this.artisanPage = Math.max(0, this.artisanPage - 1);
      this.renderArtisanTab();
    }, 96, { fontSize: '13px', padding: { x: 4, y: 5 } }, 32);
    this.artisanNextButton = this.addUiButton(centerX + 122, centerY + 207, '下一頁', () => {
      this.artisanPage += 1;
      this.renderArtisanTab();
    }, 96, { fontSize: '13px', padding: { x: 4, y: 5 } }, 32);
    this.artisanPrevButton.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
    this.artisanNextButton.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
    this.artisanPageText = this.addUiText(centerX, centerY + 207, '', {
      fontSize: '13px', color: '#ffffff', fontStyle: 'bold', padding: { x: 4, y: 5 }
    }).setOrigin(0.5);
    this.artisanContent = this.add.container(0, 0);
    this.artisanPanel = this.add.container(0, 0, [
      overlay, panel, title, this.artisanGoldText, closeButton, ...tabButtons,
      this.artisanPrevButton, this.artisanPageText, this.artisanNextButton, this.artisanContent
    ]);
    this.artisanPanel.setScrollFactor(0).setDepth(ARTISAN_PANEL_DEPTH).setVisible(false);
    this.renderArtisanTab();
  }

  private toggleArtisanPanel() {
    if (this.artisanPanelOpen) {
      this.closeArtisanPanel();
      return;
    }
    if (this.isPauseMenuOpen || this.advancementMenu || this.gameOverMenu || this.clearMenu) return;
    this.hideInventoryPanelImmediately();
    this.closeShopPanel();
    this.gameScene?.pauseGame();
    this.artisanPanelOpen = true;
    this.artisanPanel?.setVisible(true);
    this.renderArtisanTab();
    this.scene.bringToTop();
  }

  private closeArtisanPanel() {
    const wasOpen = this.artisanPanelOpen;
    this.artisanPanelOpen = false;
    this.artisanPanel?.setVisible(false);
    this.hideTooltip();
    if (wasOpen && !this.inventoryPanelOpen && !this.shopPanelOpen && !this.isPauseMenuOpen && !this.advancementMenu && !this.gameOverMenu && !this.clearMenu) {
      this.gameScene?.resumeGame();
    }
  }

  private renderArtisanTab() {
    if (!this.artisanContent || !this.player) return;
    this.hideTooltip();
    this.artisanContent.removeAll(true);
    const inventory = this.player.getInventory();
    this.artisanGoldText?.setText(`目前金幣：${inventory.getCount('gold')}｜強化石：${inventory.getCount('enhance-stone')}`);
    (['enhance', 'craft'] as ArtisanTab[]).forEach((tab) => {
      const bg = this.artisanTabButtons[tab]?.list[0] as Phaser.GameObjects.Rectangle | undefined;
      bg?.setFillStyle(tab === this.artisanTab ? 0xd35400 : 0x2c3e50);
    });
    if (this.artisanTab === 'enhance') this.renderEnhanceRows();
    else this.renderCraftRows();
  }

  private renderEnhanceRows() {
    if (!this.artisanContent || !this.player) return;
    const player = this.player;
    const inventory = player.getInventory();
    const centerX = CONSTANTS.GAME_WIDTH / 2;
    const centerY = CONSTANTS.GAME_HEIGHT / 2;

    const entries: Array<{ key: EquipKey; itemId: ItemId; level: number; uid?: GearKey }> = [];
    INVENTORY_ITEMS.forEach((itemId) => {
      if (ITEMS[itemId].category === 'equipment' && isEnhanceableItem(itemId) && inventory.getCount(itemId) > 0) {
        entries.push({ key: itemId, itemId, level: player.getEnhanceLevel(itemId) });
      }
    });
    player.getGearList().forEach((gear) => {
      if (isEnhanceableItem(gear.itemId)) {
        entries.push({ key: gear.uid, itemId: gear.itemId, level: gear.enhanceLevel, uid: gear.uid });
      }
    });

    const pageCount = Math.max(1, Math.ceil(entries.length / ARTISAN_PAGE_SIZE));
    this.artisanPage = Phaser.Math.Clamp(this.artisanPage, 0, pageCount - 1);
    const pageItems = entries.slice(this.artisanPage * ARTISAN_PAGE_SIZE, (this.artisanPage + 1) * ARTISAN_PAGE_SIZE);

    if (pageItems.length === 0) {
      const emptyText = this.addUiText(centerX, centerY + 20, '目前沒有可強化的裝備（需含攻擊或防禦加成）。', {
        fontSize: '15px', color: '#bdc3c7', padding: { x: 6, y: 6 }
      }).setOrigin(0.5);
      this.artisanContent.add(emptyText);
    }

    pageItems.forEach((entry, index) => {
      const item = ITEMS[entry.itemId];
      const rowY = centerY - 58 + index * 68;
      const bg = this.add.rectangle(centerX, rowY, 596, 58, 0x263746, 1);
      bg.setStrokeStyle(1, item.color, 0.9);
      const icon = this.add.graphics();
      drawItemIcon(icon, entry.itemId, centerX - 270, rowY, 28, item.color);
      const titleText = gearDisplayName(entry.itemId, entry.level);
      const gear = entry.uid ? player.getGear(entry.uid) : undefined;
      const nameColor = gear ? RARITY_COLORS[gearRarityOf(gear.affixes)] : RARITY_COLORS[item.rarity];
      const name = this.addUiText(centerX - 242, rowY - 22, titleText, {
        fontSize: '14px', color: nameColor, fontStyle: 'bold', padding: { x: 4, y: 4 }
      });

      const step = getNextEnhanceStep(entry.level);
      const base = item.equipmentStats;
      const previewParts: string[] = [];
      if (base?.attack !== undefined) {
        const cur = enhancedValue(base.attack, entry.level);
        previewParts.push(step ? `攻 +${cur}→+${enhancedValue(base.attack, entry.level + 1)}` : `攻 +${cur}`);
      }
      if (base?.defense !== undefined) {
        const cur = enhancedValue(base.defense, entry.level);
        previewParts.push(step ? `防 +${cur}→+${enhancedValue(base.defense, entry.level + 1)}` : `防 +${cur}`);
      }
      const infoText = step
        ? `${previewParts.join(' ')}｜石×${step.stones} 金${step.gold}｜成功率 ${Math.round(step.successRate * 100)}%`
        : `${previewParts.join(' ')}｜已達上限 +${ENHANCE_MAX}`;
      const detail = this.addUiText(centerX - 242, rowY + 3, infoText, {
        fontSize: '12px', color: step ? '#d5dbdb' : '#82e0aa', padding: { x: 4, y: 2 }
      });

      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerover', () => {
        if (entry.uid) this.showGearTooltip(entry.uid);
        else this.showItemTooltip(entry.itemId, false);
      });
      bg.on('pointerout', () => this.hideTooltip());
      bg.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());

      const btn = this.addUiButton(centerX + 236, rowY, step ? '強化' : '已滿', () => {
        const result = player.enhanceEquipment(entry.key);
        if (!result.ok) {
          this.showMessage(result.reason ?? '強化失敗');
        } else if (result.success) {
          this.showMessage(`強化成功：${gearDisplayName(entry.itemId, result.newLevel)}`);
        } else {
          this.showMessage('強化失敗（等級不變）');
        }
        this.renderArtisanTab();
        this.updateHud();
      }, 96, { fontSize: '14px', padding: { x: 4, y: 5 } }, 36);
      btn.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
      if (!step) {
        btn.disableInteractive();
        btn.setAlpha(0.45);
      }

      this.artisanContent?.add([bg, icon, name, detail, btn]);
    });

    this.artisanPageText?.setText(`${this.artisanPage + 1} / ${pageCount}`);
    this.setInventoryNavigationButton(this.artisanPrevButton, this.artisanPage > 0);
    this.setInventoryNavigationButton(this.artisanNextButton, this.artisanPage < pageCount - 1);
  }

  private renderCraftRows() {
    if (!this.artisanContent || !this.player) return;
    const player = this.player;
    const inventory = player.getInventory();
    const centerX = CONSTANTS.GAME_WIDTH / 2;
    const centerY = CONSTANTS.GAME_HEIGHT / 2;

    const recipes = CRAFT_RECIPES.filter((recipe) => player.canUseEquipment(recipe.resultId));
    const pageCount = Math.max(1, Math.ceil(recipes.length / ARTISAN_PAGE_SIZE));
    this.artisanPage = Phaser.Math.Clamp(this.artisanPage, 0, pageCount - 1);
    const pageItems = recipes.slice(this.artisanPage * ARTISAN_PAGE_SIZE, (this.artisanPage + 1) * ARTISAN_PAGE_SIZE);

    pageItems.forEach((recipe, index) => {
      const item = ITEMS[recipe.resultId];
      const rowY = centerY - 58 + index * 68;
      const bg = this.add.rectangle(centerX, rowY, 596, 58, 0x263746, 1);
      bg.setStrokeStyle(1, item.color, 0.9);
      const icon = this.add.graphics();
      drawItemIcon(icon, recipe.resultId, centerX - 270, rowY, 28, item.color);
      const name = this.addUiText(centerX - 242, rowY - 22, item.name, {
        fontSize: '14px', color: RARITY_COLORS[item.rarity], fontStyle: 'bold', padding: { x: 4, y: 4 }
      });

      const missingAny = recipe.materials.some((mat) => !inventory.has(mat.itemId, mat.amount))
        || !inventory.has('gold', recipe.gold);
      const matText = recipe.materials.map((mat) => {
        const have = inventory.getCount(mat.itemId);
        return `${ITEMS[mat.itemId].name} ${have}/${mat.amount}`;
      }).join('・');
      const detail = this.addUiText(centerX - 242, rowY + 3, `${matText}｜金幣 ${recipe.gold}（贈 1~2 詞綴）`, {
        fontSize: '12px', color: missingAny ? '#f1948a' : '#d5dbdb', padding: { x: 4, y: 2 }
      });

      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerover', () => this.showItemTooltip(recipe.resultId, false));
      bg.on('pointerout', () => this.hideTooltip());
      bg.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());

      const btn = this.addUiButton(centerX + 236, rowY, '打造', () => {
        const result = player.craftEquipment(recipe.id);
        if (!result.ok || !result.gear) {
          this.showMessage(result.reason ?? '打造失敗');
        } else {
          const affixText = result.gear.affixes.map(formatAffix).join('、');
          this.showMessage(`打造成功：${ITEMS[result.gear.itemId].name}（${affixText}）`);
        }
        this.renderArtisanTab();
        this.updateHud();
      }, 96, { fontSize: '14px', padding: { x: 4, y: 5 } }, 36);
      btn.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());

      this.artisanContent?.add([bg, icon, name, detail, btn]);
    });

    this.artisanPageText?.setText(`${this.artisanPage + 1} / ${pageCount}`);
    this.setInventoryNavigationButton(this.artisanPrevButton, this.artisanPage > 0);
    this.setInventoryNavigationButton(this.artisanNextButton, this.artisanPage < pageCount - 1);
  }

  private showMessage(message: string) {
    if (!this.messageText) return;
    const depth = this.artisanPanelOpen
      ? ARTISAN_PANEL_DEPTH + 1
      : this.shopPanelOpen
        ? SHOP_PANEL_DEPTH + 1
        : this.inventoryPanelOpen
          ? INVENTORY_PANEL_DEPTH + 1
          : 1003;
    this.messageText.setDepth(depth);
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
    this.hideTooltip();
    this.shopPanel?.destroy();
    this.shopPanel = undefined;
    this.shopContent = undefined;
    this.shopToggleButton?.destroy();
    this.shopToggleButton = undefined;
    this.shopItemCounts = {};
    this.shopSellButtons = {};
    this.shopGoldText = undefined;
    this.shopBuyModeButton = undefined;
    this.shopSellModeButton = undefined;
    this.shopCategoryButtons = [];
    this.shopPreviousButton = undefined;
    this.shopNextButton = undefined;
    this.shopPageText = undefined;
    this.shopPanelOpen = false;
    this.artisanPanel?.destroy();
    this.artisanPanel = undefined;
    this.artisanContent = undefined;
    this.artisanToggleButton?.destroy();
    this.artisanToggleButton = undefined;
    this.artisanGoldText = undefined;
    this.artisanTabButtons = {};
    this.artisanPrevButton = undefined;
    this.artisanNextButton = undefined;
    this.artisanPageText = undefined;
    this.artisanPanelOpen = false;
    this.inventoryGearActionTexts = {};
    if (this.inventoryPanel) this.tweens.killTweensOf(this.inventoryPanel);
    this.inventoryPanel?.destroy();
    this.inventoryPanel = undefined;
    this.inventoryToggleButton?.destroy();
    this.inventoryToggleButton = undefined;
    this.inventoryItemCounts = {};
    this.inventoryActionTexts = {};
    this.inventoryActionViews = {};
    this.inventoryRows = undefined;
    this.inventoryPageText = undefined;
    this.inventoryPreviousButton = undefined;
    this.inventoryNextButton = undefined;
    this.inventoryInfoBackground = undefined;
    this.inventoryInfoText = undefined;
    this.inventoryFilterButtons = {};
    this.inventoryGoldText = undefined;
    this.inventoryPanelOpen = false;
    this.inventorySlots = [];
    this.skillSlots = [];
    this.messageText = undefined;
  }

  private refreshInventoryActions() {
    if (!this.player) return;
    INVENTORY_ITEMS.forEach((itemId) => {
      const item = ITEMS[itemId];
      if (item.equipmentSlot) {
        this.inventoryActionTexts[itemId]?.setText(this.player?.isEquipped(itemId) ? '卸下' : '裝備');
      }
    });
    this.player.getGearList().forEach((gear) => {
      this.inventoryGearActionTexts[gear.uid]?.setText(this.player?.isGearEquipped(gear.uid) ? '卸下' : '裝備');
    });
  }

  private updateHud() {
    if (!this.player) return;
    this.updateInventoryHud();

    const character = this.player.getCharacter();
    const branch = this.player.getBranch();
    this.portraitSlot?.setClass(character.id, character.primaryColor);
    this.portraitNameText?.setText(branch ? `${character.name}・${branch.name}` : character.name);

    this.hpText?.setText(`HP: ${this.player.getHp()} / ${this.player.getMaxHp()}`);
    this.mpText?.setText(`MP: ${this.player.getMp()} / ${this.player.getMaxMp()}`);
    this.updateVitalBars();
    this.levelText?.setText(`LV.${this.player.getLevel()}`);
    this.expText?.setText(`EXP: ${this.player.getExp()} / ${this.player.getMaxExp()}`);
    this.updateExpBar();
    this.updateSkillHud();
    this.updateCombatStatusHud();
    this.updateItemTooltip();
    this.refreshInventoryActions();
    this.updateAdvancementPrompt();
    this.updateBranchPrompt();
  }

  private updateVitalBars() {
    if (!this.player) return;
    const x = CONSTANTS.GAME_WIDTH - 240;
    const width = 224;
    const height = 12;
    const drawBar = (
      graphics: Phaser.GameObjects.Graphics | undefined,
      y: number,
      value: number,
      maximum: number,
      color: number
    ) => {
      if (!graphics) return;
      const progress = Phaser.Math.Clamp(maximum > 0 ? value / maximum : 0, 0, 1);
      graphics.clear();
      graphics.fillStyle(0x000000, 0.78);
      graphics.fillRect(x, y, width, height);
      graphics.fillStyle(color, 1);
      graphics.fillRect(x + 2, y + 2, (width - 4) * progress, height - 4);
      graphics.lineStyle(1, 0xffffff, 0.8);
      graphics.strokeRect(x, y, width, height);
    };

    drawBar(this.hpBar, 90, this.player.getHp(), this.player.getMaxHp(), 0xe74c3c);
    drawBar(this.mpBar, 132, this.player.getMp(), this.player.getMaxMp(), 0x3498db);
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

    this.advancementButton = this.addUiButton(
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
    this.hideInventoryPanelImmediately();
    this.closeShopPanel();
    this.closeArtisanPanel();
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

  private updateBranchPrompt() {
    if (!this.player) return;
    const options = this.player.getAvailableBranches();
    if (options.length === 0) {
      this.branchButton?.destroy();
      this.branchButton = undefined;
      return;
    }
    if (!this.branchPromptShown) {
      this.branchPromptShown = true;
      this.showMessage(`已達 Lv.${BRANCH_UNLOCK_LEVEL}，可選擇職業分支！`);
    }
    if (this.branchButton) return;

    this.branchButton = this.addUiButton(
      CONSTANTS.GAME_WIDTH - 205,
      280,
      `Lv.${BRANCH_UNLOCK_LEVEL} 職業分支解鎖｜選擇發展方向`,
      () => this.showBranchMenu(),
      370,
      { fontSize: '13px', padding: { x: 5, y: 7 } },
      48
    ).setScrollFactor(0).setDepth(1500);
  }

  private showBranchMenu() {
    if (this.branchMenu || this.branchConfirmMenu || !this.player || this.isPauseMenuOpen || this.gameOverMenu || this.clearMenu) return;
    this.hideInventoryPanelImmediately();
    this.closeShopPanel();
    this.closeArtisanPanel();
    const options = this.player.getAvailableBranches();
    if (options.length === 0) return;

    const actions = options.map((option) => {
      const archetypeLabel = option.archetype === 'burst' ? '爆發' : '控制';
      const cName = option.skills.skillThree?.name ?? '不變';
      const rName = option.skills.ultimate?.name ?? '不變';
      return {
        label: `${option.name}（${archetypeLabel}）\n${describeBranchPassives(option)}\nC：${cName}｜R：${rName}`,
        action: () => this.confirmBranch(option.id)
      };
    });
    actions.push({ label: '稍後再決定', action: () => this.closeBranchMenu() });
    this.gameScene?.pauseGame();
    this.branchMenu = this.createModal('選擇職業分支', actions, 760, 700, 13);
  }

  private confirmBranch(branchId: BranchId) {
    if (!this.player) return;
    const option = this.player.getAvailableBranches().find((candidate) => candidate.id === branchId);
    if (!option) return;
    this.branchMenu?.destroy();
    this.branchMenu = undefined;
    this.branchConfirmMenu = this.createModal(`確認職業分支：${option.name}\n選擇後無法更改`, [
      { label: '確認選擇', action: () => this.selectBranch(branchId) },
      { label: '返回', action: () => this.closeBranchConfirmMenu() }
    ]);
  }

  private closeBranchConfirmMenu() {
    this.branchConfirmMenu?.destroy();
    this.branchConfirmMenu = undefined;
    this.showBranchMenu();
  }

  private selectBranch(branchId: BranchId) {
    if (!this.player?.selectBranch(branchId)) return;
    this.branchConfirmMenu?.destroy();
    this.branchConfirmMenu = undefined;
    this.branchMenu?.destroy();
    this.branchMenu = undefined;
    this.branchButton?.destroy();
    this.branchButton = undefined;
    this.updateHud();
    this.gameScene?.resumeGame();
  }

  private closeBranchMenu() {
    this.branchConfirmMenu?.destroy();
    this.branchConfirmMenu = undefined;
    this.branchMenu?.destroy();
    this.branchMenu = undefined;
    this.gameScene?.resumeGame();
  }

  private closeAdvancementMenu() {
    this.advancementMenu?.destroy();
    this.advancementMenu = undefined;
    this.gameScene?.resumeGame();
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

    this.levelUpText = this.addUiText(CONSTANTS.GAME_WIDTH / 2, 86, `LEVEL UP!  LV.${level}`, {
      fontSize: '22px',
      color: '#f1c40f',
      fontStyle: 'bold',
      stroke: '#ffffff',
      strokeThickness: 4,
      padding: { x: 8, y: 12 }
    }).setOrigin(0.5).setScrollFactor(0).setDepth(2100);
    this.tweens.add({
      targets: this.levelUpText,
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

    if (this.skillPanel) {
      this.closeSkillPanel();
      return;
    }

    if (this.artisanPanelOpen) {
      this.closeArtisanPanel();
      return;
    }

    if (this.branchConfirmMenu) {
      this.closeBranchConfirmMenu();
      return;
    }

    if (this.branchMenu) {
      this.closeBranchMenu();
      return;
    }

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

    this.hideInventoryPanelImmediately();
    this.closeShopPanel();
    this.closeArtisanPanel();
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
    this.branchMenu?.destroy();
    this.branchConfirmMenu?.destroy();
    this.branchButton?.destroy();
    this.pauseMenu = undefined;
    this.isPauseMenuOpen = false;
    this.gameScene?.resumeGame();
  }

  private showGameOver() {
    if (this.gameOverMenu) return;
    this.hideInventoryPanelImmediately();
    this.closeShopPanel();
    this.closeArtisanPanel();
    this.hideTooltip();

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
    this.hideInventoryPanelImmediately();
    this.closeShopPanel();
    this.closeArtisanPanel();
    this.hideTooltip();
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
    const isAdvancementMenu = title === '選擇進階職業' || title === '選擇職業分支';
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

    const titleText = this.addUiText(centerX, centerY - panelHeight / 2 + 52, title, {
      fontSize: '20px',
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
      const button = this.addUiButton(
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
    this.input.keyboard?.off('keydown-B', this.handleInventoryKey, this);
    this.input.keyboard?.off('keydown-P', this.handleShopKey, this);
    this.input.keyboard?.off('keydown-K', this.handleArtisanKey, this);
    this.input.keyboard?.off('keydown', this.handleAutoLockKey, this);
    this.input.keyboard?.off('keydown-H', this.handleInstructionsKey, this);
    this.unbindGameEvents();
    this.clearLevelUpFeedback();
    this.clearInventoryHud();
    this.hideTooltip();
    this.closeSkillPanel();
    this.skillSlots = [];

    this.player = undefined;
    this.gameScene = undefined;
    this.hpText = undefined;
    this.mpText = undefined;
    this.goldHudText = undefined;
    this.levelText = undefined;
    this.expText = undefined;
    this.combatStatusText = undefined;
    this.instructionText = undefined;
    this.instructionToggleButton = undefined;
    this.hpBar = undefined;
    this.mpBar = undefined;
    this.expBar = undefined;
    this.portraitSlot = undefined;
    this.portraitNameText = undefined;
    this.levelUpText = undefined;
    this.pauseMenu = undefined;
    this.gameOverMenu = undefined;
    this.clearMenu = undefined;
    this.advancementMenu = undefined;
    this.advancementButton = undefined;
    this.branchMenu = undefined;
    this.branchConfirmMenu = undefined;
    this.branchButton = undefined;
    this.branchPromptShown = false;
    this.autoLockButton = undefined;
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
    this.gameScene?.events.off('auto-lock-changed', this.handleAutoLockChanged, this);
  }

  private clearLevelUpFeedback() {
    if (!this.levelUpText) return;
    this.tweens.killTweensOf(this.levelUpText);
    this.levelUpText.destroy();
    this.levelUpText = undefined;
  }
}