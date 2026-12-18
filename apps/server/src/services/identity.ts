import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { GuestProfile } from '@meepletable/engine';
import type { Repository } from '../db/repository.js';

const AVATAR_POOL = ['🦊', '🐻', '🐸', '🦉', '🐼', '🦁', '🐙', '🦄', '🐝', '🐢'];
const COLOR_POOL = [
  '#f59e0b',
  '#3b82f6',
  '#10b981',
  '#8b5cf6',
  '#ec4899',
  '#ef4444',
  '#06b6d4',
  '#84cc16',
];

const SAFE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function generateToken(): string {
  return randomBytes(24).toString('base64url');
}

function generateRecoveryCode(): string {
  const bytes = randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += SAFE_CHARS[bytes[i]! % SAFE_CHARS.length];
  }
  return out;
}

export class IdentityService {
  constructor(private readonly repo: Repository) {}

  createGuest(input: { name: string; avatar?: string; color?: string }): {
    token: string;
    profile: GuestProfile;
  } {
    const cleanName = input.name.trim().slice(0, 24) || 'Player';
    const avatar = input.avatar?.trim() || AVATAR_POOL[Math.floor(Math.random() * AVATAR_POOL.length)]!;
    const color = input.color?.trim() || COLOR_POOL[Math.floor(Math.random() * COLOR_POOL.length)]!;

    const id = `g_${randomUUID().slice(0, 12)}`;
    const token = generateToken();
    const recoveryCode = generateRecoveryCode();

    this.repo.createGuest({
      id,
      tokenHash: hashToken(token),
      recoveryCode,
      name: cleanName,
      avatar,
      color,
      createdAt: Date.now(),
    });

    return {
      token,
      profile: { id, name: cleanName, avatar, color, recoveryCode },
    };
  }

  authenticateToken(token: string | undefined | null): GuestProfile | null {
    if (!token) return null;
    const row = this.repo.findGuestByTokenHash(hashToken(token));
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      avatar: row.avatar,
      color: row.color,
      recoveryCode: row.recoveryCode,
    };
  }

  updateProfile(
    guestId: string,
    input: { name?: string; avatar?: string; color?: string },
  ): void {
    const cleanName = input.name?.trim().slice(0, 24);
    if (!cleanName) return;
    this.repo.updateGuestProfile(
      guestId,
      cleanName,
      input.avatar?.trim() || '🦊',
      input.color?.trim() || '#f59e0b',
    );
  }

  recoverByCode(recoveryCode: string): { token: string; profile: GuestProfile } | null {
    const row = this.repo.findGuestByRecoveryCode(recoveryCode);
    if (!row) return null;
    const token = generateToken();
    this.repo.updateGuestToken(row.id, hashToken(token));
    return {
      token,
      profile: {
        id: row.id,
        name: row.name,
        avatar: row.avatar,
        color: row.color,
        recoveryCode: row.recoveryCode,
      },
    };
  }
}
