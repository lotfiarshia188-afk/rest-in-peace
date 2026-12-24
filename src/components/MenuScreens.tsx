import { ACHIEVEMENTS } from '../game/achievements';
import { IMAGE_PATHS, UI_ASSETS } from '../game/assets';
import { STAGES } from '../game/levels';
import { resetSave } from '../game/storage';
import type { GameSettings, SaveData } from '../game/types';
import { OnAirTitleLockup, RipBroadcastLogo, TrcStudioLogo } from './BrandLogos';

interface TitleScreenProps {
  save: SaveData;
  onStartNew: () => void;
  onContinue: () => void;
  onStartBossRush: () => void;
  onOpenOverlay: (screen: 'stage_select' | 'settings' | 'about' | 'achievements' | 'exit') => void;
  onHover: () => void;
}

function MenuPlateButton({
  variant = 'secondary',
  icon,
  children,
  trailing,
  onClick,
  onMouseEnter,
  dataStart,
  compact,
  className = '',
}: {
  variant?: 'primary' | 'secondary' | 'active';
  icon?: string;
  children: React.ReactNode;
  trailing?: React.ReactNode;
  onClick: () => void;
  onMouseEnter?: () => void;
  dataStart?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const bg =
    variant === 'primary'
      ? UI_ASSETS.btnPrimary
      : variant === 'active'
        ? UI_ASSETS.btnActive
        : UI_ASSETS.btnSecondary;

  return (
    <button
      type="button"
      data-start={dataStart ? 'true' : undefined}
      onMouseEnter={onMouseEnter}
      onClick={onClick}
      className={`relative flex items-center ${trailing ? 'justify-between' : 'justify-center'} gap-2.5 ${
        compact ? 'h-12 px-4 text-sm' : 'h-14 px-6 text-base'
      } transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98] cursor-pointer whitespace-nowrap drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)] ${className}`}
      style={{
        backgroundImage: `url(${bg})`,
        backgroundSize: '100% 100%',
      }}
    >
      <span className="inline-flex items-center gap-2">
        {icon && (
          <img
            src={icon}
            alt=""
            draggable={false}
            className={`${compact ? 'w-6 h-6' : 'w-7 h-7'} object-contain shrink-0 pointer-events-none`}
          />
        )}
        <span
          className={`font-bold ${variant === 'active' ? 'text-[#0a0c14]' : 'text-[#f4f1ea]'}`}
          style={variant === 'active' ? undefined : { textShadow: '0 2px 4px rgba(0,0,0,0.85)' }}
        >
          {children}
        </span>
      </span>
      {trailing && <span className="text-xs font-bold text-[#f2a93b] tabular-nums">{trailing}</span>}
    </button>
  );
}

function IllustratedToggle({
  checked,
  onToggle,
  ariaLabel,
}: {
  checked: boolean;
  onToggle: () => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onToggle}
      className="h-10 w-24 shrink-0 transition-transform duration-150 hover:scale-105 active:scale-95 cursor-pointer"
    >
      <img
        src={checked ? UI_ASSETS.toggleOn : UI_ASSETS.toggleOff}
        alt=""
        draggable={false}
        className="w-full h-full object-contain drop-shadow-[0_3px_8px_rgba(0,0,0,0.6)]"
      />
    </button>
  );
}

function IllustratedSlider({
  value,
  min,
  max,
  step,
  fillSrc,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  fillSrc: string;
  onChange: (val: number) => void;
}) {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));

  return (
    <div className="relative h-9 w-full flex items-center select-none" dir="ltr">
      {/* Recessed brass/iron groove track */}
      <img
        src={UI_ASSETS.sliderTrack}
        alt=""
        draggable={false}
        className="w-full h-full object-fill pointer-events-none"
      />
      {/* Glowing liquid fill strip inside groove */}
      <div className="absolute inset-y-[30%] inset-x-[6%] overflow-hidden pointer-events-none">
        <img
          src={fillSrc}
          alt=""
          draggable={false}
          className="w-full h-full object-fill"
          style={{
            clipPath: `inset(0 ${100 - pct}% 0 0)`,
          }}
        />
      </div>
      {/* Ornate golden brass dial knob */}
      <img
        src={UI_ASSETS.sliderKnob}
        alt=""
        draggable={false}
        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 object-contain pointer-events-none drop-shadow-[0_3px_6px_rgba(0,0,0,0.85)]"
        style={{
          left: `calc(7% + ${pct * 0.86}%)`,
        }}
      />
      {/* Invisible accessible native range input on top for smooth mouse/touch/keyboard dragging */}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      />
    </div>
  );
}

export function TitleScreen({ save, onStartNew, onContinue, onStartBossRush, onOpenOverlay, onHover }: TitleScreenProps) {
  const canContinue = save.highestUnlockedStage > 0 || save.lastCheckpointX !== null || save.totalScore > 0;
  const bossRushUnlocked = save.campaignCleared;
  const unlockedAchCount = ACHIEVEMENTS.filter((a) => save.achievements.includes(a.id)).length;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10 pointer-events-none">
      {/* Top collaboration lockup */}
      <div className="flex items-center justify-between gap-4 pointer-events-auto">
        <div className="flex items-center gap-4">
          <TrcStudioLogo className="h-7" />
          <span className="text-[#f4f1ea]/45 text-sm font-bold" aria-hidden="true">×</span>
          <RipBroadcastLogo className="h-7" />
        </div>
        <span
          className="hidden sm:inline-block font-mono-num text-[11px] tracking-[0.14em] text-[#f2a93b] px-5 py-2.5 drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]"
          dir="ltr"
          style={{ backgroundImage: `url(${UI_ASSETS.btnSecondary})`, backgroundSize: '100% 100%' }}
        >
          A TRC STUDIO × RIPBROADCAST PROJECT
        </span>
      </div>

      {/* Main focal RTL menu anchored on right negative space */}
      <div className="flex flex-col items-start justify-center my-auto max-w-lg pointer-events-auto">
        <OnAirTitleLockup />

        <nav className="mt-8 flex flex-col gap-3 w-full max-w-xs" aria-label="منوی اصلی بازی">
          <MenuPlateButton
            variant="primary"
            dataStart
            icon={UI_ASSETS.menuPlay}
            onMouseEnter={onHover}
            onClick={onStartNew}
            className="w-full"
          >
            شروع بازی
          </MenuPlateButton>

          <MenuPlateButton
            variant="secondary"
            icon={UI_ASSETS.badgeBolt}
            trailing={canContinue ? `منطقه ${save.currentStageIndex + 1}` : 'شروع تازه'}
            onMouseEnter={onHover}
            onClick={canContinue ? onContinue : onStartNew}
            className="w-full"
          >
            ادامه بازی
          </MenuPlateButton>

          <div className="grid grid-cols-1 gap-2.5 pt-1">
            <MenuPlateButton
              variant={bossRushUnlocked ? 'active' : 'secondary'}
              compact
              icon={bossRushUnlocked ? UI_ASSETS.badgeTrophy : UI_ASSETS.badgeLock}
              trailing={
                bossRushUnlocked
                  ? save.bossRushBestScore > 0
                    ? `رکورد ${save.bossRushBestScore}`
                    : 'باز شد!'
                  : 'پایان بازی'
              }
              onMouseEnter={onHover}
              onClick={() => {
                if (bossRushUnlocked) onStartBossRush();
              }}
              className={`w-full ${bossRushUnlocked ? '' : 'opacity-65 cursor-not-allowed'}`}
            >
              باس‌راش
            </MenuPlateButton>
            <div className="grid grid-cols-2 gap-2.5">
              <MenuPlateButton
                variant="secondary"
                compact
                icon={UI_ASSETS.badgeRadio}
                onMouseEnter={onHover}
                onClick={() => onOpenOverlay('stage_select')}
                className="w-full"
              >
                انتخاب مرحله
              </MenuPlateButton>
              <MenuPlateButton
                variant="secondary"
                compact
                icon={UI_ASSETS.badgeTrophy}
                trailing={`${unlockedAchCount}/${ACHIEVEMENTS.length}`}
                onMouseEnter={onHover}
                onClick={() => onOpenOverlay('achievements')}
                className="w-full"
              >
                دستاوردها
              </MenuPlateButton>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <MenuPlateButton
                variant="secondary"
                compact
                icon={UI_ASSETS.menuGear}
                onMouseEnter={onHover}
                onClick={() => onOpenOverlay('settings')}
                className="w-full"
              >
                تنظیمات
              </MenuPlateButton>
              <MenuPlateButton
                variant="secondary"
                compact
                icon={UI_ASSETS.menuBook}
                onMouseEnter={onHover}
                onClick={() => onOpenOverlay('about')}
                className="w-full"
              >
                درباره بازی
              </MenuPlateButton>
            </div>
          </div>

          <MenuPlateButton
            variant="secondary"
            compact
            icon={UI_ASSETS.menuExit}
            onMouseEnter={onHover}
            onClick={() => onOpenOverlay('exit')}
            className="w-full opacity-90 hover:opacity-100"
          >
            خروج
          </MenuPlateButton>
        </nav>
      </div>

      {/* Clean bottom controls hint */}
      <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-[#e5e7ef]">
        <p className="font-medium" style={{ textShadow: '0 2px 6px rgba(0,0,0,0.95)' }}>
          A/D یا ←/→ حرکت · Space پرش دوبل · J حمله · K سنگین · Q ویژه · Shift داج · E رو ایر هستیم! · F تعامل · Esc توقف
        </p>
        <p className="font-mono-num text-[11px] text-[#d4d6e0]" dir="ltr" style={{ textShadow: '0 2px 6px rgba(0,0,0,0.95)' }}>
          Developed by TRC STUDIO
        </p>
      </div>
    </div>
  );
}

/* =========================================================================
   STAGE SELECT SCREEN
   ========================================================================= */
const BG_MAP: Record<string, string> = {
  studio: IMAGE_PATHS.bgStudio,
  industrial: IMAGE_PATHS.bgIndustrial,
  forest: IMAGE_PATHS.bgForest,
  graveyard: IMAGE_PATHS.bgGraveyard,
  subway: IMAGE_PATHS.bgSubway,
  bazaar: IMAGE_PATHS.bgBazaar,
  neon: IMAGE_PATHS.bgNeon,
  skybridge: IMAGE_PATHS.bgSkybridge,
  citadel: IMAGE_PATHS.bgCitadel,
};

export function StageSelectScreen({
  save,
  onSelectStage,
  onClose,
}: {
  save: SaveData;
  onSelectStage: (idx: number) => void;
  onClose: () => void;
}) {
  return (
    <OverlayShell title="انتخاب مرحله" subtitle="۹ منطقه از استودیو تا برج اصلی" onClose={onClose}>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 max-w-6xl mx-auto">
        {STAGES.map((stage, idx) => {
          const unlocked = idx <= save.highestUnlockedStage;
          const rec = save.stageRecords[idx];
          return (
            <button
              key={stage.id}
              type="button"
              disabled={!unlocked}
              onClick={() => onSelectStage(idx)}
              className={`group relative overflow-hidden p-5 sm:p-6 text-right transition-transform duration-150 ${
                unlocked ? 'hover:scale-[1.02] cursor-pointer' : 'opacity-65 cursor-not-allowed'
              }`}
              style={{
                backgroundImage: `url(${IMAGE_PATHS.menuFrame})`,
                backgroundSize: '100% 100%',
              }}
            >
              <div className="relative h-32 w-full overflow-hidden bg-[#0a0c14]">
                <img
                  src={BG_MAP[stage.bgKey]}
                  alt={stage.titleFa}
                  referrerPolicy="no-referrer"
                  className={`h-full w-full object-cover transition-transform duration-300 ${
                    unlocked ? 'group-hover:scale-105' : 'grayscale'
                  }`}
                />
                {!unlocked && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/55">
                    <img src={UI_ASSETS.badgeLock} alt="قفل" className="w-12 h-12 object-contain" />
                  </div>
                )}
              </div>
              <div className="pt-3 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-base text-[#f4f1ea]">{stage.titleFa}</h3>
                  {rec?.cleared && (
                    <img src={UI_ASSETS.badgeTrophy} alt="کامل شده" className="w-6 h-6 object-contain shrink-0" />
                  )}
                </div>
                <p className="text-xs text-[#b6b9c8]">{stage.subtitleFa}</p>
                <div className="mt-2 flex items-center justify-between text-[11px] font-bold text-[#f2a93b] tabular-nums">
                  <span>{rec?.cleared ? `رکورد: ${rec.bestScore}` : unlocked ? 'آماده بازی' : 'قفل'}</span>
                  <span className="text-[#d4d6e0]">
                    {stage.hasBoss
                      ? 'باس‌فایت'
                      : idx === 3
                        ? save.mammadEasterEggFound
                          ? 'راز پیدا شد'
                          : 'راز مخفی'
                        : `${stage.enemies.length} دشمن`}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </OverlayShell>
  );
}

/* =========================================================================
   SETTINGS SCREEN (100% Illustrated Controls — Toggles, Sliders, Plates!)
   ========================================================================= */
export function SettingsScreen({
  settings,
  onChange,
  onResetSave,
  onClose,
}: {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onResetSave: () => void;
  onClose: () => void;
}) {
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  return (
    <OverlayShell title="تنظیمات" subtitle="صدا، تصویر و کنترل‌ها" onClose={onClose}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-5xl mx-auto">
        {/* Audio Plaque */}
        <div
          className="space-y-5 px-8 py-8 sm:px-10 sm:py-9 drop-shadow-[0_14px_30px_rgba(0,0,0,0.75)]"
          style={{
            backgroundImage: `url(${IMAGE_PATHS.menuFrame})`,
            backgroundSize: '100% 100%',
          }}
        >
          <div className="flex items-center gap-2.5">
            <img
              src={settings.muted ? UI_ASSETS.iconSoundOff : UI_ASSETS.iconSoundOn}
              alt=""
              className="w-8 h-8 object-contain"
            />
            <h3 className="font-display text-2xl text-[#f2a93b]">صدا و موسیقی</h3>
          </div>

          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-bold text-[#f4f1ea]">صدای بازی</span>
            <IllustratedToggle
              checked={!settings.muted}
              ariaLabel="قطع یا وصل کامل صدا"
              onToggle={() => onChange({ ...settings, muted: !settings.muted })}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-bold text-[#e5e7ef] tabular-nums">
              <span>حجم موسیقی</span>
              <span className="text-[#f2a93b]">{Math.round(settings.musicVolume * 100)}٪</span>
            </div>
            <IllustratedSlider
              value={settings.musicVolume}
              min={0}
              max={1}
              step={0.05}
              fillSrc={UI_ASSETS.fillOnAir}
              onChange={(musicVolume) => onChange({ ...settings, musicVolume })}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-bold text-[#e5e7ef] tabular-nums">
              <span>حجم افکت‌های صوتی</span>
              <span className="text-[#38bdf8]">{Math.round(settings.sfxVolume * 100)}٪</span>
            </div>
            <IllustratedSlider
              value={settings.sfxVolume}
              min={0}
              max={1}
              step={0.05}
              fillSrc={UI_ASSETS.fillEnergy}
              onChange={(sfxVolume) => onChange({ ...settings, sfxVolume })}
            />
          </div>
        </div>

        {/* Graphics Plaque */}
        <div
          className="space-y-5 px-8 py-8 sm:px-10 sm:py-9 drop-shadow-[0_14px_30px_rgba(0,0,0,0.75)]"
          style={{
            backgroundImage: `url(${IMAGE_PATHS.menuFrame})`,
            backgroundSize: '100% 100%',
          }}
        >
          <div className="flex items-center gap-2.5">
            <img src={UI_ASSETS.menuGear} alt="" className="w-8 h-8 object-contain" />
            <h3 className="font-display text-2xl text-[#38bdf8]">گرافیک و نمایش</h3>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-bold text-[#e5e7ef]">کیفیت گرافیکی</span>
            <div className="grid grid-cols-3 gap-2">
              {(['high', 'medium', 'low'] as const).map((q) => (
                <MenuPlateButton
                  key={q}
                  compact
                  variant={settings.quality === q ? 'active' : 'secondary'}
                  onClick={() => onChange({ ...settings, quality: q })}
                  className="w-full"
                >
                  {q === 'high' ? 'بالا' : q === 'medium' ? 'متوسط' : 'پایین'}
                </MenuPlateButton>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-bold text-[#e5e7ef] tabular-nums">
              <span>شدت افکت‌های تصویری</span>
              <span className="text-[#ff6b6b]">{Math.round(settings.fxIntensity * 100)}٪</span>
            </div>
            <IllustratedSlider
              value={settings.fxIntensity}
              min={0.3}
              max={1.2}
              step={0.1}
              fillSrc={UI_ASSETS.fillHp}
              onChange={(fxIntensity) => onChange({ ...settings, fxIntensity })}
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-bold text-[#f4f1ea]">لرزش دوربین</span>
            <IllustratedToggle
              checked={settings.cameraShake}
              ariaLabel="لرزش دوربین"
              onToggle={() => onChange({ ...settings, cameraShake: !settings.cameraShake })}
            />
          </div>

          <MenuPlateButton
            variant="secondary"
            compact
            icon={UI_ASSETS.badgeBolt}
            onClick={toggleFullscreen}
            className="w-full"
          >
            حالت تمام‌صفحه
          </MenuPlateButton>
        </div>

        {/* Controls Plaque */}
        <div
          className="md:col-span-2 px-8 py-7 sm:px-10 sm:py-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5 drop-shadow-[0_14px_30px_rgba(0,0,0,0.75)]"
          style={{
            backgroundImage: `url(${IMAGE_PATHS.menuFrame})`,
            backgroundSize: '100% 100%',
          }}
        >
          <div className="space-y-2 flex-1 max-w-sm">
            <div className="flex items-center gap-2">
              <img src={UI_ASSETS.badgeBolt} alt="" className="w-6 h-6 object-contain" />
              <h3 className="font-display text-2xl text-[#f2a93b]">کنترل‌ها و حساسیت</h3>
            </div>
            <div className="flex justify-between text-xs font-bold text-[#e5e7ef] tabular-nums">
              <span>حساسیت حرکت</span>
              <span className="text-[#f2a93b]">{Math.round(settings.sensitivity * 100)}٪</span>
            </div>
            <IllustratedSlider
              value={settings.sensitivity}
              min={0.6}
              max={1.4}
              step={0.05}
              fillSrc={UI_ASSETS.fillOnAir}
              onChange={(sensitivity) => onChange({ ...settings, sensitivity })}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {(['default', 'wasd_mouse', 'arrows_zxc'] as const).map((preset) => (
              <MenuPlateButton
                key={preset}
                compact
                variant={settings.controlPreset === preset ? 'active' : 'secondary'}
                onClick={() => onChange({ ...settings, controlPreset: preset })}
                className="min-w-[138px]"
              >
                {preset === 'default' ? 'WASD + J/K' : preset === 'wasd_mouse' ? 'ترکیبی' : 'فلش + Z/X'}
              </MenuPlateButton>
            ))}
            <MenuPlateButton
              compact
              variant="primary"
              icon={UI_ASSETS.iconRestart}
              onClick={() => {
                resetSave();
                onResetSave();
              }}
              className="min-w-[164px]"
            >
              بازنشانی پیشرفت
            </MenuPlateButton>
          </div>
        </div>
      </div>
    </OverlayShell>
  );
}

/* =========================================================================
   ABOUT SCREEN (Clean official campaign copy — cliché disclaimer removed!)
   ========================================================================= */
export function AboutScreen({ save, onClose }: { save: SaveData; onClose: () => void }) {
  return (
    <OverlayShell title="درباره بازی" subtitle="پروژه رسمی همکاری TRC STUDIO × RIPBROADCAST" onClose={onClose}>
      <div className="max-w-3xl mx-auto space-y-6">
        <div
          className="px-9 py-10 sm:px-12 sm:py-11 space-y-5 drop-shadow-[0_14px_30px_rgba(0,0,0,0.75)]"
          style={{
            backgroundImage: `url(${IMAGE_PATHS.menuFrame})`,
            backgroundSize: '100% 100%',
          }}
        >
          <div className="flex flex-wrap items-center gap-5 pb-4">
            <TrcStudioLogo className="h-8" />
            <span className="text-[#f4f1ea]/40 font-bold" aria-hidden="true">×</span>
            <RipBroadcastLogo className="h-8" />
          </div>

          <p className="font-mono-num text-sm font-bold tracking-widest text-[#f2a93b]" dir="ltr">
            A TRC STUDIO × RIPBROADCAST PROJECT
          </p>

          <p className="text-sm sm:text-base leading-8 text-[#e5e7ef]">
            این بازی در چارچوب کمپین همکاری <strong className="text-white">TRC STUDIO</strong> با{' '}
            <strong className="text-white">RIPBROADCAST</strong> طراحی و توسعه داده شده است.
          </p>
          <p className="text-sm sm:text-base leading-8 text-[#e5e7ef]">
            این پروژه با هدف ساخت یک تجربه اختصاصی برای عمو امیر و جامعه مخاطبان او شکل گرفته است.
          </p>

          <div className="pt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#b6b9c8]" dir="ltr">
            <span className="font-mono-num font-bold">Developed by TRC STUDIO</span>
            <span className="font-mono-num">Dedicated to RIPBROADCAST Community</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div
            className="px-7 py-6 space-y-1.5 drop-shadow-[0_10px_22px_rgba(0,0,0,0.7)]"
            style={{ backgroundImage: `url(${UI_ASSETS.hudPanel})`, backgroundSize: '100% 100%' }}
          >
            <div className="flex items-center gap-2 text-[#ff6b6b] text-xs font-bold">
              <img src={UI_ASSETS.badgeRadio} alt="" className="w-5 h-5 object-contain" />
              <span>شعار اختصاصی</span>
            </div>
            <p className="font-display text-2xl text-[#f4f1ea]">«رو ایر هستیم!»</p>
          </div>
          <div
            className="px-7 py-6 space-y-1.5 drop-shadow-[0_10px_22px_rgba(0,0,0,0.7)]"
            style={{ backgroundImage: `url(${UI_ASSETS.hudPanel})`, backgroundSize: '100% 100%' }}
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[#f2a93b]">
              <img src={UI_ASSETS.badgeTrophy} alt="" className="w-5 h-5 object-contain" />
              <span>دستاوردها</span>
            </div>
            <p className="text-sm text-[#e2e5ee] tabular-nums">
              {ACHIEVEMENTS.filter((a) => save.achievements.includes(a.id)).length} از {ACHIEVEMENTS.length} دستاورد · راز آرامستان:{' '}
              {save.mammadEasterEggFound ? 'پیدا شد' : 'هنوز پنهان'}
            </p>
          </div>
        </div>
      </div>
    </OverlayShell>
  );
}

/* =========================================================================
   ACHIEVEMENTS SCREEN (All 12 Trophies + Boss Rush Record Summary)
   ========================================================================= */
export function AchievementsScreen({ save, onClose }: { save: SaveData; onClose: () => void }) {
  const unlockedCount = ACHIEVEMENTS.filter((a) => save.achievements.includes(a.id)).length;
  return (
    <OverlayShell
      title="دستاوردها"
      subtitle={`${unlockedCount} از ${ACHIEVEMENTS.length} تروفی باز شده`}
      onClose={onClose}
    >
      <div className="max-w-5xl mx-auto space-y-5">
        {save.bossRushBestScore > 0 && (
          <div
            className="px-8 py-5 flex flex-wrap items-center justify-between gap-4 drop-shadow-[0_10px_22px_rgba(0,0,0,0.75)]"
            style={{ backgroundImage: `url(${UI_ASSETS.hudPanel})`, backgroundSize: '100% 100%' }}
          >
            <div className="flex items-center gap-3">
              <img src={UI_ASSETS.badgeTrophy} alt="" className="w-9 h-9 object-contain" />
              <div>
                <p className="text-xs font-bold text-[#f2a93b]">بهترین رکورد باس‌راش</p>
                <p className="font-mono-num text-xl font-bold text-[#f4f1ea]">
                  {save.bossRushBestScore} امتیاز · {save.bossRushBestTimeSec} ثانیه
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {ACHIEVEMENTS.map((ach) => {
            const unlocked = save.achievements.includes(ach.id);
            const iconSrc =
              ach.icon === 'bolt'
                ? UI_ASSETS.badgeBolt
                : ach.icon === 'radio'
                  ? UI_ASSETS.badgeRadio
                  : UI_ASSETS.badgeTrophy;
            return (
              <div
                key={ach.id}
                className={`px-6 py-5 flex items-start gap-3.5 drop-shadow-[0_8px_18px_rgba(0,0,0,0.7)] ${
                  unlocked ? 'opacity-100' : 'opacity-55 grayscale'
                }`}
                style={{
                  backgroundImage: `url(${UI_ASSETS.hudPanel})`,
                  backgroundSize: '100% 100%',
                }}
              >
                <img
                  src={unlocked ? iconSrc : UI_ASSETS.badgeLock}
                  alt=""
                  className="w-10 h-10 object-contain shrink-0 mt-0.5"
                />
                <div className="flex-1 min-w-0">
                  <h3 className={`font-bold text-sm ${unlocked ? 'text-[#f2a93b]' : 'text-[#b6b9c8]'}`}>
                    {ach.titleFa}
                  </h3>
                  <p className="text-xs text-[#e5e7ef] leading-relaxed mt-1">{ach.descFa}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </OverlayShell>
  );
}

/* =========================================================================
   SHARED OVERLAY SHELL
   ========================================================================= */
function OverlayShell({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-30 flex flex-col bg-[#0a0c14] text-[#f4f1ea] overflow-hidden"
      style={{
        backgroundImage: `linear-gradient(rgba(10,12,20,0.88), rgba(10,12,20,0.92)), url(${IMAGE_PATHS.menuFrame})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="flex items-center justify-between gap-4 px-6 sm:px-10 py-5 shrink-0">
        <div>
          <h2
            className="font-display text-3xl text-[#f4f1ea]"
            style={{ textShadow: '0 3px 0 #0a0c14' }}
          >
            {title}
          </h2>
          <p className="text-xs text-[#f2a93b] mt-0.5 font-medium">{subtitle}</p>
        </div>
        <MenuPlateButton
          compact
          variant="secondary"
          icon={UI_ASSETS.menuHome}
          onClick={onClose}
          className="min-w-[138px]"
        >
          بازگشت
        </MenuPlateButton>
      </div>
      <div className="flex-1 overflow-y-auto px-6 sm:px-10 pb-8">{children}</div>
    </div>
  );
}
