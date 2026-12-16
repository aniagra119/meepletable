import type { GameRegistry, PlayerSeat } from '@meepletable/engine';
import type { RoomRecord } from '../db/repository.js';
import { ValidationError } from '../errors.js';

export class WebhookNotifier {
  constructor(
    private readonly registry: GameRegistry,
    private readonly publicBaseUrl: string,
  ) {}

  validateUrl(raw: string | null | undefined): string | null {
    const trimmed = raw?.trim() ?? '';
    if (!trimmed) return null;
    if (process.env.ALLOW_WEBHOOKS !== '1') {
      throw new ValidationError('Outbound webhooks are disabled on this server');
    }
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new ValidationError('Invalid webhook URL');
    }
    if (parsed.protocol !== 'https:') {
      throw new ValidationError('Webhook URL must use HTTPS');
    }
    if (parsed.username || parsed.password) {
      throw new ValidationError('Webhook URL must not include credentials');
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.includes(':')
    ) {
      throw new ValidationError('Webhook URL cannot target private or internal hosts');
    }
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host)) {
      const octets = host.split('.').map(Number);
      const isPrivateV4 =
        octets.length === 4 &&
        octets.every((n) => Number.isInteger(n) && n >= 0 && n <= 255) &&
        (octets[0] === 0 ||
          octets[0] === 10 ||
          octets[0] === 127 ||
          (octets[0] === 169 && octets[1] === 254) ||
          (octets[0] === 172 && octets[1]! >= 16 && octets[1]! <= 31) ||
          (octets[0] === 192 && octets[1] === 168));
      if (isPrivateV4) {
        throw new ValidationError('Webhook URL cannot target private or internal hosts');
      }
    }
    return parsed.toString();
  }

  notifyAsync(room: RoomRecord, prevActive: string[], nextActive: string[]): void {
    if (process.env.ALLOW_WEBHOOKS !== '1') return;
    if (room.mode !== 'async' || !room.webhookUrl) return;
    let safeUrl: string | null = null;
    try {
      safeUrl = this.validateUrl(room.webhookUrl);
    } catch {
      return;
    }
    if (!safeUrl) return;
    const newlyActive = nextActive.filter((id) => !prevActive.includes(id));
    if (newlyActive.length === 0) return;

    const names = newlyActive
      .map((id) => room.players.find((p) => p.id === id))
      .filter((p): p is PlayerSeat => Boolean(p && !p.isBot))
      .map((p) => `${p.avatar} ${p.name}`);
    if (names.length === 0) return;

    const game = this.registry.get(room.gameId);
    const url = this.publicBaseUrl
      ? `${this.publicBaseUrl.replace(/\/$/, '')}/room/${room.code}`
      : `Room ${room.code}`;
    const content = `🎲 **${game.meta.name}** (${room.code}): It's ${names.join(', ')}'s turn! ${url}`;

    void fetch(safeUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content,
        roomCode: room.code,
        gameId: room.gameId,
        activePlayers: names,
      }),
    }).catch(() => {
      // Webhook notifications are best-effort
    });
  }
}
