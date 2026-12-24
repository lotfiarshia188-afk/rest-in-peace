import { useState } from 'react';
import { UI_ASSETS } from '../game/assets';

interface ChatItem {
  id: number;
  user: string;
  color: string;
  text: string;
  isMod?: boolean;
}

export function StreamChatWidget({ messages }: { messages: ChatItem[] }) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div
      className="fixed bottom-4 left-4 z-20 hidden sm:flex flex-col items-start pointer-events-auto select-none max-w-[265px]"
      data-testid="stream-chat"
    >
      <button
        type="button"
        tabIndex={-1}
        onClick={(e) => {
          e.currentTarget.blur();
          setCollapsed((prev) => !prev);
        }}
        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[10px] font-bold text-[#f4f1ea] cursor-pointer transition-transform hover:scale-105 opacity-85 hover:opacity-100 drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]"
        style={{
          backgroundImage: `url(${UI_ASSETS.btnSecondary})`,
          backgroundSize: '100% 100%',
        }}
      >
        <img src={UI_ASSETS.badgeRadio} alt="" className="w-3.5 h-3.5 object-contain" />
        <span>{collapsed ? 'نمایش چت زنده' : 'چت استریم'}</span>
      </button>

      {!collapsed && messages.length > 0 && (
        <div
          className="mt-1.5 w-[260px] flex flex-col gap-1 px-4 py-3 text-right drop-shadow-[0_8px_18px_rgba(0,0,0,0.65)] pointer-events-none"
          style={{
            backgroundImage: `url(${UI_ASSETS.hudPanel})`,
            backgroundSize: '100% 100%',
            opacity: 0.9,
          }}
        >
          {messages.map((msg, idx) => {
            const ageFade =
              messages.length >= 4 && idx === 0
                ? 'opacity-45'
                : messages.length >= 3 && idx === 0
                  ? 'opacity-65'
                  : 'opacity-100';
            return (
              <p
                key={msg.id}
                className={`text-[11px] leading-[1.45] text-[#f4f1ea] transition-opacity duration-300 ${ageFade}`}
                style={{ textShadow: '0 1px 2px rgba(0,0,0,0.9)' }}
              >
                <span
                  className="font-mono-num font-bold ml-1.5"
                  dir="ltr"
                  style={{ color: msg.color }}
                >
                  {msg.isMod ? '★ ' : ''}
                  {msg.user}:
                </span>
                <span>{msg.text}</span>
              </p>
            );
          })}
        </div>
      )}
    </div>
  );
}
