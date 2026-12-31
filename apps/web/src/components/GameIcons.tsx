import React from 'react';

export const TABLE_SURFACE_CLASS: Record<string, string> = {
  'century-spice-road': 'table-wood-mahogany',
  splendor: 'table-splendor-velvet',
  wingspan: 'table-parchment-wingspan',
  decrypto: 'table-spy-console',
  faraway: 'table-alula-atlas',
  'classic-art': 'table-gallery-velvet',
  'skull-king': 'table-pirate-oak',
  jungo: 'table-felt-emerald',
  dixit: 'table-dream-theater',
  'flip-7': 'table-flip7-indigo',
  'flip-7-vengeance': 'table-flip7-crimson',
};

export function GameEmblem({ gameId, className = 'w-10 h-10' }: { gameId: string; className?: string }) {
  switch (gameId) {
    case 'century-spice-road':
      return (
        <svg viewBox="0 0 48 48" className={className}>
          <rect x="0.75" y="0.75" width="46.5" height="46.5" rx="13" fill="#1a1c22" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
          <path d="M10 34 L24 14 L38 34 Z" fill="#d4b982" opacity="0.12" />
          <rect x="13" y="23" width="10" height="10" rx="2.5" fill="#d4b982" stroke="#e5dfd2" strokeWidth="1.2" />
          <rect x="25" y="23" width="10" height="10" rx="2.5" fill="#c97b84" stroke="#e5dfd2" strokeWidth="1.2" />
          <rect x="19" y="13" width="10" height="10" rx="2.5" fill="#6fa88b" stroke="#e5dfd2" strokeWidth="1.2" />
        </svg>
      );
    case 'wingspan':
      return (
        <svg viewBox="0 0 48 48" className={className}>
          <rect x="0.75" y="0.75" width="46.5" height="46.5" rx="13" fill="#1a1c22" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
          <path
            d="M10 30 Q20 12 38 14 Q28 22 25 28 Q32 26 36 28 Q24 36 10 30 Z"
            fill="#6da4bd"
            stroke="#e5dfd2"
            strokeWidth="1.2"
          />
          <circle cx="32" cy="18" r="2" fill="#1a1c22" />
          <ellipse cx="17" cy="34" rx="4" ry="5.5" fill="#e5dfd2" stroke="#d4b982" strokeWidth="1.2" />
        </svg>
      );
    case 'decrypto':
      return (
        <svg viewBox="0 0 48 48" className={className}>
          <rect x="0.75" y="0.75" width="46.5" height="46.5" rx="13" fill="#1a1c22" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
          <rect x="9" y="14" width="30" height="20" rx="5" fill="#252832" stroke="#9a84bd" strokeWidth="1.4" />
          <circle cx="17" cy="24" r="3" fill="#e5dfd2" />
          <circle cx="24" cy="24" r="3" fill="#d4b982" />
          <circle cx="31" cy="24" r="3" fill="#e5dfd2" />
          <path d="M14 11 L34 11 M14 37 L34 37" stroke="#9a84bd" strokeWidth="1.8" strokeLinecap="round" opacity="0.5" />
        </svg>
      );
    case 'faraway':
      return (
        <svg viewBox="0 0 48 48" className={className}>
          <rect x="0.75" y="0.75" width="46.5" height="46.5" rx="13" fill="#1a1c22" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
          <circle cx="32" cy="16" r="5.5" fill="#d4b982" />
          <path d="M8 36 L19 19 L28 30 L34 23 L40 36 Z" fill="#6da4bd" stroke="#e5dfd2" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M12 39 L36 39" stroke="#d4b982" strokeWidth="1.8" strokeDasharray="3 3" strokeLinecap="round" opacity="0.75" />
        </svg>
      );
    case 'classic-art':
      return (
        <svg viewBox="0 0 48 48" className={className}>
          <rect x="0.75" y="0.75" width="46.5" height="46.5" rx="13" fill="#1a1c22" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
          <rect x="11" y="10" width="26" height="28" rx="4" fill="#262025" stroke="#d4b982" strokeWidth="1.6" />
          <circle cx="24" cy="21" r="5" fill="#d4b982" />
          <path d="M15 33 Q24 25 33 33" fill="none" stroke="#c97b84" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'skull-king':
      return (
        <svg viewBox="0 0 48 48" className={className}>
          <rect x="0.75" y="0.75" width="46.5" height="46.5" rx="13" fill="#1a1c22" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
          <path d="M14 18 L24 10 L34 18 L32 23 L16 23 Z" fill="#d4b982" />
          <circle cx="24" cy="28" r="8.5" fill="#e5dfd2" />
          <circle cx="20.5" cy="27" r="1.9" fill="#1a1c22" />
          <circle cx="27.5" cy="27" r="1.9" fill="#1a1c22" />
          <path d="M21 33 L27 33" stroke="#1a1c22" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'jungo':
      return (
        <svg viewBox="0 0 48 48" className={className}>
          <rect x="0.75" y="0.75" width="46.5" height="46.5" rx="13" fill="#1a1c22" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
          <rect x="10" y="13" width="14" height="22" rx="3.5" fill="#6fa88b" stroke="#e5dfd2" strokeWidth="1.2" transform="rotate(-8 17 24)" />
          <rect x="24" y="13" width="14" height="22" rx="3.5" fill="#d4b982" stroke="#e5dfd2" strokeWidth="1.2" transform="rotate(8 31 24)" />
          <text x="16" y="28" fontSize="11" fontWeight="800" fill="#141519" textAnchor="middle">7</text>
          <text x="32" y="28" fontSize="11" fontWeight="800" fill="#141519" textAnchor="middle">8</text>
        </svg>
      );
    case 'dixit':
      return (
        <svg viewBox="0 0 48 48" className={className}>
          <rect x="0.75" y="0.75" width="46.5" height="46.5" rx="13" fill="#1a1c22" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
          <circle cx="28" cy="17" r="6.8" fill="#d4b982" />
          <circle cx="31" cy="15" r="5.3" fill="#1a1c22" />
          <path d="M12 36 Q24 22 36 36" fill="none" stroke="#9a84bd" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="16" cy="17" r="1.6" fill="#e5dfd2" />
          <circle cx="20" cy="12" r="1.3" fill="#c97b84" />
          <circle cx="35" cy="27" r="1.4" fill="#e5dfd2" />
        </svg>
      );
    case 'splendor':
      return (
        <svg viewBox="0 0 48 48" className={className}>
          <rect x="0.75" y="0.75" width="46.5" height="46.5" rx="13" fill="#12211d" stroke="rgba(110,231,183,0.35)" strokeWidth="1.5" />
          <polygon points="24,9 37,20 31,37 17,37 11,20" fill="#10b981" stroke="#e5dfd2" strokeWidth="1.3" strokeLinejoin="round" />
          <polygon points="24,9 30,20 24,37 18,20" fill="#6ee7b7" opacity="0.45" />
          <line x1="11" y1="20" x2="37" y2="20" stroke="#e5dfd2" strokeWidth="1" opacity="0.7" />
        </svg>
      );
    case 'flip-7':
      return (
        <svg viewBox="0 0 48 48" className={className}>
          <rect x="0.75" y="0.75" width="46.5" height="46.5" rx="13" fill="#111d30" stroke="rgba(56,189,248,0.4)" strokeWidth="1.5" />
          <rect x="12" y="10" width="24" height="28" rx="4" fill="#0ea5e9" opacity="0.2" stroke="#7dd3fc" strokeWidth="1.4" />
          <text x="24" y="31" fontSize="20" fontWeight="900" fill="#e0f2fe" textAnchor="middle">7</text>
        </svg>
      );
    case 'flip-7-vengeance':
      return (
        <svg viewBox="0 0 48 48" className={className}>
          <rect x="0.75" y="0.75" width="46.5" height="46.5" rx="13" fill="#261016" stroke="rgba(244,63,94,0.45)" strokeWidth="1.5" />
          <rect x="12" y="10" width="24" height="28" rx="4" fill="#f43f5e" opacity="0.22" stroke="#fda4af" strokeWidth="1.4" />
          <text x="24" y="31" fontSize="19" fontWeight="900" fill="#ffe4e6" textAnchor="middle">13</text>
          <path d="M10 14 L17 9" stroke="#fbbf24" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M38 14 L31 9" stroke="#fbbf24" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 48 48" className={className}>
          <rect x="0.75" y="0.75" width="46.5" height="46.5" rx="13" fill="#1a1c22" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
          <circle cx="24" cy="24" r="9.5" fill="#d4b982" />
        </svg>
      );
  }
}

interface CoverArtMeta {
  bg: string;
  cards: [string, string, string];
  wash: string;
}

const GAME_COVER_ART: Record<string, CoverArtMeta> = {
  'century-spice-road': {
    bg: '/art/century/table-walnut.webp',
    cards: ['/art/century/merchant-1.webp', '/art/century/point-3.webp', '/art/century/merchant-5.webp'],
    wash: 'from-black/35 via-black/25 to-[#16181d]',
  },
  wingspan: {
    bg: '/art/wingspan/table-wingspan.webp',
    cards: ['/art/wingspan/birds/ws-bird-7.webp', '/art/wingspan/birds/ws-bird-61.webp', '/art/wingspan/birds/ws-bird-5.webp'],
    wash: 'from-black/35 via-black/25 to-[#16181d]',
  },
  decrypto: {
    bg: '/art/decrypto/table-decrypto.webp',
    cards: ['/art/decrypto/visor-white.webp', '/art/decrypto/card-back-classified.webp', '/art/decrypto/visor-black.webp'],
    wash: 'from-black/40 via-black/30 to-[#16181d]',
  },
  faraway: {
    bg: '/art/faraway/table-faraway.webp',
    cards: ['/art/faraway/biome-blue.webp', '/art/faraway/biome-green.webp', '/art/faraway/biome-red.webp'],
    wash: 'from-black/35 via-black/25 to-[#16181d]',
  },
  'classic-art': {
    bg: '/art/classic-art/table-classic-art.webp',
    cards: ['/art/classic-art/art-portraits.webp', '/art/classic-art/art-landscapes.webp', '/art/classic-art/art-mythology.webp'],
    wash: 'from-black/35 via-black/25 to-[#16181d]',
  },
  'skull-king': {
    bg: '/art/skull-king/table-skull-king.webp',
    cards: ['/art/skull-king/card-pirate.webp', '/art/skull-king/card-skull-king.webp', '/art/skull-king/card-mermaid.webp'],
    wash: 'from-black/40 via-black/30 to-[#16181d]',
  },
  jungo: {
    bg: '/art/jungo/table-jungo.webp',
    cards: ['/art/jungo/animal-1.webp', '/art/jungo/animal-6.webp', '/art/jungo/animal-8.webp'],
    wash: 'from-black/35 via-black/25 to-[#16181d]',
  },
  dixit: {
    bg: '/art/dixit/table-dixit.webp',
    cards: ['/art/dixit/cards-v2/dix-1.webp', '/art/dixit/cards-v2/dix-2.webp', '/art/dixit/cards-v2/dix-4.webp'],
    wash: 'from-black/35 via-black/25 to-[#16181d]',
  },
  splendor: {
    bg: '/art/splendor/table-splendor.webp',
    cards: ['/art/splendor/table-splendor.webp', '/art/splendor/table-splendor.webp', '/art/splendor/table-splendor.webp'],
    wash: 'from-black/30 via-black/25 to-[#16181d]',
  },
  'flip-7': {
    bg: '/art/flip-7/table-flip-7.webp',
    cards: ['/art/flip-7/table-flip-7.webp', '/art/flip-7/table-flip-7.webp', '/art/flip-7/table-flip-7.webp'],
    wash: 'from-black/30 via-black/25 to-[#16181d]',
  },
  'flip-7-vengeance': {
    bg: '/art/flip-7-vengeance/table-flip-7-vengeance.webp',
    cards: ['/art/flip-7-vengeance/table-flip-7-vengeance.webp', '/art/flip-7-vengeance/table-flip-7-vengeance.webp', '/art/flip-7-vengeance/table-flip-7-vengeance.webp'],
    wash: 'from-black/30 via-black/25 to-[#16181d]',
  },
};

export function GameCoverBanner({
  gameId,
  className = 'w-full h-24',
  hideFan = false,
}: {
  gameId: string;
  className?: string;
  hideFan?: boolean;
}) {
  const art = GAME_COVER_ART[gameId];
  if (!art) {
    return <div className={`bg-gradient-to-br from-slate-800 to-slate-950 ${className}`} />;
  }

  return (
    <div className={`relative overflow-hidden bg-slate-950 select-none ${className}`}>
      <img
        src={art.bg}
        alt=""
        className="absolute inset-0 w-full h-full object-cover object-center opacity-85"
       loading="lazy" decoding="async"/>
      <div className={`absolute inset-0 bg-gradient-to-b ${art.wash}`} />

      {/* Fanned mini-card showcase anchored top-right clear of bottom titles/buttons */}
      {!hideFan &&
        (gameId === 'splendor' ? (
          <div className="absolute right-3.5 top-2.5 flex items-center pointer-events-none">
            <div className="w-8 h-11 sm:w-9 sm:h-[52px] rounded-md bg-gradient-to-b from-blue-900 to-slate-950 border border-sky-300/45 shadow-lg -rotate-12 -mr-2.5 flex flex-col items-center justify-between p-1">
              <span className="text-[9px] font-black text-sky-200 self-start leading-none">2</span>
              <span className="w-3 h-3 rounded-sm bg-sky-400 rotate-45 opacity-90" />
            </div>
            <div className="w-9 h-[50px] sm:w-10 sm:h-[58px] rounded-md bg-gradient-to-b from-emerald-900 to-slate-950 border border-amber-300/65 shadow-2xl z-10 flex flex-col items-center justify-between p-1">
              <span className="text-[10px] font-black text-amber-200 self-start leading-none">4</span>
              <span className="w-3.5 h-3.5 rounded-sm bg-emerald-400 rotate-45 shadow" />
            </div>
            <div className="w-8 h-11 sm:w-9 sm:h-[52px] rounded-md bg-gradient-to-b from-rose-900 to-slate-950 border border-rose-300/45 shadow-lg rotate-12 -ml-2.5 flex flex-col items-center justify-between p-1">
              <span className="text-[9px] font-black text-rose-200 self-start leading-none">3</span>
              <span className="w-3 h-3 rounded-sm bg-rose-400 rotate-45 opacity-90" />
            </div>
          </div>
        ) : gameId === 'flip-7' ? (
          <div className="absolute right-3.5 top-2.5 flex items-center pointer-events-none">
            <div className="w-8 h-11 sm:w-9 sm:h-[52px] rounded-md bg-gradient-to-b from-sky-700 to-slate-950 border border-sky-300/55 shadow-lg -rotate-12 -mr-2.5 flex items-center justify-center font-display font-black text-sm text-sky-100">
              5
            </div>
            <div className="w-9 h-[50px] sm:w-10 sm:h-[58px] rounded-md bg-gradient-to-b from-amber-500 to-amber-950 border border-amber-200/75 shadow-2xl z-10 flex items-center justify-center font-display font-black text-lg text-amber-50">
              7
            </div>
            <div className="w-8 h-11 sm:w-9 sm:h-[52px] rounded-md bg-gradient-to-b from-indigo-600 to-violet-950 border border-indigo-200/55 shadow-lg rotate-12 -ml-2.5 flex items-center justify-center font-display font-black text-xs text-indigo-100">
              ×2
            </div>
          </div>
        ) : gameId === 'flip-7-vengeance' ? (
          <div className="absolute right-3.5 top-2.5 flex items-center pointer-events-none">
            <div className="w-8 h-11 sm:w-9 sm:h-[52px] rounded-md bg-gradient-to-b from-red-700 to-black border border-red-400/65 shadow-lg -rotate-12 -mr-2.5 flex items-center justify-center font-display font-black text-xs text-red-100">
              ÷2
            </div>
            <div className="w-9 h-[50px] sm:w-10 sm:h-[58px] rounded-md bg-gradient-to-b from-amber-500/80 to-emerald-950 border border-amber-200/80 shadow-2xl z-10 flex items-center justify-center font-display font-black text-base text-amber-100">
              13
            </div>
            <div className="w-8 h-11 sm:w-9 sm:h-[52px] rounded-md bg-gradient-to-b from-orange-600 to-red-950 border border-orange-300/65 shadow-lg rotate-12 -ml-2.5 flex items-center justify-center font-display font-black text-sm text-orange-100">
              0
            </div>
          </div>
        ) : (
          <div className="absolute right-3.5 top-2.5 flex items-center pointer-events-none">
            <img
              src={art.cards[0]}
              alt=""
              className="w-8 h-11 sm:w-9 sm:h-[52px] rounded-md object-cover border border-white/20 shadow-lg -rotate-12 -mr-2.5 opacity-90"
             loading="lazy" decoding="async"/>
            <img
              src={art.cards[1]}
              alt=""
              className="w-9 h-[50px] sm:w-10 sm:h-[58px] rounded-md object-cover border border-white/30 shadow-2xl z-10"
             loading="lazy" decoding="async"/>
            <img
              src={art.cards[2]}
              alt=""
              className="w-8 h-11 sm:w-9 sm:h-[52px] rounded-md object-cover border border-white/20 shadow-lg rotate-12 -ml-2.5 opacity-90"
             loading="lazy" decoding="async"/>
          </div>
        ))}
    </div>
  );
}

export type SpiceType = 'yellow' | 'red' | 'green' | 'brown';

const SPICE_PALETTE: Record<SpiceType, { top: string; front: string; side: string; label: string }> = {
  yellow: { top: '#fde047', front: '#f59e0b', side: '#d97706', label: 'Turmeric' },
  red: { top: '#fb7185', front: '#e11d48', side: '#9f1239', label: 'Saffron' },
  green: { top: '#6ee7b7', front: '#10b981', side: '#047857', label: 'Cardamom' },
  brown: { top: '#d97706', front: '#92400e', side: '#78350f', label: 'Cinnamon' },
};

export function SpiceCubeIcon({
  spice,
  size = 18,
  count,
}: {
  spice: SpiceType;
  size?: number;
  count?: number;
}) {
  const c = SPICE_PALETTE[spice];
  return (
    <span className="inline-flex items-center gap-1" title={c.label}>
      <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0 drop-shadow">
        <polygon points="12,2 21,7 12,12 3,7" fill={c.top} />
        <polygon points="3,7 12,12 12,22 3,17" fill={c.front} />
        <polygon points="12,12 21,7 21,17 12,22" fill={c.side} />
      </svg>
      {count !== undefined && <span className="font-mono font-bold text-xs">{count}</span>}
    </span>
  );
}

export function CoinBadge({ type, count }: { type: 'gold' | 'silver'; count?: number }) {
  const isGold = type === 'gold';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold border shadow-sm ${
        isGold
          ? 'bg-[#1d1a14] border-[#d4b982]/45 text-[#e6d2a2]'
          : 'bg-[#181a1f] border-white/20 text-zinc-200'
      }`}
    >
      <svg width="14" height="14" viewBox="0 0 20 20" className="shrink-0">
        <circle cx="10" cy="10" r="8.5" fill={isGold ? '#cfa25e' : '#b4bcc7'} stroke={isGold ? '#efe2c3' : '#e5e7eb'} strokeWidth="1.2" />
        <circle cx="10" cy="10" r="5" fill="none" stroke={isGold ? '#6b4e23' : '#475569'} strokeWidth="1" opacity="0.5" />
      </svg>
      <span>{isGold ? '3 VP' : '1 VP'}</span>
      {count !== undefined && <span className="opacity-75">×{count}</span>}
    </span>
  );
}

export function WingspanFoodIcon({
  food,
  size = 18,
}: {
  food: 'invertebrate' | 'seed' | 'fish' | 'fruit' | 'rodent' | 'wild' | 'invertebrate_or_seed';
  size?: number;
}) {
  const meta: Record<string, { bg: string; border: string; label: string }> = {
    invertebrate: { bg: '#064e3b', border: '#34d399', label: 'Invertebrate' },
    seed: { bg: '#713f12', border: '#fbbf24', label: 'Seed' },
    fish: { bg: '#0c4a6e', border: '#38bdf8', label: 'Fish' },
    fruit: { bg: '#881337', border: '#fb7185', label: 'Fruit' },
    rodent: { bg: '#334155', border: '#cbd5e1', label: 'Rodent' },
    wild: { bg: '#4c1d95', border: '#c084fc', label: 'Any Food' },
    invertebrate_or_seed: { bg: '#365314', border: '#a3e635', label: 'Invertebrate or Seed' },
  };
  const cfg = meta[food]!;

  return (
    <span
      title={cfg.label}
      style={{
        backgroundColor: cfg.bg,
        borderColor: cfg.border,
        width: food === 'invertebrate_or_seed' ? size + 12 : size + 6,
        height: size + 6,
      }}
      className="inline-flex items-center justify-center rounded-lg border shadow-sm shrink-0"
    >
      <svg viewBox="0 0 24 24" width={size} height={size}>
        {food === 'invertebrate' && (
          <g fill="none" stroke="#6ee7b7" strokeWidth="2" strokeLinecap="round">
            <ellipse cx="12" cy="13" rx="4.5" ry="6" fill="#10b981" stroke="#a7f3d0" strokeWidth="1.4" />
            <circle cx="12" cy="6.5" r="2.2" fill="#34d399" stroke="none" />
            <path d="M7.5 10 L4 8 M7 13 L3.5 13 M7.5 16 L4.5 18.5 M16.5 10 L20 8 M17 13 L20.5 13 M16.5 16 L19.5 18.5" />
          </g>
        )}
        {food === 'seed' && (
          <g fill="#fde047" stroke="#f59e0b" strokeWidth="1.2">
            <path d="M12 20 L12 5" stroke="#fde047" strokeWidth="1.8" strokeLinecap="round" />
            <ellipse cx="9" cy="14" rx="2.3" ry="1.3" transform="rotate(-30 9 14)" />
            <ellipse cx="15" cy="14" rx="2.3" ry="1.3" transform="rotate(30 15 14)" />
            <ellipse cx="9" cy="10" rx="2.3" ry="1.3" transform="rotate(-30 9 10)" />
            <ellipse cx="15" cy="10" rx="2.3" ry="1.3" transform="rotate(30 15 10)" />
            <ellipse cx="12" cy="6" rx="1.6" ry="2.2" />
          </g>
        )}
        {food === 'fish' && (
          <g>
            <path d="M5 12 Q11 6 18 12 Q11 18 5 12 Z" fill="#38bdf8" stroke="#bae6fd" strokeWidth="1.3" />
            <polygon points="17,12 21,8 21,16" fill="#7dd3fc" />
            <circle cx="8.5" cy="11.2" r="1.2" fill="#082f49" />
          </g>
        )}
        {food === 'fruit' && (
          <g>
            <path d="M9 13 Q12 6 15 5 Q13 9 16 14" fill="none" stroke="#86efac" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="8.5" cy="15.5" r="4" fill="#fb7185" stroke="#ffe4e6" strokeWidth="1.2" />
            <circle cx="15.5" cy="16" r="3.8" fill="#e11d48" stroke="#ffe4e6" strokeWidth="1.2" />
          </g>
        )}
        {food === 'rodent' && (
          <g>
            <ellipse cx="12" cy="14" rx="6" ry="4.2" fill="#cbd5e1" />
            <circle cx="8.5" cy="10" r="2.6" fill="#94a3b8" />
            <circle cx="13" cy="10" r="2.6" fill="#94a3b8" />
            <circle cx="8.5" cy="13.5" r="1" fill="#0f172a" />
            <path d="M18 15 Q21 15 21 11" fill="none" stroke="#cbd5e1" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        )}
        {food === 'wild' && (
          <polygon
            points="12,3 14.6,8.8 21,9.5 16.2,13.8 17.5,20 12,16.8 6.5,20 7.8,13.8 3,9.5 9.4,8.8"
            fill="#e9d5ff"
            stroke="#c084fc"
            strokeWidth="1.2"
          />
        )}
        {food === 'invertebrate_or_seed' && (
          <g>
            <line x1="5" y1="19" x2="19" y2="5" stroke="#bef264" strokeWidth="1.5" opacity="0.7" />
            <ellipse cx="7.5" cy="8.5" rx="2.5" ry="3.4" fill="#34d399" />
            <ellipse cx="16.5" cy="15.5" rx="3" ry="2" transform="rotate(-30 16.5 15.5)" fill="#fde047" />
          </g>
        )}
      </svg>
    </span>
  );
}

export function EggIcon({ filled = true, size = 14 }: { filled?: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 20" className="inline-block shrink-0">
      <path
        d="M9 1.5 C5 1.5 2.5 7 2.5 11.5 C2.5 15.8 5.2 18.5 9 18.5 C12.8 18.5 15.5 15.8 15.5 11.5 C15.5 7 13 1.5 9 1.5 Z"
        fill={filled ? '#fef3c7' : 'none'}
        stroke={filled ? '#f59e0b' : '#94a3b8'}
        strokeWidth="1.8"
      />
      {filled && <circle cx="7" cy="9" r="1.2" fill="#f59e0b" opacity="0.45" />}
    </svg>
  );
}

export function BirdSilhouette({
  habitat,
  size = 34,
}: {
  habitat: 'forest' | 'grassland' | 'wetland';
  size?: number;
}) {
  const fill =
    habitat === 'forest' ? '#047857' : habitat === 'grassland' ? '#b45309' : '#0369a1';
  const accent =
    habitat === 'forest' ? '#34d399' : habitat === 'grassland' ? '#fbbf24' : '#38bdf8';

  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className="shrink-0">
      <circle cx="20" cy="20" r="18" fill={fill} opacity="0.16" />
      <path
        d="M9 26 Q15 13 28 14 Q23 19 21 24 Q26 22 29 25 Q20 31 9 26 Z"
        fill={fill}
        stroke={accent}
        strokeWidth="1.2"
      />
      <polygon points="28,14 33,15.5 28,17" fill="#f59e0b" />
      <circle cx="25.5" cy="15.5" r="1" fill="#ffffff" />
    </svg>
  );
}

export function HabitatIcon({ habitat }: { habitat: 'forest' | 'grassland' | 'wetland' }) {
  if (habitat === 'forest') {
    return (
      <span title="Forest" className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-emerald-500/20 border border-emerald-500/40 shrink-0">
        <svg viewBox="0 0 20 20" width="14" height="14">
          <polygon points="10,2 16,10 12.5,10 17,16 3,16 7.5,10 4,10" fill="#34d399" />
          <rect x="8.8" y="16" width="2.4" height="3" fill="#a16207" />
        </svg>
      </span>
    );
  }
  if (habitat === 'grassland') {
    return (
      <span title="Grassland" className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-amber-500/20 border border-amber-500/40 shrink-0">
        <svg viewBox="0 0 20 20" width="14" height="14">
          <path d="M5 17 Q5 8 3 4 M10 17 Q10 6 10 3 M15 17 Q15 9 17 5" fill="none" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
    );
  }
  return (
    <span title="Wetland" className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-sky-500/20 border border-sky-500/40 shrink-0">
      <svg viewBox="0 0 20 20" width="14" height="14">
        <path d="M2 13 Q6 10 10 13 Q14 16 18 13 M2 16.5 Q6 13.5 10 16.5 Q14 19.5 18 16.5" fill="none" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
        <circle cx="10" cy="6.5" r="2.5" fill="#7dd3fc" />
      </svg>
    </span>
  );
}

export function NestIcon({ nest }: { nest: string }) {
  return (
    <span title={`${nest} nest`} className="inline-flex items-center gap-1 text-[11px]">
      <svg width="14" height="14" viewBox="0 0 20 20" className="shrink-0">
        {nest === 'bowl' && (
          <path d="M3 8 Q10 17 17 8 Z" fill="#d97706" stroke="#fde68a" strokeWidth="1.4" />
        )}
        {nest === 'cavity' && (
          <g>
            <rect x="4" y="3" width="12" height="14" rx="3" fill="#78350f" />
            <circle cx="10" cy="10" r="3.5" fill="#0f172a" stroke="#fbbf24" strokeWidth="1.2" />
          </g>
        )}
        {nest === 'ground' && (
          <path d="M2 14 Q10 9 18 14 L18 17 L2 17 Z" fill="#10b981" />
        )}
        {nest === 'platform' && (
          <g stroke="#d97706" strokeWidth="2.4" strokeLinecap="round">
            <line x1="3" y1="10" x2="17" y2="12" />
            <line x1="4" y1="13" x2="16" y2="10" />
          </g>
        )}
        {nest === 'star' && (
          <polygon points="10,2 12.5,7.5 18.5,8 14,12 15.5,18 10,14.8 4.5,18 6,12 1.5,8 7.5,7.5" fill="#fbbf24" />
        )}
      </svg>
      <span className="capitalize">{nest}</span>
    </span>
  );
}

export type FarawayBiome = 'red' | 'green' | 'blue' | 'yellow';
export type FarawayWonder = 'stone' | 'chimera' | 'thistle';

export const FARAWAY_BIOME_META: Record<
  FarawayBiome,
  { short: string; full: string; bg: string; pillBg: string; border: string; iconColor: string; textClass: string }
> = {
  red: {
    short: 'Red',
    full: 'Red (Volcanic)',
    bg: '#881337',
    pillBg: 'rgba(136,19,55,0.16)',
    border: '#fb7185',
    iconColor: '#fecdd3',
    textClass: 'text-rose-950',
  },
  green: {
    short: 'Green',
    full: 'Green (Forest)',
    bg: '#065f46',
    pillBg: 'rgba(6,95,70,0.16)',
    border: '#34d399',
    iconColor: '#a7f3d0',
    textClass: 'text-emerald-950',
  },
  blue: {
    short: 'Blue',
    full: 'Blue (River)',
    bg: '#075985',
    pillBg: 'rgba(7,89,133,0.16)',
    border: '#38bdf8',
    iconColor: '#bae6fd',
    textClass: 'text-sky-950',
  },
  yellow: {
    short: 'Yellow',
    full: 'Yellow (Dunes)',
    bg: '#92400e',
    pillBg: 'rgba(146,64,14,0.16)',
    border: '#fbbf24',
    iconColor: '#fef08a',
    textClass: 'text-amber-950',
  },
};

export const FARAWAY_WONDER_META: Record<
  FarawayWonder,
  { short: string; full: string; badgeClass: string; chipClass: string; fill: string; stroke: string }
> = {
  stone: {
    short: 'Stone',
    full: 'Uddu Stone',
    badgeClass: 'bg-slate-800/95 text-slate-100 border-slate-400/60',
    chipClass: 'bg-slate-200/90 text-slate-900 border-slate-400/70',
    fill: '#cbd5e1',
    stroke: '#475569',
  },
  chimera: {
    short: 'Chimera',
    full: 'Golden Chimera',
    badgeClass: 'bg-amber-900/95 text-amber-100 border-amber-400/70',
    chipClass: 'bg-amber-100 text-amber-950 border-amber-500/60',
    fill: '#fde047',
    stroke: '#b45309',
  },
  thistle: {
    short: 'Thistle',
    full: 'Goldlog Thistle',
    badgeClass: 'bg-pink-900/95 text-pink-100 border-pink-400/70',
    chipClass: 'bg-pink-100 text-pink-950 border-pink-400/70',
    fill: '#f9a8d4',
    stroke: '#be185d',
  },
};

function BiomeGlyph({ biome, size = 12 }: { biome: FarawayBiome; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className="shrink-0" aria-hidden="true">
      {biome === 'red' && (
        <g>
          <path d="M2 13 L6.5 5.5 L9.5 5.5 L14 13 Z" fill="#fda4af" stroke="#ffe4e6" strokeWidth="1" strokeLinejoin="round" />
          <path d="M6.8 5.5 Q8 2 9.8 4 Q8.8 5 9.4 5.8 L6.6 5.8 Z" fill="#fde047" />
        </g>
      )}
      {biome === 'green' && (
        <g>
          <polygon points="8,1.5 13,7 10.5,7 14,12 2,12 5.5,7 3,7" fill="#6ee7b7" stroke="#d1fae5" strokeWidth="0.9" strokeLinejoin="round" />
          <rect x="7" y="12" width="2" height="2.8" fill="#fef3c7" rx="0.4" />
        </g>
      )}
      {biome === 'blue' && (
        <g fill="none" stroke="#bae6fd" strokeWidth="1.9" strokeLinecap="round">
          <path d="M1.5 6 Q4.75 2.5 8 6 T14.5 6" />
          <path d="M1.5 10.5 Q4.75 7 8 10.5 T14.5 10.5" stroke="#7dd3fc" />
        </g>
      )}
      {biome === 'yellow' && (
        <g>
          <path d="M1.5 13 Q5.2 6.8 9.2 10.2 Q12 12 14.5 9.6 L14.5 13.5 L1.5 13.5 Z" fill="#fde047" stroke="#fef08a" strokeWidth="0.6" />
          <path d="M1.5 13.5 Q4.5 10 8.5 11.8 Q12 13 14.5 11.2 L14.5 14 L1.5 14 Z" fill="#f59e0b" />
          <path d="M8.8 9.6 L8.8 5.2 L12.8 5.2 L12.8 10.4" fill="#fef08a" stroke="#b45309" strokeWidth="0.6" strokeLinejoin="round" />
          <path d="M10.1 9.8 L10.1 7.6 Q10.8 6.8 11.5 7.6 L11.5 10" fill="#78350f" />
        </g>
      )}
    </svg>
  );
}

function WonderGlyph({ wonder, size = 12 }: { wonder: FarawayWonder; size?: number }) {
  const meta = FARAWAY_WONDER_META[wonder];
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className="shrink-0" aria-hidden="true">
      {wonder === 'stone' && (
        <g>
          <path
            d="M4.2 14 L3.5 5.2 L8 1.5 L12.5 5.2 L11.8 14 Z"
            fill={meta.fill}
            stroke={meta.stroke}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <line x1="6.3" y1="6.2" x2="9.7" y2="6.2" stroke={meta.stroke} strokeWidth="1.2" strokeLinecap="round" />
          <line x1="5.8" y1="9" x2="10.2" y2="9" stroke={meta.stroke} strokeWidth="1.2" strokeLinecap="round" />
          <line x1="7" y1="11.5" x2="9" y2="11.5" stroke={meta.stroke} strokeWidth="1.1" strokeLinecap="round" />
        </g>
      )}
      {wonder === 'chimera' && (
        <g>
          <path d="M5 5.5 L2.5 2.5 L6.5 4.2 Z" fill={meta.fill} stroke={meta.stroke} strokeWidth="0.9" strokeLinejoin="round" />
          <path d="M11 5.5 L13.5 2.5 L9.5 4.2 Z" fill={meta.fill} stroke={meta.stroke} strokeWidth="0.9" strokeLinejoin="round" />
          <path
            d="M4 6.5 Q8 3.8 12 6.5 L11.2 11.2 Q8 14.2 4.8 11.2 Z"
            fill={meta.fill}
            stroke={meta.stroke}
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <circle cx="6.4" cy="8.1" r="1" fill={meta.stroke} />
          <circle cx="9.6" cy="8.1" r="1" fill={meta.stroke} />
          <path d="M6.8 10.6 L8 11.5 L9.2 10.6" fill="none" stroke={meta.stroke} strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {wonder === 'thistle' && (
        <g>
          <path d="M8 14.5 L8 9" stroke="#86efac" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M8 12.2 L4.5 11.2 M8 12.2 L11.5 11.2" stroke="#86efac" strokeWidth="1.3" strokeLinecap="round" />
          <path
            d="M8 1.5 L9.4 4.2 L12.3 3.2 L10.8 5.9 L13.5 7.4 L10.6 8.4 L10.8 10.3 L8 9.2 L5.2 10.3 L5.4 8.4 L2.5 7.4 L5.2 5.9 L3.7 3.2 L6.6 4.2 Z"
            fill={meta.fill}
            stroke={meta.stroke}
            strokeWidth="0.95"
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  );
}

export function FarawayBiomeIcon({
  biome,
  showLabel = false,
  count,
  compact = false,
}: {
  biome: FarawayBiome;
  showLabel?: boolean;
  count?: number;
  compact?: boolean;
}) {
  const cfg = FARAWAY_BIOME_META[biome];
  const glyphSize = compact ? 11 : 12;

  if (!showLabel && count === undefined) {
    return (
      <span
        role="img"
        title={cfg.full}
        aria-label={cfg.full}
        style={{ backgroundColor: cfg.bg, borderColor: cfg.border }}
        className={`inline-flex items-center justify-center rounded-md border shadow-sm shrink-0 ${
          compact ? 'w-[18px] h-[18px]' : 'w-5 h-5'
        }`}
      >
        <BiomeGlyph biome={biome} size={glyphSize} />
      </span>
    );
  }

  return (
    <span
      title={count !== undefined ? `${count} ${cfg.full}` : cfg.full}
      style={{ backgroundColor: cfg.bg, borderColor: cfg.border }}
      className={`inline-flex items-center gap-1 rounded-md border text-white font-bold shadow-sm shrink-0 leading-none ${
        compact ? 'px-1 py-0.5 text-[9px]' : 'px-1.5 py-0.5 text-[10px]'
      }`}
    >
      <BiomeGlyph biome={biome} size={glyphSize} />
      {showLabel && <span>{cfg.short}</span>}
      {count !== undefined && <span className="font-mono">{count}</span>}
    </span>
  );
}

export function FarawayWonderIcon({
  wonder,
  count,
  showLabel = false,
  showZero = false,
  compact = false,
}: {
  wonder: FarawayWonder;
  count?: number;
  showLabel?: boolean;
  showZero?: boolean;
  compact?: boolean;
}) {
  if (count !== undefined && count <= 0 && !showZero) return null;
  const meta = FARAWAY_WONDER_META[wonder];
  const isZero = count === 0;
  const glyphSize = compact ? 11 : 12;

  return (
    <span
      role="img"
      title={count !== undefined ? `${count} ${meta.full}` : meta.full}
      aria-label={count !== undefined ? `${count} ${meta.short}` : meta.short}
      className={`inline-flex items-center gap-1 rounded-md border font-bold shadow-sm shrink-0 leading-none ${
        compact ? 'px-1 py-0.5 text-[9px]' : 'px-1.5 py-0.5 text-[10px]'
      } ${meta.badgeClass} ${isZero ? 'opacity-45' : ''}`}
    >
      <WonderGlyph wonder={wonder} size={glyphSize} />
      {count !== undefined && <span className="font-mono">{count}</span>}
      {showLabel && <span>{meta.short}</span>}
    </span>
  );
}

function SpecialGlyph({ kind, size = 12 }: { kind: 'day' | 'night' | 'clue'; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className="shrink-0" aria-hidden="true">
      {kind === 'day' && (
        <g>
          <circle cx="8" cy="8" r="3.3" fill="#fde047" stroke="#fef08a" strokeWidth="0.7" />
          <g stroke="#fde047" strokeWidth="1.35" strokeLinecap="round">
            <line x1="8" y1="1.5" x2="8" y2="3.1" />
            <line x1="8" y1="12.9" x2="8" y2="14.5" />
            <line x1="1.5" y1="8" x2="3.1" y2="8" />
            <line x1="12.9" y1="8" x2="14.5" y2="8" />
            <line x1="3.4" y1="3.4" x2="4.5" y2="4.5" />
            <line x1="11.5" y1="11.5" x2="12.6" y2="12.6" />
            <line x1="12.6" y1="3.4" x2="11.5" y2="4.5" />
            <line x1="4.5" y1="11.5" x2="3.4" y2="12.6" />
          </g>
        </g>
      )}
      {kind === 'night' && (
        <path
          d="M11.6 10.7 A5 5 0 1 1 6.7 2.2 A4 4 0 0 0 11.6 10.7 Z"
          fill="#e0e7ff"
          stroke="#a5b4fc"
          strokeWidth="0.7"
        />
      )}
      {kind === 'clue' && (
        <g>
          <circle cx="8" cy="8" r="6" fill="none" stroke="#67e8f9" strokeWidth="1.3" />
          <polygon points="8,3.2 9.6,8 8,12.8 6.4,8" fill="#fde047" />
          <polygon points="8,3.2 9.6,8 6.4,8" fill="#fb7185" />
        </g>
      )}
    </svg>
  );
}

export function FarawaySpecialIcon({
  kind,
  count,
  showLabel = false,
  compact = false,
}: {
  kind: 'day' | 'night' | 'clue';
  count?: number;
  showLabel?: boolean;
  compact?: boolean;
}) {
  const meta = {
    day: {
      label: 'Day',
      full: 'Daytime card (Sun)',
      classes: 'bg-amber-950/90 text-amber-100 border-amber-400/70',
    },
    night: {
      label: 'Night',
      full: 'Nighttime card (Moon — scores on Night quests)',
      classes: 'bg-indigo-950/95 text-indigo-100 border-indigo-400/60',
    },
    clue: {
      label: 'Clue',
      full: 'Clue icon (+1 Sanctuary card drawn when Sanctuary triggers)',
      classes: 'bg-cyan-950/95 text-cyan-100 border-cyan-400/60',
    },
  }[kind];
  const glyphSize = compact ? 11 : 12;

  if (!showLabel && count === undefined) {
    return (
      <span
        role="img"
        title={meta.full}
        aria-label={meta.full}
        className={`inline-flex items-center justify-center rounded-md border shadow-sm shrink-0 ${meta.classes} ${
          compact ? 'w-[18px] h-[18px]' : 'w-5 h-5'
        }`}
      >
        <SpecialGlyph kind={kind} size={glyphSize} />
      </span>
    );
  }

  return (
    <span
      title={count !== undefined ? `${count} ${meta.full}` : meta.full}
      className={`inline-flex items-center gap-1 rounded-md border font-bold shadow-sm shrink-0 leading-none ${meta.classes} ${
        compact ? 'px-1 py-0.5 text-[9px]' : 'px-1.5 py-0.5 text-[10px]'
      }`}
    >
      <SpecialGlyph kind={kind} size={glyphSize} />
      {showLabel && <span>{meta.label}</span>}
      {count !== undefined && <span className="font-mono">{count}</span>}
    </span>
  );
}

export function SkullSuitBadge({
  kind,
  suit,
  size = 26,
}: {
  kind: 'number' | 'escape' | 'pirate' | 'mermaid' | 'skull_king' | 'tigress';
  suit?: 'parrot' | 'chest' | 'map' | 'jolly_roger';
  size?: number;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className="drop-shadow">
      {kind === 'skull_king' && (
        <g>
          <path d="M6 12 L16 4 L26 12 L24 16 L8 16 Z" fill="#fbbf24" />
          <circle cx="16" cy="21" r="7.5" fill="#f8fafc" />
          <circle cx="13" cy="20" r="1.7" fill="#0f172a" />
          <circle cx="19" cy="20" r="1.7" fill="#0f172a" />
          <path d="M13.5 24.5 L18.5 24.5" stroke="#0f172a" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      )}
      {kind === 'pirate' && (
        <g>
          <path d="M4 17 Q16 6 28 17 L25 22 L7 22 Z" fill="#1e293b" stroke="#fb7185" strokeWidth="1.5" />
          <circle cx="16" cy="16" r="3" fill="#f8fafc" />
          <path d="M10 25 L22 25" stroke="#fb7185" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}
      {kind === 'mermaid' && (
        <g>
          <path d="M16 4 Q24 12 20 21 Q16 26 12 21 Q8 12 16 4 Z" fill="#22d3ee" />
          <path d="M16 22 L9 29 L16 26 L23 29 Z" fill="#67e8f9" />
          <circle cx="16" cy="11" r="2.2" fill="#fef08a" />
        </g>
      )}
      {kind === 'tigress' && (
        <g stroke="#fde047" strokeWidth="2.4" strokeLinecap="round">
          <line x1="7" y1="25" x2="25" y2="7" />
          <line x1="25" y1="25" x2="7" y2="7" />
          <circle cx="16" cy="16" r="3.5" fill="#ea580c" stroke="#fed7aa" strokeWidth="1.5" />
        </g>
      )}
      {kind === 'escape' && (
        <g>
          <line x1="9" y1="5" x2="9" y2="27" stroke="#cbd5e1" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M10 6 L25 9 L22 17 L10 15 Z" fill="#f8fafc" />
        </g>
      )}
      {kind === 'number' && suit === 'parrot' && (
        <g>
          <path d="M10 25 Q10 10 20 7 Q24 12 20 18 L22 26 Z" fill="#34d399" />
          <polygon points="20,9 26,11 21,14" fill="#fbbf24" />
          <circle cx="18" cy="11" r="1.4" fill="#064e3b" />
        </g>
      )}
      {kind === 'number' && suit === 'chest' && (
        <g>
          <rect x="6" y="13" width="20" height="12" rx="2.5" fill="#b45309" stroke="#fde047" strokeWidth="1.6" />
          <path d="M6 13 Q16 6 26 13" fill="#d97706" stroke="#fde047" strokeWidth="1.6" />
          <rect x="14" y="14" width="4" height="5" rx="1" fill="#fde047" />
        </g>
      )}
      {kind === 'number' && suit === 'map' && (
        <g>
          <rect x="6" y="7" width="20" height="18" rx="3" fill="#f3e8ff" stroke="#c084fc" strokeWidth="1.6" />
          <path d="M10 13 Q16 10 22 19" fill="none" stroke="#9333ea" strokeWidth="2" strokeDasharray="3 2" />
          <path d="M19 18 L23 22 M23 18 L19 22" stroke="#e11d48" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}
      {kind === 'number' && suit === 'jolly_roger' && (
        <g>
          <circle cx="16" cy="14" r="7.5" fill="#f8fafc" />
          <circle cx="13" cy="13.5" r="1.7" fill="#0f172a" />
          <circle cx="19" cy="13.5" r="1.7" fill="#0f172a" />
          <line x1="8" y1="26" x2="24" y2="21" stroke="#cbd5e1" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="24" y1="26" x2="8" y2="21" stroke="#cbd5e1" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

export function ArtFrameIcon({
  exhibition,
  isCritique = false,
  size = 24,
}: {
  exhibition: 'portraits' | 'landscapes' | 'still_life' | 'sculptures' | 'mythology';
  isCritique?: boolean;
  size?: number;
}) {
  const frameColor = isCritique ? '#fb7185' : '#fbbf24';
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" className="shrink-0">
      <rect x="3" y="3" width="22" height="22" rx="3" fill="#0f172a" stroke={frameColor} strokeWidth="2.2" />
      {exhibition === 'portraits' && (
        <g fill="#fda4af">
          <circle cx="14" cy="11" r="3.5" />
          <path d="M8 22 Q14 15 20 22" />
        </g>
      )}
      {exhibition === 'landscapes' && (
        <g>
          <circle cx="18" cy="9" r="2.2" fill="#fde047" />
          <path d="M6 21 L12 12 L16 17 L19 14 L22 21 Z" fill="#34d399" />
        </g>
      )}
      {exhibition === 'still_life' && (
        <g>
          <ellipse cx="14" cy="17" rx="5.5" ry="4" fill="#f59e0b" />
          <circle cx="12" cy="13" r="2.2" fill="#fb7185" />
          <circle cx="16.5" cy="13.5" r="2" fill="#a3e635" />
        </g>
      )}
      {exhibition === 'sculptures' && (
        <g fill="#67e8f9">
          <rect x="10" y="18" width="8" height="3.5" rx="1" />
          <path d="M11 18 L12 10 L16 10 L17 18 Z" />
          <circle cx="14" cy="8" r="2.5" />
        </g>
      )}
      {exhibition === 'mythology' && (
        <g fill="#c4b5fd">
          <polygon points="14,6 21,11 7,11" />
          <rect x="8.5" y="11.5" width="2.2" height="8" />
          <rect x="13" y="11.5" width="2.2" height="8" />
          <rect x="17.5" y="11.5" width="2.2" height="8" />
          <rect x="7" y="19.5" width="14" height="2" />
        </g>
      )}
    </svg>
  );
}
