import Phaser from 'phaser';
import { CONSTANTS } from '../constants';
import { DEFAULT_MAP_ID } from '../data/maps';
import { createMenuButton } from '../ui/createMenuButton';

export class TitleScene extends Phaser.Scene {
  private isStarting = false;

  constructor() {
    super('TitleScene');
  }

  public create() {
    this.isStarting = false;

    const background = this.add.graphics();
    background.fillStyle(0x1a1a2e, 1);
    background.fillRect(0, 0, CONSTANTS.GAME_WIDTH, CONSTANTS.GAME_HEIGHT);
    background.fillStyle(0x16213e, 1);
    for (let x = 0; x < CONSTANTS.GAME_WIDTH; x += 180) {
      background.fillTriangle(x, CONSTANTS.GAME_HEIGHT, x + 90, 300, x + 180, CONSTANTS.GAME_HEIGHT);
    }

    const title = this.add.text(
      CONSTANTS.GAME_WIDTH / 2,
      190,
      '楓之谷風格\n2D 橫向捲軸 MVP',
      {
        fontSize: '44px',
        color: '#f1c40f',
        fontStyle: 'bold',
        align: 'center',
        stroke: '#000000',
        strokeThickness: 6,
        lineSpacing: 10
      }
    );
    title.setOrigin(0.5);

    createMenuButton(
      this,
      CONSTANTS.GAME_WIDTH / 2,
      370,
      '開始遊戲',
      this.startGame.bind(this)
    );

    const hint = this.add.text(
      CONSTANTS.GAME_WIDTH / 2,
      435,
      '點擊按鈕或按 Enter 開始',
      { fontSize: '18px', color: '#dfe6e9' }
    );
    hint.setOrigin(0.5);

    this.input.keyboard?.on('keydown-ENTER', this.handleEnter, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
  }

  private handleEnter(event: KeyboardEvent) {
    if (!event.repeat) this.startGame();
  }

  private startGame() {
    if (this.isStarting) return;

    this.isStarting = true;
    this.input.keyboard?.off('keydown-ENTER', this.handleEnter, this);
    this.scene.start('GameScene', { mapId: DEFAULT_MAP_ID });
  }

  private cleanup() {
    this.input.keyboard?.off('keydown-ENTER', this.handleEnter, this);
  }
}