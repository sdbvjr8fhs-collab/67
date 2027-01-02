import Phaser from 'phaser';
import { ITEM_IDS, type ItemId } from '../data/items';

export type InventorySnapshot = Partial<Record<ItemId, number>>;

/** 純邏輯道具欄。數量變動時發出 'changed'(itemId, count)。 */
export class Inventory extends Phaser.Events.EventEmitter {
  private counts: Record<ItemId, number> = {
    'health-potion': 0,
    'mana-potion': 0,
    'enhance-stone': 0,
    gold: 0
  };

  constructor(initial: InventorySnapshot = {}) {
    super();
    ITEM_IDS.forEach((id) => {
      this.counts[id] = Inventory.sanitize(initial[id]);
    });
  }

  public getCount(itemId: ItemId): number {
    return this.counts[itemId];
  }

  public has(itemId: ItemId, amount = 1): boolean {
    return this.counts[itemId] >= amount;
  }

  public add(itemId: ItemId, amount: number) {
    const value = Inventory.sanitize(amount);
    if (value <= 0) return;
    this.counts[itemId] += value;
    this.emit('changed', itemId, this.counts[itemId]);
  }

  public remove(itemId: ItemId, amount = 1): boolean {
    const value = Inventory.sanitize(amount);
    if (value <= 0 || !this.has(itemId, value)) return false;
    this.counts[itemId] -= value;
    this.emit('changed', itemId, this.counts[itemId]);
    return true;
  }

  public snapshot(): InventorySnapshot {
    return { ...this.counts };
  }

  public restore(snapshot: InventorySnapshot) {
    ITEM_IDS.forEach((id) => {
      this.counts[id] = Inventory.sanitize(snapshot[id]);
      this.emit('changed', id, this.counts[id]);
    });
  }

  private static sanitize(value: unknown): number {
    return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  }
}
