import { createServer } from './app.js';

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '0.0.0.0';

const ctx = await createServer({
  logger: process.env.NODE_ENV !== 'test',
});

await ctx.app.listen({ port, host });
console.log(`🎲 MeepleTable server listening on http://${host}:${port}`);

const shutdown = async () => {
  await ctx.close();
  process.exit(0);
};

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
