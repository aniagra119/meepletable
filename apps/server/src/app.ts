import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { createDefaultRegistry } from '@meepletable/games';
import { openDatabase } from './db/schema.js';
import { Repository, type PruneOptions, type PruneResult } from './db/repository.js';
import { IdentityService } from './services/identity.js';
import { MatchArchiveService } from './services/matchArchive.js';
import { RoomManager } from './services/roomManager.js';
import { WsHub, isTrustedProxyAddress } from './services/wsHub.js';
import { IpRateLimiter } from './services/rateLimit.js';
import { AppError } from './errors.js';
import { registerApiRoutes } from './routes/api.js';

export interface ServerConfig {
  dbPath?: string;
  botDelayMs?: number;
  publicBaseUrl?: string;
  staticDir?: string;
  logger?: boolean;
  rateLimit?: boolean;
  cleanupIntervalMs?: number;
  wsHeartbeatMs?: number;
  pruneOptions?: PruneOptions;
  adminActivityKey?: string;
}

export interface ServerContext {
  app: FastifyInstance;
  rooms: RoomManager;
  identity: IdentityService;
  wsHub: WsHub;
  matches: MatchArchiveService;
  runCleanup: (override?: PruneOptions) => PruneResult;
  close: () => Promise<void>;
}

export async function createServer(config: ServerConfig = {}): Promise<ServerContext> {
  const dbPath = config.dbPath ?? process.env.DB_PATH ?? './data/meepletable.sqlite';
  const db = openDatabase(dbPath);
  const repo = new Repository(db);
  const registry = createDefaultRegistry();
  const enableRateLimit =
    config.rateLimit ??
    (process.env.NODE_ENV === 'production' || process.env.ENABLE_RATE_LIMIT === '1');
  const identity = new IdentityService(repo);
  const matches = new MatchArchiveService({
    tableName: process.env.MATCH_ARCHIVE_TABLE,
    region: process.env.AWS_REGION,
  });
  const wsHub = new WsHub(identity, {
    enforceMsgRateLimit: enableRateLimit,
    heartbeatIntervalMs: config.wsHeartbeatMs,
  });

  const rooms = new RoomManager(repo, registry, {
    botDelayMs: config.botDelayMs ?? 900,
    publicBaseUrl: config.publicBaseUrl ?? process.env.PUBLIC_BASE_URL ?? '',
    isPlayerConnected: (code, pid) => wsHub.isPlayerConnected(code, pid),
    onRoomChanged: (code) => wsHub.broadcastRoom(code),
    onRoomClosed: (code, msg) => wsHub.closeRoom(code, msg),
    onMatchArchived: (match) => {
      void matches.save(match);
    },
  });
  wsHub.attachManager(rooms);

  const publicBaseUrl = config.publicBaseUrl ?? process.env.PUBLIC_BASE_URL ?? '';
  let allowedOrigin: string | null = null;
  if (publicBaseUrl) {
    try {
      allowedOrigin = new URL(publicBaseUrl).origin;
    } catch {
      allowedOrigin = null;
    }
  }

  const app = Fastify({
    logger: config.logger ?? false,
    trustProxy: (address, hop) => hop === 0 && isTrustedProxyAddress(address),
    bodyLimit: 64 * 1024,
  });
  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (allowedOrigin && origin === allowedOrigin) return cb(null, true);
      if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
        return cb(null, true);
      }
      if (!allowedOrigin && process.env.NODE_ENV !== 'production') {
        return cb(null, true);
      }
      return cb(new Error('Origin not allowed'), false);
    },
  });

  const rateLimiter = new IpRateLimiter();

  if (enableRateLimit) {
    app.addHook('onRequest', async (req, reply) => {
      const pathOnly = (req.url ?? '').split('?')[0] ?? '/';
      const ip = req.ip || 'unknown';

      let bucket: { key: string; limit: number; windowMs: number } | null = null;
      if (
        req.method === 'POST' &&
        (pathOnly === '/api/guest' || pathOnly === '/api/guest/recover')
      ) {
        bucket = { key: `guest:${ip}`, limit: 15, windowMs: 60_000 };
      } else if (req.method === 'POST' && pathOnly === '/api/rooms') {
        bucket = { key: `rooms:${ip}`, limit: 20, windowMs: 60_000 };
      } else if (pathOnly.startsWith('/api/')) {
        bucket = { key: `api:${ip}`, limit: 180, windowMs: 60_000 };
      } else if (pathOnly.startsWith('/art/') || pathOnly.startsWith('/sfx/')) {
        bucket = { key: `media:${ip}`, limit: 400, windowMs: 60_000 };
      }

      if (!bucket) return;
      const res = rateLimiter.check(bucket.key, bucket.limit, bucket.windowMs);
      if (!res.allowed) {
        reply.header('Retry-After', String(res.retryAfterSec));
        return reply.code(429).send({ error: 'Too many requests, please slow down.' });
      }
    });
  }

  const runCleanup = (override?: PruneOptions): PruneResult =>
    repo.pruneData({
      ...config.pruneOptions,
      ...override,
      protectedRoomCodes: override?.protectedRoomCodes ?? wsHub.getActiveRoomCodes(),
    });

  // Run initial sweep on boot and periodically thereafter
  runCleanup();
  const cleanupTimer = setInterval(() => {
    try {
      const res = runCleanup();
      if (res.deletedByTtl + res.deletedByFifo + res.deletedGuests > 0 && config.logger) {
        app.log.info({ prune: res }, 'Cleaned up stale SQLite data');
      }
    } catch (err) {
      app.log.error({ err }, 'SQLite cleanup sweep failed');
    }
  }, config.cleanupIntervalMs ?? 5 * 60 * 1000);
  cleanupTimer.unref();

  let cdnOrigin = '';
  const rawCdn = process.env.CDN_ORIGIN ?? process.env.VITE_CDN_URL ?? '';
  if (rawCdn) {
    try {
      cdnOrigin = new URL(rawCdn).origin;
    } catch {
      cdnOrigin = '';
    }
  }
  const scriptSrcAllow = cdnOrigin ? `'self' ${cdnOrigin}` : "'self'";
  const styleSrcAllow = cdnOrigin
    ? `'self' ${cdnOrigin} 'unsafe-inline' https://fonts.googleapis.com`
    : "'self' 'unsafe-inline' https://fonts.googleapis.com";
  const mediaSrcAllow = cdnOrigin
    ? `'self' ${cdnOrigin} blob: mediastream:`
    : `'self' blob: mediastream:`;
  const imgSrcAllow = cdnOrigin ? `'self' ${cdnOrigin} data: blob:` : "'self' data: blob:";
  const connectSrcAllow = cdnOrigin ? `'self' ${cdnOrigin} ws: wss:` : "'self' ws: wss:";

  app.addHook('onSend', async (_req, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    reply.header('X-Frame-Options', 'SAMEORIGIN');
    reply.header(
      'Content-Security-Policy',
      `default-src 'self'; script-src ${scriptSrcAllow}; style-src ${styleSrcAllow}; font-src 'self' https://fonts.gstatic.com data:; img-src ${imgSrcAllow}; media-src ${mediaSrcAllow}; connect-src ${connectSrcAllow}; frame-ancestors 'self'`,
    );
    return payload;
  });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof AppError) {
      return reply.code(err.statusCode).send({ error: err.message, code: err.code });
    }
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    const message = err instanceof Error ? err.message : 'Internal server error';
    return reply.code(status).send({ error: message });
  });

  const adminActivityKey = (
    config.adminActivityKey ??
    process.env.ADMIN_ACTIVITY_KEY ??
    ''
  ).trim();
  registerApiRoutes(app, { registry, repo, identity, rooms, wsHub, matches, adminActivityKey });

  // Serve compiled web PWA if present
  const here = dirname(fileURLToPath(import.meta.url));
  const defaultWebDist = resolve(here, '../../web/dist');
  const staticDir = config.staticDir ?? defaultWebDist;

  if (existsSync(staticDir)) {
    await app.register(fastifyStatic, {
      root: staticDir,
      prefix: '/',
      wildcard: false,
      cacheControl: false,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
          res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        } else if (filePath.includes('/assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (filePath.includes('/art/') || filePath.includes('/sfx/')) {
          res.setHeader('Cache-Control', 'public, max-age=2592000, stale-while-revalidate=86400');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=3600');
        }
      },
    });

    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/') || req.url.startsWith('/ws')) {
        return reply.code(404).send({ error: 'Not found' });
      }
      return reply.sendFile('index.html');
    });
  }

  app.server.on('upgrade', (req, socket, head) => {
    wsHub.handleUpgrade(req, socket, head);
  });

  return {
    app,
    rooms,
    identity,
    wsHub,
    matches,
    runCleanup,
    close: async () => {
      clearInterval(cleanupTimer);
      rooms.dispose();
      rateLimiter.close();
      wsHub.broadcastRestarting();
      wsHub.closeAll();
      await app.close();
      try {
        db.exec('PRAGMA wal_checkpoint(PASSIVE);');
      } catch {
        // Ignore on :memory: databases
      }
      db.close();
    },
  };
}
