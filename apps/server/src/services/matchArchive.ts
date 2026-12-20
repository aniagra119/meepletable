import { readFile } from 'node:fs/promises';
import {
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
  QueryCommand,
} from '@aws-sdk/client-dynamodb';
import type { ArchivedMatch } from '@meepletable/engine';

export interface AwsTempCredentials {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  expiration: Date;
}

/**
 * Parses an AWS shared credentials INI file on every refresh cycle and returns
 * a short expiration TTL so AWS SDK v3 re-reads SSM Hybrid rotated STS tokens
 * from disk instead of caching the first token until process restart.
 */
export function createRefreshingIniCredentialsProvider(
  filePath: string,
  profile = 'default',
  ttlMs = 10 * 60_000,
): () => Promise<AwsTempCredentials> {
  return async () => {
    const raw = await readFile(filePath, 'utf8');
    let inSection = false;
    const values: Record<string, string> = {};

    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith(';')) continue;
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        const name = trimmed.slice(1, -1).trim();
        inSection = name === profile;
        continue;
      }
      if (!inSection) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const value = trimmed.slice(eq + 1).trim();
      values[key] = value;
    }

    const accessKeyId = values.aws_access_key_id;
    const secretAccessKey = values.aws_secret_access_key;
    const sessionToken = values.aws_session_token;

    if (!accessKeyId || !secretAccessKey) {
      throw new Error(`Missing AWS credentials for profile [${profile}] in ${filePath}`);
    }

    return {
      accessKeyId,
      secretAccessKey,
      ...(sessionToken ? { sessionToken } : {}),
      expiration: new Date(Date.now() + ttlMs),
    };
  };
}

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
    const credsFile = process.env.AWS_SHARED_CREDENTIALS_FILE?.trim();
    const useRefreshingIni = Boolean(credsFile && credsFile !== '/dev/null');
    this.client = this.tableName
      ? new DynamoDBClient({
          region: opts.region || process.env.AWS_REGION || 'ap-south-1',
          ...(useRefreshingIni
            ? {
                credentials: createRefreshingIniCredentialsProvider(
                  credsFile!,
                  process.env.AWS_PROFILE?.trim() || 'default',
                ),
              }
            : {}),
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

  async listRecent(
    gameId?: string,
    limit = 12,
    allGameIds?: readonly string[],
  ): Promise<ArchivedMatch[]> {
    const bounded = Math.max(1, Math.min(50, limit));
    if (this.client && this.tableName) {
      const queryOne = async (gid: string): Promise<ArchivedMatch[]> => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3000);
        try {
          const res = await this.client!.send(
            new QueryCommand({
              TableName: this.tableName!,
              IndexName: 'by-game',
              KeyConditionExpression: 'gameId = :gid',
              ExpressionAttributeValues: { ':gid': { S: gid } },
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
          this.logger?.warn({ err, gameId: gid }, 'Failed to query recent matches from DynamoDB');
          return [];
        } finally {
          clearTimeout(timer);
        }
      };

      if (gameId) {
        return queryOne(gameId);
      }

      if (allGameIds && allGameIds.length > 0) {
        const groups = await Promise.all(allGameIds.map((gid) => queryOne(gid)));
        const deduped = new Map<string, ArchivedMatch>();
        for (const list of groups) {
          for (const match of list) {
            deduped.set(match.matchId, match);
          }
        }
        return Array.from(deduped.values())
          .sort((a, b) => b.finishedAt - a.finishedAt)
          .slice(0, bounded);
      }
    }

    return Array.from(this.memory.values())
      .filter((m) => !gameId || m.gameId === gameId)
      .sort((a, b) => b.finishedAt - a.finishedAt)
      .slice(0, bounded);
  }
}
