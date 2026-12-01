import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ObservationStore, Session } from './observations.js';
import { sha256Parts } from '../core/sha256.js';

export function fileStore(dir = join(tmpdir(), 'irwb-measure')): ObservationStore {
  const file = (key: string) => join(dir, `${sha256Parts([key])}.json`);
  return {
    session(key) {
      try {
        return JSON.parse(readFileSync(file(key), 'utf8')) as Session;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
        throw error;
      }
    },
    save(session) {
      mkdirSync(dir, { recursive: true });
      const temporary = join(dir, `.${randomUUID()}.tmp`);
      try {
        writeFileSync(temporary, JSON.stringify(session), { flag: 'wx' });
        renameSync(temporary, file(session.key));
      } finally {
        try {
          unlinkSync(temporary);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        }
      }
    },
  };
}
