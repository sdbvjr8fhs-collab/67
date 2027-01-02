import { CONSTANTS } from '../constants';

export type MapId = 'safe-zone' | 'training-ground' | 'dungeon';

export interface PlatformDefinition {
  x: number;
  y: number;
  width: number;
  height: number;
  isOneWay: boolean;
}

export interface MonsterSpawnDefinition {
  x: number;
  y: number;
  patrol: number;
}

export interface PortalDefinition {
  x: number;
  y: number;
  label: string;
  targetMapId: MapId;
}

export interface BossSpawnDefinition {
  x: number;
  y: number;
}

export interface MapDefinition {
  id: MapId;
  name: string;
  backgroundColor: number;
  landscapeColor: number;
  playerSpawn: { x: number; y: number };
  platforms: PlatformDefinition[];
  monsterSpawns: MonsterSpawnDefinition[];
  portals: PortalDefinition[];
  bossSpawn?: BossSpawnDefinition;
}

const ground: PlatformDefinition = {
  x: CONSTANTS.WORLD_WIDTH / 2,
  y: CONSTANTS.WORLD_HEIGHT - 48,
  width: CONSTANTS.WORLD_WIDTH,
  height: 32,
  isOneWay: false
};

export const DEFAULT_MAP_ID: MapId = 'safe-zone';

export const MAPS: Record<MapId, MapDefinition> = {
  'safe-zone': {
    id: 'safe-zone',
    name: '復活點（安全區）',
    backgroundColor: 0x16304a,
    landscapeColor: 0x204d63,
    playerSpawn: { x: 160, y: 650 },
    platforms: [
      ground,
      { x: 410, y: 610, width: 300, height: 24, isOneWay: true },
      { x: 860, y: 520, width: 260, height: 24, isOneWay: true },
      { x: 1290, y: 610, width: 360, height: 24, isOneWay: false },
      { x: 1740, y: 470, width: 280, height: 24, isOneWay: true }
    ],
    monsterSpawns: [],
    portals: [
      { x: 560, y: 690, label: '前往基礎刷怪練等圖', targetMapId: 'training-ground' },
      { x: 980, y: 690, label: '前往副本地圖', targetMapId: 'dungeon' }
    ]
  },
  'training-ground': {
    id: 'training-ground',
    name: '基礎刷怪練等圖',
    backgroundColor: 0x1a1a2e,
    landscapeColor: 0x16213e,
    playerSpawn: { x: 330, y: 650 },
    platforms: [
      ground,
      { x: 500, y: 600, width: 400, height: 24, isOneWay: false },
      { x: 1000, y: 520, width: 300, height: 24, isOneWay: true },
      { x: 1450, y: 440, width: 350, height: 24, isOneWay: true },
      { x: 1900, y: 560, width: 300, height: 24, isOneWay: false },
      { x: 800, y: 380, width: 250, height: 24, isOneWay: true },
      { x: 1300, y: 300, width: 300, height: 24, isOneWay: true }
    ],
    monsterSpawns: [
      { x: 600, y: 500, patrol: 75 },
      { x: 1000, y: 400, patrol: 100 },
      { x: 1450, y: 350, patrol: 140 },
      { x: 1900, y: 500, patrol: 100 }
    ],
    portals: [
      { x: 150, y: 690, label: '返回復活點（安全區）', targetMapId: 'safe-zone' }
    ]
  },
  dungeon: {
    id: 'dungeon',
    name: '副本地圖',
    backgroundColor: 0x2b193d,
    landscapeColor: 0x21132f,
    playerSpawn: { x: 380, y: 650 },
    platforms: [
      ground,
      { x: 460, y: 610, width: 230, height: 24, isOneWay: false },
      { x: 780, y: 500, width: 190, height: 24, isOneWay: true },
      { x: 1100, y: 400, width: 210, height: 24, isOneWay: true },
      { x: 1440, y: 500, width: 180, height: 24, isOneWay: true },
      { x: 1770, y: 380, width: 300, height: 24, isOneWay: false },
      { x: 2140, y: 520, width: 190, height: 24, isOneWay: true }
    ],
    monsterSpawns: [],
    portals: [
      { x: 150, y: 690, label: '返回復活點（安全區）', targetMapId: 'safe-zone' }
    ],
    bossSpawn: { x: 1770, y: 315 }
  }
};

export function isMapId(value: unknown): value is MapId {
  return typeof value === 'string' && value in MAPS;
}