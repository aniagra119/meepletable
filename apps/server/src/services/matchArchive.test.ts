import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createRefreshingIniCredentialsProvider } from './matchArchive.js';

const tempDirs: string[] = [];

async function makeTempCredsFile(contents: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'meepletable-aws-creds-'));
  tempDirs.push(dir);
  const filePath = join(dir, 'credentials');
  await writeFile(filePath, contents, 'utf8');
  return filePath;
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

describe('createRefreshingIniCredentialsProvider', () => {
  it('parses SSM Hybrid spaced INI entries and refreshes after file rotation', async () => {
    const filePath = await makeTempCredsFile(
      [
        '[default]',
        'aws_access_key_id     = ASIA_FIRST_KEY',
        'aws_secret_access_key = SECRET_ONE',
        'aws_session_token     = TOKEN_ONE',
        '',
        '[other]',
        'aws_access_key_id     = OTHER_KEY',
        'aws_secret_access_key = OTHER_SECRET',
      ].join('\n'),
    );

    const provider = createRefreshingIniCredentialsProvider(filePath, 'default', 60_000);
    const first = await provider();
    expect(first.accessKeyId).toBe('ASIA_FIRST_KEY');
    expect(first.secretAccessKey).toBe('SECRET_ONE');
    expect(first.sessionToken).toBe('TOKEN_ONE');
    expect(first.expiration.getTime()).toBeGreaterThan(Date.now());

    // Simulate SSM Hybrid rewriting credentials on disk
    await writeFile(
      filePath,
      [
        '[default]',
        'aws_access_key_id     = ASIA_SECOND_KEY',
        'aws_secret_access_key = SECRET_TWO',
        'aws_session_token     = TOKEN_TWO',
      ].join('\n'),
      'utf8',
    );

    const second = await provider();
    expect(second.accessKeyId).toBe('ASIA_SECOND_KEY');
    expect(second.secretAccessKey).toBe('SECRET_TWO');
    expect(second.sessionToken).toBe('TOKEN_TWO');
    expect(second.expiration.getTime()).toBeGreaterThan(Date.now());
  });

  it('rejects cleanly when the requested profile or required keys are missing', async () => {
    const filePath = await makeTempCredsFile('[default]\naws_access_key_id = ONLY_KEY\n');
    const missingKey = createRefreshingIniCredentialsProvider(filePath, 'default');
    await expect(missingKey()).rejects.toThrow('Missing AWS credentials for profile [default]');

    const missingProfile = createRefreshingIniCredentialsProvider(filePath, 'staging');
    await expect(missingProfile()).rejects.toThrow('Missing AWS credentials for profile [staging]');
  });
});
