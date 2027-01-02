import Phaser from 'phaser';
import { CONSTANTS } from '../../constants';
import { createGameText } from '../../ui/createGameText';
import type { EffectLayer } from './SlashEffect';

/**
 * 讀條管理：以 update(delta) 累計進度（不使用計時器），
 * 完成時呼叫 onComplete；被打斷時取消並顯示提示。
 */
export class CastBar {
  private active = false;
  private elapsed = 0;
  private duration = 0;
  private onComplete?: () => void;
  private graphics?: Phaser.GameObjects.Graphics;
  private label?: Phaser.GameObjects.Text;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly owner: Phaser.GameObjects.Sprite,
    private readonly effects: EffectLayer
  ) {}

  public isActive(): boolean {
    return this.active;
  }

  public start(duration: number, skillName: string, onComplete: () => void) {
    this.cancel();
    if (!this.scene?.sys?.isActive()) return;
    this.active = true;
    this.elapsed = 0;
    this.duration = Math.max(1, duration);
    this.onComplete = onComplete;
    this.graphics = this.scene.add.graphics().setDepth(120);
    this.label = createGameText(this.scene, this.owner.x, this.owner.y, skillName, {
      fontSize: '12px', color: '#d6eaf8', fontStyle: 'bold', stroke: '#000000', strokeThickness: 3,
      padding: { x: 4, y: 6 }
    }).setOrigin(0.5, 1).setDepth(121);
    this.draw();
  }

  public update(delta: number) {
    if (!this.active) return;
    this.elapsed += delta;
    if (this.elapsed >= this.duration) {
      const done = this.onComplete;
      this.cancel();
      done?.();
      return;
    }
    this.draw();
  }

  /** 被打斷：取消讀條並顯示提示。回傳是否真的打斷了施法。 */
  public interrupt(): boolean {
    if (!this.active) return false;
    const x = this.owner.x;
    const y = this.owner.y - CONSTANTS.PLAYER_HEIGHT / 2 - 40;
    this.cancel();
    this.effects.floatText(x, y, '被打斷！', '#ff6b6b', 18);
    return true;
  }

  /** 靜默取消（死亡、切換職業、場景清理時使用）。 */
  public cancel() {
    this.active = false;
    this.elapsed = 0;
    this.onComplete = undefined;
    if (this.graphics?.scene) this.graphics.destroy();
    if (this.label?.scene) this.label.destroy();
    this.graphics = undefined;
    this.label = undefined;
  }

  public destroy() {
    this.cancel();
  }

  private draw() {
    if (!this.graphics?.scene || !this.label?.scene) return;
    const width = 48;
    const height = 7;
    const x = this.owner.x - width / 2;
    const y = this.owner.y - CONSTANTS.PLAYER_HEIGHT / 2 - 26;
    const progress = Phaser.Math.Clamp(this.elapsed / this.duration, 0, 1);
    this.graphics.clear();
    this.graphics.fillStyle(0x000000, 0.75);
    this.graphics.fillRect(x - 1, y - 1, width + 2, height + 2);
    this.graphics.fillStyle(0x5dade2, 1);
    this.graphics.fillRect(x, y, width * progress, height);
    this.label.setPosition(this.owner.x, y - 2);
  }
}
