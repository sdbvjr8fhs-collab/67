import type { MonsterTypeId } from './monsters';

export type MapId =
  | 'safe-zone'
  | 'training-ground'
  | 'dungeon-1f'
  | 'dungeon-2f'
  | 'dungeon-3f';

export type MapTheme = 'safe' | 'field' | 'dungeon';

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
  elite?: boolean;
  type?: MonsterTypeId;
}

export type PortalRequirement =
  | { mode: 'kills'; count: number }
  | { mode: 'all' };

export interface PortalDefinition {
  id: string;
  x: number;
  y: number;
  label: string;
  targetMapId: MapId;
  targetSpawn: { x: number; y: number };
  requires?: PortalRequirement;
}

export interface BossSpawnDefinition {
  x: number;
  y: number;
}

export interface MapDefinition {
  id: MapId;
  name: string;
  width: number;
  height: number;
  theme: MapTheme;
  backgroundColor: number;
  landscapeColor: number;
  accentColor?: number;
  floorLabel?: string;
  monsterRespawn: boolean;
  playerSpawn: { x: number; y: number };
  platforms: PlatformDefinition[];
  monsterSpawns: MonsterSpawnDefinition[];
  portals: PortalDefinition[];
  bossSpawn?: BossSpawnDefinition;
}

function createGround(width: number, height: number): PlatformDefinition {
  return {
    x: width / 2,
    y: height - 48,
    width,
    height: 32,
    isOneWay: false
  };
}

export const DEFAULT_MAP_ID: MapId = 'safe-zone';

export const MAPS: Record<MapId, MapDefinition> = {
  'safe-zone': {
    id: 'safe-zone',
    name: '復活點（安全區）',
    width: 2400,
    height: 1200,
    theme: 'safe',
    backgroundColor: 0x16304a,
    landscapeColor: 0x204d63,
    accentColor: 0xf6c66b,
    monsterRespawn: false,
    playerSpawn: { x: 160, y: 1090 },
    platforms: [
      createGround(2400, 1200),
      // L1 top 1030
      { x: 380, y: 1042, width: 260, height: 24, isOneWay: true },
      { x: 1290, y: 1042, width: 360, height: 24, isOneWay: false },
      { x: 1780, y: 1042, width: 280, height: 24, isOneWay: true },
      // L2 top 924
      { x: 650, y: 936, width: 280, height: 24, isOneWay: true },
      { x: 1100, y: 936, width: 300, height: 24, isOneWay: true },
      { x: 1620, y: 936, width: 260, height: 24, isOneWay: true },
      { x: 2080, y: 936, width: 280, height: 24, isOneWay: true },
      // L3 top 818
      { x: 420, y: 830, width: 260, height: 24, isOneWay: true },
      { x: 900, y: 830, width: 260, height: 24, isOneWay: true },
      { x: 1380, y: 830, width: 300, height: 24, isOneWay: false },
      { x: 1900, y: 830, width: 240, height: 24, isOneWay: true },
      // L4 top 712
      { x: 650, y: 724, width: 300, height: 24, isOneWay: true },
      { x: 1200, y: 724, width: 360, height: 24, isOneWay: false },
      { x: 1750, y: 724, width: 300, height: 24, isOneWay: true }
    ],
    monsterSpawns: [],
    portals: [
      { id: 'SZ-1', x: 700, y: 1090, label: '練等區', targetMapId: 'training-ground', targetSpawn: { x: 300, y: 1090 } },
      { id: 'SZ-2', x: 1000, y: 1090, label: '副本 1F', targetMapId: 'dungeon-1f', targetSpawn: { x: 210, y: 890 } },
      { id: 'SZ-3', x: 1200, y: 666, label: '高層練等區', targetMapId: 'training-ground', targetSpawn: { x: 1060, y: 570 } }
    ]
  },
  'training-ground': {
    id: 'training-ground',
    name: '基礎刷怪練等圖',
    width: 2800,
    height: 1200,
    theme: 'field',
    backgroundColor: 0x1a1a2e,
    landscapeColor: 0x16213e,
    accentColor: 0x91c66c,
    monsterRespawn: true,
    playerSpawn: { x: 300, y: 1090 },
    platforms: [
      createGround(2800, 1200),
      // L1 top 1030
      { x: 500, y: 1042, width: 400, height: 24, isOneWay: false },
      { x: 1150, y: 1042, width: 320, height: 24, isOneWay: true },
      { x: 1800, y: 1042, width: 360, height: 24, isOneWay: false },
      { x: 2400, y: 1042, width: 300, height: 24, isOneWay: true },
      // L2 top 924
      { x: 800, y: 936, width: 300, height: 24, isOneWay: true },
      { x: 1450, y: 936, width: 340, height: 24, isOneWay: true },
      { x: 2100, y: 936, width: 300, height: 24, isOneWay: true },
      // L3 top 818
      { x: 450, y: 830, width: 260, height: 24, isOneWay: true },
      { x: 1100, y: 830, width: 300, height: 24, isOneWay: true },
      { x: 1750, y: 830, width: 320, height: 24, isOneWay: true },
      { x: 2450, y: 830, width: 260, height: 24, isOneWay: true },
      // L4 top 712
      { x: 800, y: 724, width: 280, height: 24, isOneWay: true },
      { x: 1450, y: 724, width: 300, height: 24, isOneWay: true },
      { x: 2100, y: 724, width: 280, height: 24, isOneWay: true },
      // L5 top 606
      { x: 1150, y: 618, width: 320, height: 24, isOneWay: true },
      { x: 1800, y: 618, width: 300, height: 24, isOneWay: true }
    ],
    monsterSpawns: [
      { x: 900, y: 1100, patrol: 110 },
      { x: 1500, y: 1100, patrol: 110, type: 'razor-wolf' },
      { x: 2200, y: 1100, patrol: 110, type: 'razor-wolf' },
      { x: 500, y: 1000, patrol: 100 },
      { x: 1800, y: 1000, patrol: 110, type: 'razor-wolf' },
      { x: 800, y: 894, patrol: 100 },
      { x: 1450, y: 894, patrol: 110 },
      { x: 2100, y: 894, patrol: 100 },
      { x: 1100, y: 788, patrol: 100 },
      { x: 1750, y: 788, patrol: 100 },
      { x: 800, y: 682, patrol: 90 },
      { x: 1450, y: 682, patrol: 90, type: 'arcane-wisp' },
      { x: 2100, y: 682, patrol: 90, type: 'arcane-wisp' },
      { x: 1070, y: 576, patrol: 60, type: 'arcane-wisp' },
      { x: 1800, y: 576, patrol: 100 }
    ],
    portals: [
      { id: 'TG-1', x: 150, y: 1090, label: '安全區', targetMapId: 'safe-zone', targetSpawn: { x: 790, y: 1090 } },
      { id: 'TG-2', x: 1230, y: 560, label: '安全區高層', targetMapId: 'safe-zone', targetSpawn: { x: 1300, y: 676 } }
    ]
  },
  'dungeon-1f': {
    id: 'dungeon-1f',
    name: '迷宮副本 1F',
    width: 2400,
    height: 1000,
    theme: 'dungeon',
    backgroundColor: 0x2b193d,
    landscapeColor: 0x21132f,
    accentColor: 0x9d82df,
    floorLabel: 'B1 入口層',
    monsterRespawn: false,
    playerSpawn: { x: 210, y: 890 },
    platforms: [
      createGround(2400, 1000),
      { x: 500, y: 848, width: 260, height: 24, isOneWay: true },
      { x: 950, y: 748, width: 240, height: 24, isOneWay: true },
      { x: 1400, y: 848, width: 280, height: 24, isOneWay: false },
      { x: 1750, y: 748, width: 260, height: 24, isOneWay: true },
      { x: 1200, y: 648, width: 280, height: 24, isOneWay: true },
      { x: 2100, y: 848, width: 260, height: 24, isOneWay: true },
      { x: 1900, y: 648, width: 240, height: 24, isOneWay: true }
    ],
    monsterSpawns: [
      { x: 700, y: 890, patrol: 120 },
      { x: 1100, y: 890, patrol: 120, type: 'razor-wolf' },
      { x: 1600, y: 890, patrol: 120, type: 'razor-wolf' },
      { x: 950, y: 700, patrol: 80 },
      { x: 1750, y: 700, patrol: 80, type: 'arcane-wisp' },
      { x: 2100, y: 800, patrol: 70 }
    ],
    portals: [
      { id: 'D1-1', x: 120, y: 890, label: '安全區', targetMapId: 'safe-zone', targetSpawn: { x: 1090, y: 1090 } },
      { id: 'D1-2', x: 2250, y: 890, label: '往 2F 岔路層', targetMapId: 'dungeon-2f', targetSpawn: { x: 210, y: 890 }, requires: { mode: 'kills', count: 5 } }
    ]
  },
  'dungeon-2f': {
    id: 'dungeon-2f',
    name: '迷宮副本 2F',
    width: 2400,
    height: 1000,
    theme: 'dungeon',
    backgroundColor: 0x301b2e,
    landscapeColor: 0x241322,
    accentColor: 0xd98e3f,
    floorLabel: 'B2 菁英／岔路層',
    monsterRespawn: false,
    playerSpawn: { x: 210, y: 890 },
    platforms: [
      createGround(2400, 1000),
      // 下路（群怪）
      { x: 450, y: 848, width: 260, height: 24, isOneWay: true },
      { x: 900, y: 748, width: 240, height: 24, isOneWay: true },
      { x: 1350, y: 848, width: 300, height: 24, isOneWay: false },
      { x: 1800, y: 748, width: 260, height: 24, isOneWay: true },
      { x: 2150, y: 848, width: 260, height: 24, isOneWay: true },
      // 上路（菁英）
      { x: 1100, y: 648, width: 260, height: 24, isOneWay: true },
      { x: 1550, y: 548, width: 300, height: 24, isOneWay: true },
      { x: 2000, y: 648, width: 260, height: 24, isOneWay: true }
    ],
    monsterSpawns: [
      // 下路
      { x: 600, y: 890, patrol: 130, type: 'razor-wolf' },
      { x: 1000, y: 890, patrol: 130 },
      { x: 1500, y: 890, patrol: 120, type: 'razor-wolf' },
      { x: 450, y: 800, patrol: 80 },
      { x: 900, y: 700, patrol: 80, type: 'arcane-wisp' },
      { x: 1800, y: 700, patrol: 80, type: 'arcane-wisp' },
      // 菁英
      { x: 1900, y: 890, patrol: 130, type: 'stone-golem' },
      { x: 1550, y: 496, patrol: 100, type: 'elite-slime' }
    ],
    portals: [
      { id: 'D2-1', x: 120, y: 890, label: '安全區', targetMapId: 'safe-zone', targetSpawn: { x: 1090, y: 1090 } },
      { id: 'D2-2', x: 300, y: 890, label: '回 1F', targetMapId: 'dungeon-1f', targetSpawn: { x: 2150, y: 890 } },
      { id: 'D2-3', x: 2250, y: 890, label: '往 3F Boss', targetMapId: 'dungeon-3f', targetSpawn: { x: 210, y: 790 }, requires: { mode: 'all' } }
    ]
  },
  'dungeon-3f': {
    id: 'dungeon-3f',
    name: '迷宮副本 3F',
    width: 1800,
    height: 900,
    theme: 'dungeon',
    backgroundColor: 0x2b1121,
    landscapeColor: 0x1e0c18,
    accentColor: 0xd94f5c,
    floorLabel: 'B3 Boss 層',
    monsterRespawn: false,
    playerSpawn: { x: 210, y: 790 },
    platforms: [
      createGround(1800, 900),
      { x: 420, y: 748, width: 240, height: 24, isOneWay: true },
      { x: 900, y: 648, width: 300, height: 24, isOneWay: true },
      { x: 1380, y: 748, width: 240, height: 24, isOneWay: true }
    ],
    monsterSpawns: [],
    portals: [
      { id: 'D3-1', x: 120, y: 790, label: '安全區', targetMapId: 'safe-zone', targetSpawn: { x: 1090, y: 1090 } },
      { id: 'D3-2', x: 300, y: 790, label: '回 2F', targetMapId: 'dungeon-2f', targetSpawn: { x: 2150, y: 890 } }
    ],
    bossSpawn: { x: 1300, y: 780 }
  }
};

export function isMapId(value: unknown): value is MapId {
  return typeof value === 'string' && value in MAPS;
}

export function isDungeonMap(map: MapDefinition): boolean {
  return map.theme === 'dungeon';
}

export function getSpawnFor(map: MapDefinition, x?: number, y?: number): { x: number; y: number } {
  if (Number.isFinite(x) && Number.isFinite(y)) {
    return { x: x as number, y: y as number };
  }
  return { ...map.playerSpawn };
}