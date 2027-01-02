import { ENHANCE_MAX, type AffixRoll, type GearInstance, type GearKey } from '../data/gear';
import { ITEMS, type ItemId } from '../data/items';

/** 儲存工匠打造出的獨立裝備實例。 */
export class GearBag {
  private instances: GearInstance[] = [];
  private nextUid = 1;

  public add(itemId: ItemId, affixes: AffixRoll[]): GearInstance {
    const uid: GearKey = `gear:${this.nextUid++}`;
    const instance: GearInstance = {
      uid,
      itemId,
      enhanceLevel: 0,
      affixes: affixes.map((roll) => ({ ...roll }))
    };
    this.instances.push(instance);
    return instance;
  }

  public get(uid: GearKey): GearInstance | undefined {
    return this.instances.find((item) => item.uid === uid);
  }

  public remove(uid: GearKey): boolean {
    const index = this.instances.findIndex((item) => item.uid === uid);
    if (index < 0) return false;
    this.instances.splice(index, 1);
    return true;
  }

  public list(): GearInstance[] {
    return this.instances;
  }

  public getNextUid(): number {
    return this.nextUid;
  }

  public snapshot(): GearInstance[] {
    return this.instances.map((item) => ({
      uid: item.uid,
      itemId: item.itemId,
      enhanceLevel: item.enhanceLevel,
      affixes: item.affixes.map((roll) => ({ ...roll }))
    }));
  }

  public restore(instances: GearInstance[], nextUid?: number) {
    let maxUid = 0;
    this.instances = [];
    for (const raw of instances) {
      if (!raw || !ITEMS[raw.itemId]?.equipmentSlot) continue;
      const numericId = Number.parseInt(String(raw.uid).replace(/^gear:/, ''), 10);
      if (!Number.isFinite(numericId) || numericId <= 0) continue;
      maxUid = Math.max(maxUid, numericId);
      const enhanceLevel = Math.max(0, Math.min(ENHANCE_MAX, Math.floor(raw.enhanceLevel || 0)));
      const affixes = Array.isArray(raw.affixes)
        ? raw.affixes.map((roll) => ({ type: roll.type, value: Math.floor(roll.value) }))
        : [];
      this.instances.push({
        uid: `gear:${numericId}`,
        itemId: raw.itemId,
        enhanceLevel,
        affixes
      });
    }
    this.nextUid = Math.max(maxUid + 1, typeof nextUid === 'number' && Number.isFinite(nextUid) ? Math.floor(nextUid) : 1);
  }
}
