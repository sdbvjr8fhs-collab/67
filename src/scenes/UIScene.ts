import Phaser from 'phaser';
import { CONSTANTS } from '../constants';
import { ADVANCEMENT_LEVEL, getSkill, type AdvancedClassId, type SkillSlot } from '../data/classes';
import { ITEMS, ITEM_IDS, RARITY_COLORS, type ItemId } from '../data/items';
import { STATUS_META } from '../systems/StatusEffects';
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
const INVENTORY_PANEL_DEPTH = 1600;
const SHOP_PANEL_DEPTH = 1700;
type ShopCategory = 'consumables' | 'weapons' | 'armor' | 'materials';
type ShopItemId = Exclude<ItemId, 'gold'>;
const SHOP_CATEGORIES: Array<{ id: ShopCategory; label: string }> = [
  { id: 'consumables', label: '消耗品' }, { id: 'weapons', label: '武器' },
  { id: 'armor', label: '防具' }, { id: 'materials', label: '材料' }
];
const SHOP_ITEMS: Record<ShopCategory, ShopItemId[]> = {
  consumables: ['health-potion', 'instant-health-potion', 'mana-potion', 'berserk-potion'],
  weapons: ['beginner-sword', 'iron-sword'],
  armor: ['leather-armor', 'iron-shield', 'vitality-charm'],
  materials: ['enhance-stone']
};
const SHOP_PRICES: Partial<Record<ItemId, number>> = {
  'health-potion': 25, 'instant-health-potion': 30, 'mana-potion': 25, 'berserk-potion': 45,
  'enhance-stone': 50, 'beginner-sword': 80, 'iron-sword': 220,
  'leather-armor': 90, 'iron-shield': 200, 'vitality-charm': 170
};
const INVENTORY_ITEMS = ITEM_IDS.filter((itemId) => itemId !== 'gold');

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
  private inventoryToggleButton?: Phaser.GameObjects.Container;
  private inventoryPanel?: Phaser.GameObjects.Container;
  private inventoryPanelOpen = false;
  private inventoryGoldText?: Phaser.GameObjects.Text;
  private shopToggleButton?: Phaser.GameObjects.Container;
  private shopPanel?: Phaser.GameObjects.Container;
  private shopPanelOpen = false;
  private shopItemCounts: Partial<Record<ShopItemId, Phaser.GameObjects.Text>> = {};
  private shopGoldText?: Phaser.GameObjects.Text;
  private shopContent?: Phaser.GameObjects.Container;
  private shopCategory: ShopCategory = 'consumables';
  private inventoryItemCounts: Partial<Record<ItemId, Phaser.GameObjects.Text>> = {};
  private inventoryActionTexts: Partial<Record<ItemId, Phaser.GameObjects.Text>> = {};
  private hoverTooltip?: Phaser.GameObjects.Container;
  private skillPanelRows: Phaser.GameObjects.Text[] = [];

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
    this.inventoryPanel = undefined;
    this.inventoryToggleButton = undefined;
    this.inventoryPanelOpen = false;
    this.inventoryGoldText = undefined;
    this.shopPanel = undefined;
    this.shopToggleButton = undefined;
    this.shopPanelOpen = false;
    this.shopItemCounts = {};
    this.shopGoldText = undefined;
    this.hideTooltip();

    this.createHud();
    this.createSkillPanel();
    this.setPlayer(this.player);

    this.input.keyboard?.on('keydown-ESC', this.handleEscape, this);
    this.input.keyboard?.on('keydown-B', this.handleInventoryKey, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
  }

  public update() {
    this.updateCooldownHud();
  }

  public isPointerOverTooltip(pointer: Phaser.Input.Pointer): boolean {
    if (!this.hoverTooltip?.active || !this.hoverTooltip.visible) return false;
    const bounds = this.hoverTooltip.getBounds();
    return bounds.contains(pointer.x, pointer.y);
  }

  public setPlayer(player: Player) {
    this.unbindGameEvents();
    this.clearLevelUpFeedback();
    this.pauseMenu?.destroy();
    this.gameOverMenu?.destroy();
    this.clearMenu?.destroy();
    this.advancementMenu?.destroy();
    this.advancementButton?.destroy();
    this.closeInventoryPanel();
    this.closeShopPanel();
    this.hideTooltip();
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
    this.gameScene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.hideTooltip, this);
    this.updateHud();
    this.scene.bringToTop();
  }

  private createHud() {
    const instructionText = createGameText(this, 16, 16, [
      '【 楓之谷風格 2D 橫向捲軸 MVP 原型 】',
      '移動: WASD 或方向鍵',
      '跳躍: W / 空白鍵 / 上方向鍵 (可二段跳)',
      '下跳: S / 下方向鍵 + 跳躍鍵（穿透橘色單向平台）',
      '攻擊: 滑鼠左鍵 / Z / Ctrl（朝滑鼠方向）',
      `翻滾: Shift｜技能: Q ${this.player?.getSkillName('skillOne') ?? '技能一'}｜E ${this.player?.getSkillName('skillTwo') ?? '技能二'}｜R ${this.player?.getSkillName('ultimate') ?? '大招'}`,
      `補給: 1 持續回血｜2 瞬間回血｜3 魔力藥水｜4 狂暴藥水`,
      '傳送門: 站在傳送門前按 F',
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

    this.inventoryToggleButton = createMenuButton(
      this,
      CONSTANTS.GAME_WIDTH - 208,
      34,
      '背包（B）',
      () => this.toggleInventoryPanel(),
      116,
      { fontSize: '16px', padding: { x: 8, y: 8 } },
      42
    ).setScrollFactor(0).setDepth(1001);

    this.shopToggleButton = createMenuButton(
      this,
      CONSTANTS.GAME_WIDTH - 350,
      34,
      '商店',
      () => this.toggleShopPanel(),
      96,
      { fontSize: '16px', padding: { x: 8, y: 8 } },
      42
    ).setScrollFactor(0).setDepth(1001);

    this.hpText = createGameText(this, CONSTANTS.GAME_WIDTH - 16, 68, '', {
      fontSize: '17px',
      color: '#2ecc71',
      fontStyle: 'bold',
      backgroundColor: '#000000aa',
      padding: { x: 10, y: 8 }
    });
    this.hpText.setOrigin(1, 0);
    this.hpText.setScrollFactor(0);
    this.hpText.setDepth(1000);

    this.mpText = createGameText(this, CONSTANTS.GAME_WIDTH - 16, 108, '', {
      fontSize: '17px',
      color: '#3498db',
      fontStyle: 'bold',
      backgroundColor: '#000000aa',
      padding: { x: 10, y: 8 }
    });
    this.mpText.setOrigin(1, 0);
    this.mpText.setScrollFactor(0);
    this.mpText.setDepth(1000);

    this.levelText = createGameText(this, CONSTANTS.GAME_WIDTH - 16, 148, '', {
      fontSize: '19px',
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
      fontSize: '14px',
      color: '#ffffff',
      backgroundColor: '#000000aa',
      padding: { x: 8, y: 6 },
      lineSpacing: 3
    }).setOrigin(0, 0).setScrollFactor(0).setDepth(1000);

    this.createInventoryHud();
    this.createInventoryPanel();
    this.createShopPanel();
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
      background.setInteractive({ useHandCursor: true });
      background.on('pointerover', () => this.showItemTooltip(itemId));
      background.on('pointerout', () => this.hideTooltip());
      background.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        pointer.event.stopPropagation();
        if (pointer.button === 0 && item.consumable) this.player?.useItem(itemId);
      });
      return { itemId, container, background, icon, countText };
    });

    this.messageText = createGameText(this, baseX, baseY - 8, '', {
      fontSize: '15px', color: '#ffeaa7', fontStyle: 'bold', backgroundColor: '#000000cc', padding: { x: 8, y: 4 }
    }).setOrigin(0, 1).setScrollFactor(0).setDepth(1003).setVisible(false);
  }

  private createSkillPanel() {
    const x = 390;
    const y = 218;
    const width = 390;
    const rowHeight = 38;
    const panel = this.add.rectangle(x, y + 51, width, 162, 0x000000, 0.72).setOrigin(0, 0);
    panel.setStrokeStyle(1, 0x85c1e9, 0.8);
    const title = createGameText(this, x + 8, y + 5, '技能資訊（滑鼠懸停查看效果）', {
      fontSize: '16px', color: '#f1c40f', fontStyle: 'bold', padding: { x: 7, y: 7 }
    });
    const rows = (['basic', 'skillOne', 'skillTwo', 'ultimate'] as SkillSlot[]).map((slot, index) => {
      const label = createGameText(this, x + 8, y + 31 + index * rowHeight, '', {
        fontSize: '14px', color: '#ffffff', padding: { x: 7, y: 7 }
      });
      label.setInteractive(new Phaser.Geom.Rectangle(0, 0, width - 16, rowHeight), Phaser.Geom.Rectangle.Contains);
      label.on('pointerover', () => this.showSkillTooltip(slot));
      label.on('pointerout', () => this.hideTooltip());
      label.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        if (pointer.button === 0) pointer.event.stopPropagation();
      });
      this.updateSkillRow(label, slot);
      return label;
    });
    this.skillPanelRows = rows;
    const container = this.add.container(0, 0, [panel, title, ...rows]);
    container.setScrollFactor(0).setDepth(1000);
  }

  private updateSkillRow(label: Phaser.GameObjects.Text, slot: SkillSlot) {
    if (!this.player) return;
    const skill = getSkill(this.player.getClassDefinition(), slot);
    const key = slot === 'basic' ? '普攻' : slot === 'ultimate' ? 'R' : SKILL_KEYS[slot];
    const effect = skill.damage > 0 ? `傷害 ${skill.damage}×` : this.describeSkill(skill).slice(0, 10);
    label.setText(`${key} ${skill.name}｜${effect}｜冷卻 ${(skill.cooldown / 1000).toFixed(1)} 秒`);
  }

  private showSkillTooltip(slot: SkillSlot) {
    if (!this.player) return;
    const skill = getSkill(this.player.getClassDefinition(), slot);
    const details = [`${skill.name}｜MP ${skill.mpCost}｜冷卻 ${(skill.cooldown / 1000).toFixed(1)} 秒`];
    details.push(`功能：${this.describeSkill(skill)}`);
    if (skill.damage > 0) details.push(`傷害倍率：${skill.damage}× 基礎攻擊`);
    if (skill.castTime > 0) details.push(`施法時間：${(skill.castTime / 1000).toFixed(1)} 秒`);
    skill.actions.forEach((action) => {
      if (action.kind === 'projectile') details.push(`投射物 ${action.count} 發｜射程 ${action.range}｜穿透 ${action.pierce}`);
      if (action.kind === 'arc') details.push(`近戰範圍 ${action.range}｜扇形 ${action.arcDeg}°`);
      if (action.kind === 'area') details.push(`範圍半徑 ${action.radius}｜最大距離 ${action.maxDistance}`);
      action.onHit?.forEach((status) => details.push(`命中效果：${STATUS_META[status.type].label} ${(status.duration / 1000).toFixed(1)} 秒`));
    });
    skill.self?.statuses?.forEach((status) => details.push(`自身效果：${STATUS_META[status.type].label} ${(status.duration / 1000).toFixed(1)} 秒`));
    if (skill.self?.heal) details.push(`立即恢復 ${skill.self.heal} HP`);
    this.showTooltip(skill.name, '#f1c40f', details);
  }

  private describeSkill(skill: ReturnType<typeof getSkill>): string {
    const descriptions: string[] = [];
    if (skill.self?.heal) descriptions.push(`自身恢復 ${skill.self.heal} HP`);
    skill.self?.statuses?.forEach((status) => descriptions.push(`自身${STATUS_META[status.type].label}`));
    skill.actions.forEach((action) => {
      if (action.kind === 'projectile') descriptions.push(action.pierce > 0 ? '發射可穿透敵人的遠程攻擊' : '發射遠程投射物攻擊');
      else if (action.kind === 'arc') descriptions.push(action.dash ? '向前突進並進行近身扇形斬擊' : '進行近身扇形攻擊');
      else descriptions.push(action.maxDistance === 0 ? '以自身為中心施放範圍效果' : '朝瞄準方向施放遠距範圍效果');
      action.onHit?.forEach((status) => descriptions.push(`附加${STATUS_META[status.type].label}`));
    });
    return descriptions.length ? [...new Set(descriptions)].join('、') : '強化自身戰鬥能力';
  }

  private showItemTooltip(itemId: ItemId, shopItem = false) {
    const item = ITEMS[itemId];
    const details = [item.description];
    const stats = item.equipmentStats;
    if (stats?.attack !== undefined) details.push(`攻擊加成：+${stats.attack}`);
    if (stats?.defense !== undefined) details.push(`防禦加成：+${stats.defense}`);
    if (stats?.maxHp !== undefined) details.push(`最大 HP 加成：+${stats.maxHp}`);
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
    details.push(`持有數量：${this.player?.getInventory().getCount(itemId) ?? 0}`);
    if (shopItem) details.push(`售價：${SHOP_PRICES[itemId as ShopItemId] ?? 0} 金幣`);
    details.push(`出售價格：${item.sellPrice} 金幣`);
    this.showTooltip(item.name, RARITY_COLORS[item.rarity], details);
  }

  private showTooltip(title: string, titleColor: string, details: string[]) {
    this.hideTooltip();
    const width = 326;
    const titleText = createGameText(this, 12, 8, title, {
      fontSize: '15px', color: titleColor, fontStyle: 'bold', padding: { x: 4, y: 6 }
    });
    const bodyText = createGameText(this, 12, 34, details, {
      fontSize: '14px', color: '#ffffff', padding: { x: 4, y: 6 }, lineSpacing: 3,
      wordWrap: { width: width - 28 }
    });
    const height = Math.max(70, bodyText.y + bodyText.height + 8);
    const background = this.add.rectangle(0, 0, width, height, 0x17202a, 0.98).setOrigin(0, 0);
    background.setStrokeStyle(2, 0xf1c40f, 1);
    const pointer = this.input.activePointer;
    const x = pointer.x + 18 + width <= CONSTANTS.GAME_WIDTH
      ? pointer.x + 18
      : pointer.x - width - 18;
    const y = pointer.y + 18 + height <= CONSTANTS.GAME_HEIGHT
      ? pointer.y + 18
      : pointer.y - height - 18;
    const container = this.add.container(
      Phaser.Math.Clamp(x, 4, CONSTANTS.GAME_WIDTH - width - 4),
      Phaser.Math.Clamp(y, 4, CONSTANTS.GAME_HEIGHT - height - 4),
      [background, titleText, bodyText]
    ).setScrollFactor(0).setDepth(3000);
    container.setSize(width, height);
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
    this.inventoryGoldText?.setText(`金幣總數：${inventory.getCount('gold')}`);
    this.shopGoldText?.setText(`目前金幣：${inventory.getCount('gold')}`);
    Object.values(SHOP_ITEMS).flat().forEach((itemId: ShopItemId) =>
      this.shopItemCounts[itemId]?.setText(`持有：${inventory.getCount(itemId)}`)
    );
  }

  private createInventoryPanel() {
    const centerX = CONSTANTS.GAME_WIDTH / 2;
    const centerY = CONSTANTS.GAME_HEIGHT / 2;
    const overlay = this.add.rectangle(
      centerX,
      centerY,
      CONSTANTS.GAME_WIDTH,
      CONSTANTS.GAME_HEIGHT,
      0x000000,
      0.55
    ).setInteractive();
    overlay.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
    const panel = this.add.rectangle(centerX, centerY, 780, 540, 0x17202a, 0.98);
    panel.setStrokeStyle(3, 0xf1c40f, 1);

    const title = createGameText(this, centerX, centerY - 246, '背包', {
      fontSize: '20px', color: '#f1c40f', fontStyle: 'bold', padding: { x: 10, y: 10 }
    }).setOrigin(0.5);
    this.inventoryGoldText = createGameText(this, centerX - 350, centerY - 205, '', {
      fontSize: '17px', color: '#f1c40f', fontStyle: 'bold', padding: { x: 8, y: 8 }
    }).setOrigin(0, 0.5);
    const closeButton = createMenuButton(
      this,
      centerX + 333,
      centerY - 205,
      '關閉',
      () => this.closeInventoryPanel(),
      74,
      { fontSize: '15px', padding: { x: 8, y: 8 } },
      38
    );

    const rows: Phaser.GameObjects.GameObject[] = [];
    INVENTORY_ITEMS.forEach((itemId, index) => {
      const item = ITEMS[itemId];
      const column = index % 2;
      const row = Math.floor(index / 2);
      const cardX = centerX + (column === 0 ? -190 : 190);
      const rowY = centerY - 180 + row * 68;
      const background = this.add.rectangle(cardX, rowY, 366, 62, 0x263746, 1);
      background.setStrokeStyle(1, item.color, 0.9);
      const icon = this.add.graphics();
      drawItemIcon(icon, itemId, cardX - 160, rowY - 14, 24);
      const name = createGameText(this, cardX - 140, rowY - 22, item.name, {
        fontSize: '14px', color: RARITY_COLORS[item.rarity], fontStyle: 'bold', padding: { x: 6, y: 6 }
      });
      const countText = createGameText(this, cardX + 166, rowY - 20, '0', {
        fontSize: '14px', color: '#ffffff', fontStyle: 'bold', align: 'right', padding: { x: 6, y: 7 }
      }).setOrigin(1, 0.5);
      this.inventoryItemCounts[itemId] = countText;

      background.setInteractive({ useHandCursor: Boolean(item.consumable) });
      background.on('pointerover', () => this.showItemTooltip(itemId));
      background.on('pointerout', () => this.hideTooltip());
      background.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        pointer.event.stopPropagation();
        if (pointer.button === 0 && item.consumable) this.player?.useItem(itemId);
      });
      const actionLabel = item.equipmentSlot
        ? (this.player?.isEquipped(itemId) ? '卸下' : '裝備')
        : '出售';
      const actionButton = createMenuButton(this, cardX + 96, rowY + 17, actionLabel, () => {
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
          if (!this.player.sellItem(itemId)) this.showMessage('沒有可出售的道具');
          else this.showMessage(`出售 ${item.name}，獲得 ${item.sellPrice} 金幣`);
        }
      }, 54, { fontSize: '14px', padding: { x: 3, y: 5 } }, 30);
      actionButton.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
      const sellButton = item.equipmentSlot
        ? createMenuButton(this, cardX + 153, rowY + 17, '出售', () => {
            if (this.player?.sellItem(itemId)) this.showMessage(`出售 ${item.name}，獲得 ${item.sellPrice} 金幣`);
            else this.showMessage('裝備中的物品不可出售');
          }, 54, { fontSize: '14px', padding: { x: 3, y: 5 } }, 30)
        : undefined;
      sellButton?.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
      this.inventoryActionTexts[itemId] = actionButton.list[1] as Phaser.GameObjects.Text;
      rows.push(background, icon, name, countText, actionButton);
      if (sellButton) rows.push(sellButton);
    });

    overlay.setDepth(0);
    panel.setDepth(1);
    this.inventoryPanel = this.add.container(0, 0, [overlay, panel, title, this.inventoryGoldText, closeButton, ...rows]);
    this.inventoryPanel.setScrollFactor(0).setDepth(INVENTORY_PANEL_DEPTH).setVisible(false);
    this.updateInventoryHud();
  }

  private toggleInventoryPanel() {
    if (this.inventoryPanelOpen) {
      this.closeInventoryPanel();
      return;
    }
    if (this.isPauseMenuOpen || this.advancementMenu || this.gameOverMenu || this.clearMenu) return;
    this.closeShopPanel();
    this.gameScene?.pauseGame();
    this.inventoryPanelOpen = true;
    this.inventoryPanel?.setVisible(true);
    this.scene.bringToTop();
  }

  private closeInventoryPanel() {
    const wasOpen = this.inventoryPanelOpen;
    this.inventoryPanelOpen = false;
    this.inventoryPanel?.setVisible(false);
    this.hideTooltip();
    if (wasOpen && !this.shopPanelOpen && !this.isPauseMenuOpen && !this.advancementMenu && !this.gameOverMenu && !this.clearMenu) {
      this.gameScene?.resumeGame();
    }
  }

  private handleInventoryKey(event: KeyboardEvent) {
    if (event.repeat) return;
    this.toggleInventoryPanel();
  }

  private createShopPanel() {
    const centerX = CONSTANTS.GAME_WIDTH / 2;
    const centerY = CONSTANTS.GAME_HEIGHT / 2;
    const overlay = this.add.rectangle(centerX, centerY, CONSTANTS.GAME_WIDTH, CONSTANTS.GAME_HEIGHT, 0x000000, 0.6)
      .setInteractive();
    overlay.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
    const panel = this.add.rectangle(centerX, centerY, 650, 500, 0x17202a, 0.98);
    panel.setStrokeStyle(3, 0xf1c40f, 1);

    const title = createGameText(this, centerX, centerY - 224, '冒險商店', {
      fontSize: '20px', color: '#f1c40f', fontStyle: 'bold', padding: { x: 10, y: 10 }
    }).setOrigin(0.5);
    this.shopGoldText = createGameText(this, centerX - 294, centerY - 181, '', {
      fontSize: '17px', color: '#f1c40f', fontStyle: 'bold', padding: { x: 8, y: 8 }
    }).setOrigin(0, 0.5);
    const closeButton = createMenuButton(
      this,
      centerX + 280,
      centerY - 224,
      '關閉',
      () => this.closeShopPanel(),
      76,
      { fontSize: '15px', padding: { x: 8, y: 8 } },
      38
    );

    const categories = SHOP_CATEGORIES.map((category, index) => {
      const button = createMenuButton(this, centerX - 225 + index * 150, centerY - 139, category.label, () => {
        this.shopCategory = category.id;
        this.renderShopCategory();
      }, 132, { fontSize: '14px', padding: { x: 7, y: 7 } }, 38);
      button.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
      return button;
    });
    this.shopContent = this.add.container(0, 0);
    this.shopCategory = 'consumables';
    this.shopPanel = this.add.container(0, 0, [overlay, panel, title, this.shopGoldText, closeButton, ...categories, this.shopContent]);
    this.shopPanel.setScrollFactor(0).setDepth(SHOP_PANEL_DEPTH).setVisible(false);
    this.renderShopCategory();
    this.updateInventoryHud();
  }

  private renderShopCategory() {
    if (!this.shopContent) return;
    this.hideTooltip();
    this.shopContent.removeAll(true);
    this.shopItemCounts = {};
    const centerX = CONSTANTS.GAME_WIDTH / 2;
    const centerY = CONSTANTS.GAME_HEIGHT / 2;
    SHOP_ITEMS[this.shopCategory].forEach((itemId, index) => {
      const item = ITEMS[itemId];
      const rowY = centerY - 76 + index * 76;
      const background = this.add.rectangle(centerX, rowY, 606, 66, 0x263746, 1);
      background.setStrokeStyle(1, item.color, 0.9);
      const icon = this.add.graphics();
      drawItemIcon(icon, itemId, centerX - 274, rowY, 30);
      const name = createGameText(this, centerX - 248, rowY - 20, item.name, {
        fontSize: '15px', color: RARITY_COLORS[item.rarity], fontStyle: 'bold', padding: { x: 6, y: 6 }
      });
      const count = createGameText(this, centerX + 62, rowY, '', {
        fontSize: '14px', color: '#aed6f1', padding: { x: 6, y: 6 }
      }).setOrigin(0, 0.5);
      this.shopItemCounts[itemId] = count;
      background.setInteractive({ useHandCursor: true });
      background.on('pointerover', () => this.showItemTooltip(itemId, true));
      background.on('pointerout', () => this.hideTooltip());
      background.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
      const buyButton = createMenuButton(
        this,
        centerX + 222,
        rowY,
        `購買 ${SHOP_PRICES[itemId] ?? 0} 金幣`,
        () => this.buyShopItem(itemId),
        124,
        { fontSize: '14px', padding: { x: 7, y: 8 } },
        38
      );
      buyButton.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
      this.shopContent?.add([background, icon, name, count, buyButton]);
    });
    this.updateInventoryHud();
  }

  private toggleShopPanel() {
    if (this.shopPanelOpen) {
      this.closeShopPanel();
      return;
    }
    if (this.isPauseMenuOpen || this.advancementMenu || this.gameOverMenu || this.clearMenu) return;
    this.closeInventoryPanel();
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
    if (wasOpen && !this.inventoryPanelOpen && !this.isPauseMenuOpen && !this.advancementMenu && !this.gameOverMenu && !this.clearMenu) {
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

  private showMessage(message: string) {
    if (!this.messageText) return;
    const depth = this.shopPanelOpen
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
    this.shopGoldText = undefined;
    this.shopPanelOpen = false;
    this.inventoryPanel?.destroy();
    this.inventoryPanel = undefined;
    this.inventoryToggleButton?.destroy();
    this.inventoryToggleButton = undefined;
    this.inventoryItemCounts = {};
    this.inventoryActionTexts = {};
    this.inventoryGoldText = undefined;
    this.inventoryPanelOpen = false;
    this.inventorySlots = [];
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
    this.refreshInventoryActions();
    (['basic', 'skillOne', 'skillTwo', 'ultimate'] as SkillSlot[]).forEach((slot, index) => {
      const label = this.skillPanelRows[index];
      if (label) this.updateSkillRow(label, slot);
    });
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
    this.closeInventoryPanel();
    this.closeShopPanel();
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
    const itemCooldown = (itemId: ItemId) => {
      const remaining = player.getItemCooldownRemaining(itemId);
      return remaining > 0 ? `${(remaining / 1000).toFixed(1)}秒` : '就緒';
    };

    this.cooldownText.setText([
      `職業：${player.getClassDefinition().name}${player.getIsCasting() ? '（施法中…）' : ''}`,
      skillLine('skillOne'),
      skillLine('skillTwo'),
      skillLine('ultimate'),
      `道具：回血 ${itemCooldown('health-potion')}｜魔力 ${itemCooldown('mana-potion')}｜狂暴 ${itemCooldown('berserk-potion')}`,
      `攻擊：${Math.round(player.getAttackPower())}　防禦：${player.getDefense()}　狀態：${player.getStatusSummary()}`,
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

    this.closeInventoryPanel();
    this.closeShopPanel();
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
    this.closeInventoryPanel();
    this.closeShopPanel();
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
    this.closeInventoryPanel();
    this.closeShopPanel();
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
    this.input.keyboard?.off('keydown-B', this.handleInventoryKey, this);
    this.unbindGameEvents();
    this.clearLevelUpFeedback();
    this.clearInventoryHud();
    this.hideTooltip();
    this.skillPanelRows = [];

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