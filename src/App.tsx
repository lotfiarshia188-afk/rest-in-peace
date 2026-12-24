import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import {
  AboutScreen,
  AchievementsScreen,
  SettingsScreen,
  StageSelectScreen,
  TitleScreen,
} from './components/MenuScreens';
import { ExitConfirmModal, OutcomeModal, PauseModal } from './components/StatusModals';
import { GameEngine } from './game/engine';
import { DEFAULT_SAVE, DEFAULT_SETTINGS, loadSave, loadSettings } from './game/storage';
import type { GamePhase, GameSettings, HudSnapshot, OverlayScreen, SaveData } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  stageIndex: 0,
  stageTitleFa: 'پشت‌بام استودیو',
  stageSubtitleFa: 'منطقه ۱ · آخرین سیگنال تهران',
  hp: 100,
  maxHp: 100,
  energy: 100,
  maxEnergy: 100,
  onAirActive: false,
  onAirCharge: 100,
  score: 0,
  bestScore: 0,
  comboCount: 0,
  shardsCollected: 0,
  shardsTotal: 0,
  elapsedSec: 0,
  bossNameFa: null,
  bossHp: 0,
  bossMaxHp: 1,
  bossPhase: 1,
  activeDialogue: null,
  dialogueIndex: 0,
  dialogueTotal: 0,
  interactHintFa: null,
  bannerTextFa: null,
  mammadFound: false,
  damageTaken: 0,
  enemiesDefeated: 0,
  muted: false,
  highestUnlockedStage: 0,
  isBossRush: false,
  bossRushWave: 0,
  bossRushTotalWaves: 3,
  chatMessages: [],
  activeAchievement: null,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [overlay, setOverlay] = useState<OverlayScreen>('none');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [settings, setSettings] = useState<GameSettings>(() => {
    try {
      return loadSettings();
    } catch {
      return DEFAULT_SETTINGS;
    }
  });
  const [save, setSave] = useState<SaveData>(() => {
    try {
      return loadSave();
    } catch {
      return DEFAULT_SAVE;
    }
  });

  // Mount isolated GameEngine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new GameEngine(
      canvas,
      (snap) => setHud(snap),
      (nextPhase) => {
        setPhase(nextPhase);
        if (engineRef.current) {
          setSave(engineRef.current.getSave());
        }
      },
    );
    engineRef.current = engine;
    setSettings(engine.getSettings());
    setSave(engine.getSave());

    // Support ?autostart=1 or ?bossrush=1 for direct verification & quick launch
    const params = new URLSearchParams(window.location.search);
    if (params.get('bossrush') === '1') {
      engine.startBossRush();
    } else if (params.get('autostart') === '1') {
      const stageParam = Number(params.get('stage'));
      if (Number.isInteger(stageParam) && stageParam >= 0 && stageParam <= 8) {
        engine.startStage(stageParam);
      } else {
        engine.startNewGame();
      }
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Bind Enter / Space on Title screen to start gameplay when no modal overlay is open
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase === 'title' && overlay === 'none' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        engineRef.current?.startNewGame();
      }
      if (overlay !== 'none' && e.code === 'Escape') {
        setOverlay('none');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, overlay]);

  const blurActive = () => {
    const el = document.activeElement as HTMLElement | null;
    el?.blur();
  };

  const handleStartNew = useCallback(() => {
    blurActive();
    setOverlay('none');
    engineRef.current?.startNewGame();
  }, []);

  const handleContinue = useCallback(() => {
    blurActive();
    setOverlay('none');
    engineRef.current?.continueGame();
  }, []);

  const handleStartBossRush = useCallback(() => {
    blurActive();
    setOverlay('none');
    engineRef.current?.startBossRush();
  }, []);

  const handleSelectStage = useCallback((idx: number) => {
    blurActive();
    setOverlay('none');
    engineRef.current?.startStage(idx);
  }, []);

  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    engineRef.current?.applySettings(next);
  }, []);

  const handleResetSave = useCallback(() => {
    engineRef.current?.refreshSaveFromStorage();
    setSave(engineRef.current?.getSave() ?? loadSave());
  }, []);

  const handleHover = useCallback(() => {
    engineRef.current?.playUiSfx('hover');
  }, []);

  const handleOpenOverlay = useCallback((screen: Exclude<OverlayScreen, 'none'>) => {
    engineRef.current?.playUiSfx('select');
    setOverlay(screen);
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0a0c14]" dir="rtl">
      {/* Isolated Full-Viewport Game Canvas */}
      <div className="fixed inset-0 w-full h-full">
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          className="block w-full h-full"
          tabIndex={0}
        />
      </div>

      {/* Title Screen Overlay */}
      {phase === 'title' && overlay === 'none' && (
        <TitleScreen
          save={save}
          onStartNew={handleStartNew}
          onContinue={handleContinue}
          onStartBossRush={handleStartBossRush}
          onOpenOverlay={handleOpenOverlay}
          onHover={handleHover}
        />
      )}

      {/* Active Gameplay HUD */}
      {phase === 'playing' && (
        <GameHud
          hud={hud}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onPause={() => engineRef.current?.pause()}
          onRestart={() => engineRef.current?.restartStage()}
          onAdvanceDialogue={() => engineRef.current?.advanceDialogue()}
          onTouch={(name, active) => engineRef.current?.setTouchControl(name, active)}
        />
      )}

      {/* Pause Modal */}
      {phase === 'paused' && (
        <PauseModal
          onResume={() => engineRef.current?.resume()}
          onRestart={() => engineRef.current?.restartStage()}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Stage Clear / Victory / Game Over Modals */}
      {(phase === 'stage_clear' || phase === 'victory' || phase === 'gameover') && (
        <OutcomeModal
          kind={phase}
          hud={hud}
          onPrimary={() => {
            if (phase === 'stage_clear') engineRef.current?.nextStage();
            else if (phase === 'victory') engineRef.current?.returnToTitle();
            else engineRef.current?.restartStage();
          }}
          onRestart={() => engineRef.current?.restartStage()}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Menu Sub-Screens */}
      {overlay === 'stage_select' && (
        <StageSelectScreen
          save={save}
          onSelectStage={handleSelectStage}
          onClose={() => setOverlay('none')}
        />
      )}
      {overlay === 'settings' && (
        <SettingsScreen
          settings={settings}
          onChange={handleSettingsChange}
          onResetSave={handleResetSave}
          onClose={() => setOverlay('none')}
        />
      )}
      {overlay === 'about' && <AboutScreen save={save} onClose={() => setOverlay('none')} />}
      {overlay === 'achievements' && <AchievementsScreen save={save} onClose={() => setOverlay('none')} />}
      {overlay === 'exit' && <ExitConfirmModal onClose={() => setOverlay('none')} />}
    </div>
  );
}
