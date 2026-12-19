import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { GameRegistry, GuestProfile, RoomMode } from '@meepletable/engine';
import type { IdentityService } from '../services/identity.js';
import type { RoomManager } from '../services/roomManager.js';

function extractBearer(req: FastifyRequest): string | null {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  const headerToken = req.headers['x-guest-token'];
  if (typeof headerToken === 'string' && headerToken.trim()) {
    return headerToken.trim();
  }
  return null;
}

export function registerApiRoutes(
  app: FastifyInstance,
  deps: {
    registry: GameRegistry;
    identity: IdentityService;
    rooms: RoomManager;
  },
): void {
  const requireGuest = (req: FastifyRequest): GuestProfile => {
    const guest = deps.identity.authenticateToken(extractBearer(req));
    if (!guest) {
      const err = new Error('Missing or invalid guest session token') as Error & {
        statusCode?: number;
      };
      err.statusCode = 401;
      throw err;
    }
    return guest;
  };

  app.get('/api/health', async () => ({
    ok: true,
    gamesCount: deps.registry.list().length,
    serverTime: Date.now(),
  }));

  app.get('/api/games', async () => ({
    games: deps.registry.listMeta(),
  }));

  app.post<{ Body: { name: string; avatar?: string; color?: string } }>(
    '/api/guest',
    async (req, reply) => {
      const { name, avatar, color } = req.body ?? {};
      if (!name || typeof name !== 'string' || name.trim().length === 0) {
        return reply.code(400).send({ error: 'Display name is required' });
      }
      const created = deps.identity.createGuest({ name, avatar, color });
      return reply.code(201).send(created);
    },
  );

  app.get('/api/guest/me', async (req) => {
    const guest = requireGuest(req);
    return { profile: guest };
  });

  app.patch<{ Body: { name?: string; avatar?: string; color?: string } }>(
    '/api/guest/me',
    async (req) => {
      const guest = requireGuest(req);
      deps.identity.updateProfile(guest.id, req.body ?? {});
      const updated = deps.identity.authenticateToken(extractBearer(req));
      return { profile: updated };
    },
  );

  app.post<{ Body: { recoveryCode: string } }>('/api/guest/recover', async (req, reply) => {
    const code = req.body?.recoveryCode;
    if (!code || typeof code !== 'string') {
      return reply.code(400).send({ error: 'Recovery PIN is required' });
    }
    const recovered = deps.identity.recoverByCode(code);
    if (!recovered) {
      return reply.code(404).send({ error: 'No session matches that recovery PIN' });
    }
    return recovered;
  });

  app.get('/api/me/tables', async (req) => {
    const guest = requireGuest(req);
    return { tables: deps.rooms.listPlayerTables(guest.id) };
  });

  app.post<{
    Body: {
      gameId: string;
      mode?: RoomMode;
      allowUndo?: boolean;
      turnTimeoutHours?: number | null;
      webhookUrl?: string | null;
      passcode?: string;
      options?: Record<string, unknown>;
    };
  }>('/api/rooms', async (req, reply) => {
    const guest = requireGuest(req);
    const requiredPasscode = process.env.ROOM_CREATE_PASSCODE?.trim();
    if (requiredPasscode) {
      const headerCode = req.headers['x-room-passcode'];
      const provided =
        typeof headerCode === 'string'
          ? headerCode.trim()
          : typeof req.body?.passcode === 'string'
            ? req.body.passcode.trim()
            : '';
      if (provided !== requiredPasscode) {
        return reply.code(403).send({ error: 'Valid room creation passcode required' });
      }
    }
    try {
      const room = deps.rooms.createRoom(guest, req.body);
      return reply.code(201).send({ room });
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Failed to create room' });
    }
  });

  app.get<{ Params: { code: string } }>('/api/rooms/:code', async (req, reply) => {
    const viewer = deps.identity.authenticateToken(extractBearer(req));
    const room = deps.rooms.getRoomDetail(req.params.code, viewer?.id ?? null);
    if (!room) return reply.code(404).send({ error: 'Room not found' });
    return { room };
  });

  app.post<{ Params: { code: string } }>('/api/rooms/:code/join', async (req, reply) => {
    const guest = requireGuest(req);
    try {
      const room = await deps.rooms.joinRoom(req.params.code, guest);
      return { room };
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Join failed' });
    }
  });

  app.post<{ Params: { code: string }; Body: { team: 'white' | 'black' } }>(
    '/api/rooms/:code/team',
    async (req, reply) => {
      const guest = requireGuest(req);
      try {
        const room = await deps.rooms.switchTeam(req.params.code, guest.id, req.body.team);
        return { room };
      } catch (err) {
        return reply.code(400).send({ error: err instanceof Error ? err.message : 'Team switch failed' });
      }
    },
  );

  app.patch<{ Params: { code: string }; Body: { avatar?: string; color?: string } }>(
    '/api/rooms/:code/seat',
    async (req, reply) => {
      const guest = requireGuest(req);
      try {
        const room = await deps.rooms.updateSeat(req.params.code, guest.id, req.body ?? {});
        return { room };
      } catch (err) {
        return reply.code(400).send({ error: err instanceof Error ? err.message : 'Seat update failed' });
      }
    },
  );

  app.post<{ Params: { code: string }; Body: { team?: 'white' | 'black' } }>(
    '/api/rooms/:code/bot',
    async (req, reply) => {
      const guest = requireGuest(req);
      try {
        const room = await deps.rooms.addBot(req.params.code, guest.id, req.body?.team);
        return { room };
      } catch (err) {
        return reply.code(400).send({ error: err instanceof Error ? err.message : 'Add bot failed' });
      }
    },
  );

  app.delete<{ Params: { code: string; playerId: string } }>(
    '/api/rooms/:code/players/:playerId',
    async (req, reply) => {
      const guest = requireGuest(req);
      try {
        const room = await deps.rooms.removePlayer(req.params.code, guest.id, req.params.playerId);
        return { room };
      } catch (err) {
        return reply.code(400).send({ error: err instanceof Error ? err.message : 'Remove failed' });
      }
    },
  );

  app.patch<{
    Params: { code: string };
    Body: {
      mode?: RoomMode;
      allowUndo?: boolean;
      turnTimeoutHours?: number | null;
      webhookUrl?: string | null;
      options?: Record<string, unknown>;
    };
  }>('/api/rooms/:code/settings', async (req, reply) => {
    const guest = requireGuest(req);
    try {
      const room = await deps.rooms.updateSettings(req.params.code, guest.id, req.body ?? {});
      return { room };
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Update failed' });
    }
  });

  app.post<{ Params: { code: string }; Body: { seed?: number } }>(
    '/api/rooms/:code/start',
    async (req, reply) => {
      const guest = requireGuest(req);
      try {
        const room = await deps.rooms.startGame(req.params.code, guest.id, req.body?.seed);
        return { room };
      } catch (err) {
        return reply.code(400).send({ error: err instanceof Error ? err.message : 'Start failed' });
      }
    },
  );

  app.post<{ Params: { code: string }; Body: { action: unknown; expectedVersion?: number } }>(
    '/api/rooms/:code/action',
    async (req, reply) => {
      const guest = requireGuest(req);
      try {
        const room = await deps.rooms.dispatchAction(
          req.params.code,
          guest.id,
          req.body.action,
          req.body.expectedVersion,
        );
        return { room };
      } catch (err) {
        return reply.code(400).send({ error: err instanceof Error ? err.message : 'Action rejected' });
      }
    },
  );

  app.post<{ Params: { code: string } }>('/api/rooms/:code/undo', async (req, reply) => {
    const guest = requireGuest(req);
    try {
      const room = await deps.rooms.undoAction(req.params.code, guest.id);
      return { room };
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Undo failed' });
    }
  });

  app.post<{ Params: { code: string } }>('/api/rooms/:code/rematch', async (req, reply) => {
    const guest = requireGuest(req);
    try {
      const room = await deps.rooms.rematch(req.params.code, guest.id);
      return { room };
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Rematch failed' });
    }
  });
}
