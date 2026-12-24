import { IMAGE_PATHS, UI_ASSETS } from '../game/assets';
import type { HudSnapshot } from '../game/types';

function PlateButton({
  variant = 'secondary',
  icon,
  children,
  onClick,
  dataStart,
}: {
  variant?: 'primary' | 'secondary' | 'active';
  icon?: string;
  children: React.ReactNode;
  onClick: () => void;
  dataStart?: boolean;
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
      onClick={onClick}
      className="relative w-full h-14 flex items-center justify-center gap-2.5 px-6 bg-center bg-no-repeat transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
      style={{
        backgroundImage: `url(${bg})`,
        backgroundSize: '100% 100%',
      }}
    >
      {icon && <img src={icon} alt="" className="w-7 h-7 object-contain shrink-0 pointer-events-none" />}
      <span
        className={`font-bold text-base whitespace-nowrap ${
          variant === 'active' ? 'text-[#0a0c14]' : 'text-[#f4f1ea]'
        }`}
        style={
          variant === 'active'
            ? undefined
            : { textShadow: '0 2px 4px rgba(0,0,0,0.85)' }
        }
      >
        {children}
      </span>
    </button>
  );
}

export function PauseModal({
  onResume,
  onRestart,
  onTitle,
}: {
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}) {
  return (
    <ModalBackdrop>
      <h2
        className="font-display text-4xl text-[#f4f1ea] text-center mb-6"
        style={{ textShadow: '0 3px 0 #0a0c14, 0 8px 20px rgba(0,0,0,0.75)' }}
      >
        پخش متوقف شد
      </h2>
      <div className="flex flex-col gap-3">
        <PlateButton variant="primary" icon={UI_ASSETS.menuPlay} onClick={onResume}>
          ادامه بازی
        </PlateButton>
        <PlateButton variant="secondary" icon={UI_ASSETS.iconRestart} onClick={onRestart}>
          شروع مجدد مرحله
        </PlateButton>
        <PlateButton variant="secondary" icon={UI_ASSETS.menuHome} onClick={onTitle}>
          بازگشت به منوی اصلی
        </PlateButton>
      </div>
    </ModalBackdrop>
  );
}

export function OutcomeModal({
  kind,
  hud,
  onPrimary,
  onRestart,
  onTitle,
}: {
  kind: 'stage_clear' | 'victory' | 'gameover';
  hud: HudSnapshot;
  onPrimary: () => void;
  onRestart: () => void;
  onTitle: () => void;
}) {
  const isWin = kind === 'stage_clear' || kind === 'victory';
  const title = hud.isBossRush
    ? isWin
      ? 'رکورد باس‌راش ثبت شد!'
      : 'باس‌راش متوقف شد!'
    : kind === 'victory' || kind === 'stage_clear'
      ? 'افزایش سیگنال'
      : 'قطع شد!';

  return (
    <ModalBackdrop>
      <div className="flex flex-col items-center text-center">
        {isWin && (
          <img
            src={UI_ASSETS.badgeTrophy}
            alt=""
            className="w-16 h-16 object-contain mb-2 drop-shadow-[0_6px_14px_rgba(242,169,59,0.45)]"
          />
        )}
        <h2
          className="font-display text-3xl sm:text-4xl text-[#f4f1ea]"
          style={{ textShadow: '0 3px 0 #0a0c14' }}
        >
          {title}
        </h2>
        <p className="text-xs text-[#f2a93b] font-bold mt-1">{hud.stageTitleFa}</p>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-2.5 text-center tabular-nums">
        <StatTile label="امتیاز" value={String(hud.score)} accent="#f2a93b" />
        <StatTile label="زمان" value={`${hud.elapsedSec}ث`} />
        <StatTile label="آسیب" value={String(hud.damageTaken)} accent={hud.damageTaken === 0 ? '#34d399' : '#f4f1ea'} />
      </div>

      <div className="mt-6 flex flex-col gap-3">
        <PlateButton
          variant="primary"
          dataStart
          icon={kind === 'stage_clear' ? UI_ASSETS.menuPlay : UI_ASSETS.iconRestart}
          onClick={onPrimary}
        >
          {hud.isBossRush
            ? isWin
              ? 'بازگشت به منو'
              : 'تلاش دوباره باس‌راش'
            : kind === 'stage_clear'
              ? 'مرحله بعد'
              : kind === 'victory'
                ? 'بازگشت به منو'
                : 'تلاش دوباره'}
        </PlateButton>
        {kind !== 'gameover' && (
          <PlateButton variant="secondary" icon={UI_ASSETS.iconRestart} onClick={onRestart}>
            {hud.isBossRush ? 'تکرار باس‌راش' : 'تکرار این مرحله'}
          </PlateButton>
        )}
        <PlateButton variant="secondary" icon={UI_ASSETS.menuHome} onClick={onTitle}>
          منوی اصلی
        </PlateButton>
      </div>
    </ModalBackdrop>
  );
}

export function ExitConfirmModal({ onClose }: { onClose: () => void }) {
  return (
    <ModalBackdrop>
      <div className="flex flex-col items-center text-center">
        <img src={UI_ASSETS.menuExit} alt="" className="w-14 h-14 object-contain mb-3" />
        <h2 className="font-display text-3xl text-[#f4f1ea]">می‌خوای بری؟</h2>
        <p className="text-sm text-[#d4d6e0] mt-2 leading-relaxed">
          پیشرفتت ذخیره شده؛ می‌تونی همین تب رو ببندی یا برگردی تو بازی.
        </p>
      </div>
      <div className="mt-6">
        <PlateButton variant="active" onClick={onClose}>
          برگشت به بازی
        </PlateButton>
      </div>
    </ModalBackdrop>
  );
}

function StatTile({ label, value, accent = '#f4f1ea' }: { label: string; value: string; accent?: string }) {
  return (
    <div
      className="px-2 py-3.5 bg-center bg-no-repeat flex flex-col items-center justify-center"
      style={{
        backgroundImage: `url(${UI_ASSETS.hudPanel})`,
        backgroundSize: '100% 100%',
      }}
    >
      <div className="text-[10px] text-[#b6b9c8] font-bold">{label}</div>
      <div className="font-mono-num text-xl font-bold mt-0.5" style={{ color: accent }}>
        {value}
      </div>
    </div>
  );
}

function ModalBackdrop({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/78">
      <div
        className="relative w-full max-w-lg px-9 py-10 sm:px-12 sm:py-11 drop-shadow-[0_24px_60px_rgba(0,0,0,0.85)]"
        style={{
          backgroundImage: `url(${IMAGE_PATHS.menuFrame})`,
          backgroundSize: '100% 100%',
          backgroundPosition: 'center',
        }}
      >
        {children}
      </div>
    </div>
  );
}
