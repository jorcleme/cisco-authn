import { homedir } from 'node:os';
import { join } from 'node:path';
import { writeFile, rename, mkdir, chmod, readFile, readdir, unlink } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';

const STORE_DIR = join(homedir(), '.cisco', 'authkit', 'envs');
const ACTIVE_ENV_FILE = join(homedir(), '.cisco', 'authkit', 'active-env');

const EnvCredentialsSchema = z.object({
  clientId: z.string(),
  clientSecret: z.string(),
  discoveryUrl: z.string().optional(),
  tokenIntrospectionUrl: z.string().optional(),
});

const EnvRecordSchema = z.object({
  name: z.string(),
  credentials: EnvCredentialsSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});

export interface EnvCredentials {
  clientId: string;
  clientSecret: string;
  discoveryUrl?: string;
  tokenIntrospectionUrl?: string;
}

export interface EnvRecord {
  name: string;
  credentials: EnvCredentials;
  createdAt: string;
  updatedAt: string;
}

async function atomicWrite(filePath: string, content: string): Promise<void> {
  const tmpPath = filePath + '.tmp.' + randomBytes(4).toString('hex');
  await writeFile(tmpPath, content, 'utf8');
  try {
    await chmod(tmpPath, 0o600);
  } catch {
    /* chmod is a no-op on Windows */
  }
  await rename(tmpPath, filePath);
}

export class EnvStore {
  private async ensureDir(): Promise<void> {
    await mkdir(STORE_DIR, { recursive: true });
    try {
      await chmod(STORE_DIR, 0o700);
    } catch {
      /* chmod is a no-op on Windows */
    }
  }

  async list(): Promise<EnvRecord[]> {
    await this.ensureDir();

    let entries: string[];
    try {
      entries = await readdir(STORE_DIR);
    } catch {
      return [];
    }

    const records: EnvRecord[] = [];

    for (const entry of entries) {
      if (!entry.endsWith('.json')) continue;

      try {
        const raw = await readFile(join(STORE_DIR, entry), 'utf8');
        const parsed = JSON.parse(raw) as unknown;
        const result = EnvRecordSchema.safeParse(parsed);

        if (result.success) {
          records.push(result.data as EnvRecord);
        } else {
          console.error(`[env-store] Skipping corrupt file: ${entry}`);
        }
      } catch {
        console.error(`[env-store] Skipping unreadable file: ${entry}`);
      }
    }

    return records.sort((a, b) => a.name.localeCompare(b.name));
  }

  async get(name: string): Promise<EnvRecord | null> {
    await this.ensureDir();

    const filePath = join(STORE_DIR, `${name}.json`);

    try {
      const raw = await readFile(filePath, 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      const result = EnvRecordSchema.safeParse(parsed);

      if (result.success) {
        return result.data as EnvRecord;
      }

      console.error(`[env-store] Corrupt env file: ${name}.json`);
      return null;
    } catch {
      return null;
    }
  }

  async add(name: string, credentials: EnvCredentials): Promise<void> {
    await this.ensureDir();

    const filePath = join(STORE_DIR, `${name}.json`);
    const now = new Date().toISOString();

    const existing = await this.get(name);

    const record: EnvRecord = {
      name,
      credentials,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    await atomicWrite(filePath, JSON.stringify(record, null, 2) + '\n');
  }

  async remove(name: string): Promise<void> {
    const filePath = join(STORE_DIR, `${name}.json`);

    try {
      await unlink(filePath);
    } catch {
      /* No-op if file does not exist */
    }
  }

  async getActive(): Promise<string | null> {
    try {
      const content = await readFile(ACTIVE_ENV_FILE, 'utf8');
      const name = content.trim();
      return name.length > 0 ? name : null;
    } catch {
      return null;
    }
  }

  async setActive(name: string): Promise<void> {
    const record = await this.get(name);

    if (!record) {
      throw new Error(`Environment "${name}" not found`);
    }

    await mkdir(join(homedir(), '.cisco', 'authkit'), { recursive: true });
    await atomicWrite(ACTIVE_ENV_FILE, name + '\n');
  }

  async clearActive(): Promise<void> {
    try {
      await unlink(ACTIVE_ENV_FILE);
    } catch {
      /* No-op if file does not exist */
    }
  }
}

export const envStore = new EnvStore();
