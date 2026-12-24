import { useEffect, useRef, useState } from 'react';
import { IMAGE_PATHS, UI_ASSETS, manifestJson } from '../game/assets';
import type { HudSnapshot } from '../game/types';
import { StreamChatWidget } from './StreamChatWidget';

interface GameHudProps {
  hud: HudSnapshot;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onAdvanceDialogue: () => void;
  onTouch: (
    name:
      | 'left'
      | 'right'
      | 'jumpHeld'
      | 'jumpPressed'
      | 'dashPressed'
      | 'lightPressed'
      | 'specialPressed'
      | 'onAirPressed'
      | 'interactPressed',
    active: boolean,
  ) => void;
}

function EmotePortrait({ emoteIndex }: { emoteIndex: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const list = manifestJson.rip2.emotes;
    const box = list[emoteIndex % list.length] ?? list[0];
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, c.width, c.height);
      const scale = Math.min((c.width - 6) / box.w, (c.height - 6) / box.h);
      const dw = box.w * scale;
      const dh = box.h * scale;
      ctx.drawImage(img, box.x, box.y, box.w, box.h, (c.width - dw) * 0.5, c.height - dh, dw, dh);
    };
    img.src = IMAGE_PATHS.rip2;
  }, [emoteIndex]);

  return (
    <div
      className="w-18 h-18 shrink-0 flex items-center justify-center p-1.5"
      style={{
        backgroundImage: `url(${UI_ASSETS.hudPanel})`,
        backgroundSize: '100% 100%',
      }}
    >
      <canvas ref={ref} width={80} height={80} className="w-full h-full" />
    </div>
  );
}

function IllustratedMeter({
  pct,
  ghostPct,
  fillSrc,
  heightClass = 'h-5',
  title,
}: {
  pct: number;
  ghostPct?: number;
  fillSrc: string;
  heightClass?: string;
  title?: string;
}) {
  const clamped = Math.max(0, Math.min(100, pct));
  const clampedGhost = ghostPct !== undefined ? Math.max(clamped, Math.min(100, ghostPct)) : 0;

  return (
    <div className={`relative w-full ${heightClass} select-none`} title={title}>
      {/* Recessed hand-drawn brass/iron bar frame underneath */}
      <img
        src={UI_ASSETS.meterFrame}
        alt=""
        draggable={false}
        className="absolute inset-0 w-full h-full object-fill pointer-events-none"
      />
      {/* Inner recessed viewport where liquid fill clips cleanly from RTL right edge */}
      <div className="absolute inset-y-[18%] inset-x-[3.5%] overflow-hidden">
        {ghostPct !== undefined && clampedGhost > clamped && (
          <img
            src={UI_ASSETS.fillOnAir}
            alt=""
            draggable={false}
            className="absolute inset-0 w-full h-full object-fill opacity-75 transition-all duration-300"
            style={{
              clipPath: `inset(0 0 0 ${100 - clampedGhost}%)`,
            }}
          />
        )}
        <img
          src={fillSrc}
          alt=""
          draggable={false}
          className="absolute inset-0 w-full h-full object-fill transition-all duration-100"
          style={{
            clipPath: `inset(0 0 0 ${100 - clamped}%)`,
          }}
        />
      </div>
      {/* Subtle top casing frame highlight rim overlay on edges */}
      <img
        src={UI_ASSETS.meterFrame}
        alt=""
        draggable={false}
        className="absolute inset-0 w-full h-full object-fill pointer-events-none opacity-45"
        style={{
          maskImage: 'linear-gradient(to right, black 0%, black 7%, transparent 10%, transparent 90%, black 93%, black 100%)',
          WebkitMaskImage:
            'linear-gradient(to right, black 0%, black 7%, transparent 10%, transparent 90%, black 93%, black 100%)',
        }}
      />
    </div>
  );
}

export function GameHud({
  hud,
  onToggleMute,
  onPause,
  onRestart,
  onAdvanceDialogue,
  onTouch,
}: GameHudProps) {
  const [ghostHp, setGhostHp] = useState(hud.hp);
  useEffect(() => {
    if (hud.hp >= ghostHp) {
      setGhostHp(hud.hp);
      return;
    }
    const id = window.setTimeout(() => setGhostHp(hud.hp), 240);
    return () => clearTimeout(id);
  }, [hud.hp, ghostHp]);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (ghostHp / Math.max(1, hud.maxHp)) * 100));
  const energyPct = Math.max(0, Math.min(100, (hud.energy / Math.max(1, hud.maxEnergy)) * 100));
  const onAirPct = Math.max(0, Math.min(100, hud.onAirCharge));

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* Top Perimeter Row */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Right (RTL start): Hand-drawn riveted Vitality + Energy + ON AIR Plaque */}
        <div
          className="relative flex flex-col gap-1.5 min-w-[260px] sm:min-w-[308px] px-6 py-4 drop-shadow-[0_8px_18px_rgba(0,0,0,0.65)]"
          style={{
            backgroundImage: `url(${UI_ASSETS.hudPanel})`,
            backgroundSize: '100% 100%',
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <span
              className="text-xs font-bold text-[#f4f1ea] truncate"
              style={{ textShadow: '0 1px 3px rgba(0,0,0,0.9)' }}
            >
              {hud.stageTitleFa}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-mono-num font-bold shrink-0 ${
                hud.onAirActive ? 'text-[#ff6b6b]' : 'text-[#f2a93b]'
              }`}
              dir="ltr"
            >
              <img src={UI_ASSETS.badgeRadio} alt="" className="w-4 h-4 object-contain" />
              <span>{hud.onAirActive ? 'ON AIR' : `${hud.onAirCharge}%`}</span>
            </span>
          </div>

          {/* HP illustrated bar with trailing amber damage ghost */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-[#e5e7ef] w-9 shrink-0">سلامت</span>
            <div className="flex-1">
              <IllustratedMeter pct={hpPct} ghostPct={ghostPct} fillSrc={UI_ASSETS.fillHp} heightClass="h-5" />
            </div>
            <span className="font-mono-num text-xs font-bold text-[#f4f1ea] w-7 text-left tabular-nums">
              {hud.hp}
            </span>
          </div>

          {/* Energy & ON AIR illustrated meters */}
          <div className="grid grid-cols-2 gap-2.5 pt-0.5">
            <div className="flex items-center gap-1">
              <img src={UI_ASSETS.badgeBolt} alt="" className="w-4 h-4 object-contain shrink-0" />
              <div className="flex-1">
                <IllustratedMeter pct={energyPct} fillSrc={UI_ASSETS.fillEnergy} heightClass="h-3.5" title="انرژی ویژه" />
              </div>
            </div>
            <div className="flex items-center gap-1">
              <img src={UI_ASSETS.badgeRadio} alt="" className="w-4 h-4 object-contain shrink-0" />
              <div className="flex-1">
                <IllustratedMeter
                  pct={onAirPct}
                  fillSrc={hud.onAirActive ? UI_ASSETS.fillHp : UI_ASSETS.fillOnAir}
                  heightClass="h-3.5"
                  title="شارژ رو ایر هستیم"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Top-Left (RTL end): Illustrated Score/Signal Plaque + Illustrated Riveted Icon Buttons */}
        <div className="flex items-center gap-2.5">
          <div
            className="hidden sm:flex items-center gap-4 px-6 py-3.5 tabular-nums drop-shadow-[0_8px_18px_rgba(0,0,0,0.65)]"
            style={{
              backgroundImage: `url(${UI_ASSETS.hudPanel})`,
              backgroundSize: '100% 100%',
            }}
          >
            <div className="flex items-center gap-2">
              <img src={UI_ASSETS.badgeTrophy} alt="" className="w-6 h-6 object-contain" />
              <div className="flex flex-col items-end leading-tight">
                <span className="text-[10px] font-bold text-[#b6b9c8]">امتیاز</span>
                <span className="font-mono-num text-lg font-bold text-[#f2a93b]">{hud.score}</span>
              </div>
            </div>
            <img src={UI_ASSETS.badgeRadio} alt="" className="w-5 h-5 object-contain opacity-90" />
            <div className="flex flex-col items-end leading-tight">
              <span className="text-[10px] font-bold text-[#b6b9c8]">سیگنال</span>
              <span className="font-mono-num text-sm font-bold text-[#f4f1ea]">
                {hud.shardsCollected}/{hud.shardsTotal}
              </span>
            </div>
            {hud.comboCount > 1 && (
              <div className="flex flex-col items-end leading-tight pr-1">
                <span className="text-[10px] font-bold text-[#ff6b6b]">کمبو</span>
                <span className="font-mono-num text-lg font-bold text-[#ff6b6b]">{hud.comboCount}×</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label="قطع یا وصل صدا"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-12 h-12 transition-transform duration-150 hover:scale-105 active:scale-95 cursor-pointer drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
            >
              <img
                src={hud.muted ? UI_ASSETS.iconSoundOff : UI_ASSETS.iconSoundOn}
                alt=""
                draggable={false}
                className="w-full h-full object-contain"
              />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="شروع مجدد مرحله"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="w-12 h-12 transition-transform duration-150 hover:scale-105 active:scale-95 cursor-pointer drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
            >
              <img
                src={UI_ASSETS.iconRestart}
                alt=""
                draggable={false}
                className="w-full h-full object-contain"
              />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="توقف بازی"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="w-12 h-12 transition-transform duration-150 hover:scale-105 active:scale-95 cursor-pointer drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
            >
              <img
                src={UI_ASSETS.iconPause}
                alt=""
                draggable={false}
                className="w-full h-full object-contain"
              />
            </button>
          </div>
        </div>
      </div>

      {/* Achievement Unlock Toast */}
      {hud.activeAchievement && (
        <div
          data-testid="achievement-toast"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-7 py-3.5 drop-shadow-[0_12px_28px_rgba(0,0,0,0.85)] pointer-events-none"
          style={{
            backgroundImage: `url(${UI_ASSETS.hudPanel})`,
            backgroundSize: '100% 100%',
          }}
        >
          <img
            src={
              hud.activeAchievement.icon === 'bolt'
                ? UI_ASSETS.badgeBolt
                : hud.activeAchievement.icon === 'radio'
                  ? UI_ASSETS.badgeRadio
                  : UI_ASSETS.badgeTrophy
            }
            alt=""
            className="w-8 h-8 object-contain shrink-0"
          />
          <div className="flex flex-col text-right leading-tight">
            <span className="text-[10px] font-bold text-[#f2a93b]">دستاورد باز شد!</span>
            <span className="font-display text-lg text-[#f4f1ea]">{hud.activeAchievement.titleFa}</span>
            <span className="text-[11px] text-[#d4d6e0]">{hud.activeAchievement.descFa}</span>
          </div>
        </div>
      )}

      {/* Transient Event Banner */}
      {hud.bannerTextFa && !hud.activeDialogue && (
        <div
          className="mx-auto mt-1 px-8 py-3 text-center drop-shadow-[0_8px_18px_rgba(0,0,0,0.8)]"
          style={{
            backgroundImage: `url(${UI_ASSETS.btnSecondary})`,
            backgroundSize: '100% 100%',
          }}
        >
          <span
            className="font-display text-xl text-[#f4f1ea] tracking-wide"
            style={{ textShadow: '0 2px 4px rgba(0,0,0,0.9)' }}
          >
            {hud.bannerTextFa}
          </span>
        </div>
      )}

      {/* Boss HP Plaque */}
      {hud.bossNameFa && (
        <div
          className="mx-auto mb-auto mt-2 w-full max-w-md px-7 py-4 drop-shadow-[0_10px_22px_rgba(0,0,0,0.75)]"
          style={{
            backgroundImage: `url(${UI_ASSETS.hudPanel})`,
            backgroundSize: '100% 100%',
          }}
        >
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-bold text-[#f4f1ea]">{hud.bossNameFa}</span>
            <span className="font-mono-num text-[#f2a93b] font-bold tabular-nums">
              {hud.bossHp}/{hud.bossMaxHp}
            </span>
          </div>
          <IllustratedMeter
            pct={(hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100}
            fillSrc={UI_ASSETS.fillHp}
            heightClass="h-5"
          />
        </div>
      )}

      {/* Bottom Area: Interact Hint / Dialogue Box / Mobile Touch Pad */}
      <div className="flex flex-col items-center gap-3 mt-auto">
        {hud.interactHintFa && !hud.activeDialogue && (
          <div
            className="px-7 py-2.5 text-xs font-bold text-[#f2a93b] drop-shadow-[0_6px_14px_rgba(0,0,0,0.8)]"
            style={{
              backgroundImage: `url(${UI_ASSETS.btnSecondary})`,
              backgroundSize: '100% 100%',
            }}
          >
            {hud.interactHintFa}
          </div>
        )}

        {hud.activeDialogue && (
          <button
            type="button"
            onClick={onAdvanceDialogue}
            className="pointer-events-auto w-full max-w-2xl flex items-center gap-4 px-8 py-6 text-right cursor-pointer transition-transform hover:scale-[1.01] drop-shadow-[0_14px_30px_rgba(0,0,0,0.85)]"
            style={{
              backgroundImage: `url(${IMAGE_PATHS.menuFrame})`,
              backgroundSize: '100% 100%',
            }}
          >
            <EmotePortrait emoteIndex={hud.activeDialogue.emoteIndex} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-bold text-sm text-[#f2a93b]">{hud.activeDialogue.speaker}</span>
                <span className="text-[11px] text-[#b6b9c8] tabular-nums">
                  {hud.dialogueIndex + 1}/{hud.dialogueTotal} · Enter
                </span>
              </div>
              <p className="text-sm sm:text-base text-[#f4f1ea] leading-relaxed">{hud.activeDialogue.text}</p>
            </div>
          </button>
        )}

        {/* Touch controls visible only on narrow/mobile screens */}
        <div className="flex md:hidden items-center justify-between w-full pointer-events-auto pt-1" dir="ltr">
          <div className="flex gap-2">
            <button
              type="button"
              onTouchStart={() => onTouch('left', true)}
              onTouchEnd={() => onTouch('left', false)}
              className="w-14 h-12 text-[#f4f1ea] font-bold text-lg"
              style={{ backgroundImage: `url(${UI_ASSETS.btnSecondary})`, backgroundSize: '100% 100%' }}
            >
              ←
            </button>
            <button
              type="button"
              onTouchStart={() => onTouch('right', true)}
              onTouchEnd={() => onTouch('right', false)}
              className="w-14 h-12 text-[#f4f1ea] font-bold text-lg"
              style={{ backgroundImage: `url(${UI_ASSETS.btnSecondary})`, backgroundSize: '100% 100%' }}
            >
              →
            </button>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onTouchStart={() => onTouch('onAirPressed', true)}
              className="px-4 h-12 text-xs font-bold text-white"
              style={{
                backgroundImage: `url(${hud.onAirActive ? UI_ASSETS.btnPrimary : UI_ASSETS.btnSecondary})`,
                backgroundSize: '100% 100%',
              }}
            >
              LIVE
            </button>
            <button
              type="button"
              onTouchStart={() => onTouch('lightPressed', true)}
              className="px-4 h-12 text-[#0a0c14] font-bold text-xs"
              style={{ backgroundImage: `url(${UI_ASSETS.btnActive})`, backgroundSize: '100% 100%' }}
            >
              ضربه
            </button>
            <button
              type="button"
              onTouchStart={() => {
                onTouch('jumpPressed', true);
                onTouch('jumpHeld', true);
              }}
              onTouchEnd={() => onTouch('jumpHeld', false)}
              className="px-4 h-12 text-white font-bold text-xs"
              style={{ backgroundImage: `url(${UI_ASSETS.btnPrimary})`, backgroundSize: '100% 100%' }}
            >
              پرش
            </button>
          </div>
        </div>
      </div>

      {/* Live Stream Chat Reactions (Bottom-Left, collapsible, non-intrusive) */}
      <StreamChatWidget messages={hud.chatMessages} />
    </div>
  );
}
