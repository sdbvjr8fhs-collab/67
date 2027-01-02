import Phaser from 'phaser';
import { createGameText } from './createGameText';

export function createMenuButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  onClick: () => void,
  width = 220,
  textStyle: Phaser.Types.GameObjects.Text.TextStyle = {},
  height = 46
): Phaser.GameObjects.Container {
  const background = scene.add.rectangle(0, 0, width, height, 0x2c3e50, 1);
  background.setStrokeStyle(2, 0x95a5a6, 1);

  const text = createGameText(scene, 0, 0, label, {
    fontSize: '15px',
    color: '#ffffff',
    fontStyle: 'bold',
    ...textStyle
  });
  text.setOrigin(0.5);
  text.setWordWrapWidth(width - 16);

  const button = scene.add.container(x, y, [background, text]);
  button.setSize(width, height);
  button.setInteractive({ useHandCursor: true });
  button.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
  button.on('pointerover', () => background.setFillStyle(0x34495e));
  button.on('pointerout', () => background.setFillStyle(0x2c3e50));
  button.on('pointerdown', () => background.setFillStyle(0x1abc9c));
  button.on('pointerup', () => {
    background.setFillStyle(0x34495e);
    onClick();
  });

  return button;
}