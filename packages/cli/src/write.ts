/**
 * Writing generated files. With `read.ts`, the only place in the project that
 * touches `fs` — generators return files and never write them (ADR-0007).
 *
 * Two behaviours matter to the people consuming the output:
 *
 * - A file whose contents are already identical is NOT rewritten. Engines
 *   watch timestamps: rewriting an unchanged file makes Unity reimport and
 *   recompile for nothing.
 * - Nothing is ever deleted, and nothing is written outside the output
 *   directory (ARCHITECTURE.md, *Output conventions*). A quest removed from the
 *   document leaves its old file behind; deleting it is the user's call.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import type { EmittedFile } from '@openquest/generators';

export type WriteStatus = 'written' | 'unchanged';

export interface FileWrite {
  readonly path: string;
  readonly status: WriteStatus;
}

export type WriteOutcome =
  | { readonly ok: true; readonly writes: readonly FileWrite[] }
  | { readonly ok: false; readonly path: string; readonly reason: string; readonly writes: readonly FileWrite[] };

export async function writeEmittedFiles(outDir: string, files: readonly EmittedFile[]): Promise<WriteOutcome> {
  const root = resolve(outDir);
  const writes: FileWrite[] = [];

  for (const file of files) {
    const target = resolve(root, file.path);
    const inside = relative(root, target);
    if (inside.startsWith('..') || isAbsolute(inside)) {
      // Emitted paths derive from kebab-case ids and cannot escape; reaching
      // this is a generator defect, so it is thrown rather than reported.
      throw new Error(`Generated path escapes the output directory: ${file.path}`);
    }

    try {
      if ((await readExisting(target)) === file.contents) {
        writes.push({ path: file.path, status: 'unchanged' });
        continue;
      }
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, file.contents, 'utf8');
      writes.push({ path: file.path, status: 'written' });
    } catch (error) {
      return { ok: false, path: file.path, reason: describeWriteFailure(error), writes };
    }
  }

  return { ok: true, writes };
}

async function readExisting(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | undefined)?.code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return undefined;
    throw error;
  }
}

function describeWriteFailure(error: unknown): string {
  const code = (error as NodeJS.ErrnoException | undefined)?.code;

  switch (code) {
    case 'EACCES':
    case 'EPERM':
      return 'permission denied';
    case 'EISDIR':
      return 'a directory is in the way';
    case 'ENOTDIR':
    case 'EEXIST':
      return 'a file is in the way of the output directory';
    default:
      return error instanceof Error ? error.message : String(error);
  }
}
