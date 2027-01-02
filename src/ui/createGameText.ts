import Phaser from 'phaser';

/** Shared Canvas text defaults: Traditional Chinese-capable font fallback and safe glyph padding. */
export const GAME_TEXT_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: '"PingFang TC", "Microsoft JhengHei", "Noto Sans CJK TC", sans-serif',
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

  return scene.add.text(x, y, text, {
    ...GAME_TEXT_STYLE,
    ...style,
    padding: {
      x: GAME_TEXT_STYLE.padding?.x ?? 4,
      y: GAME_TEXT_STYLE.padding?.y ?? 6,
      ...padding
    }
  });
}