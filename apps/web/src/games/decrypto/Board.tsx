import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Eye, EyeOff, Lock, Radio, ShieldAlert } from 'lucide-react';
import type { GameBoardProps } from '../types';
import {
  KeywordVisorCard,
  TactileCodePicker,
  TokenTray,
  type CodeTriple,
  type DecryptoAction,
  type DecryptoView,
  type TeamId,
} from './DecryptoComponents';
import { playRadioReveal, playTeletypeSend } from '../../lib/sound';

export function DecryptoBoard({
  view,
  viewerId,
  isYourTurn,
  hintsEnabled,
  onAction,
}: GameBoardProps<DecryptoView>) {
  const [shieldAll, setShieldAll] = useState(false);
  const [showPastRounds, setShowPastRounds] = useState(false);
  const [clues, setClues] = useState<[string, string, string]>(['', '', '']);
  const [decryptPick, setDecryptPick] = useState<number[]>([]);
  const [interceptPick, setInterceptPick] = useState<number[]>([]);

  const myTeamId: TeamId = view.viewerTeam ?? 'white';
  const oppTeamId: TeamId = myTeamId === 'white' ? 'black' : 'white';
  const myTeam = view.teams[myTeamId];
  const oppTeam = view.teams[oppTeamId];
  const isEncryptor = viewerId !== null && viewerId === myTeam.currentEncryptorId;

  // Persist private hypothesis notes against opponent's 4 columns in sessionStorage
  const notesStorageKey = `decrypto_notes_${oppTeamId}_${view.players.map((p) => p.id).join('_')}`;
  const [oppNotes, setOppNotes] = useState<[string, string, string, string]>(() => {
    try {
      const saved = sessionStorage.getItem(notesStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as unknown;
        if (Array.isArray(parsed) && parsed.length === 4) {
          return [
            String(parsed[0] ?? ''),
            String(parsed[1] ?? ''),
            String(parsed[2] ?? ''),
            String(parsed[3] ?? ''),
          ];
        }
      }
    } catch {
      // ignore storage failure
    }
    return ['', '', '', ''];
  });

  const updateOppNote = (colIdx: number, val: string) => {
    const next: [string, string, string, string] = [...oppNotes] as [string, string, string, string];
    next[colIdx] = val;
    setOppNotes(next);
    try {
      sessionStorage.setItem(notesStorageKey, JSON.stringify(next));
    } catch {
      // ignore storage failure
    }
  };

  // Play analog radio chime when round resolves
  const prevPhaseRef = useRef(view.phase);
  useEffect(() => {
    if (view.phase === 'ROUND_RESULT' && prevPhaseRef.current !== 'ROUND_RESULT') {
      playRadioReveal();
    }
    prevPhaseRef.current = view.phase;
  }, [view.phase]);

  // Clear local pickers on new round
  useEffect(() => {
    setClues(['', '', '']);
    setDecryptPick([]);
    setInterceptPick([]);
  }, [view.roundNumber]);

  const clueValidationError = useMemo(() => {
    const filled = clues.map((c) => c.trim()).filter(Boolean);
    if (filled.length === 0) return null;
    const upperFilled = filled.map((c) => c.toUpperCase());
    if (new Set(upperFilled).size !== upperFilled.length) {
      return 'Each clue this round must be distinct.';
    }
    if (myTeam.keywords) {
      const kwSet = new Set(myTeam.keywords.map((k) => k.toUpperCase()));
      const hit = upperFilled.find((c) => kwSet.has(c));
      if (hit) return `Clue "${hit}" cannot match one of your secret keywords.`;
    }
    const priorClues = new Set(
      myTeam.history.flatMap((rec) => rec.clues.map((c) => c.trim().toUpperCase())),
    );
    const reused = upperFilled.find((c) => priorClues.has(c));
    if (reused) return `Clue "${reused}" was already used in an earlier round.`;
    return null;
  }, [clues, myTeam.keywords, myTeam.history]);

  const submit = (action: DecryptoAction) => {
    playTeletypeSend();
    onAction(action);
  };

  const latestWhiteRec = view.teams.white.history[view.teams.white.history.length - 1];
  const latestBlackRec = view.teams.black.history[view.teams.black.history.length - 1];

  return (
    <div className="max-w-[1220px] mx-auto px-2.5 sm:px-4 pt-2.5 pb-8 space-y-3 text-slate-100">
      {/* 1. DUAL-TEAM AGENCY TURN MANAGER (4-8 PLAYERS) */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-2.5" aria-label="Agency Turn Manager">
        {(['white', 'black'] as TeamId[]).map((tid) => {
          const team = view.teams[tid];
          const isMine = view.viewerTeam === tid;
          const isWhite = tid === 'white';

          return (
            <div
              key={tid}
              className={`rounded-2xl border-2 px-3 py-2.5 shadow-lg space-y-2 ${
                isWhite
                  ? 'bg-[#e7dfd0]/95 text-[#1f1710] border-[#d4c3a3]'
                  : 'bg-[#192026]/95 text-slate-100 border-[#384752]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full border ${
                      isWhite ? 'bg-white border-amber-700' : 'bg-[#0f1316] border-slate-300'
                    }`}
                  />
                  <span className="font-display font-bold text-sm">{team.name}</span>
                  {isMine && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-wider ${
                        isWhite ? 'bg-emerald-700 text-white' : 'bg-emerald-500 text-[#052014]'
                      }`}
                    >
                      Your Agency
                    </span>
                  )}
                </div>

                <TokenTray
                  interceptions={team.interceptions}
                  miscommunications={team.miscommunications}
                  isBlackAgency={!isWhite}
                />
              </div>

              {/* Agent Roster Chips (scales cleanly 2..4 agents per team) */}
              <div className="flex flex-wrap gap-1.5">
                {team.playerIds.map((pid) => {
                  const p = view.players.find((pl) => pl.id === pid);
                  if (!p) return null;
                  const isEnc = pid === team.currentEncryptorId;
                  const isActive = view.activePlayerIds.includes(pid) && view.phase !== 'GAME_OVER';
                  const statusLabel =
                    view.phase === 'ENCRYPT'
                      ? isEnc
                        ? team.hasSubmittedClues
                          ? 'Clues ✓'
                          : 'Encrypting…'
                        : 'Standby'
                      : view.phase === 'GUESS'
                        ? isEnc
                          ? view.roundNumber >= 2
                            ? team.hasSubmittedIntercept
                              ? 'Intercept ✓'
                              : 'Encryptor'
                            : 'Encryptor'
                          : team.hasSubmittedDecrypt && (view.roundNumber < 2 || team.hasSubmittedIntercept)
                            ? 'Locked ✓'
                            : 'Decoding…'
                        : isEnc
                          ? 'Encryptor'
                          : 'Agent';

                  return (
                    <div
                      key={pid}
                      className={`px-2 py-1 rounded-xl border text-[11px] flex items-center gap-1.5 ${
                        isActive
                          ? isWhite
                            ? 'bg-amber-200/80 border-amber-600 text-[#221709] font-bold animate-turn-pulse'
                            : 'bg-amber-400/20 border-amber-400 text-amber-100 font-bold animate-turn-pulse'
                          : isWhite
                            ? 'bg-[#dfd4bf]/75 border-[#bfa87e] text-[#453728]'
                            : 'bg-[#101519]/80 border-[#2e3b45] text-slate-300'
                      }`}
                    >
                      <span>{p.avatar}</span>
                      <span className="truncate max-w-[92px]">
                        {p.name}
                        {pid === viewerId ? ' (You)' : ''}
                      </span>
                      {isEnc && (
                        <span
                          title="Current Encryptor"
                          className={`px-1 py-0.2 rounded text-[8.5px] font-mono font-extrabold ${
                            isWhite ? 'bg-[#9e2a2b] text-white' : 'bg-amber-500 text-[#1d1305]'
                          }`}
                        >
                          ENC
                        </span>
                      )}
                      <span className="text-[9.5px] font-mono opacity-80">{statusLabel}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>

      {/* 2. SECRET CIPHER VISOR (OWN KEYWORDS — OR BOTH REVEALED AT GAME_OVER) */}
      {view.phase === 'GAME_OVER' ? (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          {(['white', 'black'] as TeamId[]).map((tid) => {
            const team = view.teams[tid];
            return (
              <div
                key={tid}
                className={`rounded-2xl border-2 p-3 space-y-2 shadow-xl ${
                  tid === 'white'
                    ? 'decrypto-visor-white border-[#cbb998] text-[#1d150e]'
                    : 'decrypto-visor-black border-[#3c4d59] text-slate-100'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider">
                  <span>{team.name} Keywords Revealed</span>
                  <span className="font-mono text-[10px]">
                    {team.interceptions} INT · {team.miscommunications} MIS
                  </span>
                </div>
                {team.keywords && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {team.keywords.map((w, idx) => (
                      <KeywordVisorCard
                        key={idx}
                        index={idx}
                        word={w}
                        pastClues={team.clueColumns[idx]!}
                        shielded={false}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      ) : (
        myTeam.keywords && (
          <section
            className={`rounded-2xl border-2 p-3 space-y-2 shadow-xl ${
              myTeamId === 'white'
                ? 'decrypto-visor-white border-[#cbb998] text-[#1f1710]'
                : 'decrypto-visor-black border-[#3c4d59] text-slate-100'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                <Lock className="w-3.5 h-3.5 text-rose-500" />
                <span>{myTeam.name} Secret Cipher Visor</span>
                <span className="hidden sm:inline font-normal normal-case opacity-75">
                  · Tap any keyword card to check prior clues
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShieldAll((s) => !s)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition ${
                  myTeamId === 'white'
                    ? 'bg-[#dfd4bf] border-[#b79f77] text-[#281e13] hover:bg-[#d5c6ac]'
                    : 'bg-black/45 border-white/20 text-amber-100 hover:bg-black/65'
                }`}
              >
                {shieldAll ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{shieldAll ? 'Reveal All' : 'Hide All Shield'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {myTeam.keywords.map((w, idx) => (
                <KeywordVisorCard
                  key={`${idx}-${shieldAll ? 'h' : 'v'}`}
                  index={idx}
                  word={w}
                  pastClues={myTeam.clueColumns[idx]!}
                  shielded={shieldAll}
                />
              ))}
            </div>
          </section>
        )
      )}

      {/* 3. ACTIVE PHASE COMMAND CONSOLE */}
      {view.phase === 'ENCRYPT' && (
        <section className="rounded-2xl bg-[#161c21]/95 border-2 border-amber-400/45 p-3.5 sm:p-4 space-y-3 shadow-xl">
          {isEncryptor && !myTeam.hasSubmittedClues && myTeam.currentCode ? (
            <>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <div className="font-display font-bold text-base text-amber-300 flex items-center gap-2">
                    <Radio className="w-4 h-4" />
                    <span>Encryptor Console — Round {view.roundNumber}</span>
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Write 3 distinct clues (neither matching your secret keywords) matching your code order below.
                  </p>
                </div>

                {/* Secret Code Punch-Card */}
                <div className="rounded-xl bg-[#f4ebd8] text-[#1a120b] border-2 border-amber-500 px-3.5 py-1.5 text-center shadow-md">
                  <div className="text-[9px] font-mono font-extrabold uppercase tracking-wider text-rose-800">
                    Secret Code Card
                  </div>
                  <div className="font-mono font-black text-xl tracking-[0.22em]">
                    {myTeam.currentCode.join('·')}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {myTeam.currentCode.map((digit, idx) => {
                  const targetWord = myTeam.keywords?.[digit - 1] ?? `Word #${digit}`;
                  const priorForDigit = myTeam.clueColumns[digit - 1] ?? [];
                  return (
                    <div
                      key={idx}
                      className="rounded-xl bg-[#0e1317] border border-[#2f3c46] p-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-bold text-amber-300">
                          Clue {idx + 1} → #{digit}
                        </span>
                        <span className="font-mono font-extrabold text-emerald-300 text-[11px]">
                          {targetWord}
                        </span>
                      </div>
                      <input
                        type="text"
                        maxLength={40}
                        placeholder={`Clue for ${targetWord}…`}
                        value={clues[idx]}
                        onChange={(e) => {
                          const next: [string, string, string] = [...clues] as [string, string, string];
                          next[idx] = e.target.value;
                          setClues(next);
                        }}
                        className="w-full h-10 rounded-lg bg-[#f6efe0] text-[#1a120b] placeholder:text-[#86755d] border border-[#cbb792] px-2.5 font-mono font-bold text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                      />
                      {hintsEnabled && (
                        <div className="text-[10px] text-slate-400 truncate">
                          {priorForDigit.length > 0
                            ? `Prior #${digit}: ${priorForDigit.join(', ')}`
                            : `No prior clues for #${digit} yet`}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {clueValidationError && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-400/50 px-3 py-2 text-xs text-rose-200 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>{clueValidationError}</span>
                </div>
              )}

              <button
                type="button"
                disabled={
                  !isYourTurn ||
                  clues.some((c) => !c.trim()) ||
                  Boolean(clueValidationError)
                }
                onClick={() => {
                  submit({
                    type: 'SUBMIT_CLUES',
                    clues: [clues[0].trim(), clues[1].trim(), clues[2].trim()],
                  });
                  setClues(['', '', '']);
                }}
                className="w-full h-11 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-[#1b1008] font-extrabold text-sm shadow-md transition cursor-pointer disabled:cursor-default"
              >
                Transmit 3 Clues
              </button>
            </>
          ) : (
            <div className="py-4 text-center space-y-1.5">
              <div className="font-display font-bold text-sm text-amber-200">
                {myTeam.hasSubmittedClues
                  ? 'Your Agency Transmitted — Awaiting Rival Encryptor'
                  : 'Encryptors Are Composing Clues'}
              </div>
              <p className="text-xs text-slate-400">
                Active Encryptors:{' '}
                <strong className="text-slate-200">
                  {view.players.find((p) => p.id === view.teams.white.currentEncryptorId)?.name}
                </strong>{' '}
                (White) &{' '}
                <strong className="text-slate-200">
                  {view.players.find((p) => p.id === view.teams.black.currentEncryptorId)?.name}
                </strong>{' '}
                (Black)
              </p>
            </div>
          )}
        </section>
      )}

      {view.phase === 'GUESS' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* OWN TEAM DECRYPT CONSOLE */}
          <div className="rounded-2xl bg-[#161e1c]/95 border-2 border-emerald-500/45 p-3.5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                Decrypt {myTeam.name} Signal
              </span>
              {isEncryptor && myTeam.currentCode && (
                <span className="px-2 py-0.5 rounded bg-[#f4ebd8] text-[#1a120b] font-mono font-bold text-[11px]">
                  Your Code: {myTeam.currentCode.join('·')}
                </span>
              )}
              {myTeam.hasSubmittedDecrypt && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold flex items-center gap-1">
                  <Check className="w-3 h-3" /> Locked{' '}
                  {myTeam.pendingDecrypt ? `(${myTeam.pendingDecrypt.join('·')})` : ''}
                </span>
              )}
            </div>

            {myTeam.pendingClues && (
              <TactileCodePicker
                clues={myTeam.pendingClues}
                value={decryptPick}
                onChange={setDecryptPick}
                slotLabels={myTeam.keywords}
                accent="decrypt"
                disabled={isEncryptor || myTeam.hasSubmittedDecrypt || !isYourTurn}
                onSubmit={() => {
                  submit({ type: 'SUBMIT_DECRYPT', guess: decryptPick as CodeTriple });
                  setDecryptPick([]);
                }}
                submitLabel={
                  isEncryptor
                    ? 'Encryptor Observes Teammates Decrypting'
                    : myTeam.hasSubmittedDecrypt
                      ? 'Decrypt Locked'
                      : 'Lock Own Decrypt Code'
                }
              />
            )}
          </div>

          {/* OPPONENT TEAM INTERCEPT CONSOLE */}
          <div className="rounded-2xl bg-[#201619]/95 border-2 border-rose-500/45 p-3.5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-rose-300">
                Intercept {oppTeam.name} Signal
              </span>
              {myTeam.hasSubmittedIntercept && (
                <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-200 text-[10px] font-bold flex items-center gap-1">
                  <Check className="w-3 h-3" /> Locked{' '}
                  {myTeam.pendingIntercept ? `(${myTeam.pendingIntercept.join('·')})` : ''}
                </span>
              )}
            </div>

            {view.roundNumber >= 2 && oppTeam.pendingClues ? (
              <TactileCodePicker
                clues={oppTeam.pendingClues}
                value={interceptPick}
                onChange={setInterceptPick}
                slotLabels={oppNotes}
                accent="intercept"
                disabled={myTeam.hasSubmittedIntercept || !isYourTurn}
                onSubmit={() => {
                  submit({ type: 'SUBMIT_INTERCEPT', guess: interceptPick as CodeTriple });
                  setInterceptPick([]);
                }}
                submitLabel={
                  myTeam.hasSubmittedIntercept
                    ? 'Intercept Locked'
                    : `Lock Intercept Against ${oppTeam.name}`
                }
              />
            ) : (
              <div className="space-y-3">
                {oppTeam.pendingClues && (
                  <div className="grid grid-cols-3 gap-2">
                    {oppTeam.pendingClues.map((clue, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl bg-[#f4ebd8] text-[#1f1710] border border-[#b9a278] p-2 text-center shadow-sm"
                      >
                        <div className="text-[9px] font-mono font-bold text-[#755f44]">
                          Rival Clue {idx + 1}
                        </div>
                        <div className="font-mono font-extrabold text-xs sm:text-sm truncate mt-0.5">
                          {clue}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="rounded-xl bg-black/30 border border-rose-400/25 p-3 text-xs text-rose-100/85 leading-relaxed">
                  <strong>Round 1 Warm-Up:</strong> Interceptions unlock in <strong>Round 2</strong> once rival clue patterns appear in their 4-column dossier below.
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {view.phase === 'ROUND_RESULT' && (
        <section className="rounded-2xl bg-[#192026]/95 border-2 border-amber-400/60 p-4 space-y-3 shadow-2xl">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300 font-bold">
                Round {view.roundNumber} Signal Debrief
              </div>
              <div className="font-display font-bold text-base text-amber-100">
                {view.roundSummaryText}
              </div>
            </div>
            {isYourTurn && (
              <button
                type="button"
                onClick={() => submit({ type: 'NEXT_ROUND' })}
                className="h-10 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1b1008] font-extrabold text-sm shadow-md transition cursor-pointer"
              >
                Start Round {view.roundNumber + 1}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {([
              ['White Agency', latestWhiteRec],
              ['Black Agency', latestBlackRec],
            ] as const).map(([label, rec]) =>
              rec ? (
                <div
                  key={label}
                  className="rounded-xl bg-[#f4ebd8] text-[#1f1710] border border-[#c7b38b] p-3 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between font-bold">
                    <span>{label}</span>
                    <span className="font-mono text-sm font-black bg-[#1c2328] text-amber-200 px-2 py-0.5 rounded">
                      Code: {rec.code.join('·')}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-[#544432]">
                    Clues: {rec.clues.join('  /  ')}
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-[#d8c7a3] text-[11px]">
                    <span className={rec.decryptCorrect ? 'text-emerald-800 font-bold' : 'text-rose-700 font-bold'}>
                      Decrypt: {rec.decryptGuess?.join('·') ?? '—'} {rec.decryptCorrect ? '✓' : '✗ (+1 MIS)'}
                    </span>
                    {rec.interceptGuess && (
                      <span className={rec.interceptCorrect ? 'text-rose-700 font-bold' : 'text-[#6c5a44]'}>
                        Intercepted: {rec.interceptGuess.join('·')} {rec.interceptCorrect ? '✓ (+1 INT!)' : '✗'}
                      </span>
                    )}
                  </div>
                </div>
              ) : null,
            )}
          </div>
        </section>
      )}

      {/* 4. DUAL 4-COLUMN MANILA DEDUCTION DOSSIER SHEETS */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-3" aria-label="4-Column Clue Dossiers">
        {(['white', 'black'] as TeamId[]).map((tid) => {
          const team = view.teams[tid];
          const isOpp = view.viewerTeam !== null && view.viewerTeam !== tid;
          return (
            <div
              key={tid}
              className="rounded-2xl bg-[#f4ebd8] text-[#221910] border-2 border-[#c2ad83] p-3 space-y-2 shadow-xl"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-display font-bold text-sm text-[#1e1610]">
                  {team.name} Clue Dossier
                </span>
                <span className="text-[10px] font-mono text-[#6a5640]">
                  {isOpp ? 'Type hypothesis notes per column' : 'Known keywords matched'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {[0, 1, 2, 3].map((col) => {
                  const colClues = team.clueColumns[col]!;
                  const ownKeyword = team.keywords?.[col];
                  return (
                    <div
                      key={col}
                      className="rounded-xl bg-[#fbf6ea] border border-[#d6c4a0] p-2 min-h-[106px] flex flex-col gap-1.5"
                    >
                      <div className="border-b border-[#e3d4b4] pb-1">
                        <div className="text-[10px] font-mono font-extrabold text-[#8e2929]">
                          COL #{col + 1}
                        </div>
                        {ownKeyword ? (
                          <div className="font-mono font-black text-[11px] text-[#1d140c] truncate">
                            {ownKeyword}
                          </div>
                        ) : isOpp ? (
                          <input
                            type="text"
                            maxLength={22}
                            placeholder={`Guess #${col + 1}…`}
                            value={oppNotes[col]}
                            onChange={(e) => updateOppNote(col, e.target.value)}
                            className="w-full mt-0.5 px-1.5 py-0.5 rounded bg-[#efe4ce] border border-[#cfb98e] text-[10px] font-mono font-bold text-[#2b2015] placeholder:text-[#8f7b5f] focus:outline-none focus:border-amber-600"
                          />
                        ) : (
                          <div className="text-[10px] text-[#8f7b5f] italic">Classified</div>
                        )}
                      </div>

                      <div className="space-y-1 flex-1">
                        {colClues.length === 0 ? (
                          <div className="text-[10px] text-[#a08d72] italic pt-1">—</div>
                        ) : (
                          colClues.map((word, ci) => (
                            <div
                              key={ci}
                              className="px-1.5 py-0.5 rounded bg-[#efe5d0] border border-[#dccaa7] font-mono text-[10.5px] font-semibold text-[#2a2016] truncate"
                              title={word}
                            >
                              {word}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>

      {/* 5. COLLAPSIBLE TRANSMISSION LOG */}
      {(myTeam.history.length > 0 || oppTeam.history.length > 0) && (
        <section className="rounded-2xl bg-[#161c21]/90 border border-[#32404b] px-3.5 py-2.5">
          <button
            type="button"
            onClick={() => setShowPastRounds((s) => !s)}
            className="w-full flex items-center justify-between text-xs font-bold uppercase tracking-wider text-amber-200/80 cursor-pointer"
          >
            <span>Transmission History ({Math.max(myTeam.history.length, oppTeam.history.length)} rounds)</span>
            {showPastRounds ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showPastRounds && (
            <div className="mt-2.5 grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              {([
                [myTeam.name, myTeam.history],
                [oppTeam.name, oppTeam.history],
              ] as const).map(([label, recs]) => (
                <div key={label} className="space-y-1">
                  <div className="text-[10px] font-mono font-bold text-slate-400 uppercase">{label}</div>
                  {recs.map((h) => (
                    <div
                      key={h.round}
                      className="rounded-lg bg-[#0e1317] border border-[#29353f] px-2.5 py-1.5 flex items-center justify-between gap-2"
                    >
                      <span className="truncate text-slate-200 font-mono text-[11px]">
                        R{h.round}: {h.clues.join(' / ')}
                      </span>
                      <span className="font-mono font-bold text-amber-300 shrink-0 text-[11px]">
                        {h.code.join('-')} {h.decryptCorrect ? '✓' : '✗'}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
