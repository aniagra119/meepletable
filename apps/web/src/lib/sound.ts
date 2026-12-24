const SOUND_KEY = 'meepletable_sound_v1';

const SFX_FILES = {
  cardPlay: '/sfx/card-play.mp3',
  cardAcquire: '/sfx/card-acquire.mp3',
  cardRest: '/sfx/card-rest.mp3',
  cubeClick: '/sfx/cube-click.mp3',
  coinClaim: '/sfx/coin-claim.mp3',
  turnChime: '/sfx/turn-chime.mp3',
  victory: '/sfx/victory.mp3',
  diceRoll: '/sfx/dice-roll.mp3',
  eggLay: '/sfx/egg-lay.mp3',
  birdPlay: '/sfx/bird-play.mp3',
  teletypeSend: '/sfx/teletype-send.mp3',
  dialClick: '/sfx/dial-click.mp3',
  radioReveal: '/sfx/radio-reveal.mp3',
  compassChime: '/sfx/compass-chime.mp3',
  revealSweep: '/sfx/card-reveal-sweep.mp3',
  scoreFlip: '/sfx/score-flip.mp3',
  chipPlace: '/sfx/chip-place.mp3',
  frameHang: '/sfx/frame-hang.mp3',
  gavelChime: '/sfx/gavel-chime.mp3',
  swordClash: '/sfx/sword-clash.mp3',
  trickSweep: '/sfx/trick-sweep.mp3',
  shipBell: '/sfx/bell-yo-ho.mp3',
  bambooPlay: '/sfx/bamboo-play.mp3',
  jungoShout: '/sfx/jungo-shout.mp3',
  leafSlot: '/sfx/leaf-slot.mp3',
  harpClue: '/sfx/harp-clue.mp3',
  voteToken: '/sfx/vote-token.mp3',
  dreamReveal: '/sfx/dream-reveal.mp3',
} as const;

type SfxKey = keyof typeof SFX_FILES;

let ctx: AudioContext | null = null;
const bufferCache = new Map<SfxKey, AudioBuffer>();
const loadingCache = new Map<SfxKey, Promise<AudioBuffer | null>>();

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => undefined);
  }
  return ctx;
}

export function isSoundEnabled(): boolean {
  try {
    const saved = localStorage.getItem(SOUND_KEY);
    return saved === null ? true : saved === 'true';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_KEY, String(enabled));
  } catch {
    // ignore storage errors
  }
}

async function loadBuffer(key: SfxKey, audio: AudioContext): Promise<AudioBuffer | null> {
  const cached = bufferCache.get(key);
  if (cached) return cached;

  const inflight = loadingCache.get(key);
  if (inflight) return inflight;

  const promise = fetch(SFX_FILES[key])
    .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`HTTP ${res.status}`))))
    .then((arr) => audio.decodeAudioData(arr))
    .then((decoded) => {
      bufferCache.set(key, decoded);
      loadingCache.delete(key);
      return decoded;
    })
    .catch(() => {
      loadingCache.delete(key);
      return null;
    });

  loadingCache.set(key, promise);
  return promise;
}

function playFallbackHtmlAudio(url: string, volume: number, rate: number): void {
  try {
    const el = new Audio(url);
    el.volume = volume;
    el.playbackRate = rate;
    void el.play().catch(() => undefined);
  } catch {
    // ignore browser audio policies
  }
}

function playSample(key: SfxKey, volume = 0.7, varyPitch = false): void {
  if (!isSoundEnabled() || typeof window === 'undefined') return;
  const rate = varyPitch ? 0.96 + Math.random() * 0.08 : 1.0;
  const audio = getAudioContext();

  if (!audio) {
    playFallbackHtmlAudio(SFX_FILES[key], volume, rate);
    return;
  }

  const cached = bufferCache.get(key);
  if (cached) {
    try {
      const src = audio.createBufferSource();
      const gain = audio.createGain();
      src.buffer = cached;
      src.playbackRate.value = rate;
      gain.gain.value = volume;
      src.connect(gain);
      gain.connect(audio.destination);
      src.start();
    } catch {
      playFallbackHtmlAudio(SFX_FILES[key], volume, rate);
    }
    return;
  }

  // Decode in background for next trigger while playing immediately via HTMLAudioElement
  void loadBuffer(key, audio);
  playFallbackHtmlAudio(SFX_FILES[key], volume, rate);
}

// Warm up buffer cache lazily once browser is idle
if (typeof window !== 'undefined') {
  window.setTimeout(() => {
    const audio = getAudioContext();
    if (!audio) return;
    (Object.keys(SFX_FILES) as SfxKey[]).forEach((k) => {
      void loadBuffer(k, audio);
    });
  }, 800);
}

export function playTurnChime(): void {
  playSample('turnChime', 0.65, false);
}

export function playCardSnap(): void {
  playSample('cardPlay', 0.72, true);
}

export function playCardAcquire(): void {
  playSample('cardAcquire', 0.75, true);
}

export function playCardRest(): void {
  playSample('cardRest', 0.72, false);
}

export function playCubeClick(): void {
  playSample('cubeClick', 0.68, true);
}

export function playCoinClink(): void {
  playSample('coinClaim', 0.75, true);
}

export function playVictoryFanfare(): void {
  playSample('victory', 0.8, false);
}

export function playDiceRoll(): void {
  playSample('diceRoll', 0.72, false);
}

export function playEggLay(): void {
  playSample('eggLay', 0.72, true);
}

export function playBirdPlay(): void {
  playSample('birdPlay', 0.76, false);
}

export function playTeletypeSend(): void {
  playSample('teletypeSend', 0.74, true);
}

export function playDialClick(): void {
  playSample('dialClick', 0.65, true);
}

export function playRadioReveal(): void {
  playSample('radioReveal', 0.75, false);
}

export function playCompassChime(): void {
  playSample('compassChime', 0.74, false);
}

export function playRevealSweep(): void {
  playSample('revealSweep', 0.72, false);
}

export function playScoreFlip(): void {
  playSample('scoreFlip', 0.68, true);
}

export function playChipPlace(): void {
  playSample('chipPlace', 0.72, true);
}

export function playFrameHang(): void {
  playSample('frameHang', 0.74, true);
}

export function playGavelChime(): void {
  playSample('gavelChime', 0.75, false);
}

export function playSwordClash(): void {
  playSample('swordClash', 0.74, true);
}

export function playTrickSweep(): void {
  playSample('trickSweep', 0.72, false);
}

export function playShipBell(): void {
  playSample('shipBell', 0.76, false);
}

export function playBambooPlay(): void {
  playSample('bambooPlay', 0.74, true);
}

export function playJungoShout(): void {
  playSample('jungoShout', 0.78, false);
}

export function playLeafSlot(): void {
  playSample('leafSlot', 0.72, true);
}

export function playHarpClue(): void {
  playSample('harpClue', 0.75, false);
}

export function playVoteToken(): void {
  playSample('voteToken', 0.74, true);
}

export function playDreamReveal(): void {
  playSample('dreamReveal', 0.78, false);
}

function playSynthTone(
  freqs: readonly number[],
  durationSec = 0.09,
  volume = 0.08,
  type: OscillatorType = 'sine',
): void {
  if (!isSoundEnabled() || typeof window === 'undefined') return;
  const audio = getAudioContext();
  if (!audio) return;
  try {
    const start = audio.currentTime;
    freqs.forEach((freq, idx) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start + idx * (durationSec * 0.85));
      gain.gain.setValueAtTime(0.0001, start + idx * (durationSec * 0.85));
      gain.gain.exponentialRampToValueAtTime(volume, start + idx * (durationSec * 0.85) + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + (idx + 1) * durationSec);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(start + idx * (durationSec * 0.85));
      osc.stop(start + (idx + 1) * durationSec + 0.02);
    });
  } catch {
    // ignore oscillator errors
  }
}

export function playVoiceJoin(): void {
  playSynthTone([523.25, 659.25], 0.085, 0.07, 'sine');
}

export function playVoiceLeave(): void {
  playSynthTone([587.33, 392.0], 0.085, 0.07, 'sine');
}

export function playVoiceRing(): void {
  playSynthTone([783.99, 987.77, 783.99], 0.11, 0.06, 'triangle');
}
