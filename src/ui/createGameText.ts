import Phaser from 'phaser';

/** Shared Canvas text defaults: Traditional Chinese-capable font fallback and safe glyph padding. */
export const GAME_TEXT_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif',
  resolution: Math.min(window.devicePixelRatio || 1, 2),
  padding: { x: 4, y: 6 }
};

/** Create Phaser text with the shared safe padding while preserving per-label overrides. */
export function createGameText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string | string[],
  style: Phaser.Types.GameObjects.Text.TextStyle = {}
): Phaser.GameObjects.Text {
  const customPadding = style.padding;
  const padding = typeof customPadding === 'number'
    ? { x: customPadding, y: customPadding }
    : customPadding ?? {};

  return scene.add.text(Math.round(x), Math.round(y), text, {
    ...GAME_TEXT_STYLE,
    ...style,
    padding: {
      x: Math.max(GAME_TEXT_STYLE.padding?.x ?? 4, padding.x ?? 0),
      y: Math.max(GAME_TEXT_STYLE.padding?.y ?? 6, padding.y ?? 0)
    }
  });
}