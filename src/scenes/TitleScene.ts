import Phaser from 'phaser';
import { CONSTANTS } from '../constants';
import { CLASSES, CLASS_IDS, DEFAULT_CLASS_ID, type ClassId } from '../data/classes';
import { DEFAULT_MAP_ID } from '../data/maps';
import { createMenuButton } from '../ui/createMenuButton';
import { createGameText } from '../ui/createGameText';
import { createPortraitSlot, type PortraitSlot } from '../ui/createPortraitSlot';

const SELECT_KEY_NAMES = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX'] as const;

export class TitleScene extends Phaser.Scene {
  private isStarting = false;
  private selectedClassId: ClassId = DEFAULT_CLASS_ID;
  private selectionText?: Phaser.GameObjects.Text;
  private taglineText?: Phaser.GameObjects.Text;
  private skillText?: Phaser.GameObjects.Text;
  private highlight?: Phaser.GameObjects.Rectangle;
  private portraitSlot?: PortraitSlot;
  private buttonCenters = new Map<ClassId, { x: number; y: number }>();
  private keyHandlers: Array<{ event: string; handler: (event: KeyboardEvent) => void }> = [];

  constructor() {
    super('TitleScene');
  }

  public create() {
    this.isStarting = false;
    this.selectedClassId = DEFAULT_CLASS_ID;
    this.buttonCenters = new Map();
    this.keyHandlers = [];

    const background = this.add.graphics();
    background.fillStyle(0x1a1a2e, 1);
    background.fillRect(0, 0, CONSTANTS.GAME_WIDTH, CONSTANTS.GAME_HEIGHT);
    background.fillStyle(0x16213e, 1);
    for (let x = 0; x < CONSTANTS.GAME_WIDTH; x += 180) {
      background.fillTriangle(x, CONSTANTS.GAME_HEIGHT, x + 90, 300, x + 180, CONSTANTS.GAME_HEIGHT);
    }

    createGameText(this, CONSTANTS.GAME_WIDTH / 2, 70, '楓之谷風格 2D 橫向捲軸 MVP', {
      fontSize: '34px', color: '#f1c40f', fontStyle: 'bold', stroke: '#000000', strokeThickness: 6
    }).setOrigin(0.5);

    createGameText(this, CONSTANTS.GAME_WIDTH / 2, 130, '選擇前期職業（可按鍵盤 1～6）', {
      fontSize: '20px', color: '#ffffff', fontStyle: 'bold'
    }).setOrigin(0.5);

    this.highlight = this.add.rectangle(0, 0, 232, 58, 0x000000, 0).setStrokeStyle(4, 0xf1c40f, 1).setVisible(false);

    CLASS_IDS.forEach((classId, index) => {
      const def = CLASSES[classId];
      const x = 140 + (index % 3) * 260;
      const y = 190 + Math.floor(index / 3) * 72;
      const button = createMenuButton(this, x, y, `${index + 1}. ${def.name}`, () => this.selectClass(classId), 220);
      (button.list[0] as Phaser.GameObjects.Rectangle).setFillStyle(def.primaryColor, 0.9);
      this.buttonCenters.set(classId, { x, y });
    });

    this.selectionText = createGameText(this, 430, 352, '', {
      fontSize: '20px', color: '#f1c40f', fontStyle: 'bold'
    }).setOrigin(0.5);
    this.taglineText = createGameText(this, 430, 388, '', {
      fontSize: '17px', color: '#ffffff', align: 'center', wordWrap: { width: 540 }
    }).setOrigin(0.5);
    this.skillText = createGameText(this, 430, 428, '', {
      fontSize: '14px', color: '#aed6f1', align: 'center', wordWrap: { width: 560 }
    }).setOrigin(0.5);
    this.portraitSlot = createPortraitSlot(this, 100, 340, 72, this.selectedClassId, CLASSES[this.selectedClassId].primaryColor);
    this.updateSelection();

    createMenuButton(this, CONSTANTS.GAME_WIDTH / 2, 492, '開始遊戲', this.startGame.bind(this));

    createGameText(this, CONSTANTS.GAME_WIDTH / 2, 548, '選擇職業後，點擊開始遊戲或按 Enter', {
      fontSize: '18px', color: '#dfe6e9'
    }).setOrigin(0.5);

    this.bindKey('keydown-ENTER', (event) => {
      if (!event.repeat) this.startGame();
    });
    SELECT_KEY_NAMES.forEach((keyName, index) => {
      this.bindKey(`keydown-${keyName}`, (event) => {
        const classId = CLASS_IDS[index];
        if (!event.repeat && classId) this.selectClass(classId);
      });
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
  }

  private bindKey(event: string, handler: (event: KeyboardEvent) => void) {
    this.input.keyboard?.on(event, handler, this);
    this.keyHandlers.push({ event, handler });
  }

  private startGame() {
    if (this.isStarting) return;
    this.isStarting = true;
    this.scene.start('GameScene', { mapId: DEFAULT_MAP_ID, characterId: this.selectedClassId });
  }

  private selectClass(classId: ClassId) {
    if (this.isStarting) return;
    this.selectedClassId = classId;
    this.updateSelection();
  }

  private updateSelection() {
    const def = CLASSES[this.selectedClassId];
    this.selectionText?.setText(`${def.name}｜HP ${def.maxHp} / MP ${def.maxMp}｜移速 ${def.moveSpeed}`);
    this.taglineText?.setText(def.tagline);
    this.skillText?.setText(
      `普攻：${def.basicAttack.name}（Z／滑鼠左鍵）　Q：${def.skillOne.name}　E：${def.skillTwo.name}　C：${def.skillThree.name}（Lv.10）　R：${def.ultimate.name}`
    );
    this.portraitSlot?.setClass(def.id, def.primaryColor);
    const center = this.buttonCenters.get(this.selectedClassId);
    if (center && this.highlight) this.highlight.setPosition(center.x, center.y).setVisible(true);
  }

  private cleanup() {
    this.keyHandlers.forEach(({ event, handler }) => this.input.keyboard?.off(event, handler, this));
    this.keyHandlers = [];
    this.buttonCenters.clear();
    this.selectionText = undefined;
    this.taglineText = undefined;
    this.skillText = undefined;
    this.highlight = undefined;
    this.portraitSlot = undefined;
  }
}
