import Phaser from 'phaser';
import { ITEMS, type ItemId } from '../data/items';

/** 以簡單向量圖形繪製道具圖示（道具欄與掉落物共用）。 */
export function drawItemIcon(
  graphics: Phaser.GameObjects.Graphics,
  itemId: ItemId,
  cx: number,
  cy: number,
  size: number,
  colorOverride?: number
) {
  const { color: itemColor, shape } = ITEMS[itemId];
  const color = colorOverride ?? itemColor;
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
  } else if (shape === 'weapon') {
    graphics.lineStyle(4, color, 1);
    graphics.lineBetween(cx - r * 0.65, cy + r * 0.65, cx + r * 0.65, cy - r * 0.65);
    graphics.lineStyle(3, 0xffffff, 1);
    graphics.lineBetween(cx - r * 0.5, cy + r * 0.15, cx + r * 0.15, cy + r * 0.5);
    graphics.fillStyle(0x8e5a2a, 1);
    graphics.fillRect(cx - r * 0.75, cy + r * 0.45, r * 0.5, r * 0.2);
  } else if (shape === 'armor') {
    graphics.fillPoints([
      new Phaser.Math.Vector2(cx - r * 0.7, cy - r * 0.8),
      new Phaser.Math.Vector2(cx, cy - r * 0.55),
      new Phaser.Math.Vector2(cx + r * 0.7, cy - r * 0.8),
      new Phaser.Math.Vector2(cx + r * 0.55, cy + r * 0.25),
      new Phaser.Math.Vector2(cx, cy + r * 0.85),
      new Phaser.Math.Vector2(cx - r * 0.55, cy + r * 0.25)
    ], true, true);
    graphics.strokePoints([
      new Phaser.Math.Vector2(cx - r * 0.7, cy - r * 0.8),
      new Phaser.Math.Vector2(cx, cy - r * 0.55),
      new Phaser.Math.Vector2(cx + r * 0.7, cy - r * 0.8),
      new Phaser.Math.Vector2(cx + r * 0.55, cy + r * 0.25),
      new Phaser.Math.Vector2(cx, cy + r * 0.85),
      new Phaser.Math.Vector2(cx - r * 0.55, cy + r * 0.25),
      new Phaser.Math.Vector2(cx - r * 0.7, cy - r * 0.8)
    ], true);
  } else if (shape === 'charm') {
    graphics.fillStyle(color, 1);
    graphics.fillCircle(cx, cy, r * 0.55);
    graphics.strokeCircle(cx, cy, r * 0.7);
    graphics.fillStyle(0xffffff, 0.9);
    graphics.fillCircle(cx, cy, r * 0.22);
  } else {
    graphics.fillCircle(cx, cy, r * 0.8);
    graphics.strokeCircle(cx, cy, r * 0.8);
    graphics.lineStyle(2, 0xb7950b, 1);
    graphics.strokeCircle(cx, cy, r * 0.5);
  }
}
