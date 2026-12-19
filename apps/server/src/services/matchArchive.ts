import {
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
  QueryCommand,
} from '@aws-sdk/client-dynamodb';
import type { ArchivedMatch } from '@meepletable/engine';

export interface MatchArchiveOptions {
  tableName?: string;
  region?: string;
  logger?: { warn: (obj: unknown, msg?: string) => void };
}

/**
 * Cold match-history archive backed by DynamoDB (Provisioned Free Tier).
 * Falls back cleanly to an in-memory bounded ring for local dev and tests.
 */
export class MatchArchiveService {
  private readonly tableName: string | null;
  private readonly client: DynamoDBClient | null;
  private readonly memory = new Map<string, ArchivedMatch>();
  private readonly logger?: MatchArchiveOptions['logger'];

  constructor(opts: MatchArchiveOptions = {}) {
    this.tableName = opts.tableName?.trim() || null;
    this.logger = opts.logger;
    this.client = this.tableName
      ? new DynamoDBClient({
          region: opts.region || process.env.AWS_REGION || 'ap-south-1',
        })
      : null;
  }

  private remember(match: ArchivedMatch): void {
    this.memory.set(match.matchId, match);
    if (this.memory.size > 200) {
      const oldestKey = this.memory.keys().next().value;
      if (oldestKey) this.memory.delete(oldestKey);
    }
  }

  async save(match: ArchivedMatch): Promise<void> {
    this.remember(match);
    if (!this.client || !this.tableName) return;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      await this.client.send(
        new PutItemCommand({
          TableName: this.tableName,
          Item: {
            matchId: { S: match.matchId },
            gameId: { S: match.gameId },
            finishedAt: { N: String(match.finishedAt) },
            payload: { S: JSON.stringify(match) },
          },
        }),
        { abortSignal: controller.signal },
      );
    } catch (err) {
      this.logger?.warn({ err, matchId: match.matchId }, 'Failed to archive match to DynamoDB');
    } finally {
      clearTimeout(timer);
    }
  }

  async getById(matchId: string): Promise<ArchivedMatch | null> {
    const cached = this.memory.get(matchId);
    if (cached) return cached;
    if (!this.client || !this.tableName) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const res = await this.client.send(
        new GetItemCommand({
          TableName: this.tableName,
          Key: { matchId: { S: matchId } },
        }),
        { abortSignal: controller.signal },
      );
      const raw = res.Item?.payload?.S;
      if (!raw) return null;
      const parsed = JSON.parse(raw) as ArchivedMatch;
      this.remember(parsed);
      return parsed;
    } catch (err) {
      this.logger?.warn({ err, matchId }, 'Failed to fetch match from DynamoDB');
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async listRecent(gameId?: string, limit = 12): Promise<ArchivedMatch[]> {
    const bounded = Math.max(1, Math.min(30, limit));
    if (this.client && this.tableName && gameId) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      try {
        const res = await this.client.send(
          new QueryCommand({
            TableName: this.tableName,
            IndexName: 'by-game',
            KeyConditionExpression: 'gameId = :gid',
            ExpressionAttributeValues: { ':gid': { S: gameId } },
            ScanIndexForward: false,
            Limit: bounded,
          }),
          { abortSignal: controller.signal },
        );
        const items: ArchivedMatch[] = [];
        for (const item of res.Items ?? []) {
          const raw = item.payload?.S;
          if (!raw) continue;
          items.push(JSON.parse(raw) as ArchivedMatch);
        }
        return items;
      } catch (err) {
        this.logger?.warn({ err, gameId }, 'Failed to query recent matches from DynamoDB');
      } finally {
        clearTimeout(timer);
      }
    }

    return Array.from(this.memory.values())
      .filter((m) => !gameId || m.gameId === gameId)
      .sort((a, b) => b.finishedAt - a.finishedAt)
      .slice(0, bounded);
  }
}
