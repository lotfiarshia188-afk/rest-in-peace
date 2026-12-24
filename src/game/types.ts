export type GamePhase =
  | 'title'
  | 'playing'
  | 'paused'
  | 'stage_clear'
  | 'victory'
  | 'gameover';

export type OverlayScreen =
  | 'none'
  | 'stage_select'
  | 'settings'
  | 'about'
  | 'achievements'
  | 'exit';

export type GraphicsQuality = 'high' | 'medium' | 'low';

export type PlayerAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'fall'
  | 'land'
  | 'dash'
  | 'attack'
  | 'combo'
  | 'air_attack'
  | 'special'
  | 'hurt'
  | 'die'
  | 'victory'
  | 'sit';

export type EnemyKind = 'drone' | 'hound' | 'golem' | 'boss';

export type AttackKind = 'light' | 'heavy' | 'combo' | 'air' | 'special';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Platform extends Rect {
  kind: 'solid' | 'oneway' | 'onair_secret' | 'moving' | 'hazard';
  theme?: 'concrete' | 'steel' | 'moss' | 'stone' | 'neon' | 'citadel';
  moveAxis?: 'x' | 'y';
  moveRange?: number;
  moveSpeed?: number;
  baseX?: number;
  baseY?: number;
}

export interface Collectible {
  id: string;
  x: number;
  y: number;
  kind: 'shard' | 'mic' | 'medkit' | 'battery';
  collected: boolean;
  bobOffset: number;
}

export interface Checkpoint {
  id: string;
  x: number;
  y: number;
  activated: boolean;
}

export interface PropItem {
  x: number;
  y: number;
  kind: 'led' | 'mic_stand' | 'chair' | 'light_bar' | 'lantern' | 'antenna' | 'mammad_grave';
  scale?: number;
}

export interface DialogueLine {
  speaker: string;
  text: string;
  emoteIndex: number; // index into rip2.emotes
}

export interface DialogueTrigger {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  lines: DialogueLine[];
  triggered: boolean;
  isOnAirEvent?: boolean;
}

export interface EnemySpawn {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  patrolMinX: number;
  patrolMaxX: number;
  isMiniBoss?: boolean;
  displayNameFa?: string;
}

export interface EnemyEntity {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  hp: number;
  maxHp: number;
  patrolMinX: number;
  patrolMaxX: number;
  state: 'patrol' | 'chase' | 'windup' | 'attack' | 'recover' | 'hurt' | 'ko';
  stateTimer: number;
  attackCooldown: number;
  hitFlash: number;
  koTimer: number;
  grounded: boolean;
  bossPhase: 1 | 2 | 3;
  bossPatternIndex: number;
  telegraphType: 'none' | 'charge' | 'slam' | 'laser' | 'orb';
  hasAttackToken: boolean;
  animTime: number;
  lastDamagedBySwingId: number;
  onAirVulnerable?: boolean;
  isMiniBoss?: boolean;
  displayNameFa?: string;
}

export interface Projectile {
  id: number;
  owner: 'player' | 'enemy';
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  damage: number;
  life: number;
  maxLife: number;
  kind: 'energy_blast' | 'crt_orb' | 'boss_orb' | 'boss_laser';
  hitIds: Set<string>;
}

export interface StageDefinition {
  id: number;
  slug: string;
  titleFa: string;
  subtitleFa: string;
  bgKey: 'studio' | 'industrial' | 'forest' | 'graveyard' | 'subway' | 'bazaar' | 'neon' | 'skybridge' | 'citadel';
  tintOverlay: string;
  accentColor: string;
  platformTheme: 'concrete' | 'steel' | 'moss' | 'stone' | 'subway' | 'bazaar' | 'neon' | 'skybridge' | 'citadel';
  worldWidth: number;
  worldHeight: number;
  spawnX: number;
  spawnY: number;
  goalX: number;
  goalY: number;
  musicMood: 'studio' | 'industrial' | 'forest' | 'graveyard' | 'subway' | 'bazaar' | 'neon' | 'skybridge' | 'boss';
  hasBoss: boolean;
  bossNameFa?: string;
  platforms: Platform[];
  collectibles: Omit<Collectible, 'collected' | 'bobOffset'>[];
  checkpoints: Omit<Checkpoint, 'activated'>[];
  props: PropItem[];
  enemies: EnemySpawn[];
  dialogues: Omit<DialogueTrigger, 'triggered'>[];
  introCueFa: string;
}

export interface PlayerState {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  grounded: boolean;
  onWall: -1 | 0 | 1;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  onAirActive: boolean;
  onAirCharge: number; // 0..100
  onAirCooldown: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  dashBufferTimer: number;
  attackBufferTimer: number;
  doubleJumpAvailable: boolean;
  dashTimer: number;
  dashCooldown: number;
  invulnTimer: number;
  hurtTimer: number;
  attackTimer: number;
  attackDuration: number;
  attackCooldown: number;
  attackKind: AttackKind;
  comboStep: number;
  comboWindowTimer: number;
  swingId: number;
  landSquashTimer: number;
  anim: PlayerAnimState;
  animTime: number;
  scaleX: number;
  scaleY: number;
  hitFlash: number;
  walkDist: number;
  victoryTimer: number;
  deadTimer: number;
  checkpointX: number;
  checkpointY: number;
  activeDialogue: DialogueLine[] | null;
  dialogueIndex: number;
}

export interface InputSnapshot {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  dashPressed: boolean;
  lightPressed: boolean;
  heavyPressed: boolean;
  specialPressed: boolean;
  onAirPressed: boolean;
  interactPressed: boolean;
}

export interface GameSettings {
  musicVolume: number; // 0..1
  sfxVolume: number;   // 0..1
  muted: boolean;
  quality: GraphicsQuality;
  sensitivity: number; // 0.6..1.4
  cameraShake: boolean;
  fxIntensity: number; // 0.3..1.2
  language: 'fa';
  controlPreset: 'default' | 'wasd_mouse' | 'arrows_zxc';
}

export interface StageRecord {
  cleared: boolean;
  bestScore: number;
  bestTimeSec: number;
  shardsFound: number;
  shardsTotal: number;
}

export interface SaveData {
  version: number;
  highestUnlockedStage: number; // 0..8
  currentStageIndex: number;
  lastCheckpointX: number | null;
  lastCheckpointY: number | null;
  totalScore: number;
  mammadEasterEggFound: boolean;
  campaignCleared: boolean;
  bossRushBestScore: number;
  bossRushBestTimeSec: number;
  achievements: string[];
  stageRecords: Record<number, StageRecord>;
}

export interface HudSnapshot {
  phase: GamePhase;
  stageIndex: number;
  stageTitleFa: string;
  stageSubtitleFa: string;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  onAirActive: boolean;
  onAirCharge: number;
  score: number;
  bestScore: number;
  comboCount: number;
  shardsCollected: number;
  shardsTotal: number;
  elapsedSec: number;
  bossNameFa: string | null;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: 1 | 2 | 3;
  activeDialogue: DialogueLine | null;
  dialogueIndex: number;
  dialogueTotal: number;
  interactHintFa: string | null;
  bannerTextFa: string | null;
  mammadFound: boolean;
  damageTaken: number;
  enemiesDefeated: number;
  muted: boolean;
  highestUnlockedStage: number;
  isBossRush: boolean;
  bossRushWave: number;
  bossRushTotalWaves: number;
  chatMessages: Array<{ id: number; user: string; color: string; text: string; isMod?: boolean }>;
  activeAchievement: { id: string; titleFa: string; descFa: string; icon: 'trophy' | 'bolt' | 'radio' } | null;
}

export const WORLD_CONSTANTS = {
  PLAYER_W: 44,
  PLAYER_H: 88,
  GRAVITY: 1750,
  MAX_FALL_SPEED: 980,
  MOVE_SPEED: 360,
  SPRINT_SPEED: 465,
  GROUND_ACCEL: 2800,
  GROUND_FRICTION: 2600,
  AIR_ACCEL: 1950,
  AIR_DRAG: 900,
  JUMP_VELOCITY: -690,
  DOUBLE_JUMP_VELOCITY: -620,
  WALL_SLIDE_SPEED: 190,
  WALL_JUMP_X: 430,
  WALL_JUMP_Y: -650,
  COYOTE_TIME: 0.11,
  JUMP_BUFFER: 0.13,
  DASH_BUFFER: 0.12,
  ATTACK_BUFFER: 0.14,
  DASH_SPEED: 880,
  DASH_DURATION: 0.18,
  DASH_COOLDOWN: 0.55,
  SPECIAL_ENERGY_COST: 32,
  MAX_ATTACK_TOKENS: 3,
} as const;
