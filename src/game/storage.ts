import type { GameSettings, SaveData } from './types';

const SAVE_KEY = 'trc_rip_onair_save_v1';
const SETTINGS_KEY = 'trc_rip_onair_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  musicVolume: 0.55,
  sfxVolume: 0.78,
  muted: false,
  quality: 'high',
  sensitivity: 1.0,
  cameraShake: true,
  fxIntensity: 1.0,
  language: 'fa',
  controlPreset: 'default',
};

export const DEFAULT_SAVE: SaveData = {
  version: 1,
  highestUnlockedStage: 0,
  currentStageIndex: 0,
  lastCheckpointX: null,
  lastCheckpointY: null,
  totalScore: 0,
  mammadEasterEggFound: false,
  campaignCleared: false,
  bossRushBestScore: 0,
  bossRushBestTimeSec: 0,
  achievements: [],
  stageRecords: {},
};

function clamp(v: number, min: number, max: number, fallback: number): number {
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const p = JSON.parse(raw) as Partial<GameSettings>;
    return {
      musicVolume: clamp(Number(p.musicVolume), 0, 1, DEFAULT_SETTINGS.musicVolume),
      sfxVolume: clamp(Number(p.sfxVolume), 0, 1, DEFAULT_SETTINGS.sfxVolume),
      muted: Boolean(p.muted),
      quality: p.quality === 'low' || p.quality === 'medium' || p.quality === 'high' ? p.quality : 'high',
      sensitivity: clamp(Number(p.sensitivity), 0.6, 1.4, 1.0),
      cameraShake: typeof p.cameraShake === 'boolean' ? p.cameraShake : true,
      fxIntensity: clamp(Number(p.fxIntensity), 0.3, 1.2, 1.0),
      language: 'fa',
      controlPreset:
        p.controlPreset === 'wasd_mouse' || p.controlPreset === 'arrows_zxc' || p.controlPreset === 'default'
          ? p.controlPreset
          : 'default',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function persistSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors in sandboxed iframes
  }
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, achievements: [], stageRecords: {} };
    const p = JSON.parse(raw) as Partial<SaveData>;
    return {
      version: 1,
      highestUnlockedStage: Math.max(0, Math.min(8, Math.floor(Number(p.highestUnlockedStage) || 0))),
      currentStageIndex: Math.max(0, Math.min(8, Math.floor(Number(p.currentStageIndex) || 0))),
      lastCheckpointX: typeof p.lastCheckpointX === 'number' && Number.isFinite(p.lastCheckpointX) ? p.lastCheckpointX : null,
      lastCheckpointY: typeof p.lastCheckpointY === 'number' && Number.isFinite(p.lastCheckpointY) ? p.lastCheckpointY : null,
      totalScore: Math.max(0, Math.floor(Number(p.totalScore) || 0)),
      mammadEasterEggFound: Boolean(p.mammadEasterEggFound),
      campaignCleared: Boolean(
        p.campaignCleared ||
          (Array.isArray(p.achievements) && p.achievements.includes('signal_restored')) ||
          p.stageRecords?.[8]?.cleared,
      ),
      bossRushBestScore: Math.max(0, Math.floor(Number(p.bossRushBestScore) || 0)),
      bossRushBestTimeSec: Math.max(0, Math.floor(Number(p.bossRushBestTimeSec) || 0)),
      achievements: Array.isArray(p.achievements) ? p.achievements.filter((a) => typeof a === 'string') : [],
      stageRecords: p.stageRecords && typeof p.stageRecords === 'object' ? { ...p.stageRecords } : {},
    };
  } catch {
    return { ...DEFAULT_SAVE, achievements: [], stageRecords: {} };
  }
}

export function persistSave(save: SaveData): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetSave(): SaveData {
  const clean: SaveData = { ...DEFAULT_SAVE, achievements: [], stageRecords: {} };
  persistSave(clean);
  return clean;
}
