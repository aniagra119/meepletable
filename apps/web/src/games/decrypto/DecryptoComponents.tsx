import React, { useState } from 'react';
import { Eye, EyeOff, Lock, RotateCcw } from 'lucide-react';
import { playDialClick } from '../../lib/sound';

export type TeamId = 'white' | 'black';
export type CodeTriple = [number, number, number];

export interface DecryptoRoundRecord {
  round: number;
  encryptorId: string;
  clues: [string, string, string];
  code: CodeTriple;
  decryptGuess: CodeTriple | null;
  decryptCorrect: boolean | null;
  interceptGuess: CodeTriple | null;
  interceptCorrect: boolean | null;
}

export interface DecryptoTeamView {
  id: TeamId;
  name: string;
  keywords: [string, string, string, string] | null;
  playerIds: string[];
  currentEncryptorId: string;
  interceptions: number;
  miscommunications: number;
  currentCode: CodeTriple | null;
  hasSubmittedClues: boolean;
  pendingClues: [string, string, string] | null;
  hasSubmittedDecrypt: boolean;
  pendingDecrypt: CodeTriple | null;
  hasSubmittedIntercept: boolean;
  pendingIntercept: CodeTriple | null;
  history: DecryptoRoundRecord[];
  clueColumns: [string[], string[], string[], string[]];
}

export interface DecryptoPlayerView {
  id: string;
  name: string;
  avatar: string;
  color: string;
  team: TeamId;
}

export interface DecryptoView {
  players: DecryptoPlayerView[];
  viewerTeam: TeamId | null;
  teams: Record<TeamId, DecryptoTeamView>;
  roundNumber: number;
  maxRounds: number;
  phase: 'ENCRYPT' | 'GUESS' | 'ROUND_RESULT' | 'GAME_OVER';
  activePlayerIds: string[];
  roundSummaryText: string | null;
}

export type DecryptoAction =
  | { type: 'SUBMIT_CLUES'; clues: [string, string, string] }
  | { type: 'SUBMIT_DECRYPT'; guess: CodeTriple }
  | { type: 'SUBMIT_INTERCEPT'; guess: CodeTriple }
  | { type: 'NEXT_ROUND' };

export function TokenTray({
  interceptions,
  miscommunications,
  isBlackAgency,
}: {
  interceptions: number;
  miscommunications: number;
  isBlackAgency?: boolean;
}) {
  const socketBg = isBlackAgency
    ? 'bg-black/45 border-white/15'
    : 'bg-black/15 border-amber-950/20';

  return (
    <div className="flex items-center gap-3">
      {/* Interceptions (2 to Win) */}
      <div className="flex items-center gap-1" title={`Interceptions: ${interceptions}/2 (2 wins)`}>
        <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-emerald-400 mr-0.5">
          INT
        </span>
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className={`w-6 h-6 rounded-full border flex items-center justify-center overflow-hidden ${socketBg}`}
          >
            {idx < interceptions ? (
              <img
                src="/art/decrypto/token-intercept.webp"
                alt="Interception token"
                className="w-full h-full object-cover animate-cube-pop"
               loading="lazy" decoding="async"/>
            ) : (
              <span className="w-2 h-2 rounded-full bg-emerald-400/20" />
            )}
          </div>
        ))}
      </div>

      {/* Miscommunications (2 to Lose) */}
      <div
        className="flex items-center gap-1"
        title={`Miscommunications: ${miscommunications}/2 (2 loses)`}
      >
        <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-rose-400 mr-0.5">
          MIS
        </span>
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className={`w-6 h-6 rounded-full border flex items-center justify-center overflow-hidden ${socketBg}`}
          >
            {idx < miscommunications ? (
              <img
                src="/art/decrypto/token-miscomm.webp"
                alt="Miscommunication token"
                className="w-full h-full object-cover animate-cube-pop"
               loading="lazy" decoding="async"/>
            ) : (
              <span className="w-2 h-2 rounded-full bg-rose-400/20" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function KeywordVisorCard({
  index,
  word,
  pastClues,
  shielded,
}: {
  index: number;
  word: string;
  pastClues: string[];
  shielded: boolean;
}) {
  const [localFlipped, setLocalFlipped] = useState(false);
  // When shielded=true (Privacy Hide), card shows back by default unless user clicks to peek
  const showBack = shielded ? !localFlipped : localFlipped;

  const toggleFlip = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
    playDialClick();
    setLocalFlipped((f) => !f);
  };

  return (
    <div
      onContextMenu={toggleFlip}
      className="card-3d-scene relative h-[96px] select-none cursor-pointer"
    >
      <div className={`card-3d-inner ${showBack ? 'is-flipped' : ''}`}>
        {/* FRONT: Retro analog red-visor slot */}
        <div className="card-3d-face rounded-xl bg-[#f4ebd8] text-[#1e1610] border-2 border-[#b9443f] shadow-md flex flex-col justify-between overflow-hidden">
          <button
            type="button"
            onClick={toggleFlip}
            className="w-full h-full p-2.5 flex flex-col justify-between text-left focus:outline-none cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="px-1.5 py-0.5 rounded bg-[#9e2a2b] text-[#fdf7eb] font-mono font-extrabold text-[10px] tracking-wider">
                KEY #{index + 1}
              </span>
              <span className="text-[10px] font-mono text-[#6a5743]">
                {pastClues.length} cue{pastClues.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="font-mono font-black text-sm sm:text-base tracking-widest text-center text-[#1a120b] truncate">
              {word}
            </div>

            <div className="flex items-center justify-between text-[9px] text-[#78634d]">
              <span className="truncate">Tap to view clue history</span>
              <span className="font-bold text-[#9e2a2b]">↻</span>
            </div>
          </button>
        </div>

        {/* BACK: Classified shield OR past clue ledger */}
        <div
          onClick={toggleFlip}
          className="card-3d-back rounded-xl border-2 border-[#8c6b47] overflow-hidden shadow-lg relative flex flex-col justify-between p-2.5 text-[#f6edd8]"
        >
          <img
            src="/art/decrypto/card-back-classified.webp"
            alt="Classified card back"
            className="absolute inset-0 w-full h-full object-cover"
           loading="lazy" decoding="async"/>
          <div className="absolute inset-0 bg-[#181410]/82" />

          <div className="relative z-10 flex items-center justify-between text-[10px]">
            <span className="font-mono font-bold text-amber-300 flex items-center gap-1">
              <Lock className="w-3 h-3" />
              {shielded ? `KEY #${index + 1} SHIELDED` : `KEY #${index + 1} HISTORY`}
            </span>
            {shielded ? <Eye className="w-3.5 h-3.5 text-amber-200" /> : <EyeOff className="w-3.5 h-3.5 text-amber-200" />}
          </div>

          <div className="relative z-10 flex-1 flex items-center justify-center text-center px-1">
            {shielded ? (
              <span className="font-mono text-[11px] font-bold tracking-widest text-rose-300 uppercase">
                Top Secret — Tap to Peek
              </span>
            ) : pastClues.length === 0 ? (
              <span className="text-[10px] text-amber-100/75 italic">No clues transmitted yet</span>
            ) : (
              <div className="flex flex-wrap gap-1 justify-center">
                {pastClues.map((c, ci) => (
                  <span
                    key={ci}
                    className="px-1.5 py-0.5 rounded bg-amber-100/15 border border-amber-200/25 font-mono text-[10px] text-amber-100"
                  >
                    {c}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function TactileCodePicker({
  clues,
  value,
  onChange,
  slotLabels,
  accent,
  disabled,
  onSubmit,
  submitLabel,
}: {
  clues: [string, string, string];
  value: number[];
  onChange: (next: number[]) => void;
  slotLabels?: [string, string, string, string] | null;
  accent: 'decrypt' | 'intercept';
  disabled?: boolean;
  onSubmit: () => void;
  submitLabel: string;
}) {
  const toggleDigit = (d: number) => {
    playDialClick();
    if (value.includes(d)) {
      onChange(value.filter((x) => x !== d));
    } else if (value.length < 3) {
      onChange([...value, d]);
    }
  };

  const isDecrypt = accent === 'decrypt';

  return (
    <div className="space-y-3">
      {/* 3 clue slots paired cleanly with the digits picked */}
      <div className="grid grid-cols-3 gap-2">
        {clues.map((clue, idx) => {
          const picked = value[idx];
          const mappedWord = picked && slotLabels ? slotLabels[picked - 1] : null;
          return (
            <div
              key={idx}
              className="rounded-xl bg-[#f4ebd8] text-[#1f1710] border-2 border-[#b9a278] p-2 text-center shadow-sm flex flex-col justify-between min-h-[76px]"
            >
              <div className="text-[9px] font-mono font-bold uppercase text-[#755f44]">
                Clue {idx + 1}
              </div>
              <div className="font-mono font-extrabold text-xs sm:text-sm text-[#17100a] break-words leading-tight my-0.5">
                {clue}
              </div>
              <div
                className={`text-[10px] font-mono font-bold rounded px-1 py-0.5 truncate ${
                  picked
                    ? isDecrypt
                      ? 'bg-emerald-700 text-white'
                      : 'bg-rose-700 text-white'
                    : 'bg-[#e3d4b7] text-[#6d5940]'
                }`}
              >
                {picked ? `#${picked}${mappedWord ? ` · ${mappedWord}` : ''}` : '?'}
              </div>
            </div>
          );
        })}
      </div>

      {/* 4 Mechanical Keypad Keys + Clear */}
      <div className="flex items-center gap-2">
        <div className="flex-1 grid grid-cols-4 gap-1.5">
          {[1, 2, 3, 4].map((d) => {
            const order = value.indexOf(d);
            return (
              <button
                key={d}
                type="button"
                disabled={disabled}
                onClick={() => toggleDigit(d)}
                className={`h-11 rounded-xl font-mono font-black text-base relative border-2 transition cursor-pointer disabled:opacity-45 ${
                  order >= 0
                    ? isDecrypt
                      ? 'bg-emerald-600 border-emerald-300 text-white shadow-md'
                      : 'bg-rose-600 border-rose-300 text-white shadow-md'
                    : 'bg-[#1a2228] border-[#3d4c56] text-amber-100 hover:border-amber-400/70'
                }`}
              >
                <span>{d}</span>
                {order >= 0 && (
                  <span className="absolute top-0.5 right-1 text-[9px] font-mono opacity-90">
                    C{order + 1}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={disabled || value.length === 0}
          onClick={() => {
            playDialClick();
            onChange([]);
          }}
          title="Clear code digits"
          aria-label="Clear code digits"
          className="h-11 w-11 rounded-xl bg-[#1a2228] border border-[#3d4c56] text-amber-100/80 hover:text-white flex items-center justify-center disabled:opacity-35 shrink-0"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      <button
        type="button"
        disabled={disabled || value.length !== 3}
        onClick={onSubmit}
        className={`w-full h-10 rounded-xl font-extrabold text-xs tracking-wide shadow-md transition disabled:opacity-40 cursor-pointer disabled:cursor-default ${
          isDecrypt
            ? 'bg-emerald-500 hover:bg-emerald-400 text-[#051d13]'
            : 'bg-rose-500 hover:bg-rose-400 text-white'
        }`}
      >
        {submitLabel}
      </button>
    </div>
  );
}
