import { UI_ASSETS } from '../game/assets';

export function TrcStudioLogo({ className = 'h-7' }: { className?: string }) {
  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`} dir="ltr">
      <svg viewBox="0 0 36 36" className="h-full w-auto shrink-0" aria-hidden="true">
        <rect x="2" y="2" width="32" height="32" rx="6" fill="#0d111d" stroke="#f2a93b" strokeWidth="2.5" />
        <path d="M9 12h18v4h-7v11h-4V16H9z" fill="#f4f1ea" />
        <rect x="22" y="22" width="5" height="5" rx="1" fill="#e53935" />
      </svg>
      <span className="font-mono-num text-sm font-bold tracking-widest text-[#f4f1ea] whitespace-nowrap">
        TRC STUDIO
      </span>
    </div>
  );
}

export function RipBroadcastLogo({ className = 'h-7' }: { className?: string }) {
  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`} dir="ltr">
      <svg viewBox="0 0 36 36" className="h-full w-auto shrink-0" aria-hidden="true">
        <circle cx="18" cy="18" r="15" fill="#0d111d" stroke="#e53935" strokeWidth="2.5" />
        <path d="M12 24V12h7.2c3 0 4.8 1.6 4.8 4.1 0 1.8-.9 3.1-2.5 3.6L24.5 24h-4.1l-2.6-3.7H15.6V24H12zm3.6-6.9h3.2c1.1 0 1.7-.5 1.7-1.4s-.6-1.4-1.7-1.4h-3.2v2.8z" fill="#f4f1ea" />
      </svg>
      <span className="font-mono-num text-sm font-bold tracking-wider text-[#f4f1ea] whitespace-nowrap">
        RIPBROADCAST
      </span>
    </div>
  );
}

export function OnAirTitleLockup() {
  return (
    <div className="flex flex-col items-start gap-2 select-none">
      <div className="inline-flex items-center gap-2.5" dir="ltr">
        <img src={UI_ASSETS.badgeRadio} alt="" className="h-6 w-6 object-contain drop-shadow-[0_2px_6px_rgba(229,57,53,0.45)]" />
        <span className="font-mono-num text-xs font-bold tracking-[0.2em] text-[#e53935]">
          ON AIR
        </span>
        <span className="text-xs text-[#b6b9c8]" aria-hidden="true">·</span>
        <span className="font-mono-num text-xs font-bold tracking-wider text-[#f2a93b]">
          TRC × RIPBROADCAST
        </span>
      </div>
      <h1
        className="font-display text-6xl sm:text-7xl leading-[1.08] text-[#f4f1ea] tracking-normal"
        style={{ textShadow: '0 4px 0 #0a0c14, 0 10px 28px rgba(0,0,0,0.65)', textWrap: 'balance' }}
      >
        رو ایر هستیم!
      </h1>
    </div>
  );
}
