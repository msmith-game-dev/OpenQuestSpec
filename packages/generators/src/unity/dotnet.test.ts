/**
 * Compiles emitted C# and RUNS it — opt-in, because it needs a .NET SDK.
 *
 * Golden files prove the output did not change; this proves the output is
 * valid C# and that the state machine it contains behaves. Without it the
 * toolchain only asserts that strings look right (ADR-0001 chose a language
 * that cannot compile its own output; ADR-0008 made that output real logic).
 *
 *   OPENQUEST_DOTNET=/path/to/dotnet pnpm test
 *
 * Any .NET 6+ SDK works. The harness pins C# 9 — the language of Unity 2021.2,
 * the oldest editor this target supports — so newer syntax fails here as it
 * would there, and treats warnings as errors because Unity shows them to every
 * developer. Emitted code references no UnityEngine, so no editor is needed.
 *
 * Proving the output compiles inside a real Unity editor is a separate, manual
 * step recorded in MILESTONES.md: CI cannot run an editor.
 */

import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAndValidate } from '@openquest/core';
import { afterAll, describe, expect, it } from 'vitest';
import { generate, type EmittedFile } from '../index.js';
import { pascalFromId } from './naming.js';

const DOTNET = process.env['OPENQUEST_DOTNET'];
const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '../../../..');
const PROJECT = resolve(HERE, '../../test/dotnet/Harness.csproj');
const CORPUS_DIR = resolve(REPO_ROOT, 'packages/schema/corpus');
const TIMEOUT_MS = 180_000;

const scratch = mkdtempSync(join(tmpdir(), 'openquest-dotnet-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function emit(source: string, outDir: string, namespace?: string): void {
  const result = parseAndValidate(readFileSync(source, 'utf8'));
  if (!result.ok) throw new Error(`${source} is not valid`);
  const files: EmittedFile[] = generate('unity', result.document, namespace === undefined ? {} : { namespace });
  for (const file of files) {
    const path = resolve(outDir, file.path);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, file.contents, 'utf8');
  }
}

function dotnet(args: readonly string[]): { code: number; output: string } {
  const run = spawnSync(DOTNET ?? 'dotnet', [...args], {
    encoding: 'utf8',
    timeout: TIMEOUT_MS,
    env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1', DOTNET_SKIP_FIRST_TIME_EXPERIENCE: '1' },
  });
  return { code: run.status ?? -1, output: `${run.stdout ?? ''}${run.stderr ?? ''}` };
}

describe.skipIf(DOTNET === undefined)('emitted C# under a real compiler (OPENQUEST_DOTNET)', () => {
  it(
    'riverwood compiles at C# 9 and passes the behaviour harness',
    () => {
      const generated = join(scratch, 'riverwood');
      emit(resolve(REPO_ROOT, 'examples/riverwood.json'), generated);

      const run = dotnet([
        'run',
        '--project',
        PROJECT,
        '--artifacts-path',
        join(scratch, 'artifacts-harness'),
        `-p:GeneratedDir=${generated}`,
      ]);

      expect(run.output).toMatch(/^OK \d+ checks$/m);
      expect(run.code, run.output).toBe(0);
    },
    TIMEOUT_MS,
  );

  it(
    'every valid corpus case compiles at C# 9, side by side in one assembly',
    () => {
      const manifest = JSON.parse(readFileSync(resolve(CORPUS_DIR, 'index.json'), 'utf8')) as {
        cases: { file: string; expect: string }[];
      };
      const generated = join(scratch, 'corpus');

      for (const testCase of manifest.cases.filter((c) => c.expect === 'valid')) {
        const name = testCase.file.replace(/^valid\//, '').replace(/\.json$/, '');
        emit(resolve(CORPUS_DIR, testCase.file), join(generated, name), `Corpus.${pascalFromId(name)}`);
      }

      const run = dotnet([
        'build',
        PROJECT,
        '--artifacts-path',
        join(scratch, 'artifacts-corpus'),
        `-p:GeneratedDir=${generated}`,
        '-p:IncludeHarness=false',
        '-p:OutputType=Library',
      ]);

      expect(run.code, run.output).toBe(0);
    },
    TIMEOUT_MS,
  );
});
