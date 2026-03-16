import { existsSync, readFileSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { exchangeForCopilotToken, type CopilotTokenResponse } from './github-copilot-auth.js';

const REFRESH_BUFFER_SECONDS = 300;

interface CachedToken {
  githubToken: string;
  copilotToken: string;
  expiresAt: number;
}

function getCacheDir(): string {
  return join(process.env.HOME ?? homedir(), '.cisco-authn');
}

function getCacheFile(): string {
  return join(getCacheDir(), 'copilot-token.json');
}

function readCache(): CachedToken | null {
  try {
    const cacheFile = getCacheFile();
    if (!existsSync(cacheFile)) return null;
    const raw = readFileSync(cacheFile, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'githubToken' in parsed &&
      'copilotToken' in parsed &&
      'expiresAt' in parsed &&
      typeof (parsed as CachedToken).githubToken === 'string' &&
      typeof (parsed as CachedToken).copilotToken === 'string' &&
      typeof (parsed as CachedToken).expiresAt === 'number'
    ) {
      return parsed as CachedToken;
    }
    return null;
  } catch {
    return null;
  }
}

function writeCache(entry: CachedToken): void {
  try {
    const cacheDir = getCacheDir();
    const cacheFile = getCacheFile();
    mkdirSync(cacheDir, { recursive: true, mode: 0o700 });
    chmodSync(cacheDir, 0o700);
    writeFileSync(cacheFile, JSON.stringify(entry, null, 2), 'utf8');
    chmodSync(cacheFile, 0o600);
  } catch {
    // Cache write failures are non-fatal; token still works in-memory.
  }
}

function isExpired(expiresAt: number): boolean {
  return Date.now() / 1000 >= expiresAt - REFRESH_BUFFER_SECONDS;
}

export async function getCopilotToken(): Promise<string | null> {
  const cached = readCache();
  if (!cached) return null;

  if (!isExpired(cached.expiresAt)) {
    return cached.copilotToken;
  }

  return refreshCopilotToken(cached.githubToken);
}

export async function refreshCopilotToken(githubToken: string): Promise<string | null> {
  try {
    const response: CopilotTokenResponse = await exchangeForCopilotToken(githubToken);
    const entry: CachedToken = {
      githubToken,
      copilotToken: response.token,
      expiresAt: response.expires_at,
    };
    writeCache(entry);
    return response.token;
  } catch {
    return null;
  }
}

export function saveCopilotToken(githubToken: string, copilotToken: string, expiresAt: number): void {
  writeCache({ githubToken, copilotToken, expiresAt });
}

export function clearCopilotToken(): void {
  try {
    const cacheFile = getCacheFile();
    if (existsSync(cacheFile)) {
      writeFileSync(cacheFile, '{}', 'utf8');
      chmodSync(cacheFile, 0o600);
    }
  } catch {
  }
}

export function hasCachedToken(): boolean {
  const cached = readCache();
  if (!cached) return false;
  return !isExpired(cached.expiresAt);
}
