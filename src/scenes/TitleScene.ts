import Phaser from 'phaser';
import { CONSTANTS } from '../constants';
import { CHARACTERS, DEFAULT_CHARACTER_ID, type CharacterId } from '../data/characters';
import { DEFAULT_MAP_ID } from '../data/maps';
import { createMenuButton } from '../ui/createMenuButton';

export class TitleScene extends Phaser.Scene {
  private isStarting = false;
  private selectedCharacterId: CharacterId = DEFAULT_CHARACTER_ID;
  private selectionText?: Phaser.GameObjects.Text;

  constructor() {
    super('TitleScene');
  }

  public create() {
    this.isStarting = false;
    this.selectedCharacterId = DEFAULT_CHARACTER_ID;

    const background = this.add.graphics();
    background.fillStyle(0x1a1a2e, 1);
    background.fillRect(0, 0, CONSTANTS.GAME_WIDTH, CONSTANTS.GAME_HEIGHT);
    background.fillStyle(0x16213e, 1);
    for (let x = 0; x < CONSTANTS.GAME_WIDTH; x += 180) {
      background.fillTriangle(x, CONSTANTS.GAME_HEIGHT, x + 90, 300, x + 180, CONSTANTS.GAME_HEIGHT);
    }

    const title = this.add.text(
      CONSTANTS.GAME_WIDTH / 2,
      120,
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

    this.add.text(CONSTANTS.GAME_WIDTH / 2, 270, '選擇角色（可按鍵盤 1～4）', {
      fontSize: '20px', color: '#ffffff', fontStyle: 'bold'
    }).setOrigin(0.5);

    const characterIds = Object.keys(CHARACTERS) as CharacterId[];
    characterIds.forEach((characterId, index) => {
      const character = CHARACTERS[characterId];
      const button = createMenuButton(
        this,
        132 + index * 178,
        335,
        `${index + 1}. ${character.name.replace(`玩家${index + 1}・`, '')}`,
        () => this.selectCharacter(characterId),
        165
      );
      const background = button.list[0] as Phaser.GameObjects.Rectangle;
      background.setFillStyle(character.primaryColor, 0.85);
    });

    this.selectionText = this.add.text(CONSTANTS.GAME_WIDTH / 2, 395, '', {
      fontSize: '18px', color: '#f1c40f', fontStyle: 'bold'
    }).setOrigin(0.5);
    this.updateSelectedCharacterText();

    createMenuButton(this, CONSTANTS.GAME_WIDTH / 2, 465, '開始遊戲', this.startGame.bind(this));

    const hint = this.add.text(
      CONSTANTS.GAME_WIDTH / 2,
      525,
      '選擇角色後，點擊開始遊戲或按 Enter',
      { fontSize: '18px', color: '#dfe6e9' }
    );
    hint.setOrigin(0.5);

    this.input.keyboard?.on('keydown-ENTER', this.handleEnter, this);
    this.input.keyboard?.on('keydown-ONE', this.handleSelectPlayerOne, this);
    this.input.keyboard?.on('keydown-TWO', this.handleSelectPlayerTwo, this);
    this.input.keyboard?.on('keydown-THREE', this.handleSelectPlayerThree, this);
    this.input.keyboard?.on('keydown-FOUR', this.handleSelectPlayerFour, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
  }

  private handleEnter(event: KeyboardEvent) {
    if (!event.repeat) this.startGame();
  }

  private handleSelectPlayerOne(event: KeyboardEvent) {
    if (!event.repeat) this.selectCharacter('player-one');
  }

  private handleSelectPlayerTwo(event: KeyboardEvent) {
    if (!event.repeat) this.selectCharacter('player-two');
  }

  private handleSelectPlayerThree(event: KeyboardEvent) {
    if (!event.repeat) this.selectCharacter('player-three');
  }

  private handleSelectPlayerFour(event: KeyboardEvent) {
    if (!event.repeat) this.selectCharacter('player-four');
  }

  private startGame() {
    if (this.isStarting) return;

    this.isStarting = true;
    this.input.keyboard?.off('keydown-ENTER', this.handleEnter, this);
    this.scene.start('GameScene', { mapId: DEFAULT_MAP_ID, characterId: this.selectedCharacterId });
  }

  private selectCharacter(characterId: CharacterId) {
    if (this.isStarting) return;
    this.selectedCharacterId = characterId;
    this.updateSelectedCharacterText();
  }

  private updateSelectedCharacterText() {
    const character = CHARACTERS[this.selectedCharacterId];
    this.selectionText?.setText(
      `已選擇：${character.name}｜HP ${character.maxHp} / MP ${character.maxMp}｜移速 ${character.moveSpeed}`
    );
  }

  private cleanup() {
    this.input.keyboard?.off('keydown-ENTER', this.handleEnter, this);
    this.input.keyboard?.off('keydown-ONE', this.handleSelectPlayerOne, this);
    this.input.keyboard?.off('keydown-TWO', this.handleSelectPlayerTwo, this);
    this.input.keyboard?.off('keydown-THREE', this.handleSelectPlayerThree, this);
    this.input.keyboard?.off('keydown-FOUR', this.handleSelectPlayerFour, this);
  }
}