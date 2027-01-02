export type CharacterId = 'player-one' | 'player-two' | 'player-three' | 'player-four';

export interface CharacterDefinition {
  id: CharacterId;
  name: string;
  primaryColor: number;
  accentColor: number;
  maxHp: number;
  maxMp: number;
  moveSpeed: number;
  attackMultiplier: number;
  skillOneMultiplier: number;
  ultimateMultiplier: number;
}

export const DEFAULT_CHARACTER_ID: CharacterId = 'player-one';

export const CHARACTERS: Record<CharacterId, CharacterDefinition> = {
  'player-one': {
    id: 'player-one',
    name: '玩家一・均衡者',
    primaryColor: 0x3498db,
    accentColor: 0xf1c40f,
    maxHp: 100,
    maxMp: 100,
    moveSpeed: 260,
    attackMultiplier: 1,
    skillOneMultiplier: 1,
    ultimateMultiplier: 1
  },
  'player-two': {
    id: 'player-two',
    name: '玩家二・戰士',
    primaryColor: 0xe74c3c,
    accentColor: 0xf5b041,
    maxHp: 150,
    maxMp: 70,
    moveSpeed: 220,
    attackMultiplier: 1.2,
    skillOneMultiplier: 1,
    ultimateMultiplier: 1
  },
  'player-three': {
    id: 'player-three',
    name: '玩家三・法師',
    primaryColor: 0x9b59b6,
    accentColor: 0x85c1e9,
    maxHp: 80,
    maxMp: 160,
    moveSpeed: 250,
    attackMultiplier: 0.8,
    skillOneMultiplier: 1.4,
    ultimateMultiplier: 1.4
  },
  'player-four': {
    id: 'player-four',
    name: '玩家四・刺客',
    primaryColor: 0xe67e22,
    accentColor: 0xf7dc6f,
    maxHp: 90,
    maxMp: 90,
    moveSpeed: 320,
    attackMultiplier: 1.1,
    skillOneMultiplier: 0.9,
    ultimateMultiplier: 0.9
  }
};

export function isCharacterId(value: unknown): value is CharacterId {
  return typeof value === 'string' && value in CHARACTERS;
}