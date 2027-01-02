# Character portraits

Place optional PNG portraits in this folder using the playable class ID as the filename, for example:

- `swordsman.png`
- `mage.png`
- `ghost-swordsman.png`

The character selection screen and in-game HUD load `assets/portraits/{classId}.png` when available. Missing or unreadable files automatically use the Phaser-drawn class-color fallback.