import React, { useEffect } from 'react';
import {
  HeadphoneOff,
  Headphones,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Radio,
  Shield,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { makeVoiceDmChannel, type PlayerSeat, type RoomDetail } from '@meepletable/engine';
import type { VoiceController } from '../lib/useVoiceChat';

function channelShortLabel(
  channel: string,
  players: readonly PlayerSeat[],
  viewerId: string,
): string {
  if (channel === 'table') return 'Table';
  if (channel === 'team:white') return 'White Team';
  if (channel === 'team:black') return 'Black Team';
  if (channel.startsWith('dm:')) {
    const [, a, b] = channel.split(':');
    const otherId = a === viewerId ? b : a;
    const other = players.find((p) => p.id === otherId);
    return other ? `1-on-1 · ${other.name}` : '1-on-1 Call';
  }
  return 'Voice';
}

export function VoiceHeaderBar({
  voice,
  players,
  viewerId,
  compactMobile = true,
}: {
  voice: VoiceController;
  players: readonly PlayerSeat[];
  viewerId: string;
  compactMobile?: boolean;
}) {
  const inVoiceCount = voice.voicePeers.length;
  const anySpeaking = voice.joined && Object.keys(voice.speakingIds).length > 0;
  const mySpeaking = Boolean(voice.speakingIds[viewerId]);
  const label = channelShortLabel(voice.activeChannel, players, viewerId);

  if (!voice.joined) {
    return (
      <button
        type="button"
        disabled={voice.joining}
        onClick={() => voice.setMixerOpen(true)}
        aria-label="Open voice chat"
        title="Join P2P voice chat (Table, Team, or 1-on-1)"
        className="h-8 px-2 sm:px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.10] text-zinc-200 flex items-center gap-1.5 text-xs font-medium transition cursor-pointer shrink-0 disabled:opacity-60"
      >
        <Mic className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
        <span className={compactMobile ? 'hidden sm:inline' : 'inline'}>Voice</span>
        {inVoiceCount > 0 && (
          <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-semibold tabular-nums">
            {inVoiceCount}
          </span>
        )}
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1 shrink-0">
      <button
        type="button"
        onClick={() => voice.setMixerOpen(true)}
        aria-label="Voice mixer and channels"
        title={`Voice: ${label} (click to switch channel or mix volume)`}
        className={`h-8 px-2 sm:px-2.5 rounded-lg border flex items-center gap-1.5 text-xs font-medium transition cursor-pointer shrink-0 max-w-[140px] sm:max-w-[170px] ${
          anySpeaking
            ? 'bg-emerald-500/18 border-emerald-400/60 text-emerald-100'
            : 'bg-white/[0.07] hover:bg-white/[0.12] border-emerald-400/35 text-zinc-100'
        }`}
      >
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${
            anySpeaking ? 'bg-emerald-400 animate-pulse' : 'bg-emerald-500/70'
          }`}
        />
        <span className={compactMobile ? 'hidden sm:inline truncate' : 'truncate'}>{label}</span>
      </button>

      <button
        type="button"
        onClick={voice.toggleMute}
        aria-label={voice.muted || voice.deafened ? 'Unmute microphone' : 'Mute microphone'}
        title={voice.muted || voice.deafened ? 'Unmute (M)' : 'Mute (M)'}
        className={`w-8 h-8 rounded-lg border flex items-center justify-center transition cursor-pointer shrink-0 ${
          voice.muted || voice.deafened
            ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
            : mySpeaking
              ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
              : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.10] text-zinc-200'
        }`}
      >
        {voice.muted || voice.deafened ? (
          <MicOff className="w-3.5 h-3.5" />
        ) : (
          <Mic className="w-3.5 h-3.5" />
        )}
      </button>

      <button
        type="button"
        onClick={voice.toggleDeafen}
        aria-label={voice.deafened ? 'Undeafen audio' : 'Deafen audio'}
        title={voice.deafened ? 'Undeafen' : 'Deafen'}
        className={`hidden sm:flex w-8 h-8 rounded-lg border items-center justify-center transition cursor-pointer shrink-0 ${
          voice.deafened
            ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
            : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.10] text-zinc-200'
        }`}
      >
        {voice.deafened ? (
          <HeadphoneOff className="w-3.5 h-3.5" />
        ) : (
          <Headphones className="w-3.5 h-3.5" />
        )}
      </button>

      {voice.pttEnabled && (
        <button
          type="button"
          onPointerDown={() => voice.setPttHeld(true)}
          onPointerUp={() => voice.setPttHeld(false)}
          onPointerLeave={() => voice.setPttHeld(false)}
          onPointerCancel={() => voice.setPttHeld(false)}
          className={`h-8 px-2 rounded-lg border text-[11px] font-semibold transition cursor-pointer select-none shrink-0 ${
            voice.pttActive
              ? 'bg-emerald-500 text-slate-950 border-emerald-400'
              : 'bg-white/[0.06] border-white/[0.12] text-zinc-200'
          }`}
        >
          PTT
        </button>
      )}
    </div>
  );
}

export function VoiceInviteToast({ voice }: { voice: VoiceController }) {
  const invite = voice.incomingInvite;
  if (!invite) return null;

  return (
    <div className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-80 z-50 rounded-2xl bg-[#181a20]/96 backdrop-blur-xl border border-[#d4b982]/55 shadow-2xl p-3.5 flex flex-col gap-2.5">
      <div className="flex items-center gap-2.5">
        <span className="w-9 h-9 rounded-full bg-emerald-500/20 border border-emerald-400/45 flex items-center justify-center text-emerald-300 shrink-0 animate-pulse">
          <PhoneCall className="w-4 h-4" />
        </span>
        <div className="min-w-0">
          <div className="text-[11px] uppercase tracking-wider font-semibold text-[#d4b982]">
            Private 1-on-1 Voice Call
          </div>
          <div className="text-sm font-semibold text-zinc-100 truncate">
            {invite.fromPlayerName} is calling…
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => void voice.acceptInvite()}
          className="h-9 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <PhoneCall className="w-3.5 h-3.5" /> Accept
        </button>
        <button
          type="button"
          onClick={voice.declineInvite}
          className="h-9 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.12] text-zinc-200 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <PhoneOff className="w-3.5 h-3.5" /> Decline
        </button>
      </div>
    </div>
  );
}

export function VoiceMixerModal({
  voice,
  room,
  viewerId,
}: {
  voice: VoiceController;
  room: RoomDetail;
  viewerId: string;
}) {
  useEffect(() => {
    if (!voice.mixerOpen) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') voice.setMixerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [voice]);

  if (!voice.mixerOpen) return null;

  const viewerSeat = room.players.find((p) => p.id === viewerId);
  const myTeam = room.game.supportsTeams ? viewerSeat?.team : undefined;
  const teamChannel = myTeam ? `team:${myTeam}` : null;
  const otherHumans = room.players.filter(
    (p) => p.id !== viewerId && !p.isBot && !p.kicked,
  );

  const countInChannel = (ch: string) => voice.voicePeers.filter((p) => p.channel === ch).length;
  const currentPeers = voice.joined
    ? voice.voicePeers.filter((p) => p.channel === voice.activeChannel)
    : [];
  const otherChannelPeers = voice.voicePeers.filter(
    (p) => !voice.joined || p.channel !== voice.activeChannel,
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={() => voice.setMixerOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Voice chat channels and mixer"
        className="w-full max-w-md max-h-[88vh] overflow-y-auto rounded-3xl bg-[#141519] border border-white/[0.12] shadow-2xl p-4 sm:p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-300 shrink-0">
              <Radio className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-zinc-100 leading-tight">
                Table Voice (P2P)
              </h2>
              <p className="text-[11px] text-zinc-400 truncate">
                Encrypted peer-to-peer WebRTC audio
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => voice.setMixerOpen(false)}
            aria-label="Close voice panel"
            className="w-8 h-8 rounded-lg hover:bg-white/[0.08] text-zinc-400 hover:text-zinc-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {voice.error && (
          <div className="rounded-xl bg-rose-500/12 border border-rose-500/35 px-3 py-2 text-xs text-rose-200 flex items-start justify-between gap-2">
            <span>{voice.error}</span>
            <button
              type="button"
              onClick={voice.clearError}
              className="text-rose-300 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {voice.notice && (
          <div className="rounded-xl bg-amber-500/12 border border-amber-400/35 px-3 py-2 text-xs text-amber-100 flex items-start justify-between gap-2">
            <span>{voice.notice}</span>
            <button
              type="button"
              onClick={voice.clearNotice}
              className="text-amber-200 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Channels */}
        <div className="space-y-2">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
            Voice Channels
          </div>

          <button
            type="button"
            disabled={voice.joining}
            onClick={() => void voice.switchChannel('table')}
            className={`w-full rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 text-left transition cursor-pointer ${
              voice.joined && voice.activeChannel === 'table'
                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-100'
                : 'bg-black/30 hover:bg-white/[0.06] border-white/[0.09] text-zinc-200'
            }`}
          >
            <span className="flex items-center gap-2 text-sm font-semibold min-w-0">
              <Users className="w-4 h-4 text-[#d4b982] shrink-0" />
              <span className="truncate">Common Table</span>
            </span>
            <span className="text-[11px] font-mono text-zinc-400 shrink-0">
              {voice.joined && voice.activeChannel === 'table'
                ? 'Connected'
                : `${countInChannel('table')} in`}
            </span>
          </button>

          {teamChannel && myTeam && (
            <button
              type="button"
              disabled={voice.joining}
              onClick={() => void voice.switchChannel(teamChannel)}
              className={`w-full rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                voice.joined && voice.activeChannel === teamChannel
                  ? 'bg-violet-500/20 border-violet-400/55 text-violet-100'
                  : 'bg-black/30 hover:bg-white/[0.06] border-white/[0.09] text-zinc-200'
              }`}
            >
              <span className="flex items-center gap-2 text-sm font-semibold min-w-0">
                <Shield className="w-4 h-4 text-violet-300 shrink-0" />
                <span className="truncate">
                  {myTeam === 'white' ? 'White Team' : 'Black Team'}
                </span>
                <span className="text-[9.5px] uppercase font-semibold px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-200 shrink-0">
                  Private
                </span>
              </span>
              <span className="text-[11px] font-mono text-zinc-400 shrink-0">
                {voice.joined && voice.activeChannel === teamChannel
                  ? 'Connected'
                  : `${countInChannel(teamChannel)} in`}
              </span>
            </button>
          )}
        </div>

        {/* 1-on-1 Private Calls */}
        <div className="space-y-2">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
            1-on-1 Private Calls
          </div>
          {otherHumans.length === 0 ? (
            <div className="rounded-xl bg-black/25 border border-white/[0.07] px-3 py-2.5 text-xs text-zinc-500">
              Invite a friend to this table to start a private 1-on-1 voice call.
            </div>
          ) : (
            <div className="space-y-1.5">
              {otherHumans.map((p) => {
                const dmChannel = makeVoiceDmChannel(viewerId, p.id);
                const inThisCall = voice.joined && voice.activeChannel === dmChannel;
                return (
                  <div
                    key={p.id}
                    className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 ${
                      inThisCall
                        ? 'bg-[#d4b982]/12 border-[#d4b982]/45'
                        : 'bg-black/25 border-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-base shrink-0">{p.avatar}</span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-zinc-100 truncate">
                          {p.name}
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          {p.connected ? 'Online' : 'Offline'}
                        </div>
                      </div>
                    </div>
                    {inThisCall ? (
                      <button
                        type="button"
                        onClick={() => void voice.switchChannel('table')}
                        className="h-7 px-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.12] text-[11px] font-medium text-zinc-200 cursor-pointer shrink-0"
                      >
                        Back to Table
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!p.connected || voice.joining}
                        onClick={() => void voice.callPeer1on1(p.id)}
                        className="h-7 px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-40 border border-emerald-400/40 text-[11px] font-semibold text-emerald-200 inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <PhoneCall className="w-3 h-3" /> 1-on-1
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Active Channel Roster & Per-Peer Volume */}
        {voice.joined && currentPeers.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-white/[0.08]">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
              In {channelShortLabel(voice.activeChannel, room.players, viewerId)} ({currentPeers.length})
            </div>
            <div className="space-y-2">
              {currentPeers.map((vp) => {
                const seat = room.players.find((p) => p.id === vp.playerId);
                const isMe = vp.playerId === viewerId;
                const speaking = Boolean(voice.speakingIds[vp.playerId]);
                const status = voice.peerStatuses[vp.playerId];
                const vol = Math.round((voice.peerVolumes[vp.playerId] ?? 1) * 100);
                const localMuted = Boolean(voice.peerLocalMuted[vp.playerId]);
                return (
                  <div
                    key={vp.playerId}
                    className={`rounded-xl border px-3 py-2 space-y-1.5 ${
                      speaking
                        ? 'bg-emerald-500/12 border-emerald-400/50'
                        : 'bg-black/30 border-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`text-base rounded-full ${
                            speaking ? 'ring-2 ring-emerald-400' : ''
                          }`}
                        >
                          {seat?.avatar ?? '🎙️'}
                        </span>
                        <span className="text-xs font-semibold text-zinc-100 truncate">
                          {seat?.name ?? vp.playerId}
                          {isMe && <span className="text-zinc-400 ml-1">(You)</span>}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isMe && status && (
                          <span
                            className={`text-[9.5px] font-medium px-1.5 py-0.5 rounded-full ${
                              status === 'connected'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : status === 'failed'
                                  ? 'bg-rose-500/15 text-rose-300'
                                  : 'bg-amber-500/15 text-amber-200'
                            }`}
                          >
                            {status}
                          </span>
                        )}
                        {(vp.muted || vp.deafened) && (
                          <MicOff className="w-3 h-3 text-rose-300" />
                        )}
                        {vp.deafened && <HeadphoneOff className="w-3 h-3 text-rose-300" />}
                      </div>
                    </div>

                    {!isMe && (
                      <div className="flex items-center gap-2 pl-6">
                        <button
                          type="button"
                          onClick={() => voice.togglePeerLocalMute(vp.playerId)}
                          aria-label={localMuted ? 'Unmute peer for me' : 'Mute peer for me'}
                          className="text-zinc-400 hover:text-zinc-100 cursor-pointer shrink-0"
                        >
                          {localMuted ? (
                            <VolumeX className="w-3.5 h-3.5 text-rose-300" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={150}
                          step={5}
                          value={localMuted ? 0 : vol}
                          onChange={(e) =>
                            voice.setPeerVolume(vp.playerId, Number(e.target.value) / 100)
                          }
                          aria-label={`Volume for ${seat?.name ?? 'player'}`}
                          className="flex-1 accent-[#d4b982] h-1.5 cursor-pointer"
                        />
                        <span className="text-[10px] font-mono text-zinc-400 w-9 text-right tabular-nums">
                          {localMuted ? '0%' : `${vol}%`}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Others in Voice (Different Channel) */}
        {otherChannelPeers.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-white/[0.08]">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              In Other Voice Channels
            </div>
            <div className="flex flex-wrap gap-1.5">
              {otherChannelPeers.map((vp) => {
                const seat = room.players.find((p) => p.id === vp.playerId);
                const where = vp.channel.startsWith('dm:')
                  ? '1-on-1'
                  : vp.channel === 'team:white'
                    ? 'White Team'
                    : vp.channel === 'team:black'
                      ? 'Black Team'
                      : 'Table';
                return (
                  <span
                    key={vp.playerId}
                    className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] border border-white/[0.08] px-2 py-0.5 text-[10.5px] text-zinc-400"
                  >
                    <span>{seat?.avatar ?? '🎙️'}</span>
                    <span>{seat?.name ?? 'Player'}</span>
                    <span className="text-zinc-600">•</span>
                    <span>{where}</span>
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* Controls Footer */}
        <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
          {voice.joined && voice.audioInputs.length > 1 && (
            <div className="space-y-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Microphone
              </label>
              <select
                value={voice.selectedInputId}
                onChange={(e) => void voice.selectInputDevice(e.target.value)}
                className="w-full h-9 rounded-xl bg-[#0b0c0f] border border-white/[0.12] px-2.5 text-xs text-zinc-100"
              >
                {voice.audioInputs.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {voice.joined ? (
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={voice.toggleMute}
                className={`h-9 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                  voice.muted || voice.deafened
                    ? 'bg-rose-500/20 border-rose-400/45 text-rose-200'
                    : 'bg-white/[0.06] border-white/[0.10] text-zinc-200'
                }`}
              >
                {voice.muted || voice.deafened ? (
                  <MicOff className="w-3.5 h-3.5" />
                ) : (
                  <Mic className="w-3.5 h-3.5" />
                )}
                Mute (M)
              </button>
              <button
                type="button"
                onClick={voice.toggleDeafen}
                className={`h-9 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                  voice.deafened
                    ? 'bg-rose-500/20 border-rose-400/45 text-rose-200'
                    : 'bg-white/[0.06] border-white/[0.10] text-zinc-200'
                }`}
              >
                {voice.deafened ? (
                  <HeadphoneOff className="w-3.5 h-3.5" />
                ) : (
                  <Headphones className="w-3.5 h-3.5" />
                )}
                Deafen
              </button>
              <button
                type="button"
                onClick={() => voice.setPushToTalk(!voice.pttEnabled)}
                className={`h-9 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                  voice.pttEnabled
                    ? 'bg-[#d4b982]/20 border-[#d4b982]/50 text-[#e6d2a2]'
                    : 'bg-white/[0.06] border-white/[0.10] text-zinc-200'
                }`}
              >
                PTT {voice.pttEnabled ? 'On' : 'Off'}
              </button>
            </div>
          ) : null}

          {voice.joined ? (
            <button
              type="button"
              onClick={voice.leave}
              className="w-full h-10 rounded-xl bg-rose-500/18 hover:bg-rose-500/28 border border-rose-400/40 text-rose-200 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <PhoneOff className="w-3.5 h-3.5" /> Leave Voice
            </button>
          ) : (
            <button
              type="button"
              disabled={voice.joining}
              onClick={() => void voice.join('table')}
              className="w-full h-10 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Mic className="w-3.5 h-3.5" />
              {voice.joining ? 'Connecting microphone…' : 'Join Common Table Voice'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
