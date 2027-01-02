import Phaser from 'phaser';
import { ITEMS, type ItemId } from '../data/items';

/** 以簡單向量圖形繪製道具圖示（道具欄與掉落物共用）。 */
export function drawItemIcon(
  graphics: Phaser.GameObjects.Graphics,
  itemId: ItemId,
  cx: number,
  cy: number,
  size: number
) {
  const { color, shape } = ITEMS[itemId];
  const r = size / 2;
  graphics.lineStyle(2, 0xffffff, 0.9);
  graphics.fillStyle(color, 1);

  if (shape === 'potion') {
    graphics.fillCircle(cx, cy + r * 0.25, r * 0.7);
    graphics.strokeCircle(cx, cy + r * 0.25, r * 0.7);
    graphics.fillStyle(0xffffff, 0.9);
    graphics.fillRect(cx - r * 0.2, cy - r, r * 0.4, r * 0.55);
    graphics.fillStyle(0xffffff, 0.35);
    graphics.fillCircle(cx - r * 0.25, cy, r * 0.18);
  } else if (shape === 'stone') {
    graphics.fillTriangle(cx, cy - r, cx + r * 0.75, cy, cx, cy + r);
    graphics.fillTriangle(cx, cy - r, cx - r * 0.75, cy, cx, cy + r);
    graphics.lineBetween(cx, cy - r, cx + r * 0.75, cy);
    graphics.lineBetween(cx + r * 0.75, cy, cx, cy + r);
    graphics.lineBetween(cx, cy + r, cx - r * 0.75, cy);
    graphics.lineBetween(cx - r * 0.75, cy, cx, cy - r);
  } else {
    graphics.fillCircle(cx, cy, r * 0.8);
    graphics.strokeCircle(cx, cy, r * 0.8);
    graphics.lineStyle(2, 0xb7950b, 1);
    graphics.strokeCircle(cx, cy, r * 0.5);
  }
}
