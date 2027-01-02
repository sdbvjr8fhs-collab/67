import Phaser from 'phaser';
import { DROP_TABLES, type DropTableId } from '../data/drops';
import { ITEMS, type ItemId } from '../data/items';
import type { Player } from '../entities/Player';
import { drawItemIcon } from '../ui/drawItemIcon';
import { createGameText } from '../ui/createGameText';

const ICON_SIZE = 24;
const PICKUP_DELAY = 450; // 掉落後多久才可拾取 (毫秒)，讓彈出動畫先播完
const MAGNET_RANGE = 90; // 靠近到此距離會自動吸附
const MAGNET_SPEED = 320;
const LIFETIME = 30000; // 掉落物存在時間 (毫秒)
const BLINK_START = 24000;

/** 管理場上的掉落物：生成、吸附、拾取、逾時消失與清理。 */
export class LootSystem {
  private group?: Phaser.Physics.Arcade.Group;
  private readonly scene: Phaser.Scene;
  private readonly player: Player;

  constructor(
    scene: Phaser.Scene,
    player: Player,
    solidPlatforms: Phaser.Physics.Arcade.StaticGroup,
    oneWayPlatforms: Phaser.Physics.Arcade.StaticGroup
  ) {
    this.scene = scene;
    this.player = player;
    this.group = scene.physics.add.group({ allowGravity: true });
    scene.physics.add.collider(this.group, solidPlatforms);
    scene.physics.add.collider(this.group, oneWayPlatforms);
    scene.physics.add.overlap(player, this.group, (_playerObj, dropObj) => {
      this.collect(dropObj as Phaser.Physics.Arcade.Sprite);
    });
  }

  public spawnFromTable(tableId: DropTableId, x: number, y: number) {
    DROP_TABLES[tableId].forEach((rule) => {
      if (Math.random() >= rule.chance) return;
      this.spawnDrop(rule.itemId, Phaser.Math.Between(rule.min, rule.max), x, y);
    });
  }

  public spawnDrop(itemId: ItemId, quantity: number, x: number, y: number) {
    if (!this.group?.children || quantity <= 0) return;

    const drop = this.group.create(x, y - 10, this.ensureTexture(itemId)) as Phaser.Physics.Arcade.Sprite;
    drop.setDepth(60);
    drop.setCollideWorldBounds(true);
    drop.setBounce(0.35);
    drop.setDragX(260);
    drop.setVelocity(Phaser.Math.Between(-110, 110), Phaser.Math.Between(-320, -220));
    drop.setData('itemId', itemId);
    drop.setData('quantity', quantity);
    drop.setData('spawnedAt', this.scene.time.now);
    drop.setData('magnet', false);
  }

  public update() {
    const group = this.group;
    if (!group?.children?.entries) return;

    const now = this.scene.time.now;
    const playerAlive = !this.player.getIsDead();
    const drops = group.getChildren();
    for (let index = drops.length - 1; index >= 0; index--) {
      const drop = drops[index] as Phaser.Physics.Arcade.Sprite;
      if (!drop.active) continue;

      const age = now - (drop.getData('spawnedAt') as number);
      if (age >= LIFETIME) {
        drop.destroy();
        continue;
      }
      drop.setAlpha(age >= BLINK_START && Math.floor(now / 120) % 2 === 0 ? 0.35 : 1);
      if (!playerAlive || age < PICKUP_DELAY) continue;

      const body = drop.body as Phaser.Physics.Arcade.Body;
      const distance = Phaser.Math.Distance.Between(drop.x, drop.y, this.player.x, this.player.y);
      if (distance <= MAGNET_RANGE) {
        drop.setData('magnet', true);
        body.setAllowGravity(false);
        this.scene.physics.moveToObject(drop, this.player, MAGNET_SPEED);
      } else if (drop.getData('magnet')) {
        drop.setData('magnet', false);
        body.setAllowGravity(true);
      }
    }
  }

  public destroy() {
    if (this.group?.children?.entries) {
      this.group.clear(true, true);
    }
    this.group = undefined;
  }

  private collect(drop: Phaser.Physics.Arcade.Sprite) {
    if (!drop.active || this.player.getIsDead()) return;
    const spawnedAt = drop.getData('spawnedAt') as number;
    if (this.scene.time.now - spawnedAt < PICKUP_DELAY) return;

    const itemId = drop.getData('itemId') as ItemId;
    const quantity = drop.getData('quantity') as number;
    this.player.getInventory().add(itemId, quantity);
    this.showPickupText(drop.x, drop.y, `+${quantity} ${ITEMS[itemId].name}`, ITEMS[itemId].color);
    drop.destroy();
  }

  private showPickupText(x: number, y: number, message: string, color: number) {
    const text = createGameText(this.scene, x, y - 24, message, {
      fontSize: '15px',
      color: `#${color.toString(16).padStart(6, '0')}`,
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
      padding: { x: 5, y: 7 }
    }).setOrigin(0.5).setDepth(140);
    this.scene.tweens.add({
      targets: text,
      y: text.y - 32,
      alpha: 0,
      duration: 700,
      ease: 'Cubic.Out',
      onComplete: () => text.destroy()
    });
  }

  private ensureTexture(itemId: ItemId): string {
    const key = `loot_${itemId}`;
    if (this.scene.textures.exists(key)) return key;
    const graphics = this.scene.make.graphics({ x: 0, y: 0 });
    drawItemIcon(graphics, itemId, ICON_SIZE / 2, ICON_SIZE / 2, ICON_SIZE - 4);
    graphics.generateTexture(key, ICON_SIZE, ICON_SIZE);
    graphics.destroy();
    return key;
  }
}
