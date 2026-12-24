import type { StageDefinition } from './types';

type Mood = 'title' | StageDefinition['musicMood'];
type MusicTrackKey = 'menu' | 'gameplay';

const MENU_MUSIC_URL = '/assets/aistudio/_________7cf26db9.mp3';
const GAMEPLAY_MUSIC_URL = '/assets/aistudio/________________________________f2c104b4.mp3';
const LASER_SFX_URL = '/assets/aistudio/___________8cacb042.mp3';

const MUSIC_VOLUME_SCALE = 0.58;
const LASER_VOLUME_SCALE = 0.65;
const LASER_MAX_DURATION_SEC = 1.9;
const LASER_FADE_OUT_SEC = 0.06;
const MAX_ACTIVE_LASERS = 2;

export class AudioManager {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private loopTimer: number | null = null;
  private currentMood: Mood = 'title';
  private step = 0;
  private musicVolume = 0.55;
  private sfxVolume = 0.78;
  private muted = false;

  private tracks: Partial<Record<MusicTrackKey, HTMLAudioElement>> = {};
  private trackFailed: Partial<Record<MusicTrackKey, boolean>> = {};
  private activeTrack: MusicTrackKey = 'menu';
  private shouldPlayMusic = false;
  private duckFactor = 1;
  private duckTimer: number | null = null;

  private laserBuffer: AudioBuffer | null = null;
  private laserLoading = false;
  private activeLasers: Array<{ src: AudioBufferSourceNode; gain: GainNode }> = [];

  private getTrackElement(key: MusicTrackKey): HTMLAudioElement | null {
    if (typeof Audio === 'undefined' || this.trackFailed[key]) return null;
    if (!this.tracks[key]) {
      const el = new Audio(key === 'menu' ? MENU_MUSIC_URL : GAMEPLAY_MUSIC_URL);
      el.loop = true;
      el.preload = 'auto';
      el.volume = this.computeMusicElementVolume();
      el.addEventListener('error', () => {
        this.trackFailed[key] = true;
        if (this.shouldPlayMusic && this.activeTrack === key) {
          this.startSynthFallback(this.currentMood);
        }
      });
      this.tracks[key] = el;
    }
    return this.tracks[key] ?? null;
  }

  private computeMusicElementVolume(): number {
    if (this.muted) return 0;
    return Math.max(0, Math.min(1, this.musicVolume * MUSIC_VOLUME_SCALE * this.duckFactor));
  }

  private syncMusicVolumes(): void {
    const vol = this.computeMusicElementVolume();
    for (const key of ['menu', 'gameplay'] as MusicTrackKey[]) {
      const el = this.tracks[key];
      if (el) {
        el.volume = vol;
      }
    }
  }

  private duckMusicTemporarily(factor: number, durationMs: number): void {
    if (this.duckTimer !== null) {
      window.clearTimeout(this.duckTimer);
      this.duckTimer = null;
    }
    this.duckFactor = factor;
    this.syncMusicVolumes();
    this.duckTimer = window.setTimeout(() => {
      this.duckFactor = 1;
      this.duckTimer = null;
      this.syncMusicVolumes();
    }, durationMs);
  }

  private loadLaserBuffer(): void {
    if (!this.ctx || this.laserBuffer || this.laserLoading) return;
    this.laserLoading = true;
    const ctx = this.ctx;
    void fetch(LASER_SFX_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((data) => ctx.decodeAudioData(data))
      .then((decoded) => {
        if (this.ctx === ctx) {
          this.laserBuffer = decoded;
        }
      })
      .catch(() => {
        // Leave null so synthesized laser fallback continues to work seamlessly
      })
      .finally(() => {
        this.laserLoading = false;
      });
  }

  private playLaserSample(): boolean {
    if (!this.ctx || !this.laserBuffer || this.muted || this.ctx.state !== 'running') {
      return false;
    }
    // Keep overlapping laser tails clean without distorting or stacking loudly
    while (this.activeLasers.length >= MAX_ACTIVE_LASERS) {
      const oldest = this.activeLasers.shift();
      if (oldest) {
        try {
          const now = this.ctx.currentTime;
          oldest.gain.gain.cancelScheduledValues(now);
          oldest.gain.gain.setTargetAtTime(0.0001, now, 0.02);
          oldest.src.stop(now + 0.06);
        } catch {
          // Ignore already stopped source
        }
      }
    }

    const src = this.ctx.createBufferSource();
    src.buffer = this.laserBuffer;
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    const vol = Math.max(0, Math.min(1, this.sfxVolume * LASER_VOLUME_SCALE));
    const playDuration = Math.min(this.laserBuffer.duration, LASER_MAX_DURATION_SEC);
    const fadeStart = Math.max(0, playDuration - LASER_FADE_OUT_SEC);

    gain.gain.setValueAtTime(vol, now);
    if (playDuration > LASER_FADE_OUT_SEC) {
      gain.gain.setValueAtTime(vol, now + fadeStart);
    }
    gain.gain.linearRampToValueAtTime(0.0001, now + playDuration);
    src.connect(gain).connect(this.ctx.destination);

    const entry = { src, gain };
    this.activeLasers.push(entry);
    src.onended = () => {
      const idx = this.activeLasers.indexOf(entry);
      if (idx !== -1) this.activeLasers.splice(idx, 1);
      gain.disconnect();
    };
    src.start(now, 0, playDuration);
    return true;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain.connect(this.ctx.destination);
        this.sfxGain.connect(this.ctx.destination);
        this.applyVolumes();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    this.loadLaserBuffer();

    // Start pending music track after first user gesture (autoplay policy)
    if (this.shouldPlayMusic && !this.trackFailed[this.activeTrack]) {
      const el = this.getTrackElement(this.activeTrack);
      if (el && el.paused) {
        el.volume = this.computeMusicElementVolume();
        void el.play().catch(() => {});
      }
    }
  }

  public setVolumes(music: number, sfx: number, muted: boolean): void {
    this.musicVolume = music;
    this.sfxVolume = sfx;
    this.muted = muted;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    this.syncMusicVolumes();
    if (!this.ctx || !this.musicGain || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.musicGain.gain.setTargetAtTime(this.muted ? 0 : this.musicVolume * 0.22, t, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : this.sfxVolume * 0.32, t, 0.02);
  }

  public playMusic(mood: Mood): void {
    const nextTrack: MusicTrackKey = mood === 'title' ? 'menu' : 'gameplay';
    const trackChanged = this.activeTrack !== nextTrack;
    this.currentMood = mood;
    this.activeTrack = nextTrack;
    this.shouldPlayMusic = true;

    const targetEl = this.getTrackElement(nextTrack);
    if (targetEl && !this.trackFailed[nextTrack]) {
      this.stopSynthFallback();

      // Pause the other track when switching between menu and gameplay
      const otherKey: MusicTrackKey = nextTrack === 'menu' ? 'gameplay' : 'menu';
      const otherEl = this.tracks[otherKey];
      if (otherEl && !otherEl.paused) {
        otherEl.pause();
      }

      targetEl.volume = this.computeMusicElementVolume();

      // Keep continuous playback when moving across gameplay stages
      if (trackChanged) {
        try {
          targetEl.currentTime = 0;
        } catch {
          // Safe before metadata loads
        }
      }

      if (trackChanged || targetEl.paused) {
        void targetEl.play().catch(() => {
          // Will resume cleanly on unlock() after the first user interaction
        });
      }
      return;
    }

    // Fallback if MP3 cannot load
    this.startSynthFallback(mood);
  }

  public stopMusic(): void {
    this.shouldPlayMusic = false;
    this.stopSynthFallback();
    for (const key of ['menu', 'gameplay'] as MusicTrackKey[]) {
      const el = this.tracks[key];
      if (el) {
        el.pause();
      }
    }
  }

  private stopSynthFallback(): void {
    if (this.loopTimer !== null) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }

  private startSynthFallback(mood: Mood): void {
    this.stopSynthFallback();
    this.step = 0;
    const bpm =
      mood === 'boss' ? 138 :
      mood === 'skybridge' ? 130 :
      mood === 'neon' ? 124 :
      mood === 'bazaar' ? 116 :
      mood === 'industrial' ? 108 :
      mood === 'studio' ? 102 :
      mood === 'subway' ? 96 :
      mood === 'forest' ? 88 :
      mood === 'graveyard' ? 76 : 78;
    const intervalMs = Math.round((60 / bpm / 2) * 1000);
    this.loopTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.muted || this.ctx.state !== 'running') return;
      this.playMusicBeat(this.currentMood, this.step++);
    }, intervalMs);
  }

  private playMusicBeat(mood: Mood, step: number): void {
    if (!this.ctx || !this.musicGain) return;
    const scales: Record<Mood, number[]> = {
      title:      [146.83, 174.61, 220.0, 261.63, 293.66, 220.0, 196.0, 174.61],
      studio:     [164.81, 196.0, 246.94, 293.66, 329.63, 246.94, 220.0, 196.0],
      industrial: [110.0, 110.0, 130.81, 146.83, 110.0, 164.81, 146.83, 123.47],
      forest:     [130.81, 164.81, 196.0, 246.94, 261.63, 196.0, 146.83, 174.61],
      graveyard:  [110.0, 130.81, 155.56, 196.0, 164.81, 130.81, 123.47, 110.0],
      subway:     [116.54, 138.59, 155.56, 174.61, 155.56, 138.59, 116.54, 103.83],
      bazaar:     [146.83, 155.56, 185.0, 196.0, 220.0, 196.0, 185.0, 155.56],
      neon:       [146.83, 174.61, 220.0, 261.63, 329.63, 293.66, 261.63, 220.0],
      skybridge:  [130.81, 146.83, 196.0, 220.0, 261.63, 220.0, 196.0, 164.81],
      boss:       [98.0, 98.0, 116.54, 130.81, 98.0, 146.83, 130.81, 110.0],
    };
    const notes = scales[mood];
    const now = this.ctx.currentTime;
    const idx = step % notes.length;

    if (step % 2 === 0) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = mood === 'boss' || mood === 'industrial' ? 'sawtooth' : 'triangle';
      const freq = notes[idx] * 0.5;
      osc.frequency.setValueAtTime(freq, now);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(mood === 'boss' ? 420 : 280, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.28, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(filter).connect(g).connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.3);
    }

    if (mood !== 'graveyard' || step % 2 === 0) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = mood === 'neon' ? 'square' : mood === 'studio' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(notes[(idx + (step >> 3)) % notes.length] * 2, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(g).connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.24);
    }
  }

  public sfx(name:
    | 'hover'
    | 'select'
    | 'step'
    | 'jump'
    | 'double_jump'
    | 'land'
    | 'dash'
    | 'attack'
    | 'heavy'
    | 'special'
    | 'hit'
    | 'enemy_ko'
    | 'hurt'
    | 'pickup'
    | 'checkpoint'
    | 'onair_on'
    | 'onair_off'
    | 'boss_telegraph'
    | 'bouquet'
    | 'victory'
    | 'defeat'
  ): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const jit = 0.92 + Math.random() * 0.16;

    const tone = (type: OscillatorType, f0: number, f1: number, dur: number, vol = 0.4, delay = 0) => {
      if (!this.ctx || !this.sfxGain) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(Math.max(40, f0 * jit), now + delay);
      o.frequency.exponentialRampToValueAtTime(Math.max(30, f1 * jit), now + delay + dur);
      g.gain.setValueAtTime(0.001, now + delay);
      g.gain.linearRampToValueAtTime(vol, now + delay + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      o.connect(g).connect(this.sfxGain);
      o.start(now + delay);
      o.stop(now + delay + dur + 0.02);
    };

    switch (name) {
      case 'hover': tone('sine', 520, 620, 0.045, 0.12); break;
      case 'select': tone('triangle', 420, 740, 0.09, 0.25); break;
      case 'step': tone('triangle', 120, 72, 0.04, 0.08); break;
      case 'jump': tone('triangle', 220, 480, 0.14, 0.28); break;
      case 'double_jump': tone('sine', 340, 720, 0.16, 0.3); break;
      case 'land': tone('triangle', 140, 58, 0.09, 0.22); break;
      case 'dash': tone('sawtooth', 520, 140, 0.15, 0.22); break;
      case 'attack': tone('sawtooth', 320, 110, 0.11, 0.24); break;
      case 'heavy': tone('sawtooth', 240, 65, 0.22, 0.36); break;
      case 'special':
        if (!this.playLaserSample()) {
          tone('sawtooth', 320, 920, 0.18, 0.28);
          tone('sine', 640, 180, 0.32, 0.34, 0.06);
        }
        break;
      case 'hit': tone('square', 220, 75, 0.09, 0.3); break;
      case 'enemy_ko':
        tone('sawtooth', 280, 62, 0.24, 0.38);
        tone('triangle', 520, 180, 0.18, 0.22, 0.04);
        break;
      case 'hurt': tone('sawtooth', 160, 58, 0.2, 0.38); break;
      case 'pickup':
        tone('sine', 620, 980, 0.11, 0.24);
        tone('triangle', 930, 1320, 0.12, 0.2, 0.05);
        break;
      case 'checkpoint':
        tone('triangle', 440, 440, 0.12, 0.26);
        tone('triangle', 554, 554, 0.14, 0.26, 0.09);
        tone('triangle', 659, 659, 0.26, 0.3, 0.18);
        break;
      case 'onair_on':
        tone('sawtooth', 260, 520, 0.18, 0.28);
        tone('triangle', 520, 780, 0.28, 0.3, 0.08);
        break;
      case 'onair_off': tone('triangle', 480, 220, 0.18, 0.22); break;
      case 'boss_telegraph': tone('sawtooth', 180, 460, 0.24, 0.22); break;
      case 'bouquet':
        tone('sine', 392, 392, 0.2, 0.24);
        tone('sine', 493.88, 493.88, 0.24, 0.24, 0.14);
        tone('sine', 587.33, 587.33, 0.38, 0.28, 0.28);
        break;
      case 'victory':
        this.duckMusicTemporarily(0.35, 1600);
        tone('triangle', 523.25, 523.25, 0.16, 0.28);
        tone('triangle', 659.25, 659.25, 0.16, 0.28, 0.12);
        tone('triangle', 783.99, 783.99, 0.18, 0.3, 0.24);
        tone('triangle', 1046.5, 1046.5, 0.48, 0.34, 0.38);
        break;
      case 'defeat':
        this.duckMusicTemporarily(0.35, 1400);
        tone('sawtooth', 240, 180, 0.22, 0.26);
        tone('sawtooth', 190, 110, 0.38, 0.3, 0.2);
        break;
    }
  }

  public dispose(): void {
    this.stopMusic();
    if (this.duckTimer !== null) {
      window.clearTimeout(this.duckTimer);
      this.duckTimer = null;
    }
    for (const key of ['menu', 'gameplay'] as MusicTrackKey[]) {
      const el = this.tracks[key];
      if (el) {
        el.pause();
        el.removeAttribute('src');
        el.load();
        delete this.tracks[key];
      }
    }
    for (const entry of this.activeLasers) {
      try {
        entry.src.stop();
        entry.gain.disconnect();
      } catch {
        // Ignore
      }
    }
    this.activeLasers = [];
    this.laserBuffer = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
