/**
 * @openquest/generators — QuestDocument → engine source code.
 *
 * Every engine lives in its own directory and ships on this package's one
 * version (ADR-0005). Generators take a document `core` has already validated —
 * the `QuestDocument` type is the proof — and return files. They never write
 * them, and never read anything but their own bundled templates.
 *
 * Dependency direction: cli → generators → core → schema.
 */

import type { QuestDocument } from '@openquest/core';
import type { EmittedFile } from './emitted-file.js';
import { generateUnity, type UnityOptions } from './unity/generate.js';

export type { EmittedFile } from './emitted-file.js';
export { GENERATOR_VERSION } from './version.js';
export { DEFAULT_UNITY_NAMESPACE, isValidNamespace } from './unity/naming.js';
export { unitySaveFormat, type UnityOptions } from './unity/generate.js';

export const TARGETS = ['unity'] as const;
export type Target = (typeof TARGETS)[number];

export function isTarget(name: string): name is Target {
  return (TARGETS as readonly string[]).includes(name);
}

export type GenerateOptions = UnityOptions;

/** Emitted files for one validated document, sorted by path, with `\n` line endings. */
export function generate(target: Target, document: QuestDocument, options: GenerateOptions = {}): EmittedFile[] {
  switch (target) {
    case 'unity':
      return generateUnity(document, options);
  }
}
