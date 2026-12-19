import React, { useState } from 'react';
import { Dices, KeyRound, Sparkles, UserPlus } from 'lucide-react';
import { api, type StoredSession } from '../lib/api';

const AVATARS = ['🦊', '🦉', '🦜', '🐻', '🏴‍☠️', '🌙', '🎨', '🦁', '🐼', '🐢', '🐝', '🦄'];
const COLORS = ['#f59e0b', '#3b82f6', '#10b981', '#8b5cf6', '#ec4899', '#ef4444', '#06b6d4', '#84cc16'];

interface NamePromptProps {
  title?: string;
  subtitle?: string;
  onComplete: (session: StoredSession) => void;
}

export function NamePrompt({
  title = 'Pull up a chair at MeepleTable',
  subtitle = 'Zero sign-up — pick a seat badge, create a room, or share a 6-letter code with friends.',
  onComplete,
}: NamePromptProps) {
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(AVATARS[0]!);
  const [color, setColor] = useState(COLORS[0]!);
  const [showRecover, setShowRecover] = useState(false);
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter a nickname your friends will recognize.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const session = await api.createGuest({ name: name.trim(), avatar, color });
      onComplete(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start session');
    } finally {
      setBusy(false);
    }
  };

  const submitRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const session = await api.recoverGuest(pin.trim().toUpperCase());
      onComplete(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid recovery PIN');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen table-club-lounge flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-[#141519]/94 backdrop-blur-md border border-white/[0.10] p-6 shadow-2xl space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-white/[0.06] border border-white/[0.12] flex items-center justify-center text-[#d4b982] shrink-0">
            <Dices className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-zinc-100">
              {title}
            </h1>
            <p className="text-xs text-zinc-400 leading-relaxed">{subtitle}</p>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/35 border border-white/[0.08] p-1">
          <button
            type="button"
            onClick={() => {
              setShowRecover(false);
              setError(null);
            }}
            className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              !showRecover
                ? 'bg-[#f2ede2] text-[#121316]'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            New Seat
          </button>
          <button
            type="button"
            onClick={() => {
              setShowRecover(true);
              setError(null);
            }}
            className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              showRecover
                ? 'bg-[#f2ede2] text-[#121316]'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            Restore PIN
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-sm text-rose-200">
            {error}
          </div>
        )}

        {!showRecover ? (
          <form onSubmit={submitGuest} className="space-y-4">
            {/* Live Seat Badge Preview */}
            <div className="rounded-2xl bg-black/30 border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-1 h-7 rounded-full shrink-0 opacity-85" style={{ backgroundColor: color }} />
                <span className="text-2xl leading-none">{avatar}</span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-zinc-100 truncate">
                    {name.trim() || 'Your Table Name'}
                  </div>
                  <div className="text-[10px] text-zinc-500">Live Player Badge</div>
                </div>
              </div>
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.10] text-emerald-300">
                Ready
              </span>
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-400 mb-1.5">
                Display Name
              </label>
              <input
                type="text"
                maxLength={24}
                autoFocus
                placeholder="e.g. Anirudh"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl bg-[#0b0c0f] border border-white/[0.10] px-4 py-2.5 text-base text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-white/30"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-400 mb-1.5">
                Table Avatar
              </label>
              <div className="grid grid-cols-6 gap-1.5">
                {AVATARS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setAvatar(em)}
                    className={`h-10 rounded-xl text-xl flex items-center justify-center transition cursor-pointer ${
                      avatar === em
                        ? 'bg-white/[0.12] border border-[#d4b982]/70 scale-105'
                        : 'bg-[#0b0c0f] border border-white/[0.08] hover:border-white/20'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-400 mb-1.5">
                Player Color
              </label>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    style={{ backgroundColor: c }}
                    className={`w-7 h-7 rounded-full transition cursor-pointer ${
                      color === c
                        ? 'ring-2 ring-white ring-offset-2 ring-offset-[#141519] scale-110'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                    aria-label={`Color ${c}`}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full h-11 rounded-xl bg-[#f2ede2] hover:bg-white active:scale-[0.99] text-[#121316] font-semibold text-sm flex items-center justify-center gap-2 transition shadow disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {busy ? 'Setting up seat...' : 'Enter Table'}
            </button>
          </form>
        ) : (
          <form onSubmit={submitRecover} className="space-y-4">
            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-400 mb-1.5">
                6-Character Recovery PIN
              </label>
              <input
                type="text"
                maxLength={6}
                autoFocus
                placeholder="e.g. K7M2XP"
                value={pin}
                onChange={(e) => setPin(e.target.value.toUpperCase())}
                className="w-full rounded-xl bg-[#0b0c0f] border border-white/[0.10] px-4 py-3 text-center tracking-[0.25em] font-mono text-lg text-zinc-100 focus:outline-none focus:border-white/30"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full h-11 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-sm transition shadow disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Restoring...' : 'Restore My Session'}
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={() => {
            setShowRecover((s) => !s);
            setError(null);
          }}
          className="w-full py-1.5 text-xs text-zinc-500 hover:text-zinc-300 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <KeyRound className="w-3.5 h-3.5" />
          {showRecover ? 'Back to new guest setup' : 'Switching devices? Restore with Recovery PIN'}
        </button>
      </div>
    </div>
  );
}
