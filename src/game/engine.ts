import { getAchievementById, type AchievementDef } from './achievements';
import { loadAllGameAssets, type LoadedAssets, type SpriteBox } from './assets';
import { AudioManager } from './audio';
import { STAGES } from './levels';
import { ParticlePool } from './particles';
import {
  computeAttackDamage,
  computeHitstop,
  createEnemy,
  createInitialPlayer,
  getBossPhase,
  getPlayerAttackHitbox,
  rectsOverlap,
  releaseAttackToken,
  stepPlayerPhysics,
  tryAcquireAttackToken,
  updateStageUnlock,
} from './rules';
import { loadSave, loadSettings, persistSave, persistSettings } from './storage';
import { StreamChatGenerator, type ChatEventKind, type StreamChatMessage } from './streamChat';
import type {
  Checkpoint,
  Collectible,
  DialogueTrigger,
  EnemyEntity,
  GamePhase,
  GameSettings,
  HudSnapshot,
  InputSnapshot,
  Platform,
  PlayerState,
  Projectile,
  SaveData,
  StageDefinition,
} from './types';

interface Afterimage {
  x: number;
  y: number;
  facing: -1 | 1;
  sheet: 'rip1' | 'rip2' | 'rip3' | 'heroClean';
  box: SpriteBox;
  pxScale: number;
  alpha: number;
  tint: string;
}

interface FxBurst {
  kind: 'slash' | 'burst';
  x: number;
  y: number;
  facing: -1 | 1;
  life: number;
  maxLife: number;
  size: number;
  rot: number;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private onPhaseChange: (phase: GamePhase) => void;
  private audio = new AudioManager();
  private particles = new ParticlePool(220, 28);
  private assets: LoadedAssets | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private rafId: number | null = null;
  private lastTs = 0;
  private hudEmitTimer = 0;
  private worldTime = 0;
  private hitstopTimer = 0;
  private shakeTrauma = 0;

  private viewW = 1280;
  private viewH = 720;
  private dpr = 1;

  private phase: GamePhase = 'title';
  private settings: GameSettings = loadSettings();
  private save: SaveData = loadSave();

  private stageIndex = 0;
  private stage: StageDefinition = STAGES[0];
  private platforms: Platform[] = [];
  private collectibles: Collectible[] = [];
  private checkpoints: Checkpoint[] = [];
  private enemies: EnemyEntity[] = [];
  private dialogues: DialogueTrigger[] = [];
  private projectiles: Projectile[] = [];
  private afterimages: Afterimage[] = [];
  private fxBursts: FxBurst[] = [];
  private nextProjId = 1;

  private player: PlayerState = createInitialPlayer(110, 500);
  private camX = 0;
  private camY = 0;

  private score = 0;
  private comboCount = 0;
  private comboDecayTimer = 0;
  private elapsedSec = 0;
  private damageTaken = 0;
  private enemiesDefeated = 0;
  private shardsCollected = 0;
  private shardsTotal = 0;
  private bouquetPlaced = false;
  private bouquetDropProgress = 0;
  private bannerTextFa: string | null = null;
  private bannerTimer = 0;
  private interactHintFa: string | null = null;
  private stepSoundTimer = 0;
  private lastDamageSwingHit = new Set<string>();

  // Live stream chat, achievements & Boss Rush state
  private chatGen = new StreamChatGenerator();
  private chatMessages: StreamChatMessage[] = [];
  private chatCooldown = 0;
  private ambientChatTimer = 5.5;
  private idleChatTimer = 0;
  private idleChatFired = false;
  private lastCombatChatTimer = 0;
  private jumpChatCooldown = 0;

  private achievementQueue: AchievementDef[] = [];
  private activeAchievement: AchievementDef | null = null;
  private achievementTimer = 0;
  private onAirUses = 0;
  private laserShots = 0;
  private lastComboChatMilestone = 0;
  private miniBossIntroduced = false;

  private isBossRush = false;
  private bossRushWave = 0;
  private readonly bossRushTotalWaves = 3;
  private bossRushPendingTimer = 0;

  // Input hub (held + edge-triggered justPressed)
  private held = new Set<string>();
  private justPressed = new Set<string>();
  private virtualInput = {
    left: false,
    right: false,
    jumpHeld: false,
    jumpPressed: false,
    dashPressed: false,
    lightPressed: false,
    specialPressed: false,
    onAirPressed: false,
    interactPressed: false,
  };

  private keyDownHandler = (e: KeyboardEvent) => this.onKeyDown(e);
  private keyUpHandler = (e: KeyboardEvent) => this.onKeyUp(e);
  private blurHandler = () => {
    this.held.clear();
    this.justPressed.clear();
    this.virtualInput.left = false;
    this.virtualInput.right = false;
    this.virtualInput.jumpHeld = false;
  };
  private visHandler = () => {
    if (document.hidden) this.blurHandler();
  };

  constructor(
    canvas: HTMLCanvasElement,
    onHudUpdate: (snap: HudSnapshot) => void,
    onPhaseChange: (phase: GamePhase) => void,
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Canvas2D context unavailable');
    this.ctx = context;
    this.onHudUpdate = onHudUpdate;
    this.onPhaseChange = onPhaseChange;

    this.bouquetPlaced = this.save.mammadEasterEggFound;
    this.bouquetDropProgress = this.bouquetPlaced ? 1 : 0;

    this.audio.setVolumes(this.settings.musicVolume, this.settings.sfxVolume, this.settings.muted);
    this.audio.playMusic('title');

    this.setupResize();
    window.addEventListener('keydown', this.keyDownHandler, { passive: false });
    window.addEventListener('keyup', this.keyUpHandler);
    window.addEventListener('blur', this.blurHandler);
    document.addEventListener('visibilitychange', this.visHandler);

    void loadAllGameAssets()
      .then((assets) => {
        this.assets = assets;
      })
      .catch((err) => {
        console.error('Asset loading issue:', err);
      });

    this.loadStage(this.save.currentStageIndex, false);
    this.setPhase('title');
    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  public getSettings(): GameSettings {
    return { ...this.settings };
  }

  public getSave(): SaveData {
    return { ...this.save, achievements: [...this.save.achievements], stageRecords: { ...this.save.stageRecords } };
  }

  public getAssets(): LoadedAssets | null {
    return this.assets;
  }

  public applySettings(next: GameSettings): void {
    this.settings = { ...next };
    persistSettings(this.settings);
    this.audio.setVolumes(this.settings.musicVolume, this.settings.sfxVolume, this.settings.muted);
    this.updateCanvasSize();
    this.emitHud();
  }

  public toggleMute(): void {
    this.settings.muted = !this.settings.muted;
    persistSettings(this.settings);
    this.audio.setVolumes(this.settings.musicVolume, this.settings.sfxVolume, this.settings.muted);
    this.emitHud();
  }

  public playUiSfx(kind: 'hover' | 'select'): void {
    this.audio.unlock();
    this.audio.sfx(kind);
  }

  public startNewGame(): void {
    this.audio.unlock();
    this.audio.sfx('select');
    this.isBossRush = false;
    this.bossRushWave = 0;
    this.score = 0;
    this.chatMessages = [];
    this.loadStage(0, false);
    this.setPhase('playing');
    this.audio.playMusic(this.stage.musicMood);
    this.showBanner(this.stage.introCueFa, 3.2);
    this.pushChat('stage_start', true);
  }

  public continueGame(): void {
    this.audio.unlock();
    this.audio.sfx('select');
    this.isBossRush = false;
    this.bossRushWave = 0;
    const idx = Math.max(0, Math.min(STAGES.length - 1, this.save.currentStageIndex));
    this.loadStage(idx, true);
    this.setPhase('playing');
    this.audio.playMusic(this.stage.musicMood);
    this.showBanner(this.stage.introCueFa, 3.0);
    this.pushChat('stage_start', true);
  }

  public startStage(index: number): void {
    this.audio.unlock();
    this.audio.sfx('select');
    this.isBossRush = false;
    this.bossRushWave = 0;
    const clamped = Math.max(0, Math.min(STAGES.length - 1, index));
    this.loadStage(clamped, false);
    this.setPhase('playing');
    this.audio.playMusic(this.stage.musicMood);
    this.showBanner(this.stage.introCueFa, 3.0);
    this.pushChat(clamped === 8 ? 'boss_intro' : 'stage_start', true);
  }

  public startBossRush(): void {
    this.audio.unlock();
    this.audio.sfx('select');
    this.isBossRush = true;
    this.bossRushWave = 1;
    this.bossRushPendingTimer = 0;
    this.score = 0;
    this.chatMessages = [];
    this.loadStage(8, false);
    this.spawnBossRushWave(1);
    this.setPhase('playing');
    this.audio.playMusic('boss');
    this.showBanner('باس‌راش — موج ۱ از ۳', 2.8);
    this.pushChat('boss_rush_start', true);
  }

  public restartStage(): void {
    if (this.isBossRush) {
      this.startBossRush();
      return;
    }
    this.audio.unlock();
    this.audio.sfx('select');
    this.loadStage(this.stageIndex, false);
    this.setPhase('playing');
    this.audio.playMusic(this.stage.musicMood);
    this.showBanner(this.stage.introCueFa, 2.4);
    this.pushChat('stage_start', true);
  }

  public nextStage(): void {
    if (this.isBossRush) {
      this.startBossRush();
      return;
    }
    if (this.stageIndex + 1 < STAGES.length) {
      this.startStage(this.stageIndex + 1);
    } else {
      this.returnToTitle();
    }
  }

  public pause(): void {
    if (this.phase === 'playing') {
      this.held.clear();
      this.setPhase('paused');
    }
  }

  public resume(): void {
    if (this.phase === 'paused') {
      this.audio.unlock();
      this.audio.sfx('select');
      this.held.clear();
      this.setPhase('playing');
    }
  }

  public returnToTitle(): void {
    this.held.clear();
    this.justPressed.clear();
    this.isBossRush = false;
    this.bossRushWave = 0;
    this.bossRushPendingTimer = 0;
    this.setPhase('title');
    this.audio.playMusic('title');
  }

  public advanceDialogue(): void {
    if (!this.player.activeDialogue) return;
    this.audio.sfx('hover');
    this.player.dialogueIndex += 1;
    if (this.player.dialogueIndex >= this.player.activeDialogue.length) {
      this.player.activeDialogue = null;
      this.player.dialogueIndex = 0;
    }
    this.emitHud();
  }

  public setTouchControl(name: keyof GameEngine['virtualInput'], active: boolean): void {
    this.audio.unlock();
    this.virtualInput[name] = active;
  }

  public refreshSaveFromStorage(): void {
    this.save = loadSave();
    this.bouquetPlaced = this.save.mammadEasterEggFound;
    this.bouquetDropProgress = this.bouquetPlaced ? 1 : 0;
    this.emitHud();
  }

  public dispose(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    window.removeEventListener('keydown', this.keyDownHandler);
    window.removeEventListener('keyup', this.keyUpHandler);
    window.removeEventListener('blur', this.blurHandler);
    document.removeEventListener('visibilitychange', this.visHandler);
    this.audio.dispose();
  }

  private setPhase(next: GamePhase): void {
    this.phase = next;
    // Mirror exact game state machine to body dataset
    if (next === 'stage_clear' || next === 'victory' || next === 'gameover') {
      document.body.dataset.state = 'gameover';
    } else {
      document.body.dataset.state = next;
    }
    this.onPhaseChange(next);
    this.emitHud();
  }

  private loadStage(index: number, useSavedCheckpoint: boolean): void {
    this.stageIndex = index;
    this.stage = STAGES[index];
    this.platforms = this.stage.platforms.map((p) => ({
      ...p,
      baseX: p.baseX ?? p.x,
      baseY: p.baseY ?? p.y,
    }));
    this.collectibles = this.stage.collectibles.map((c, i) => ({
      ...c,
      collected: false,
      bobOffset: i * 0.9,
    }));
    this.checkpoints = this.stage.checkpoints.map((cp) => ({
      ...cp,
      activated: false,
    }));
    this.enemies = this.stage.enemies.map((e) =>
      createEnemy(e.id, e.kind, e.x, e.y, e.patrolMinX, e.patrolMaxX, {
        isMiniBoss: e.isMiniBoss,
        displayNameFa: e.displayNameFa,
      }),
    );
    this.dialogues = this.stage.dialogues.map((d) => ({ ...d, triggered: false }));
    this.projectiles = [];
    this.afterimages = [];
    this.fxBursts = [];
    this.particles.clear();
    this.lastDamageSwingHit.clear();

    const spawnX =
      useSavedCheckpoint && this.save.currentStageIndex === index && this.save.lastCheckpointX !== null
        ? this.save.lastCheckpointX
        : this.stage.spawnX;
    const spawnY =
      useSavedCheckpoint && this.save.currentStageIndex === index && this.save.lastCheckpointY !== null
        ? this.save.lastCheckpointY
        : this.stage.spawnY;

    this.player = createInitialPlayer(spawnX, spawnY);
    this.camX = Math.max(0, spawnX - this.viewW * 0.35);
    this.camY = 0;

    this.comboCount = 0;
    this.comboDecayTimer = 0;
    this.lastComboChatMilestone = 0;
    this.miniBossIntroduced = false;
    this.elapsedSec = 0;
    this.damageTaken = 0;
    this.enemiesDefeated = 0;
    this.shardsTotal = this.collectibles.filter((c) => c.kind === 'shard' || c.kind === 'mic').length;
    this.shardsCollected = 0;
    this.interactHintFa = null;
    this.hitstopTimer = 0;
    this.shakeTrauma = 0;
    this.idleChatTimer = 0;
    this.idleChatFired = false;
    this.held.clear();
    this.justPressed.clear();
  }

  private spawnBossRushWave(wave: number): void {
    this.bossRushWave = wave;
    this.projectiles = [];
    this.enemies = [];
    this.dialogues = [];
    if (wave === 1) {
      this.enemies.push(
        createEnemy('br_w1_mini', 'golem', 1120, 610, 120, 1540, {
          isMiniBoss: true,
          displayNameFa: 'غول بازار نئون',
          hpOverride: 340,
        }),
        createEnemy('br_w1_drone', 'drone', 940, 420, 180, 1480, { hpOverride: 60 }),
      );
    } else if (wave === 2) {
      this.enemies.push(
        createEnemy('br_w2_boss', 'boss', 1180, 610, 120, 1540, {
          displayNameFa: 'نگهبان سیگنال',
          hpOverride: 500,
        }),
      );
    } else {
      this.enemies.push(
        createEnemy('br_w3_boss', 'boss', 1180, 610, 120, 1540, {
          displayNameFa: 'نگهبان توربو',
          hpOverride: 620,
        }),
        createEnemy('br_w3_h1', 'hound', 900, 610, 120, 1540, { hpOverride: 80 }),
        createEnemy('br_w3_h2', 'hound', 1380, 610, 120, 1540, { hpOverride: 80 }),
      );
    }
    if (wave > 1) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 35);
      this.player.energy = this.player.maxEnergy;
      this.player.onAirCharge = 100;
      this.showBanner(`باس‌راش — موج ${wave} از ${this.bossRushTotalWaves}`, 2.6);
      this.particles.burst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h * 0.5, 22, '#34d399', 260, 'spark', 60);
      this.audio.sfx('checkpoint');
      this.pushChat('boss_rush_wave', true);
    }
  }

  private pushChat(kind: ChatEventKind, force = false): void {
    if (!force && this.chatCooldown > 0) return;
    const msg = this.chatGen.pick(kind);
    this.chatMessages = [...this.chatMessages.slice(-3), msg];
    this.chatCooldown = force ? 0.45 : 1.7;
    this.ambientChatTimer = 6.2 + Math.random() * 3.8;
    this.emitHud();
  }

  private unlockAchievement(id: string): void {
    if (this.save.achievements.includes(id)) return;
    const def = getAchievementById(id);
    if (!def) return;
    this.save.achievements.push(id);
    persistSave(this.save);
    this.achievementQueue.push(def);
    if (!this.activeAchievement) {
      this.advanceAchievementToast();
    }
    this.pushChat('achievement', true);
  }

  private advanceAchievementToast(): void {
    const next = this.achievementQueue.shift() ?? null;
    this.activeAchievement = next;
    this.achievementTimer = next ? 3.8 : 0;
    if (next) {
      this.audio.sfx('bouquet');
    }
    this.emitHud();
  }

  private setupResize(): void {
    this.updateCanvasSize();
    this.resizeObserver = new ResizeObserver(() => this.updateCanvasSize());
    if (this.canvas.parentElement) {
      this.resizeObserver.observe(this.canvas.parentElement);
    }
  }

  private updateCanvasSize(): void {
    const parent = this.canvas.parentElement;
    const rect = parent ? parent.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight };
    this.viewW = Math.max(320, Math.floor(rect.width));
    this.viewH = Math.max(240, Math.floor(rect.height));
    const qualityCap = this.settings.quality === 'low' ? 1 : this.settings.quality === 'medium' ? 1.5 : 2;
    this.dpr = Math.min(window.devicePixelRatio || 1, qualityCap);
    this.canvas.width = Math.floor(this.viewW * this.dpr);
    this.canvas.height = Math.floor(this.viewH * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  private onKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    const gameKeys = [
      'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space',
      'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyJ', 'KeyK', 'KeyZ', 'KeyX', 'KeyC',
      'ShiftLeft', 'ShiftRight', 'KeyE', 'KeyF', 'KeyB', 'Escape', 'KeyP', 'KeyM', 'KeyR', 'Enter',
    ];
    if (gameKeys.includes(code)) e.preventDefault();

    this.audio.unlock();

    if (e.repeat) return;

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        // Trigger only if no overlay dialog is open (handled in App via dataset if needed)
        return;
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing') {
        if (this.player.activeDialogue) {
          this.advanceDialogue();
        } else {
          this.pause();
        }
      } else if (this.phase === 'paused') {
        this.resume();
      }
      return;
    }

    if (code === 'KeyR' && (this.phase === 'playing' || this.phase === 'paused')) {
      this.restartStage();
      return;
    }

    if (this.phase === 'playing' && this.player.activeDialogue) {
      if (code === 'Enter' || code === 'Space' || code === 'KeyE' || code === 'KeyF') {
        this.advanceDialogue();
      }
      return;
    }

    this.held.add(code);
    this.justPressed.add(code);
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.held.delete(e.code);
  }

  private buildInputSnapshot(): InputSnapshot {
    const preset = this.settings.controlPreset;
    const jp = (c: string) => this.justPressed.has(c);
    const hd = (c: string) => this.held.has(c);

    const left = hd('ArrowLeft') || hd('KeyA') || this.virtualInput.left;
    const right = hd('ArrowRight') || hd('KeyD') || this.virtualInput.right;
    const up = hd('ArrowUp') || hd('KeyW');
    const down = hd('ArrowDown') || hd('KeyS');

    const jumpHeld =
      hd('Space') || hd('ArrowUp') || hd('KeyW') || hd('KeyC') || this.virtualInput.jumpHeld;
    const jumpPressed =
      jp('Space') || jp('ArrowUp') || jp('KeyW') || jp('KeyC') || this.virtualInput.jumpPressed;
    const dashPressed =
      jp('ShiftLeft') || jp('ShiftRight') || jp('KeyL') || this.virtualInput.dashPressed;
    const lightPressed =
      preset === 'arrows_zxc'
        ? jp('KeyZ') || jp('KeyJ') || this.virtualInput.lightPressed
        : jp('KeyJ') || jp('KeyZ') || this.virtualInput.lightPressed;
    const heavyPressed = jp('KeyK') || jp('KeyX');
    const specialPressed = jp('KeyU') || jp('KeyQ') || jp('KeyV') || this.virtualInput.specialPressed;
    const onAirPressed = jp('KeyE') || jp('KeyB') || this.virtualInput.onAirPressed;
    const interactPressed = jp('KeyF') || jp('KeyE') || this.virtualInput.interactPressed;

    // Consume one-shot virtual presses
    this.virtualInput.jumpPressed = false;
    this.virtualInput.dashPressed = false;
    this.virtualInput.lightPressed = false;
    this.virtualInput.specialPressed = false;
    this.virtualInput.onAirPressed = false;
    this.virtualInput.interactPressed = false;

    return {
      left,
      right,
      up,
      down,
      jumpHeld,
      jumpPressed,
      dashPressed,
      lightPressed,
      heavyPressed,
      specialPressed,
      onAirPressed,
      interactPressed,
    };
  }

  private showBanner(text: string, duration = 2.6): void {
    this.bannerTextFa = text;
    this.bannerTimer = duration;
  }

  private addShake(amount: number): void {
    if (!this.settings.cameraShake) return;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + amount);
  }

  private loop = (ts: number): void => {
    const rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.worldTime += dt;
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.4);
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerTextFa = null;
    }
    if (this.chatCooldown > 0) this.chatCooldown = Math.max(0, this.chatCooldown - dt);
    if (this.lastCombatChatTimer > 0) this.lastCombatChatTimer = Math.max(0, this.lastCombatChatTimer - dt);
    if (this.jumpChatCooldown > 0) this.jumpChatCooldown = Math.max(0, this.jumpChatCooldown - dt);
    if (this.activeAchievement) {
      this.achievementTimer -= dt;
      if (this.achievementTimer <= 0) {
        this.advanceAchievementToast();
      }
    }

    if (this.phase === 'playing') {
      // Ambient live stream banter & playful idle detector
      this.ambientChatTimer -= dt;
      if (this.ambientChatTimer <= 0) {
        this.pushChat('banter');
      }
      if (
        Math.abs(this.player.vx) < 12 &&
        this.player.grounded &&
        this.player.attackTimer <= 0 &&
        !this.player.activeDialogue
      ) {
        this.idleChatTimer += dt;
        if (this.idleChatTimer > 7.5 && !this.idleChatFired) {
          this.idleChatFired = true;
          this.pushChat('idle', true);
        }
      } else {
        this.idleChatTimer = 0;
        this.idleChatFired = false;
      }

      if (this.bossRushPendingTimer > 0) {
        this.bossRushPendingTimer -= dt;
        if (this.bossRushPendingTimer <= 0) {
          this.spawnBossRushWave(this.bossRushWave + 1);
        }
      }
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
        this.particles.update(dt * 0.35);
      } else {
        this.stepSimulation(dt);
      }
      this.justPressed.clear();
    } else if (this.phase === 'title') {
      this.player.animTime += dt;
      if (Math.random() < 0.08 * this.settings.fxIntensity) {
        this.particles.spawn({
          x: Math.random() * this.viewW,
          y: this.viewH + 10,
          vx: -18 - Math.random() * 20,
          vy: -30 - Math.random() * 45,
          size: 2 + Math.random() * 2.5,
          endSize: 0,
          maxLife: 3.5,
          color: Math.random() < 0.35 ? '#e53935' : '#f2a93b',
          alpha: 0.65,
          shape: 'circle',
        });
      }
      this.particles.update(dt);
    }

    this.render();

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.075) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private stepSimulation(dt: number): void {
    // Freeze world simulation during active dialogue while keeping ambient animation
    if (this.player.activeDialogue) {
      this.player.animTime += dt;
      this.particles.update(dt);
      return;
    }

    this.elapsedSec += dt;
    if (this.comboDecayTimer > 0) {
      this.comboDecayTimer -= dt;
      if (this.comboDecayTimer <= 0) this.comboCount = 0;
    }

    // Update moving platforms
    for (let i = 0; i < this.platforms.length; i++) {
      const plat = this.platforms[i];
      if (plat.kind === 'moving') {
        const prevX = plat.x;
        const prevY = plat.y;
        const offset = Math.sin(this.worldTime * (plat.moveSpeed ?? 1.4)) * (plat.moveRange ?? 80);
        if (plat.moveAxis === 'x' && plat.baseX !== undefined) plat.x = plat.baseX + offset;
        if (plat.moveAxis === 'y' && plat.baseY !== undefined) plat.y = plat.baseY + offset;
        // Carry player if standing on moving platform
        if (
          this.player.grounded &&
          Math.abs(this.player.y + this.player.h - prevY) < 6 &&
          this.player.x + this.player.w > prevX &&
          this.player.x < prevX + plat.w
        ) {
          this.player.x += plat.x - prevX;
          this.player.y += plat.y - prevY;
        }
      }
    }

    const input = this.buildInputSnapshot();

    // Check secret MAMMAD grave interaction first
    this.interactHintFa = null;
    const graveProp = this.stage.props.find((pr) => pr.kind === 'mammad_grave');
    if (graveProp) {
      const dx = Math.abs(this.player.x + this.player.w * 0.5 - graveProp.x);
      const dy = Math.abs(this.player.y + this.player.h - graveProp.y);
      if (dx < 110 && dy < 95) {
        if (!this.bouquetPlaced) {
          this.interactHintFa = 'کلید F — گذاشتن دسته‌گل TRC STUDIO';
          if (input.interactPressed) {
            this.bouquetPlaced = true;
            this.bouquetDropProgress = 0;
            this.save.mammadEasterEggFound = true;
            if (!this.save.achievements.includes('tribute_trc')) {
              this.save.achievements.push('tribute_trc');
            }
            persistSave(this.save);
            this.unlockAchievement('mammad_found');
            this.score += 500;
            this.audio.sfx('bouquet');
            this.pushChat('mammad_secret', true);
            this.particles.burst(graveProp.x, graveProp.y - 36, 22, '#e53935', 190, 'petal', 110);
            this.particles.spawnText(graveProp.x, graveProp.y - 120, 'دسته‌گل TRC STUDIO قرار گرفت', '#f2a93b', 20);
            this.player.activeDialogue = [
              {
                speaker: 'عمو امیر',
                text: 'این دسته‌گل از طرف بچه‌های TRC STUDIO... بازی‌ساز قبلی جاش همیشه توی خاطره‌ها می‌مونه، ولی الان دیگه نوبت ماست!',
                emoteIndex: 4,
              },
              {
                speaker: 'یادداشت روی روبان',
                text: 'TRC STUDIO — رو ایر هستیم!',
                emoteIndex: 1,
              },
            ];
            this.player.dialogueIndex = 0;
            input.onAirPressed = false;
            this.emitHud();
          }
        } else {
          this.interactHintFa = 'یادگاری ثبت شده: دسته‌گل TRC STUDIO';
        }
      }
    }

    if (this.bouquetPlaced && this.bouquetDropProgress < 1) {
      this.bouquetDropProgress = Math.min(1, this.bouquetDropProgress + dt * 1.4);
    }

    const events = stepPlayerPhysics(
      this.player,
      input,
      this.platforms,
      dt,
      this.stage.worldWidth,
      this.stage.worldHeight,
      this.settings.sensitivity,
    );

    // Handle player step events -> Audio + Particles + Juice
    if (events.jumped) {
      this.audio.sfx('jump');
      this.particles.burst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h, 7, '#e2e8f0', 140, 'circle', 180);
      if (this.jumpChatCooldown <= 0 && Math.random() < 0.14) {
        this.jumpChatCooldown = 8;
        this.pushChat('jump_dash');
      }
    }
    if (events.doubleJumped) {
      this.audio.sfx('double_jump');
      this.particles.burst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h, 12, '#38bdf8', 200, 'spark', 60);
      if (this.jumpChatCooldown <= 0 && Math.random() < 0.25) {
        this.jumpChatCooldown = 7;
        this.pushChat('jump_dash');
      }
    }
    if (events.wallJumped) {
      this.audio.sfx('jump');
      this.particles.burst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h * 0.5, 8, '#f2a93b', 160, 'spark', 120);
    }
    if (events.landed) {
      this.audio.sfx('land');
      this.particles.burst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h, 6, '#cbd5e1', 120, 'circle', 120);
    }
    if (events.dashed) {
      this.audio.sfx('dash');
      this.addShake(0.14);
      this.particles.burst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h * 0.5, 10, '#38bdf8', 240, 'spark', 0);
      if (this.jumpChatCooldown <= 0 && Math.random() < 0.28) {
        this.jumpChatCooldown = 7;
        this.pushChat('jump_dash');
      }
    }
    if (events.onAirToggled === true) {
      this.audio.sfx('onair_on');
      this.addShake(0.22);
      this.onAirUses += 1;
      if (this.onAirUses >= 5) this.unlockAchievement('onair_master');
      this.showBanner('رو ایر هستیم! مسیرهای مخفی روشن شدن', 2.4);
      this.pushChat('onair_on', true);
      this.particles.burst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h * 0.5, 24, '#e53935', 320, 'spark', 40);
      this.fxBursts.push({
        kind: 'burst',
        x: this.player.x + this.player.w * 0.5,
        y: this.player.y + this.player.h * 0.5,
        facing: this.player.facing,
        life: 0.34,
        maxLife: 0.34,
        size: 165,
        rot: Math.random() * Math.PI,
      });
    } else if (events.onAirToggled === false) {
      this.audio.sfx('onair_off');
    }
    if (events.attackStarted) {
      this.lastDamageSwingHit.clear();
      this.audio.sfx(events.attackStarted === 'special' ? 'special' : events.attackStarted === 'heavy' || events.attackStarted === 'combo' ? 'heavy' : 'attack');
      if (events.attackStarted !== 'special') {
        const isHeavy = events.attackStarted === 'heavy' || events.attackStarted === 'combo';
        this.fxBursts.push({
          kind: 'slash',
          x: this.player.x + this.player.w * 0.5 + this.player.facing * (isHeavy ? 54 : 44),
          y: this.player.y + this.player.h * 0.45,
          facing: this.player.facing,
          life: isHeavy ? 0.22 : 0.16,
          maxLife: isHeavy ? 0.22 : 0.16,
          size: isHeavy ? 128 : 96,
          rot: isHeavy ? -0.15 : 0.08,
        });
        if (this.lastCombatChatTimer <= 0 && Math.random() < 0.2) {
          this.lastCombatChatTimer = 5;
          this.pushChat('attack_swing');
        }
      }
    }
    if (events.specialFired) {
      this.addShake(0.26);
      this.laserShots += 1;
      if (this.laserShots >= 10) this.unlockAchievement('laser_spammer');
      if (Math.random() < 0.65) this.pushChat('laser_special', true);
      this.spawnProjectile({
        owner: 'player',
        x: this.player.x + (this.player.facing === 1 ? this.player.w + 18 : -18),
        y: this.player.y + this.player.h * 0.45,
        vx: this.player.facing * 720,
        vy: 0,
        r: 22,
        damage: computeAttackDamage('special', 0, this.player.onAirActive),
        maxLife: 1.4,
        kind: 'energy_blast',
      });
    }
    if (events.hazardHit && this.player.invulnTimer <= 0 && this.player.hp > 0) {
      this.damagePlayer(20, this.player.facing === 1 ? -220 : 220);
      if (this.player.y > this.stage.worldHeight + 120 && this.player.hp > 0) {
        this.player.x = this.player.checkpointX;
        this.player.y = this.player.checkpointY;
        this.player.vx = 0;
        this.player.vy = 0;
      }
    }

    // Footstep audio sync
    if (this.player.grounded && Math.abs(this.player.vx) > 90) {
      this.stepSoundTimer -= dt;
      if (this.stepSoundTimer <= 0) {
        this.audio.sfx('step');
        this.stepSoundTimer = Math.abs(this.player.vx) > 320 ? 0.22 : 0.34;
      }
    }

    // Afterimages on dash / special / ON AIR sprint
    if (
      this.player.dashTimer > 0 ||
      this.player.attackKind === 'special' && this.player.attackTimer > 0 ||
      (this.player.onAirActive && Math.abs(this.player.vx) > 380 && Math.random() < 0.4)
    ) {
      const sp = this.getPlayerSprite(this.player);
      this.afterimages.push({
        x: this.player.x + this.player.w * 0.5,
        y: this.player.y + this.player.h,
        facing: this.player.facing,
        sheet: sp.sheet,
        box: sp.box,
        pxScale: sp.pxScale,
        alpha: 0.48,
        tint: this.player.onAirActive ? '#e53935' : '#38bdf8',
      });
    }
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].alpha -= dt * 2.8;
      if (this.afterimages[i].alpha <= 0) this.afterimages.splice(i, 1);
    }
    for (let i = this.fxBursts.length - 1; i >= 0; i--) {
      this.fxBursts[i].life -= dt;
      if (this.fxBursts[i].life <= 0) this.fxBursts.splice(i, 1);
    }

    // Collectibles
    for (let i = 0; i < this.collectibles.length; i++) {
      const c = this.collectibles[i];
      if (c.collected) continue;
      if (rectsOverlap(this.player, { x: c.x - 22, y: c.y - 22, w: 44, h: 44 })) {
        c.collected = true;
        this.audio.sfx('pickup');
        if (c.kind === 'medkit') {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 35);
          this.particles.spawnText(c.x, c.y - 24, '+۳۵ جان', '#34d399', 18);
          this.particles.burst(c.x, c.y, 14, '#34d399', 180, 'circle', 80);
        } else if (c.kind === 'battery') {
          this.player.energy = this.player.maxEnergy;
          this.player.onAirCharge = 100;
          this.particles.spawnText(c.x, c.y - 24, 'شارژ کامل!', '#38bdf8', 18);
          this.particles.burst(c.x, c.y, 14, '#38bdf8', 180, 'spark', 60);
        } else if (c.kind === 'mic') {
          this.score += 350;
          this.shardsCollected += 1;
          this.particles.spawnText(c.x, c.y - 24, 'میکروفون طلایی +۳۵۰', '#f2a93b', 20);
          this.particles.burst(c.x, c.y, 20, '#f2a93b', 240, 'spark', 100);
        } else {
          this.score += 120;
          this.shardsCollected += 1;
          this.particles.spawnText(c.x, c.y - 24, '+۱۲۰', '#f2a93b', 18);
          this.particles.burst(c.x, c.y, 10, '#f2a93b', 160, 'spark', 80);
        }
        if (Math.random() < 0.55) this.pushChat('pickup');
      }
    }

    // Checkpoints
    for (let i = 0; i < this.checkpoints.length; i++) {
      const cp = this.checkpoints[i];
      if (!cp.activated && Math.abs(this.player.x - cp.x) < 48 && Math.abs(this.player.y + this.player.h - cp.y) < 100) {
        cp.activated = true;
        this.player.checkpointX = cp.x - this.player.w * 0.5;
        this.player.checkpointY = cp.y - this.player.h - 4;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 25);
        this.save.currentStageIndex = this.stageIndex;
        this.save.lastCheckpointX = this.player.checkpointX;
        this.save.lastCheckpointY = this.player.checkpointY;
        persistSave(this.save);
        this.audio.sfx('checkpoint');
        this.showBanner('سیگنال ذخیره شد', 1.8);
        this.pushChat('checkpoint', true);
        this.particles.burst(cp.x, cp.y - 50, 18, '#e53935', 220, 'spark', 60);
      }
    }

    // Dialogue triggers
    for (let i = 0; i < this.dialogues.length; i++) {
      const dtg = this.dialogues[i];
      if (dtg.triggered) continue;
      if (rectsOverlap(this.player, dtg)) {
        dtg.triggered = true;
        this.player.activeDialogue = dtg.lines;
        this.player.dialogueIndex = 0;
        if (dtg.isOnAirEvent) {
          this.showBanner('ON AIR — رو ایر هستیم!', 2.6);
        }
        this.emitHud();
      }
    }

    // Player melee attack collision vs enemies
    const atkBox = getPlayerAttackHitbox(this.player);
    if (atkBox) {
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.state === 'ko') continue;
        const key = `${this.player.swingId}_${e.id}`;
        if (this.lastDamageSwingHit.has(key)) continue;
        if (rectsOverlap(atkBox, e)) {
          this.lastDamageSwingHit.add(key);
          const dmg = computeAttackDamage(this.player.attackKind, this.player.comboStep, this.player.onAirActive);
          this.damageEnemy(e, dmg, this.player.facing * (this.player.attackKind === 'heavy' ? 280 : 170), this.player.attackKind);
        }
      }
    }

    // Update enemies AI
    this.stepEnemies(dt);

    // Update projectiles
    this.stepProjectiles(dt);

    // Boss Rush wave progression or normal Goal beacon check
    if (this.isBossRush) {
      const aliveCount = this.enemies.filter((e) => e.state !== 'ko').length;
      if (aliveCount === 0 && this.bossRushPendingTimer <= 0) {
        if (this.bossRushWave < this.bossRushTotalWaves) {
          this.bossRushPendingTimer = 1.15;
          this.showBanner(`موج ${this.bossRushWave} تموم شد!`, 1.1);
        } else {
          this.completeStage();
          return;
        }
      }
    } else {
      const aliveBoss = this.enemies.some((e) => (e.kind === 'boss' || e.isMiniBoss) && e.state !== 'ko');
      if (!aliveBoss) {
        const dx = Math.abs(this.player.x + this.player.w * 0.5 - this.stage.goalX);
        const dy = Math.abs(this.player.y + this.player.h - this.stage.goalY);
        if (dx < 68 && dy < 140) {
          this.completeStage();
          return;
        }
      }
    }

    // Defeat check
    if (this.player.hp <= 0 && this.player.deadTimer >= 0.72) {
      this.audio.sfx('defeat');
      this.pushChat('gameover', true);
      this.setPhase('gameover');
      return;
    }

    // Update particles & smooth look-ahead camera
    this.particles.update(dt);
    const targetCamX = Math.max(
      0,
      Math.min(
        this.stage.worldWidth - this.viewW,
        this.player.x + this.player.w * 0.5 + this.player.facing * 95 - this.viewW * 0.45,
      ),
    );
    const targetCamY = Math.max(
      -120,
      Math.min(
        Math.max(0, this.stage.worldHeight - this.viewH),
        this.player.y + this.player.h * 0.5 - this.viewH * 0.73,
      ),
    );
    const damp = 1 - Math.exp(-7.5 * dt);
    this.camX += (targetCamX - this.camX) * damp;
    this.camY += (targetCamY - this.camY) * damp;
  }

  private stepEnemies(dt: number): void {
    const px = this.player.x + this.player.w * 0.5;
    const py = this.player.y + this.player.h * 0.5;

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      e.animTime += dt;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);

      if (e.state === 'ko') {
        e.koTimer += dt;
        e.vy += 1200 * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        releaseAttackToken(e);
        continue;
      }

      const ex = e.x + e.w * 0.5;
      const ey = e.y + e.h * 0.5;
      const dx = px - ex;
      const dy = py - ey;
      const dist = Math.hypot(dx, dy);

      if (e.state === 'hurt') {
        e.stateTimer -= dt;
        e.vx *= Math.pow(0.06, dt);
        if (e.kind !== 'drone') e.vy = Math.min(900, e.vy + 1400 * dt);
        e.x += e.vx * dt;
        this.clampEnemyToGround(e);
        if (e.stateTimer <= 0) {
          e.state = 'chase';
        }
        continue;
      }

      if (e.kind === 'drone') {
        // Policy 1: Hovering Ranged Kiter
        const hoverY = Math.sin(this.worldTime * 2.5 + i) * 18;
        if (dist < 560) {
          e.facing = dx >= 0 ? 1 : -1;
          const desiredDist = 270;
          if (Math.abs(dx) > desiredDist + 40) e.vx = Math.sign(dx) * 125;
          else if (Math.abs(dx) < desiredDist - 55) e.vx = -Math.sign(dx) * 95;
          else e.vx *= 0.88;

          if (e.state === 'windup') {
            e.stateTimer -= dt;
            e.telegraphType = 'orb';
            if (e.stateTimer <= 0) {
              const angle = Math.atan2(dy, dx);
              this.spawnProjectile({
                owner: 'enemy',
                x: ex,
                y: ey,
                vx: Math.cos(angle) * 340,
                vy: Math.sin(angle) * 340,
                r: 11,
                damage: 14,
                maxLife: 2.2,
                kind: 'crt_orb',
              });
              e.state = 'recover';
              e.stateTimer = 0.45;
              e.attackCooldown = 2.0;
              e.telegraphType = 'none';
              releaseAttackToken(e);
            }
          } else if (e.state === 'recover') {
            e.stateTimer -= dt;
            if (e.stateTimer <= 0) e.state = 'chase';
          } else if (e.attackCooldown <= 0 && tryAcquireAttackToken(e, this.enemies)) {
            e.state = 'windup';
            e.stateTimer = 0.52;
            this.audio.sfx('boss_telegraph');
          }
        } else {
          e.vx = e.facing * 65;
          if (e.x < e.patrolMinX) e.facing = 1;
          if (e.x + e.w > e.patrolMaxX) e.facing = -1;
        }
        e.x = Math.max(e.patrolMinX - 80, Math.min(e.patrolMaxX + 80, e.x + e.vx * dt));
        e.y += hoverY * dt * 1.4;
      } else if (e.kind === 'hound') {
        // Policy 2: Fast Line-of-Sight Charger
        if (e.state === 'windup') {
          e.stateTimer -= dt;
          e.vx = 0;
          e.telegraphType = 'charge';
          if (e.stateTimer <= 0) {
            e.state = 'attack';
            e.stateTimer = 0.46;
            e.vx = e.facing * 440;
            e.telegraphType = 'none';
            this.audio.sfx('dash');
          }
        } else if (e.state === 'attack') {
          e.stateTimer -= dt;
          if (rectsOverlap(e, this.player) && this.player.invulnTimer <= 0) {
            this.damagePlayer(15, e.facing * 260);
          }
          if (e.stateTimer <= 0) {
            e.state = 'recover';
            e.stateTimer = 0.5;
            e.attackCooldown = 1.65;
            releaseAttackToken(e);
          }
        } else if (e.state === 'recover') {
          e.stateTimer -= dt;
          e.vx *= Math.pow(0.08, dt);
          if (e.stateTimer <= 0) e.state = 'chase';
        } else if (dist < 420 && Math.abs(dy) < 120) {
          e.facing = dx >= 0 ? 1 : -1;
          e.vx = e.facing * 175;
          if (Math.abs(dx) < 280 && e.attackCooldown <= 0 && tryAcquireAttackToken(e, this.enemies)) {
            e.state = 'windup';
            e.stateTimer = 0.42;
            this.audio.sfx('boss_telegraph');
          }
        } else {
          e.vx = e.facing * 95;
          if (e.x <= e.patrolMinX) e.facing = 1;
          if (e.x + e.w >= e.patrolMaxX) e.facing = -1;
        }
        e.x = Math.max(e.patrolMinX, Math.min(e.patrolMaxX - e.w, e.x + e.vx * dt));
        this.clampEnemyToGround(e);
      } else if (e.kind === 'golem') {
        // Policy 3: Heavy Armored Crusher (+ Enraged Mini-Boss Variant!)
        if (e.isMiniBoss) {
          if (!this.miniBossIntroduced && dist < 560) {
            this.miniBossIntroduced = true;
            this.showBanner(e.displayNameFa ?? 'غول بازار نئون', 2.6);
            this.pushChat('miniboss_intro', true);
          }
          const enraged = e.hp < e.maxHp * 0.55;
          if (enraged && e.bossPhase === 1) {
            e.bossPhase = 2;
            this.addShake(0.38);
            this.showBanner('غول عصبانی شد!', 2.0);
            this.particles.burst(ex, ey, 28, '#22d3ee', 340, 'spark', 100);
            this.audio.sfx('onair_on');
            this.pushChat('boss_phase', true);
          }
        }
        const enraged = Boolean(e.isMiniBoss && e.bossPhase >= 2);
        if (e.state === 'windup') {
          e.stateTimer -= dt;
          e.vx = 0;
          e.telegraphType = 'slam';
          if (e.stateTimer <= 0) {
            e.state = 'attack';
            e.stateTimer = 0.35;
            e.telegraphType = 'none';
            this.addShake(e.isMiniBoss ? 0.38 : 0.32);
            this.audio.sfx('heavy');
            this.particles.burst(ex, e.y + e.h - 6, e.isMiniBoss ? 26 : 18, e.isMiniBoss ? '#22d3ee' : '#f59e0b', 280, 'spark', 280);
            const slamReach = e.isMiniBoss ? 175 : 145;
            if (Math.abs(dx) < slamReach && Math.abs(dy) < 120 && this.player.invulnTimer <= 0) {
              this.damagePlayer(e.isMiniBoss ? 20 : 22, Math.sign(dx || 1) * 320);
            }
            if (e.isMiniBoss) {
              const count = enraged ? 3 : 2;
              for (let k = 0; k < count; k++) {
                const dir = k === 0 ? -1 : k === 1 ? 1 : Math.sign(dx || 1);
                const vy = k === 2 ? -220 : -90;
                this.spawnProjectile({
                  owner: 'enemy',
                  x: ex + dir * 24,
                  y: e.y + e.h - 32,
                  vx: dir * (enraged ? 340 : 265),
                  vy,
                  r: 13,
                  damage: 14,
                  maxLife: 1.9,
                  kind: 'boss_orb',
                });
              }
            }
          }
        } else if (e.state === 'attack') {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.state = 'recover';
            e.stateTimer = enraged ? 0.45 : 0.72;
            e.attackCooldown = enraged ? 1.35 : e.isMiniBoss ? 1.65 : 2.0;
            releaseAttackToken(e);
          }
        } else if (e.state === 'recover') {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) e.state = 'chase';
        } else if (dist < (e.isMiniBoss ? 560 : 380)) {
          e.facing = dx >= 0 ? 1 : -1;
          e.vx = e.facing * (enraged ? 132 : e.isMiniBoss ? 105 : 78);
          if (Math.abs(dx) < (e.isMiniBoss ? 210 : 130) && e.attackCooldown <= 0 && (e.isMiniBoss || tryAcquireAttackToken(e, this.enemies))) {
            e.state = 'windup';
            e.stateTimer = enraged ? 0.48 : 0.62;
            this.audio.sfx('boss_telegraph');
          }
        } else {
          e.vx = e.facing * 48;
          if (e.x <= e.patrolMinX) e.facing = 1;
          if (e.x + e.w >= e.patrolMaxX) e.facing = -1;
        }
        e.x = Math.max(e.patrolMinX, Math.min(e.patrolMaxX - e.w, e.x + e.vx * dt));
        this.clampEnemyToGround(e);
      } else if (e.kind === 'boss') {
        // Policy 4: Multi-Phase Signal Warden Boss
        const prevPhase = e.bossPhase;
        e.bossPhase = getBossPhase(e.hp, e.maxHp);
        if (e.bossPhase > prevPhase) {
          this.addShake(0.45);
          this.showBanner(e.bossPhase === 2 ? 'فاز دوم باس!' : 'فاز آخر! حواست باشه', 2.0);
          this.pushChat('boss_phase', true);
          this.particles.burst(ex, ey, 32, e.bossPhase === 3 ? '#e53935' : '#c084fc', 380, 'spark', 100);
          this.fxBursts.push({
            kind: 'burst',
            x: ex,
            y: ey,
            facing: 1,
            life: 0.4,
            maxLife: 0.4,
            size: 240,
            rot: Math.random() * Math.PI,
          });
          this.audio.sfx('onair_on');
        }
        const phaseSpeed = e.bossPhase === 3 ? 1.48 : e.bossPhase === 2 ? 1.2 : 1.0;

        if (e.state === 'windup') {
          e.stateTimer -= dt;
          e.vx = 0;
          if (e.stateTimer <= 0) {
            e.state = 'attack';
            if (e.telegraphType === 'laser') {
              e.stateTimer = 0.48;
              this.addShake(0.36);
              this.audio.sfx('special');
              this.spawnProjectile({
                owner: 'enemy',
                x: ex + e.facing * 60,
                y: ey - 24,
                vx: e.facing * (540 * phaseSpeed),
                vy: 0,
                r: 22,
                damage: 20,
                maxLife: 2.2,
                kind: 'boss_laser',
              });
            } else if (e.telegraphType === 'orb') {
              e.stateTimer = 0.4;
              const count = e.bossPhase === 3 ? 5 : e.bossPhase === 2 ? 4 : 3;
              for (let k = 0; k < count; k++) {
                const spread = (k - (count - 1) / 2) * 0.24;
                const ang = Math.atan2(dy, dx) + spread;
                this.spawnProjectile({
                  owner: 'enemy',
                  x: ex,
                  y: ey - 10,
                  vx: Math.cos(ang) * 320 * phaseSpeed,
                  vy: Math.sin(ang) * 320 * phaseSpeed,
                  r: 13,
                  damage: 14,
                  maxLife: 2.6,
                  kind: 'boss_orb',
                });
              }
              this.audio.sfx('heavy');
            } else if (e.telegraphType === 'charge') {
              e.stateTimer = 0.65;
              e.vx = e.facing * 430 * phaseSpeed;
              this.audio.sfx('dash');
            }
            e.telegraphType = 'none';
          }
        } else if (e.state === 'attack') {
          e.stateTimer -= dt;
          if (rectsOverlap(e, this.player) && this.player.invulnTimer <= 0) {
            this.damagePlayer(18, e.facing * 310);
          }
          if (e.stateTimer <= 0) {
            e.state = 'recover';
            e.stateTimer = 0.55 / phaseSpeed;
            e.attackCooldown = 1.45 / phaseSpeed;
          }
        } else if (e.state === 'recover') {
          e.stateTimer -= dt;
          e.vx *= Math.pow(0.08, dt);
          if (e.stateTimer <= 0) e.state = 'chase';
        } else {
          e.facing = dx >= 0 ? 1 : -1;
          e.vx = e.facing * 105 * phaseSpeed;
          if (e.attackCooldown <= 0) {
            e.state = 'windup';
            e.stateTimer = 0.64 / phaseSpeed;
            const patterns: ('laser' | 'orb' | 'charge')[] = ['orb', 'charge', 'laser'];
            e.telegraphType = patterns[e.bossPatternIndex % patterns.length];
            e.bossPatternIndex += 1;
            this.audio.sfx('boss_telegraph');
          }
        }
        e.x = Math.max(e.patrolMinX, Math.min(e.patrolMaxX - e.w, e.x + e.vx * dt));
        this.clampEnemyToGround(e);
      }

      // Passive contact damage
      if (rectsOverlap(e, this.player) && this.player.invulnTimer <= 0) {
        this.damagePlayer(e.kind === 'boss' ? 16 : 12, (px >= ex ? 1 : -1) * 240);
      }
    }
  }

  private clampEnemyToGround(e: EnemyEntity): void {
    const floor = this.platforms.find(
      (pl) =>
        pl.kind === 'solid' &&
        e.x + e.w * 0.5 >= pl.x &&
        e.x + e.w * 0.5 <= pl.x + pl.w &&
        e.y + e.h >= pl.y - 20 &&
        e.y + e.h <= pl.y + 80,
    );
    if (floor) {
      e.y = floor.y - e.h;
      e.vy = 0;
      e.grounded = true;
    }
  }

  private damageEnemy(e: EnemyEntity, damage: number, knockVx: number, atkKind: PlayerState['attackKind']): void {
    e.hp -= damage;
    e.hitFlash = 0.14;
    this.comboCount += 1;
    this.comboDecayTimer = 2.6;
    if (this.comboCount >= 10) this.unlockAchievement('combo_10');
    if (this.comboCount >= 20) this.unlockAchievement('combo_20');
    if (this.comboCount >= 5 && this.comboCount % 5 === 0 && this.comboCount > this.lastComboChatMilestone) {
      this.lastComboChatMilestone = this.comboCount;
      this.pushChat('combo_high', true);
    }
    const isKill = e.hp <= 0;

    this.hitstopTimer = computeHitstop(atkKind, isKill);
    this.addShake(isKill ? 0.34 : atkKind === 'heavy' || atkKind === 'special' ? 0.24 : 0.12);
    this.particles.spawnText(e.x + e.w * 0.5, e.y - 8, `${damage}`, this.player.onAirActive ? '#f87171' : '#f2a93b', isKill ? 24 : 18);
    this.particles.burst(
      e.x + e.w * 0.5,
      e.y + e.h * 0.45,
      isKill ? 26 : 12,
      this.player.onAirActive ? '#e53935' : '#38bdf8',
      isKill ? 310 : 210,
      'spark',
      220,
    );

    if (isKill) {
      e.state = 'ko';
      e.koTimer = 0;
      e.vx = knockVx * 1.1;
      e.vy = -310;
      this.enemiesDefeated += 1;
      this.score += e.kind === 'boss' ? 1500 : e.isMiniBoss ? 700 : e.kind === 'golem' ? 300 : 180;
      this.player.onAirCharge = Math.min(100, this.player.onAirCharge + 14);
      releaseAttackToken(e);
      this.audio.sfx('enemy_ko');
      this.fxBursts.push({
        kind: 'burst',
        x: e.x + e.w * 0.5,
        y: e.y + e.h * 0.45,
        facing: 1,
        life: e.kind === 'boss' || e.isMiniBoss ? 0.55 : 0.3,
        maxLife: e.kind === 'boss' || e.isMiniBoss ? 0.55 : 0.3,
        size: e.kind === 'boss' ? 290 : e.isMiniBoss ? 220 : 145,
        rot: Math.random() * Math.PI * 2,
      });
      if (e.kind === 'boss') {
        if (!this.isBossRush) {
          this.showBanner('باس افتاد! بزن سمت برج', 3.2);
          this.pushChat('boss_ko', true);
        }
        this.audio.sfx('victory');
      } else if (e.isMiniBoss) {
        if (!this.isBossRush) {
          this.showBanner('مینی‌باس افتاد! راه دیش باز شد', 3.0);
          this.pushChat('miniboss_ko', true);
        }
        this.unlockAchievement('midboss_down');
        this.audio.sfx('victory');
      } else if (Math.random() < 0.42) {
        this.pushChat('enemy_ko');
      }
    } else {
      if (e.kind !== 'boss' && e.kind !== 'golem') {
        e.state = 'hurt';
        e.stateTimer = 0.22;
        e.vx = knockVx;
      } else {
        e.vx += knockVx * 0.2;
      }
      this.audio.sfx('hit');
    }
  }

  private damagePlayer(amount: number, knockVx: number): void {
    if (this.player.invulnTimer > 0 || this.player.hp <= 0) return;
    this.player.hp = Math.max(0, this.player.hp - amount);
    this.damageTaken += amount;
    this.player.invulnTimer = 0.95;
    this.player.hurtTimer = 0.28;
    this.player.hitFlash = 0.2;
    this.player.vx = knockVx;
    this.player.vy = -310;
    this.player.grounded = false;
    this.comboCount = 0;
    this.lastComboChatMilestone = 0;
    this.hitstopTimer = 0.045;
    this.addShake(0.32);
    this.audio.sfx('hurt');
    this.pushChat('hurt');
    this.particles.burst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h * 0.5, 14, '#e53935', 220, 'spark', 200);
    this.particles.spawnText(this.player.x + this.player.w * 0.5, this.player.y - 10, `-${amount}`, '#e53935', 20);
  }

  private spawnProjectile(opts: Omit<Projectile, 'id' | 'life' | 'hitIds'>): void {
    this.projectiles.push({
      ...opts,
      id: this.nextProjId++,
      life: opts.maxLife,
      hitIds: new Set(),
    });
  }

  private stepProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (pr.owner === 'player') {
        for (let j = 0; j < this.enemies.length; j++) {
          const e = this.enemies[j];
          if (e.state === 'ko' || pr.hitIds.has(e.id)) continue;
          if (rectsOverlap({ x: pr.x - pr.r, y: pr.y - pr.r, w: pr.r * 2, h: pr.r * 2 }, e)) {
            pr.hitIds.add(e.id);
            this.damageEnemy(e, pr.damage, Math.sign(pr.vx || 1) * 260, 'special');
          }
        }
      } else {
        if (rectsOverlap({ x: pr.x - pr.r, y: pr.y - pr.r, w: pr.r * 2, h: pr.r * 2 }, this.player)) {
          this.damagePlayer(pr.damage, Math.sign(pr.vx || 1) * 240);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private completeStage(): void {
    this.audio.sfx('victory');
    this.player.victoryTimer = 1.5;

    if (this.isBossRush) {
      const timeBonus = Math.max(0, 2000 - Math.round(this.elapsedSec * 12));
      this.score += timeBonus;
      const finalScore = Math.round(this.score);
      const finalSec = Math.round(this.elapsedSec);
      this.save.bossRushBestScore = Math.max(this.save.bossRushBestScore, finalScore);
      this.save.bossRushBestTimeSec =
        this.save.bossRushBestTimeSec > 0 ? Math.min(this.save.bossRushBestTimeSec, finalSec) : finalSec;
      persistSave(this.save);
      this.unlockAchievement('boss_rush_clear');
      if (finalSec <= 90) this.unlockAchievement('boss_rush_fast');
      this.pushChat('boss_rush_clear', true);
      this.setPhase('victory');
      return;
    }

    const prevIds = new Set(this.save.achievements);
    this.save = updateStageUnlock(
      this.save,
      this.stageIndex,
      this.score,
      this.elapsedSec,
      this.shardsCollected,
      this.shardsTotal,
    );
    if (this.damageTaken === 0 && !this.save.achievements.includes('clean_stage')) {
      this.save.achievements.push('clean_stage');
    }
    for (const id of this.save.achievements) {
      if (!prevIds.has(id)) {
        const def = getAchievementById(id);
        if (def) this.achievementQueue.push(def);
      }
    }
    if (!this.activeAchievement && this.achievementQueue.length > 0) {
      this.advanceAchievementToast();
    }
    this.save.lastCheckpointX = null;
    this.save.lastCheckpointY = null;
    persistSave(this.save);
    if (this.stageIndex >= STAGES.length - 1) {
      this.pushChat('victory', true);
      this.setPhase('victory');
    } else {
      this.pushChat('stage_clear', true);
      this.setPhase('stage_clear');
    }
  }

  private getPlayerSprite(p: PlayerState): { sheet: 'rip1' | 'rip2' | 'rip3' | 'heroClean'; box: SpriteBox; pxScale: number } {
    const hc = this.assets?.heroCleanManifest;
    const m = this.assets?.manifest;
    const fallback: SpriteBox = { x: 124, y: 7, w: 154, h: 389 };
    if (!hc || !m) return { sheet: 'rip1', box: fallback, pxScale: 0.305 };

    const pick = (arr: SpriteBox[], fps: number, loop = true) => {
      if (!arr || arr.length === 0) return fallback;
      const idx = loop
        ? Math.floor(p.animTime * fps) % arr.length
        : Math.min(arr.length - 1, Math.floor(p.animTime * fps));
      return arr[idx];
    };

    // Spotless connected-component atlas (zero neighbor bleed, zero clipped frames)
    // idle ~389px -> 0.305 (~119px), walk ~294px -> 0.405 (~119px), run ~255px -> 0.455 (~116px)
    // jump/fall/land/dash/attack/special/hurt/die/victory ~160px -> 0.74 (~118px), combo ~135px -> 0.80 (~108px)
    const cleanLand = hc.land.length >= 7 ? [hc.land[4], hc.land[5], hc.land[6]] : hc.land;

    switch (p.anim) {
      case 'idle':
        return { sheet: 'heroClean', box: pick(hc.idle, 7), pxScale: 0.305 };
      case 'walk':
        return { sheet: 'heroClean', box: pick(hc.walk, 12), pxScale: 0.405 };
      case 'run':
        return { sheet: 'heroClean', box: pick(hc.run, 14), pxScale: 0.455 };
      case 'jump':
        return { sheet: 'heroClean', box: pick(hc.jump, 13, false), pxScale: 0.68 };
      case 'fall':
        return { sheet: 'heroClean', box: pick(hc.fall, 10, false), pxScale: 0.68 };
      case 'land':
        return { sheet: 'heroClean', box: pick(cleanLand, 12, false), pxScale: 0.74 };
      case 'dash':
        return { sheet: 'heroClean', box: pick(hc.dash, 16), pxScale: 0.74 };
      case 'attack':
        return { sheet: 'heroClean', box: pick(hc.attack, 16), pxScale: 0.74 };
      case 'combo':
        return { sheet: 'heroClean', box: pick(hc.combo, 16), pxScale: 0.8 };
      case 'special':
        return { sheet: 'heroClean', box: pick(hc.special, 10, false), pxScale: 0.74 };
      case 'hurt':
        return { sheet: 'heroClean', box: pick(hc.hurt, 14, false), pxScale: 0.74 };
      case 'die':
        return { sheet: 'heroClean', box: pick(hc.die, 8, false), pxScale: 0.74 };
      case 'victory':
        return { sheet: 'heroClean', box: pick(hc.victory, 9), pxScale: 0.74 };
      case 'sit':
        return { sheet: 'rip3', box: pick(m.rip3.sit, 4), pxScale: 0.8 };
      default:
        return { sheet: 'heroClean', box: pick(hc.idle, 7), pxScale: 0.305 };
    }
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.viewW, this.viewH);

    if (this.phase === 'title') {
      this.renderTitleScene(ctx);
      return;
    }

    // Screen shake offset
    const shakeMag = this.shakeTrauma * this.shakeTrauma * 14;
    const sx = (Math.random() * 2 - 1) * shakeMag;
    const sy = (Math.random() * 2 - 1) * shakeMag;

    // Parallax painted background
    this.renderParallaxBackground(ctx);

    ctx.save();
    ctx.translate(Math.round(-this.camX + sx), Math.round(-this.camY + sy));

    // Render platforms
    for (let i = 0; i < this.platforms.length; i++) {
      this.renderPlatform(ctx, this.platforms[i]);
    }

    // Render world props & MAMMAD easter egg grave
    for (let i = 0; i < this.stage.props.length; i++) {
      this.renderProp(ctx, this.stage.props[i]);
    }

    // Render checkpoints
    for (let i = 0; i < this.checkpoints.length; i++) {
      this.renderCheckpoint(ctx, this.checkpoints[i]);
    }

    // Render stage goal broadcast tower
    this.renderGoalTower(ctx);

    // Render collectibles
    for (let i = 0; i < this.collectibles.length; i++) {
      if (!this.collectibles[i].collected) this.renderCollectible(ctx, this.collectibles[i]);
    }

    // Render afterimages
    for (let i = 0; i < this.afterimages.length; i++) {
      this.renderAfterimage(ctx, this.afterimages[i]);
    }

    // Render enemies
    for (let i = 0; i < this.enemies.length; i++) {
      this.renderEnemy(ctx, this.enemies[i]);
    }

    // Render player
    this.renderPlayer(ctx);

    // Render projectiles
    this.renderProjectiles(ctx);

    // Render hand-drawn screen-blended attack & explosion FX
    this.renderFxBursts(ctx);

    // Render particles & floating combat text
    this.renderParticles(ctx);

    ctx.restore();

    // ON AIR atmospheric crimson-amber spotlight & broadcast frame vignette
    if (this.player.onAirActive) {
      this.renderOnAirOverlay(ctx);
    }

    // Low HP peripheral danger vignette
    if (this.player.hp <= 30 && this.player.hp > 0) {
      const pulse = 0.22 + 0.12 * Math.sin(this.worldTime * 8);
      const grad = ctx.createRadialGradient(
        this.viewW * 0.5, this.viewH * 0.5, this.viewW * 0.25,
        this.viewW * 0.5, this.viewH * 0.5, this.viewW * 0.72,
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(229, 57, 53, ${pulse.toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }
  }

  private renderTitleScene(ctx: CanvasRenderingContext2D): void {
    const bg = this.assets?.backgrounds.title;
    if (bg) {
      const scale = Math.max(this.viewW / bg.naturalWidth, this.viewH / bg.naturalHeight);
      const dw = bg.naturalWidth * scale;
      const dh = bg.naturalHeight * scale;
      const panX = Math.sin(this.worldTime * 0.16) * 14;
      ctx.drawImage(bg, (this.viewW - dw) * 0.5 + panX, (this.viewH - dh) * 0.5, dw, dh);
    } else {
      ctx.fillStyle = '#0d1323';
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }

    // Subtle dark scrim on right side for crisp RTL menu typography
    const scrim = ctx.createLinearGradient(this.viewW, 0, this.viewW * 0.28, 0);
    scrim.addColorStop(0, 'rgba(8, 10, 18, 0.88)');
    scrim.addColorStop(0.52, 'rgba(8, 10, 18, 0.52)');
    scrim.addColorStop(1, 'rgba(8, 10, 18, 0.08)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // Live animated protagonist standing proudly on the left rooftop region
    if (this.assets) {
      const arr = this.assets.heroCleanManifest.idle;
      const idx = Math.floor(this.player.animTime * 6) % arr.length;
      const box = arr[idx];
      const targetH = Math.min(340, this.viewH * 0.44);
      const ratio = box.w / box.h;
      const drawW = targetH * ratio;
      const hx = this.viewW * 0.26;
      const hy = this.viewH * 0.9;

      // Ground contact shadow
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(hx, hy - 4, drawW * 0.45, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      // Soft warm broadcast rim behind hero
      const aura = ctx.createRadialGradient(hx, hy - targetH * 0.55, 20, hx, hy - targetH * 0.55, targetH * 0.72);
      aura.addColorStop(0, 'rgba(229, 57, 53, 0.26)');
      aura.addColorStop(0.55, 'rgba(242, 169, 59, 0.1)');
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.fillRect(hx - targetH, hy - targetH * 1.4, targetH * 2, targetH * 1.6);

      ctx.drawImage(this.assets.heroClean, box.x, box.y, box.w, box.h, hx - drawW * 0.5, hy - targetH, drawW, targetH);
    }

    // Ambient floating embers
    this.renderParticles(ctx);
  }

  private renderParallaxBackground(ctx: CanvasRenderingContext2D): void {
    const bg = this.assets?.backgrounds[this.stage.bgKey];
    if (bg) {
      const scale = Math.max(this.viewH / bg.naturalHeight, 1.02);
      const tileW = bg.naturalWidth * scale;
      const drawH = bg.naturalHeight * scale;
      const scroll = (this.camX * 0.28) % tileW;
      for (let x = -scroll - tileW; x < this.viewW + tileW; x += tileW) {
        ctx.drawImage(bg, Math.round(x), this.viewH - drawH, Math.round(tileW + 2), Math.round(drawH));
      }
    } else {
      ctx.fillStyle = '#0f1422';
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }

    // Stage-unique atmospheric tint
    ctx.fillStyle = this.stage.tintOverlay;
    ctx.fillRect(0, 0, this.viewW, this.viewH);
  }

  private renderPlatform(ctx: CanvasRenderingContext2D, p: Platform): void {
    if (p.kind === 'onair_secret') {
      if (!this.player.onAirActive) {
        // Subtle dashed ghost signal outline hinting secret platform exists
        ctx.save();
        ctx.strokeStyle = 'rgba(229, 57, 53, 0.34)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 8]);
        ctx.strokeRect(p.x + 2, p.y + 2, p.w - 4, p.h - 4);
        ctx.restore();
        return;
      }
      ctx.save();
      const grad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
      grad.addColorStop(0, '#ff6b6b');
      grad.addColorStop(1, '#991b1b');
      ctx.fillStyle = grad;
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
      ctx.restore();
      return;
    }

    if (p.kind === 'hazard') {
      const grad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
      grad.addColorStop(0, '#ff4d4d');
      grad.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = grad;
      ctx.fillRect(p.x, p.y, p.w, p.h);
      return;
    }

    const theme = this.stage.platformTheme;
    const palette: Record<string, [string, string, string]> = {
      concrete: ['#394150', '#1f2633', '#f2a93b'],
      steel: ['#314454', '#16222c', '#38bdf8'],
      moss: ['#384c3e', '#1c2a21', '#34d399'],
      stone: ['#3e3c4c', '#1f1d29', '#f59e0b'],
      subway: ['#2f494a', '#152527', '#fbbf24'],
      bazaar: ['#56343c', '#26141a', '#22d3ee'],
      neon: ['#3b2458', '#1b112c', '#c084fc'],
      skybridge: ['#364357', '#18202c', '#fb923c'],
      citadel: ['#46252b', '#201014', '#e53935'],
    };
    const [topCol, bodyCol, rimCol] = palette[theme] || palette.concrete;

    const grad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + Math.min(90, p.h));
    grad.addColorStop(0, topCol);
    grad.addColorStop(1, bodyCol);
    ctx.fillStyle = grad;
    ctx.fillRect(p.x, p.y, p.w, p.h);

    // Top painted bevel trim + dark cartoon ink outline
    ctx.fillStyle = rimCol;
    ctx.fillRect(p.x, p.y, p.w, 6);
    ctx.strokeStyle = '#090b12';
    ctx.lineWidth = 3;
    ctx.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);

    // Architectural panel lines / rivets for handcrafted texture
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let x = p.x + 36; x < p.x + p.w - 20; x += 64) {
      ctx.fillRect(x, p.y + 14, 2, Math.min(p.h - 20, 48));
    }
  }

  private renderProp(ctx: CanvasRenderingContext2D, prop: StageDefinition['props'][number]): void {
    const sc = prop.scale ?? 1;
    if (prop.kind === 'mammad_grave') {
      const gx = prop.x;
      const gy = prop.y;
      ctx.save();
      // Subtle sanctuary spotlight
      const halo = ctx.createRadialGradient(gx, gy - 68, 10, gx, gy - 68, 145);
      halo.addColorStop(0, 'rgba(245, 158, 11, 0.28)');
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(gx - 145, gy - 210, 290, 230);

      // Hand-drawn gothic mossy stone monument from generated worldProps sheet
      const graveBox = this.assets?.manifest.worldProps?.grave?.[0];
      if (this.assets && graveBox) {
        const gh = 148 * sc;
        const gw = gh * (graveBox.w / graveBox.h);
        ctx.drawImage(this.assets.worldProps, graveBox.x, graveBox.y, graveBox.w, graveBox.h, gx - gw * 0.5, gy - gh + 8, gw, gh);
        // Exact engraved name: MAMMAD (NO dates!)
        ctx.fillStyle = '#e7e5e4';
        ctx.font = '700 13.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0,0,0,0.85)';
        ctx.shadowBlur = 4;
        ctx.fillText('MAMMAD', gx - 2, gy - gh * 0.52);
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(242, 169, 59, 0.85)';
        ctx.fillRect(gx - 24, gy - gh * 0.42, 44, 2);
      } else {
        ctx.fillStyle = '#3b3d4a';
        ctx.fillRect(gx - 34, gy - 110, 68, 110);
        ctx.fillStyle = '#e5e7eb';
        ctx.font = '700 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('MAMMAD', gx, gy - 68);
      }

      // Placed hand-drawn bouquet with exact ribbon text: TRC STUDIO
      if (this.bouquetPlaced) {
        const dropY = gy - 4 - (1 - this.bouquetDropProgress) * 95;
        const bBox = this.assets?.manifest.worldProps?.bouquet?.[0];
        if (this.assets && bBox) {
          const bh = 86 * sc;
          const bw = bh * (bBox.w / bBox.h);
          ctx.drawImage(this.assets.worldProps, bBox.x, bBox.y, bBox.w, bBox.h, gx + 14, dropY - bh, bw, bh);
        }
        // Crisp ribbon card label: TRC STUDIO
        ctx.fillStyle = '#0d111d';
        ctx.fillRect(gx + 8, dropY - 26, 78, 20);
        ctx.strokeStyle = '#f2a93b';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(gx + 8, dropY - 26, 78, 20);
        ctx.fillStyle = '#f2a93b';
        ctx.font = '700 9.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('TRC STUDIO', gx + 47, dropY - 16);
      }

      ctx.restore();
      return;
    }

    if (prop.kind === 'lantern') {
      const gx = prop.x;
      const gy = prop.y;
      ctx.fillStyle = '#252630';
      ctx.fillRect(gx - 4, gy - 54 * sc, 8, 54 * sc);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(gx, gy - 60 * sc, 9 * sc, 0, Math.PI * 2);
      ctx.fill();
      const glow = ctx.createRadialGradient(gx, gy - 60 * sc, 2, gx, gy - 60 * sc, 48 * sc);
      glow.addColorStop(0, 'rgba(245, 158, 11, 0.35)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(gx - 50 * sc, gy - 110 * sc, 100 * sc, 100 * sc);
      return;
    }

    if (prop.kind === 'antenna') {
      const gx = prop.x;
      const gy = prop.y;
      ctx.strokeStyle = '#141926';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(gx - 18 * sc, gy);
      ctx.lineTo(gx, gy - 125 * sc);
      ctx.lineTo(gx + 18 * sc, gy);
      ctx.stroke();
      const blink = Math.sin(this.worldTime * 4) > 0;
      ctx.fillStyle = blink ? '#e53935' : '#7f1d1d';
      ctx.beginPath();
      ctx.arc(gx, gy - 128 * sc, 6 * sc, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    // Real hand-drawn studio props from Rip3 sprite sheet!
    if (!this.assets) return;
    const propsArr = this.assets.manifest.rip3.props;
    const idx =
      prop.kind === 'led' ? 0 : prop.kind === 'mic_stand' ? 1 : prop.kind === 'chair' ? 2 : 3;
    const box = propsArr[idx];
    if (!box) return;
    const h = 92 * sc;
    const w = h * (box.w / box.h);
    ctx.drawImage(this.assets.rip3, box.x, box.y, box.w, box.h, prop.x - w * 0.5, prop.y - h, w, h);
  }

  private renderCheckpoint(ctx: CanvasRenderingContext2D, cp: Checkpoint): void {
    const beaconBox = this.assets?.manifest.worldProps?.beacon?.[0];
    ctx.save();
    if (this.assets && beaconBox) {
      const bh = 128;
      const bw = bh * (beaconBox.w / beaconBox.h);
      if (!cp.activated) ctx.globalAlpha = 0.72;
      ctx.drawImage(this.assets.worldProps, beaconBox.x, beaconBox.y, beaconBox.w, beaconBox.h, cp.x - bw * 0.5, cp.y - bh + 4, bw, bh);
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = '#1e2433';
      ctx.fillRect(cp.x - 5, cp.y - 78, 10, 78);
    }

    if (cp.activated) {
      const pulse = 0.34 + 0.14 * Math.sin(this.worldTime * 5);
      const g = ctx.createRadialGradient(cp.x, cp.y - 108, 4, cp.x, cp.y - 108, 62);
      g.addColorStop(0, `rgba(229, 57, 53, ${pulse.toFixed(3)})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cp.x - 66, cp.y - 172, 132, 132);
    }

    // Small Persian status badge
    ctx.fillStyle = cp.activated ? '#e53935' : '#182033';
    ctx.strokeStyle = cp.activated ? '#fde68a' : '#64748b';
    ctx.lineWidth = 1.8;
    ctx.fillRect(cp.x - 30, cp.y - 142, 60, 20);
    ctx.strokeRect(cp.x - 30, cp.y - 142, 60, 20);
    ctx.fillStyle = cp.activated ? '#ffffff' : '#cbd5e1';
    ctx.font = '700 10px "Vazirmatn", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cp.activated ? 'ذخیره شد' : 'ذخیره', cp.x, cp.y - 132);
    ctx.restore();
  }

  private renderGoalTower(ctx: CanvasRenderingContext2D): void {
    const gx = this.stage.goalX;
    const gy = this.stage.goalY;
    const bossAlive = this.enemies.some((e) => e.kind === 'boss' && e.state !== 'ko');
    const col = bossAlive ? '#64748b' : '#e53935';
    ctx.save();

    const beamGrad = ctx.createLinearGradient(gx, gy - 320, gx, gy);
    beamGrad.addColorStop(0, 'rgba(229, 57, 53, 0)');
    beamGrad.addColorStop(1, bossAlive ? 'rgba(100, 116, 139, 0.14)' : 'rgba(229, 57, 53, 0.36)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(gx - 42, gy - 320, 84, 320);

    const beaconBox = this.assets?.manifest.worldProps?.beacon?.[0];
    if (this.assets && beaconBox) {
      const bh = 210;
      const bw = bh * (beaconBox.w / beaconBox.h);
      if (bossAlive) ctx.globalAlpha = 0.65;
      ctx.drawImage(this.assets.worldProps, beaconBox.x, beaconBox.y, beaconBox.w, beaconBox.h, gx - bw * 0.5, gy - bh + 8, bw, bh);
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = '#1e2433';
      ctx.fillRect(gx - 6, gy - 90, 12, 90);
    }

    if (!bossAlive) {
      const pulse = 0.4 + 0.16 * Math.sin(this.worldTime * 6);
      const g = ctx.createRadialGradient(gx, gy - 178, 8, gx, gy - 178, 92);
      g.addColorStop(0, `rgba(229, 57, 53, ${pulse.toFixed(3)})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(gx - 96, gy - 274, 192, 192);
    }

    ctx.fillStyle = '#0e1320';
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.5;
    ctx.fillRect(gx - 58, gy - 236, 116, 28);
    ctx.strokeRect(gx - 58, gy - 236, 116, 28);
    ctx.fillStyle = bossAlive ? '#94a3b8' : '#fef08a';
    ctx.font = '700 12px "Vazirmatn", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bossAlive ? 'قفل است' : 'افزایش سیگنال', gx, gy - 222);
    ctx.restore();
  }

  private renderCollectible(ctx: CanvasRenderingContext2D, c: Collectible): void {
    const bob = Math.sin(this.worldTime * 3.8 + c.bobOffset) * 6;
    const cy = c.y + bob;
    const glowColor =
      c.kind === 'medkit'
        ? 'rgba(52, 211, 153, 0.34)'
        : c.kind === 'battery'
          ? 'rgba(56, 189, 248, 0.36)'
          : 'rgba(242, 169, 59, 0.38)';

    ctx.save();
    const g = ctx.createRadialGradient(c.x, cy, 4, c.x, cy, c.kind === 'mic' ? 36 : 28);
    g.addColorStop(0, glowColor);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(c.x - 38, cy - 38, 76, 76);

    const pBox = this.assets?.manifest.pickups?.[c.kind]?.[0];
    if (this.assets && pBox) {
      const targetH = c.kind === 'mic' ? 50 : c.kind === 'medkit' ? 38 : c.kind === 'battery' ? 40 : 38;
      const w = targetH * (pBox.w / pBox.h);
      ctx.drawImage(this.assets.pickups, pBox.x, pBox.y, pBox.w, pBox.h, c.x - w * 0.5, cy - targetH * 0.5, w, targetH);
    } else {
      ctx.fillStyle = '#f2a93b';
      ctx.beginPath();
      ctx.arc(c.x, cy, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderAfterimage(ctx: CanvasRenderingContext2D, ai: Afterimage): void {
    if (!this.assets) return;
    const img =
      ai.sheet === 'heroClean'
        ? this.assets.heroClean
        : ai.sheet === 'rip1'
          ? this.assets.rip1
          : ai.sheet === 'rip2'
            ? this.assets.rip2
            : this.assets.rip3;
    const w = ai.box.w * ai.pxScale;
    const h = ai.box.h * ai.pxScale;
    ctx.save();
    ctx.globalAlpha = ai.alpha * 0.52;
    ctx.translate(ai.x, ai.y);
    ctx.scale(ai.facing, 1);
    ctx.drawImage(img, ai.box.x, ai.box.y, ai.box.w, ai.box.h, -w * 0.5, -h, w, h);
    ctx.restore();
  }

  private renderPlayer(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    const blink = p.invulnTimer > 0 && p.anim !== 'die' && Math.floor(this.worldTime * 18) % 2 === 0;
    const cx = p.x + p.w * 0.5;
    const footY = p.y + p.h;

    // Ground contact shadow (wider when lying flat on die)
    const isLying = p.anim === 'die' && p.animTime > 0.35;
    ctx.fillStyle = 'rgba(0,0,0,0.44)';
    ctx.beginPath();
    ctx.ellipse(cx, footY - 1, isLying ? 58 : 26, isLying ? 7 : 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle figure-ground rim glow behind protagonist (crimson when ON AIR, warm amber normally)
    if (p.anim !== 'die') {
      const aura = ctx.createRadialGradient(cx, footY - 58, 10, cx, footY - 58, p.onAirActive ? 78 : 58);
      aura.addColorStop(0, p.onAirActive ? 'rgba(229, 57, 53, 0.42)' : 'rgba(242, 169, 59, 0.2)');
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.fillRect(cx - 82, footY - 138, 164, 148);
    }

    if (!this.assets || blink) return;
    const sp = this.getPlayerSprite(p);
    const img =
      sp.sheet === 'heroClean'
        ? this.assets.heroClean
        : sp.sheet === 'rip1'
          ? this.assets.rip1
          : sp.sheet === 'rip2'
            ? this.assets.rip2
            : this.assets.rip3;
    const w = sp.box.w * sp.pxScale;
    const h = sp.box.h * sp.pxScale;

    ctx.save();
    ctx.translate(cx, footY);
    ctx.scale(p.facing * p.scaleX, p.scaleY);
    ctx.drawImage(img, sp.box.x, sp.box.y, sp.box.w, sp.box.h, -w * 0.5, -h, w, h);
    if (p.hitFlash > 0) {
      ctx.globalAlpha = 0.45;
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(img, sp.box.x, sp.box.y, sp.box.w, sp.box.h, -w * 0.5, -h, w, h);
    }
    ctx.restore();
  }

  private renderEnemy(ctx: CanvasRenderingContext2D, e: EnemyEntity): void {
    const cx = e.x + e.w * 0.5;
    const footY = e.y + e.h;

    // Windup telegraph visual warning!
    if (e.state === 'windup' && e.telegraphType !== 'none') {
      ctx.save();
      const pulse = 0.5 + 0.5 * Math.sin(this.worldTime * 28);
      ctx.strokeStyle = `rgba(229, 57, 53, ${(0.55 + pulse * 0.45).toFixed(2)})`;
      ctx.lineWidth = 3;
      if (e.telegraphType === 'slam') {
        ctx.beginPath();
        ctx.ellipse(cx, footY, 130 * pulse + 30, 18, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.telegraphType === 'laser') {
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.moveTo(cx, e.y + e.h * 0.42);
        ctx.lineTo(cx + e.facing * 680, e.y + e.h * 0.42);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(cx, e.y + e.h * 0.45, Math.max(e.w, e.h) * 0.58, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    if ((e.kind === 'boss' && e.bossPhase >= 2) || e.isMiniBoss) {
      if (e.state !== 'ko') {
        const aura = ctx.createRadialGradient(cx, e.y + e.h * 0.5, 16, cx, e.y + e.h * 0.5, e.h * 0.78);
        const auraColor = e.isMiniBoss
          ? e.bossPhase >= 2
            ? 'rgba(249, 115, 22, 0.34)'
            : 'rgba(34, 211, 238, 0.28)'
          : e.bossPhase === 3
            ? 'rgba(229, 57, 53, 0.34)'
            : 'rgba(192, 132, 252, 0.24)';
        aura.addColorStop(0, auraColor);
        aura.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = aura;
        ctx.fillRect(cx - e.h * 0.85, e.y - e.h * 0.35, e.h * 1.7, e.h * 1.7);
      }
    }

    if (this.assets) {
      const sheet = this.assets.enemyAnims?.[e.kind];
      const boxes = this.assets.manifest.enemies[e.kind];
      if (sheet && boxes && boxes.length >= 4) {
        let frameIdx = 0;
        const moving = Math.abs(e.vx) > 12;
        if (e.kind === 'drone') {
          if (e.state === 'windup') frameIdx = 2;
          else if (e.state === 'recover' || e.state === 'hurt') frameIdx = 3;
          else if (moving) frameIdx = Math.floor(e.animTime * 6) % 2 === 0 ? 1 : 0;
          else frameIdx = Math.floor(e.animTime * 3.5) % 2;
        } else if (e.kind === 'hound') {
          if (e.state === 'windup') frameIdx = 0;
          else if (e.state === 'attack') frameIdx = 3;
          else if (e.state === 'recover') frameIdx = 2;
          else if (moving) frameIdx = Math.floor(e.animTime * 10) % 3;
          else frameIdx = Math.floor(e.animTime * 3) % 2 === 0 ? 0 : 2;
        } else if (e.kind === 'golem') {
          if (e.state === 'windup') frameIdx = 2;
          else if (e.state === 'attack') frameIdx = 3;
          else if (e.state === 'recover') frameIdx = 0;
          else if (moving) frameIdx = Math.floor(e.animTime * 4.5) % 2;
          else frameIdx = 0;
        } else {
          // boss: Signal Warden
          if (e.state === 'windup') frameIdx = 2;
          else if (e.state === 'attack') frameIdx = 3;
          else if (e.state === 'recover') frameIdx = 0;
          else if (moving) frameIdx = Math.floor(e.animTime * 4.2) % 2;
          else frameIdx = 0;
        }

        const box = boxes[frameIdx] ?? boxes[0];
        // Consistent per-enemy scale based on idle frame height so poses stay true anatomical size!
        const refH = boxes[0].h;
        const targetRefH = e.kind === 'boss' ? e.h * 1.1 : e.kind === 'golem' ? e.h * 1.14 : e.kind === 'hound' ? e.h * 1.24 : e.h * 1.18;
        const pxScale = targetRefH / Math.max(1, refH);
        const drawW = box.w * pxScale;
        const drawH = box.h * pxScale;

        // Procedural secondary motion for extra liveliness
        const bobY = e.kind === 'drone' ? Math.sin(e.animTime * 5) * 6 : 0;
        const breathe = e.state === 'ko' ? 1 : 1 + Math.sin(e.animTime * (e.kind === 'boss' ? 3.5 : 5.5)) * 0.025;
        const shakeX = e.state === 'windup' ? Math.sin(this.worldTime * 48) * 2.8 : 0;
        const tilt = e.state === 'hurt' ? -0.14 : e.kind === 'drone' && moving ? 0.08 : 0;

        ctx.save();
        ctx.translate(cx + shakeX, footY + bobY);
        if (e.state === 'ko') {
          ctx.globalAlpha = Math.max(0, 1 - e.koTimer * 2.2);
          ctx.rotate(e.koTimer * 4 * (e.vx >= 0 ? 1 : -1));
        }
        // New 4-frame enemy sheets face RIGHT natively; flip when facing LEFT
        ctx.scale(e.facing === -1 ? -1 : 1, 1);
        ctx.rotate(tilt);
        ctx.scale(1 / breathe, breathe);
        ctx.drawImage(sheet, box.x, box.y, box.w, box.h, -drawW * 0.5, -drawH + (e.kind === 'drone' ? 4 : 6), drawW, drawH);
        if (e.hitFlash > 0) {
          ctx.globalAlpha = 0.55;
          ctx.globalCompositeOperation = 'lighter';
          ctx.drawImage(sheet, box.x, box.y, box.w, box.h, -drawW * 0.5, -drawH + (e.kind === 'drone' ? 4 : 6), drawW, drawH);
        }
        ctx.restore();
      }
    }

    // Small crisp HP bar above non-boss damaged enemies
    if (e.kind !== 'boss' && e.hp < e.maxHp && e.state !== 'ko') {
      const bw = Math.max(46, e.w * 0.72);
      const bx = cx - bw * 0.5;
      const by = e.y - 16;
      ctx.fillStyle = 'rgba(10, 12, 20, 0.85)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
      ctx.fillStyle = '#e53935';
      ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), 5);
    }
  }

  private renderProjectiles(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.projectiles.length; i++) {
      const pr = this.projectiles[i];
      ctx.save();
      const fbBox = this.assets?.manifest.attackFx?.fireball?.[0];
      if (pr.kind === 'energy_blast' && this.assets && fbBox) {
        ctx.translate(pr.x, pr.y);
        ctx.scale(pr.vx >= 0 ? 1 : -1, 1);
        ctx.globalCompositeOperation = 'screen';
        const dw = 128;
        const dh = dw * (fbBox.h / fbBox.w);
        ctx.drawImage(this.assets.attackFx, fbBox.x, fbBox.y, fbBox.w, fbBox.h, -dw * 0.55, -dh * 0.5, dw, dh);
      } else {
        const color = pr.owner === 'player' ? '#38bdf8' : pr.kind === 'boss_laser' ? '#e53935' : '#f59e0b';
        const g = ctx.createRadialGradient(pr.x, pr.y, 2, pr.x, pr.y, pr.r * 1.8);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.45, color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.r * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private renderFxBursts(ctx: CanvasRenderingContext2D): void {
    if (!this.assets || this.fxBursts.length === 0) return;
    const fxManifest = this.assets.manifest.attackFx;
    if (!fxManifest) return;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < this.fxBursts.length; i++) {
      const fx = this.fxBursts[i];
      const t = 1 - fx.life / fx.maxLife;
      const alpha = Math.max(0, 1 - t * t);
      const box = fx.kind === 'slash' ? fxManifest.slash?.[0] : fxManifest.burst?.[0];
      if (!box) continue;
      const sc = fx.kind === 'slash' ? 0.85 + t * 0.35 : 0.45 + t * 0.85;
      const w = fx.size * sc;
      const h = w * (box.h / box.w);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(fx.x, fx.y);
      ctx.rotate(fx.rot * fx.facing);
      ctx.scale(fx.facing, 1);
      ctx.drawImage(this.assets.attackFx, box.x, box.y, box.w, box.h, -w * 0.5, -h * 0.5, w, h);
      ctx.restore();
    }
    ctx.restore();
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    const items = this.particles.items;
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      if (!p.active) continue;
      const t = 1 - p.life / p.maxLife;
      const sz = p.size + (p.endSize - p.size) * t;
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - t) * p.alpha);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      if (p.shape === 'spark') {
        ctx.rect(p.x - sz, p.y - sz * 0.45, sz * 2, sz * 0.9);
      } else if (p.shape === 'petal') {
        ctx.ellipse(p.x, p.y, sz * 1.3, sz * 0.7, t * 5, 0, Math.PI * 2);
      } else {
        ctx.arc(p.x, p.y, Math.max(0.5, sz), 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.restore();
    }

    const texts = this.particles.texts;
    for (let i = 0; i < texts.length; i++) {
      const ft = texts[i];
      if (!ft.active) continue;
      const alpha = Math.max(0, ft.life / ft.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.direction = /^[+-]?[\d۰-۹]+$/.test(ft.text.trim()) ? 'ltr' : 'rtl';
      ctx.font = `800 ${ft.size}px "Vazirmatn", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  private renderOnAirOverlay(ctx: CanvasRenderingContext2D): void {
    const pulse = 0.14 + 0.06 * Math.sin(this.worldTime * 5);
    const grad = ctx.createRadialGradient(
      this.viewW * 0.5, this.viewH * 0.5, this.viewW * 0.28,
      this.viewW * 0.5, this.viewH * 0.5, this.viewW * 0.75,
    );
    grad.addColorStop(0, 'rgba(229, 57, 53, 0)');
    grad.addColorStop(1, `rgba(229, 57, 53, ${pulse.toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // Subtle broadcast corner viewfinder brackets
    ctx.save();
    ctx.strokeStyle = 'rgba(229, 57, 53, 0.5)';
    ctx.lineWidth = 2.5;
    const m = 18;
    const l = 28;
    ctx.beginPath();
    ctx.moveTo(m, m + l); ctx.lineTo(m, m); ctx.lineTo(m + l, m);
    ctx.moveTo(this.viewW - m - l, m); ctx.lineTo(this.viewW - m, m); ctx.lineTo(this.viewW - m, m + l);
    ctx.moveTo(m, this.viewH - m - l); ctx.lineTo(m, this.viewH - m); ctx.lineTo(m + l, this.viewH - m);
    ctx.moveTo(this.viewW - m - l, this.viewH - m); ctx.lineTo(this.viewW - m, this.viewH - m); ctx.lineTo(this.viewW - m, this.viewH - m - l);
    ctx.stroke();
    ctx.restore();
  }

  private emitHud(): void {
    const boss = this.enemies.find(
      (e) =>
        (e.kind === 'boss' || e.isMiniBoss) &&
        e.state !== 'ko' &&
        (!e.isMiniBoss || this.isBossRush || Math.abs(this.player.x - e.x) < 760),
    );
    const prevRec = this.save.stageRecords[this.stageIndex];
    this.onHudUpdate({
      phase: this.phase,
      stageIndex: this.stageIndex,
      stageTitleFa: this.isBossRush ? `باس‌راش · موج ${this.bossRushWave}/${this.bossRushTotalWaves}` : this.stage.titleFa,
      stageSubtitleFa: this.isBossRush ? 'چالش رکوردزنی' : this.stage.subtitleFa,
      hp: Math.round(this.player.hp),
      maxHp: this.player.maxHp,
      energy: Math.round(this.player.energy),
      maxEnergy: this.player.maxEnergy,
      onAirActive: this.player.onAirActive,
      onAirCharge: Math.round(this.player.onAirCharge),
      score: Math.round(this.score),
      bestScore: this.isBossRush
        ? Math.max(this.save.bossRushBestScore, Math.round(this.score))
        : Math.max(prevRec?.bestScore ?? 0, Math.round(this.score)),
      comboCount: this.comboCount,
      shardsCollected: this.shardsCollected,
      shardsTotal: this.shardsTotal,
      elapsedSec: Math.round(this.elapsedSec),
      bossNameFa: boss ? boss.displayNameFa ?? this.stage.bossNameFa ?? 'نگهبان سیگنال' : null,
      bossHp: boss ? Math.max(0, Math.round(boss.hp)) : 0,
      bossMaxHp: boss ? boss.maxHp : 1,
      bossPhase: boss ? boss.bossPhase : 1,
      activeDialogue: this.player.activeDialogue ? this.player.activeDialogue[this.player.dialogueIndex] : null,
      dialogueIndex: this.player.dialogueIndex,
      dialogueTotal: this.player.activeDialogue ? this.player.activeDialogue.length : 0,
      interactHintFa: this.interactHintFa,
      bannerTextFa: this.bannerTextFa,
      mammadFound: this.save.mammadEasterEggFound,
      damageTaken: Math.round(this.damageTaken),
      enemiesDefeated: this.enemiesDefeated,
      muted: this.settings.muted,
      highestUnlockedStage: this.save.highestUnlockedStage,
      isBossRush: this.isBossRush,
      bossRushWave: this.bossRushWave,
      bossRushTotalWaves: this.bossRushTotalWaves,
      chatMessages: this.chatMessages.map((m) => ({
        id: m.id,
        user: m.user,
        color: m.color,
        text: m.text,
        isMod: m.isMod,
      })),
      activeAchievement: this.activeAchievement
        ? {
            id: this.activeAchievement.id,
            titleFa: this.activeAchievement.titleFa,
            descFa: this.activeAchievement.descFa,
            icon: this.activeAchievement.icon,
          }
        : null,
    });
  }
}

export { STAGES };
