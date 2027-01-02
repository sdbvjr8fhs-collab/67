import Phaser from 'phaser';
import { createGameText } from '../../ui/createGameText';

/**
 * 短效視覺特效圖層（刀光、衝擊波、跳字）。
 * 所有物件都會被追蹤，動畫結束或 clear() 時安全銷毀。
 */
export class EffectLayer {
  private readonly objects = new Set<Phaser.GameObjects.GameObject>();
  private disposed = false;

  constructor(private readonly scene: Phaser.Scene) {}

  /** 扇形刀光：以 (x, y) 為圓心、朝 angle 方向揮出。 */
  public slash(x: number, y: number, angle: number, range: number, arcDeg: number, color: number, scale = 1) {
    if (!this.canDraw()) return;
    const half = Phaser.Math.DegToRad(arcDeg) / 2;
    const g = this.scene.add.graphics({ x, y }).setDepth(60).setRotation(angle);
    g.fillStyle(color, 0.35);
    g.slice(0, 0, range * scale, -half, half, false);
    g.fillPath();
    g.lineStyle(5, 0xffffff, 0.9);
    g.beginPath();
    g.arc(0, 0, range * scale * 0.92, -half, half, false);
    g.strokePath();
    g.lineStyle(2, color, 1);
    g.beginPath();
    g.arc(0, 0, range * scale * 0.7, -half * 0.85, half * 0.85, false);
    g.strokePath();
    this.fadeOut(g, { scaleX: 1.12, scaleY: 1.12 }, 190);
  }

  /** 圓形衝擊波。 */
  public burst(x: number, y: number, radius: number, color: number, duration = 260) {
    if (!this.canDraw()) return;
    const circle = this.scene.add.circle(x, y, radius, color, 0.3).setDepth(55);
    circle.setStrokeStyle(3, color, 0.9);
    circle.setScale(0.25);
    this.fadeOut(circle, { scaleX: 1, scaleY: 1 }, duration);
  }

  public floatText(x: number, y: number, text: string, color = '#ffffff', fontSize = 16) {
    if (!this.canDraw()) return;
    const label = createGameText(this.scene, x, y, text, {
      fontSize: `${fontSize}px`, color, fontStyle: 'bold', stroke: '#000000', strokeThickness: 4,
      padding: { x: 5, y: Math.max(7, Math.ceil(fontSize * 0.4)) }
    }).setOrigin(0.5).setDepth(160);
    this.fadeOut(label, { y: y - 34 }, 750);
  }

  public clear() {
    this.disposed = true;
    [...this.objects].forEach((obj) => this.release(obj));
    this.objects.clear();
  }

  private canDraw(): boolean {
    return !this.disposed && Boolean(this.scene?.sys?.isActive());
  }

  private fadeOut(obj: Phaser.GameObjects.GameObject, props: Record<string, number>, duration: number) {
    this.objects.add(obj);
    this.scene.tweens.add({
      targets: obj,
      alpha: 0,
      ...props,
      duration,
      ease: 'Cubic.Out',
      onComplete: () => this.release(obj)
    });
  }

  private release(obj: Phaser.GameObjects.GameObject) {
    this.objects.delete(obj);
    // 場景關閉時物件可能已被 display list 銷毀（scene 會是 undefined），需先檢查
    if (obj.scene) {
      this.scene.tweens?.killTweensOf(obj);
      obj.destroy();
    }
  }
}
