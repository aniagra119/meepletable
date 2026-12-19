import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { BotDifficulty, GameRegistry, GuestProfile, RoomMode } from '@meepletable/engine';
import { AppError, UnauthorizedError } from '../errors.js';
import type { IdentityService } from '../services/identity.js';
import type { MatchArchiveService } from '../services/matchArchive.js';
import type { RoomManager } from '../services/roomManager.js';
import type { WsHub } from '../services/wsHub.js';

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

function handleRouteError(reply: FastifyReply, err: unknown, fallbackMessage: string) {
  if (err instanceof AppError) {
    return reply.code(err.statusCode).send({ error: err.message, code: err.code });
  }
  return reply.code(400).send({
    error: err instanceof Error ? err.message : fallbackMessage,
    code: 'BAD_REQUEST',
  });
}

export function registerApiRoutes(
  app: FastifyInstance,
  deps: {
    registry: GameRegistry;
    identity: IdentityService;
    rooms: RoomManager;
    wsHub: WsHub;
    matches?: MatchArchiveService;
  },
): void {
  const startedAt = Date.now();
  const requireGuest = (req: FastifyRequest): GuestProfile => {
    const guest = deps.identity.authenticateToken(extractBearer(req));
    if (!guest) {
      throw new UnauthorizedError();
    }
    return guest;
  };

  app.get('/api/health', async () => ({
    ok: true,
    gamesCount: deps.registry.list().length,
    serverTime: Date.now(),
  }));

  app.get('/api/metrics', async () => {
    const ws = deps.wsHub.getMetrics();
    return {
      ok: true,
      uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
      activeRooms: ws.activeRooms,
      connectedSockets: ws.totalSockets,
      activeLocks: deps.rooms.getActiveLockCount(),
      gamesCount: deps.registry.list().length,
    };
  });

  app.get('/api/games', async () => ({
    games: deps.registry.listMeta(),
  }));

  app.get<{ Querystring: { gameId?: string; limit?: string } }>(
    '/api/matches/recent',
    async (req) => {
      const limit = req.query.limit ? Number(req.query.limit) : 12;
      const items = deps.matches
        ? await deps.matches.listRecent(req.query.gameId || undefined, Number.isFinite(limit) ? limit : 12)
        : [];
      return { matches: items };
    },
  );

  app.get<{ Params: { matchId: string } }>('/api/matches/:matchId', async (req, reply) => {
    const match = deps.matches ? await deps.matches.getById(req.params.matchId) : null;
    if (!match) {
      return reply.code(404).send({ error: 'Match record not found', code: 'NOT_FOUND' });
    }
    return { match };
  });

  app.post<{ Body: { name: string; avatar?: string; color?: string } }>(
    '/api/guest',
    async (req, reply) => {
      const { name, avatar, color } = req.body ?? {};
      if (!name || typeof name !== 'string' || name.trim().length === 0) {
        return reply.code(400).send({ error: 'Display name is required', code: 'VALIDATION_ERROR' });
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
      if (updated) {
        await deps.rooms.syncGuestProfile(updated);
      }
      return { profile: updated };
    },
  );

  app.post<{ Body: { recoveryCode: string } }>('/api/guest/recover', async (req, reply) => {
    const code = req.body?.recoveryCode;
    if (!code || typeof code !== 'string') {
      return reply.code(400).send({ error: 'Recovery PIN is required', code: 'VALIDATION_ERROR' });
    }
    const recovered = deps.identity.recoverByCode(code);
    if (!recovered) {
      return reply.code(404).send({ error: 'No session matches that recovery PIN', code: 'NOT_FOUND' });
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
      botDifficulty?: BotDifficulty;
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
        return reply.code(403).send({ error: 'Valid room creation passcode required', code: 'FORBIDDEN' });
      }
    }
    try {
      const room = deps.rooms.createRoom(guest, req.body);
      return reply.code(201).send({ room });
    } catch (err) {
      return handleRouteError(reply, err, 'Failed to create room');
    }
  });

  app.get<{ Params: { code: string } }>('/api/rooms/:code', async (req, reply) => {
    const viewer = deps.identity.authenticateToken(extractBearer(req));
    const room = deps.rooms.getRoomDetail(req.params.code, viewer?.id ?? null);
    if (!room) return reply.code(404).send({ error: 'Room not found', code: 'NOT_FOUND' });
    return { room };
  });

  app.post<{ Params: { code: string } }>('/api/rooms/:code/join', async (req, reply) => {
    const guest = requireGuest(req);
    try {
      const room = await deps.rooms.joinRoom(req.params.code, guest);
      return { room };
    } catch (err) {
      return handleRouteError(reply, err, 'Join failed');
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
        return handleRouteError(reply, err, 'Team switch failed');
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
        return handleRouteError(reply, err, 'Seat update failed');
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
        return handleRouteError(reply, err, 'Add bot failed');
      }
    },
  );

  app.delete<{ Params: { code: string } }>('/api/rooms/:code', async (req, reply) => {
    const guest = requireGuest(req);
    try {
      return await deps.rooms.closeRoom(req.params.code, guest.id);
    } catch (err) {
      return handleRouteError(reply, err, 'Close table failed');
    }
  });

  app.delete<{ Params: { code: string; playerId: string } }>(
    '/api/rooms/:code/players/:playerId',
    async (req, reply) => {
      const guest = requireGuest(req);
      try {
        return await deps.rooms.removePlayer(req.params.code, guest.id, req.params.playerId);
      } catch (err) {
        return handleRouteError(reply, err, 'Remove failed');
      }
    },
  );

  app.patch<{
    Params: { code: string };
    Body: {
      mode?: RoomMode;
      allowUndo?: boolean;
      botDifficulty?: BotDifficulty;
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
      return handleRouteError(reply, err, 'Update failed');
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
        return handleRouteError(reply, err, 'Start failed');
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
        return handleRouteError(reply, err, 'Action rejected');
      }
    },
  );

  app.post<{ Params: { code: string } }>('/api/rooms/:code/undo', async (req, reply) => {
    const guest = requireGuest(req);
    try {
      const room = await deps.rooms.undoAction(req.params.code, guest.id);
      return { room };
    } catch (err) {
      return handleRouteError(reply, err, 'Undo failed');
    }
  });

  app.post<{ Params: { code: string } }>('/api/rooms/:code/rematch', async (req, reply) => {
    const guest = requireGuest(req);
    try {
      const room = await deps.rooms.rematch(req.params.code, guest.id);
      return { room };
    } catch (err) {
      return handleRouteError(reply, err, 'Rematch failed');
    }
  });

  app.post<{ Params: { code: string }; Body: { gameId: string; options?: Record<string, unknown> } }>(
    '/api/rooms/:code/switch-game',
    async (req, reply) => {
      const guest = requireGuest(req);
      try {
        const room = await deps.rooms.switchGame(
          req.params.code,
          guest.id,
          req.body.gameId,
          req.body.options,
        );
        return { room };
      } catch (err) {
        return handleRouteError(reply, err, 'Switch game failed');
      }
    },
  );

  app.post<{ Params: { code: string } }>('/api/rooms/:code/step-out', async (req, reply) => {
    const guest = requireGuest(req);
    try {
      const room = await deps.rooms.stepOutToBot(req.params.code, guest.id);
      return { room };
    } catch (err) {
      return handleRouteError(reply, err, 'Step out failed');
    }
  });

  app.post<{ Params: { code: string }; Body: { targetPlayerId: string; enabled: boolean } }>(
    '/api/rooms/:code/stand-in',
    async (req, reply) => {
      const guest = requireGuest(req);
      try {
        const room = await deps.rooms.setBotStandIn(
          req.params.code,
          guest.id,
          req.body.targetPlayerId,
          Boolean(req.body.enabled),
        );
        return { room };
      } catch (err) {
        return handleRouteError(reply, err, 'Bot stand-in update failed');
      }
    },
  );

  app.post<{ Params: { code: string } }>('/api/rooms/:code/reclaim', async (req, reply) => {
    const guest = requireGuest(req);
    try {
      const room = await deps.rooms.reclaimSeat(req.params.code, guest.id);
      return { room };
    } catch (err) {
      return handleRouteError(reply, err, 'Seat reclaim failed');
    }
  });

  app.post<{ Params: { code: string }; Body: { targetPlayerId: string } }>(
    '/api/rooms/:code/vote-kick',
    async (req, reply) => {
      const guest = requireGuest(req);
      try {
        const room = await deps.rooms.castKickVote(
          req.params.code,
          guest.id,
          req.body.targetPlayerId,
        );
        return { room };
      } catch (err) {
        return handleRouteError(reply, err, 'Vote failed');
      }
    },
  );

  app.delete<{ Params: { code: string } }>('/api/rooms/:code/vote-kick', async (req, reply) => {
    const guest = requireGuest(req);
    try {
      const room = await deps.rooms.cancelKickVote(req.params.code, guest.id);
      return { room };
    } catch (err) {
      return handleRouteError(reply, err, 'Cancel vote failed');
    }
  });

  app.post<{ Params: { code: string }; Body: { targetPlayerId: string } }>(
    '/api/rooms/:code/host',
    async (req, reply) => {
      const guest = requireGuest(req);
      try {
        const room = await deps.rooms.transferHost(
          req.params.code,
          guest.id,
          req.body.targetPlayerId,
        );
        return { room };
      } catch (err) {
        return handleRouteError(reply, err, 'Host transfer failed');
      }
    },
  );
}
