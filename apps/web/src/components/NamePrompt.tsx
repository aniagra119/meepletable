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
      <div className="w-full max-w-md rounded-3xl bg-[#160e09]/92 backdrop-blur-md border border-amber-200/15 p-6 shadow-2xl space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400/25 to-amber-600/15 border border-amber-400/45 flex items-center justify-center text-amber-300 shadow-lg shrink-0">
            <Dices className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-xl font-black tracking-tight text-amber-50">
              {title}
            </h1>
            <p className="text-xs text-amber-100/70 leading-relaxed">{subtitle}</p>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-black/35 border border-white/10 p-1">
          <button
            type="button"
            onClick={() => {
              setShowRecover(false);
              setError(null);
            }}
            className={`h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              !showRecover
                ? 'bg-amber-400 text-slate-950 shadow'
                : 'text-amber-100/75 hover:text-white'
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
            className={`h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              showRecover
                ? 'bg-sky-400 text-slate-950 shadow'
                : 'text-amber-100/75 hover:text-white'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            Restore PIN
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-sm text-rose-200">
            {error}
          </div>
        )}

        {!showRecover ? (
          <form onSubmit={submitGuest} className="space-y-4">
            {/* Live Seat Badge Preview */}
            <div className="rounded-2xl bg-black/35 border border-amber-200/15 px-3.5 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-1.5 h-7 rounded-full shrink-0" style={{ backgroundColor: color }} />
                <span className="text-2xl leading-none">{avatar}</span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-amber-50 truncate">
                    {name.trim() || 'Your Table Name'}
                  </div>
                  <div className="text-[10px] text-amber-200/60">Live Player Badge</div>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300">
                Ready
              </span>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-amber-200/70 mb-1.5">
                Display Name
              </label>
              <input
                type="text"
                maxLength={24}
                autoFocus
                placeholder="e.g. Anirudh"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl bg-[#0d0805] border border-amber-200/20 px-4 py-2.5 text-base text-white placeholder:text-amber-100/35 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-amber-200/70 mb-1.5">
                Table Avatar
              </label>
              <div className="grid grid-cols-6 gap-1.5">
                {AVATARS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setAvatar(em)}
                    className={`h-10 rounded-xl text-xl flex items-center justify-center transition ${
                      avatar === em
                        ? 'bg-amber-400/20 border-2 border-amber-400 scale-105 shadow'
                        : 'bg-[#0d0805] border border-white/10 hover:border-amber-200/35'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-amber-200/70 mb-1.5">
                Player Color
              </label>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    style={{ backgroundColor: c }}
                    className={`w-7 h-7 rounded-full transition ${
                      color === c
                        ? 'ring-2 ring-white ring-offset-2 ring-offset-[#160e09] scale-110'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                    aria-label={`Color ${c}`}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full h-12 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 active:scale-[0.99] text-slate-950 font-black text-base flex items-center justify-center gap-2 transition shadow-lg disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {busy ? 'Setting up seat...' : 'Enter Table'}
            </button>
          </form>
        ) : (
          <form onSubmit={submitRecover} className="space-y-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-amber-200/70 mb-1.5">
                6-Character Recovery PIN
              </label>
              <input
                type="text"
                maxLength={6}
                autoFocus
                placeholder="e.g. K7M2XP"
                value={pin}
                onChange={(e) => setPin(e.target.value.toUpperCase())}
                className="w-full rounded-xl bg-[#0d0805] border border-amber-200/20 px-4 py-3 text-center tracking-[0.25em] font-mono text-lg text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full h-12 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-black text-base transition shadow-lg disabled:opacity-50"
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
          className="w-full py-1.5 text-xs text-amber-200/65 hover:text-amber-100 flex items-center justify-center gap-1.5"
        >
          <KeyRound className="w-3.5 h-3.5" />
          {showRecover ? 'Back to new guest setup' : 'Switching devices? Restore with Recovery PIN'}
        </button>
      </div>
    </div>
  );
}
