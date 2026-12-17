import React from 'react';

export interface PlayerBadgeProps {
  name: string;
  avatar?: string;
  color?: string;
  isActive?: boolean;
  size?: 'sm' | 'md';
  tone?: 'dark' | 'linen';
  sublabel?: React.ReactNode;
  rightSlot?: React.ReactNode;
  className?: string;
}

export function PlayerBadge({
  name,
  avatar = '🎲',
  color,
  isActive = false,
  size = 'md',
  tone = 'dark',
  sublabel,
  rightSlot,
  className = '',
}: PlayerBadgeProps) {
  const avatarSize = size === 'sm' ? 'w-6 h-6 text-xs' : 'w-8 h-8 text-base';
  const nameClass =
    tone === 'linen'
      ? size === 'sm'
        ? 'text-xs font-semibold text-[#26211b]'
        : 'text-sm font-semibold text-[#26211b]'
      : size === 'sm'
        ? 'text-xs font-semibold text-zinc-100'
        : 'text-sm font-semibold text-zinc-100';

  const ringColor = color ?? (tone === 'linen' ? '#8a6c30' : '#d4b982');

  return (
    <div
      className={`flex items-center justify-between gap-2 min-w-0 ${
        isActive ? 'text-champagne' : ''
      } ${className}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span
          className={`${avatarSize} rounded-full flex items-center justify-center shrink-0 border ${
            tone === 'linen' ? 'bg-black/[0.05]' : 'bg-white/[0.06]'
          }`}
          style={{
            borderColor: color ? `${color}88` : isActive ? ringColor : 'rgba(255,255,255,0.12)',
            boxShadow: isActive ? `0 0 0 1px ${ringColor}55` : undefined,
          }}
        >
          {avatar}
        </span>
        <div className="min-w-0">
          <div className={`${nameClass} truncate`}>{name}</div>
          {sublabel && (
            <div
              className={`text-[10.5px] truncate ${
                tone === 'linen' ? 'text-[#615647]' : 'text-zinc-400'
              }`}
            >
              {sublabel}
            </div>
          )}
        </div>
      </div>
      {rightSlot && <div className="shrink-0">{rightSlot}</div>}
    </div>
  );
}
