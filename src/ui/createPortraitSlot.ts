import Phaser from 'phaser';

const portraitImages = new Map<string, Promise<HTMLImageElement | undefined>>();

function fetchPortrait(classId: string): Promise<HTMLImageElement | undefined> {
  const cached = portraitImages.get(classId);
  if (cached) return cached;

  const request = (async () => {
    let objectUrl: string | undefined;
    try {
      const url = new URL(`assets/portraits/${encodeURIComponent(classId)}.png`, document.baseURI);
      const response = await fetch(url);
      if (!response.ok) return undefined;

      const image = new Image();
      objectUrl = URL.createObjectURL(await response.blob());
      image.src = objectUrl;
      await image.decode();
      return image;
    } catch {
      // Missing files, unsupported images, and network errors all use the drawn fallback.
      return undefined;
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
  })();

  portraitImages.set(classId, request);
  return request;
}

export interface PortraitSlot {
  container: Phaser.GameObjects.Container;
  setClass(classId: string, color: number): void;
}

/** A portrait frame with a Phaser-drawn class-color fallback; it never enters Arcade Physics. */
export function createPortraitSlot(
  scene: Phaser.Scene,
  x: number,
  y: number,
  size: number,
  classId: string,
  color: number
): PortraitSlot {
  const innerSize = size - 12;
  const background = scene.add.rectangle(0, 0, size, size, 0x101820, 0.96);
  const fallback = scene.add.graphics();
  const fallbackLabel = scene.add.text(0, 0, '', {
    fontFamily: 'sans-serif', fontSize: `${Math.round(size * 0.38)}px`,
    color: '#ffffff', fontStyle: 'bold', stroke: '#101820', strokeThickness: 3
  }).setOrigin(0.5);
  const frame = scene.add.rectangle(0, 0, size, size, 0x000000, 0).setStrokeStyle(3, 0xf1c40f, 0.95);
  const container = scene.add.container(x, y, [background, fallback, fallbackLabel, frame]);
  container.setSize(size, size);

  let requestedClassId = '';
  let requestVersion = 0;
  let portrait: Phaser.GameObjects.Image | undefined;

  const setClass = (nextClassId: string, nextColor: number) => {
    if (requestedClassId === nextClassId) return;
    requestedClassId = nextClassId;
    const version = ++requestVersion;
    portrait?.destroy();
    portrait = undefined;
    background.setFillStyle(Phaser.Display.Color.IntegerToColor(nextColor).color, 0.96);
    fallback.clear();
    fallback.fillStyle(nextColor, 1);
    fallback.fillCircle(0, -innerSize * 0.16, innerSize * 0.2);
    fallback.fillRoundedRect(-innerSize * 0.29, innerSize * 0.06, innerSize * 0.58, innerSize * 0.44, innerSize * 0.16);
    fallbackLabel.setText(nextClassId.slice(0, 1).toUpperCase());
    fallbackLabel.setVisible(true);

    void fetchPortrait(nextClassId).then((image) => {
      if (!image || version !== requestVersion || !container.active || !scene.sys.isActive()) return;
      const textureKey = `portrait_${nextClassId}`;
      if (!scene.textures.exists(textureKey)) scene.textures.addImage(textureKey, image);
      const texture = scene.textures.get(textureKey).getSourceImage() as HTMLImageElement;
      const scale = innerSize / Math.max(texture.width, texture.height);
      portrait = scene.add.image(0, 0, textureKey).setScale(scale);
      container.addAt(portrait, 3);
      fallback.setVisible(false);
      fallbackLabel.setVisible(false);
    });
  };

  setClass(classId, color);
  return { container, setClass };
}