import Phaser from 'phaser';
import { CONSTANTS } from './constants';
import { GameScene } from './scenes/GameScene';
import { TitleScene } from './scenes/TitleScene';
import { UIScene } from './scenes/UIScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: CONSTANTS.GAME_WIDTH,
  height: CONSTANTS.GAME_HEIGHT,
  parent: 'game-container',
  backgroundColor: '#111111',
  render: {
    antialias: true,
    pixelArt: false,
    roundPixels: true
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: CONSTANTS.GRAVITY_Y },
      debug: false
    }
  },
  scene: [TitleScene, GameScene, UIScene]
};

window.addEventListener('load', () => {
  new Phaser.Game(config);
});
