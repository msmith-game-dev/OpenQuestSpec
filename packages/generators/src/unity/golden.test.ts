/**
 * Golden files, determinism, and the rules every emitted file must keep.
 *
 * Golden files are load-bearing (ADR-0008): the emitted state machine is real
 * logic, and this is what makes every change to it visible in review. Output
 * for every example document and every valid corpus case is committed; any
 * difference fails, including a file appearing or disappearing.
 *
 * After a deliberate template change, regenerate and review the diff:
 *
 *   OPENQUEST_UPDATE_GOLDEN=1 pnpm test
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAndValidate, type QuestDocument } from '@openquest/core';
import { describe, expect, it } from 'vitest';
import { generate, GENERATOR_VERSION, type EmittedFile } from '../index.js';
import { loadTemplates } from '../templates.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE_DIR = resolve(HERE, '../..');
const REPO_ROOT = resolve(PACKAGE_DIR, '../..');
const CORPUS_DIR = resolve(REPO_ROOT, 'packages/schema/corpus');
const UPDATE = process.env['OPENQUEST_UPDATE_GOLDEN'] === '1';

interface GoldenCase {
  readonly name: string;
  readonly source: string;
  readonly goldenDir: string;
}

const corpusManifest = JSON.parse(readFileSync(resolve(CORPUS_DIR, 'index.json'), 'utf8')) as {
  cases: { file: string; expect: string }[];
};

const CASES: readonly GoldenCase[] = [
  {
    name: 'examples/riverwood.json',
    source: resolve(REPO_ROOT, 'examples/riverwood.json'),
    goldenDir: resolve(REPO_ROOT, 'examples/generated/unity/riverwood'),
  },
  ...corpusManifest.cases
    .filter((testCase) => testCase.expect === 'valid')
    .map((testCase) => ({
      name: `corpus/${testCase.file}`,
      source: resolve(CORPUS_DIR, testCase.file),
      goldenDir: resolve(PACKAGE_DIR, 'golden/unity/corpus', testCase.file.replace(/^valid\//, '').replace(/\.json$/, '')),
    })),
];

function load(path: string): QuestDocument {
  const result = parseAndValidate(readFileSync(path, 'utf8'), { file: path });
  if (!result.ok) throw new Error(`${path} is not valid: ${JSON.stringify(result.diagnostics)}`);
  return result.document;
}

function listFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split('\\').join('/'))
    .sort();
}

function writeGolden(dir: string, files: readonly EmittedFile[]): void {
  rmSync(dir, { recursive: true, force: true });
  for (const file of files) {
    const path = resolve(dir, file.path);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, file.contents, 'utf8');
  }
}

describe('golden files', () => {
  it('cover the example and every valid corpus case', () => {
    expect(CASES.length).toBe(1 + corpusManifest.cases.filter((c) => c.expect === 'valid').length);
    expect(CASES.length).toBeGreaterThan(1);
  });

  describe.each(CASES)('$name', (testCase) => {
    const files = generate('unity', load(testCase.source));
    if (UPDATE) writeGolden(testCase.goldenDir, files);

    it('emits exactly the committed set of files', () => {
      expect(files.map((file) => file.path)).toEqual(listFiles(testCase.goldenDir));
    });

    it.each(files.map((file) => [file.path, file] as const))('%s matches its golden file', (_, file) => {
      expect(file.contents).toBe(readFileSync(resolve(testCase.goldenDir, file.path), 'utf8'));
    });
  });
});

describe('determinism', () => {
  const riverwood = resolve(REPO_ROOT, 'examples/riverwood.json');

  it('is byte-identical across two runs in one process', () => {
    expect(generate('unity', load(riverwood))).toEqual(generate('unity', load(riverwood)));
  });

  it('is byte-identical in a fresh process', () => {
    // Runs the BUILT package, as a consumer would; `pnpm test` builds first.
    const script = `
      import { readFileSync } from 'node:fs';
      import { parseAndValidate } from '@openquest/core';
      import { generate } from '@openquest/generators';
      const result = parseAndValidate(readFileSync(process.argv[1], 'utf8'));
      process.stdout.write(JSON.stringify(generate('unity', result.document)));
    `;
    const run = spawnSync(process.execPath, ['--input-type=module', '-e', script, riverwood], {
      cwd: resolve(REPO_ROOT, 'packages/cli'),
      encoding: 'utf8',
    });
    expect(run.status, run.stderr).toBe(0);
    expect(JSON.parse(run.stdout)).toEqual(generate('unity', load(riverwood)));
  });

  it('does not depend on key order anywhere in the document (BR-008)', () => {
    const reversed = reverseKeys(JSON.parse(readFileSync(riverwood, 'utf8')));
    const result = parseAndValidate(JSON.stringify(reversed));
    if (!result.ok) throw new Error('reversed document should still be valid');

    expect(generate('unity', result.document)).toEqual(generate('unity', load(riverwood)));
  });

  it('does not depend on key order inside params and extensions', () => {
    const doc = (params: object, extension: object): QuestDocument =>
      validValue({
        openquest: '0.1-draft',
        info: { title: 't' },
        quests: { q: { title: 'q', objectives: { o: { type: 't', params, 'x-studio-meta': extension } } } },
      });

    expect(generate('unity', doc({ b: 1, a: { y: 1, x: 2 } }, { d: 1, c: [1] }))).toEqual(
      generate('unity', doc({ a: { x: 2, y: 1 }, b: 1 }, { c: [1], d: 1 })),
    );
  });
});

describe('every emitted file', () => {
  const files = CASES.flatMap((testCase) => generate('unity', load(testCase.source)));

  it('carries the generated-code header with the spec and generator versions', () => {
    for (const file of files) {
      expect(file.contents.startsWith('// <auto-generated>\n'), file.path).toBe(true);
      expect(file.contents).toContain(`@openquest/generators ${GENERATOR_VERSION} (target: unity)`);
      expect(file.contents).toContain('OpenQuestSpec 0.1-draft document');
      expect(file.contents).toContain('changes will be overwritten');
    }
  });

  it('contains no timestamp, absolute path or user name', () => {
    for (const file of files) {
      expect(file.contents, file.path).not.toMatch(/\b20\d\d-\d\d-\d\d\b/);
      expect(file.contents, file.path).not.toMatch(/\b[A-Za-z]:\\|\/(home|Users|tmp)\//);
      expect(file.contents, file.path).not.toContain(REPO_ROOT);
    }
  });

  it('uses \\n line endings and ends with exactly one newline', () => {
    for (const file of files) {
      expect(file.contents, file.path).not.toContain('\r');
      expect(file.contents.endsWith('\n') && !file.contents.endsWith('\n\n'), file.path).toBe(true);
    }
  });

  it('has no trailing whitespace', () => {
    for (const file of files) {
      expect(file.contents, file.path).not.toMatch(/[ \t]+\n/);
    }
  });

  it('references nothing but the C# base library — no runtime package, no UnityEngine (ADR-0008)', () => {
    for (const file of files) {
      const usings = [...file.contents.matchAll(/^using ([\w.]+);$/gm)].map((match) => match[1]);
      for (const namespace of usings) {
        expect(namespace, file.path).toMatch(/^System(\.|$)/);
      }
      expect(file.contents, file.path).not.toMatch(/UnityEngine|UnityEditor/);
    }
  });

  it('is returned sorted by path', () => {
    for (const testCase of CASES) {
      const paths = generate('unity', load(testCase.source)).map((file) => file.path);
      expect(paths).toEqual([...paths].sort());
    }
  });
});

describe('x- extensions are carried, never interpreted (ADR-0010)', () => {
  const base = {
    openquest: '0.1-draft',
    info: { title: 't' },
    quests: { q: { title: 'q', objectives: { o: { type: 't' } } } },
  };

  it('changing only an extension value changes only that value in the output', () => {
    const withValue = (value: unknown): EmittedFile[] =>
      generate('unity', validValue({ ...base, 'x-studio-flag': value }));

    const before = withValue({ mode: 'alpha' });
    const after = withValue({ mode: 'omega' });
    const changed = before.filter((file, i) => file.contents !== after[i]?.contents);

    expect(changed.map((file) => file.path)).toEqual(['QuestCatalog.cs']);
    expect(changed[0]?.contents.replace('alpha', 'omega')).toBe(
      after.find((file) => file.path === 'QuestCatalog.cs')?.contents,
    );
  });
});

describe('params reach the emitted data', () => {
  it('in each JSON kind', () => {
    const files = generate(
      'unity',
      validValue({
        openquest: '0.1-draft',
        info: { title: 't' },
        quests: {
          q: {
            title: 'q',
            objectives: { o: { type: 't', params: { s: 'text', n: 2.5, b: true, z: null, j: { k: [1] } } } },
          },
        },
      }),
    );
    const quest = files.find((file) => file.path === 'Quests/QQuest.cs')?.contents ?? '';

    expect(quest).toContain('new QuestParam("b", QuestParamKind.Boolean, null, 0d, true)');
    expect(quest).toContain('new QuestParam("j", QuestParamKind.Json, "{\\"k\\":[1]}", 0d, false)');
    expect(quest).toContain('new QuestParam("n", QuestParamKind.Number, null, 2.5d, false)');
    expect(quest).toContain('new QuestParam("s", QuestParamKind.String, "text", 0d, false)');
    expect(quest).toContain('new QuestParam("z", QuestParamKind.Null, null, 0d, false)');
  });
});

describe('templates', () => {
  it('fail loudly on a field the view model does not have, rather than rendering it empty', () => {
    const templates = loadTemplates('unity', ['quest.cs'], ['header.cs', 'param.cs', 'extension.cs']);
    expect(() => templates.render('quest.cs', { header: { specVersion: 'x', generatorVersion: 'y' } })).toThrow();
  });

  it('refuse a namespace that is not C#', () => {
    expect(() => generate('unity', load(resolve(REPO_ROOT, 'examples/riverwood.json')), { namespace: 'a b' })).toThrow();
  });
});

function validValue(value: unknown): QuestDocument {
  const result = parseAndValidate(JSON.stringify(value));
  if (!result.ok) throw new Error(`fixture is not valid: ${JSON.stringify(result.diagnostics)}`);
  return result.document;
}

function reverseKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reverseKeys);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).reverse().map(([key, item]) => [key, reverseKeys(item)]));
}
