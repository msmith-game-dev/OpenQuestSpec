/**
 * The Unity target: a validated QuestDocument → self-contained C# (ADR-0008).
 *
 * Output depends on the C# base library only — not on a runtime package, and
 * not even on `UnityEngine` — so it compiles in any Unity project from 2021.2
 * (C# 9) and can be compiled and exercised outside an editor in tests.
 *
 * Files, relative to the output directory:
 *
 *   QuestCatalog.cs       document info, x- metadata, every quest's data
 *   QuestData.cs          the immutable data types
 *   QuestLog.cs           the state machine and objective evaluation
 *   QuestSaveData.cs      the versioned save snapshot and its text codec
 *   Quests/<Id>Quest.cs   one per quest: typed id constants and its data
 */

import type { QuestDocument } from '@openquest/core';
import { finalizeFiles, type EmittedFile } from '../emitted-file.js';
import { loadTemplates, type TemplateSet } from '../templates.js';
import { breakingVersion, GENERATOR_VERSION } from '../version.js';
import { csString } from './csharp.js';
import { DEFAULT_UNITY_NAMESPACE, isValidNamespace } from './naming.js';
import {
  catalogView,
  questView,
  type CatalogFileView,
  type FileView,
  type QuestFileView,
  type SaveFileView,
} from './view-model.js';

export interface UnityOptions {
  /** C# namespace for every emitted type. Default `OpenQuest.Generated`. */
  readonly namespace?: string;
}

const PARTIALS = ['header.cs', 'param.cs', 'extension.cs'] as const;
const TEMPLATES = ['QuestData.cs', 'QuestLog.cs', 'QuestSaveData.cs', 'QuestCatalog.cs', 'quest.cs'] as const;

let templates: TemplateSet | undefined;

/**
 * The save format id written into emitted saves. Derived from the spec version
 * and the generator's breaking version (ARCHITECTURE.md, *Save format*), so it
 * changes whenever either may have changed what a save means — and is
 * identical for identical inputs.
 */
export function unitySaveFormat(specVersion: string, generatorVersion: string): string {
  return `openquest-unity/${specVersion}/${breakingVersion(generatorVersion)}`;
}

export function generateUnity(document: QuestDocument, options: UnityOptions = {}): EmittedFile[] {
  const namespace = options.namespace ?? DEFAULT_UNITY_NAMESPACE;
  // A caller error, not a document error: the CLI checks with isValidNamespace
  // first and reports a usage error.
  if (!isValidNamespace(namespace)) throw new Error(`Not a valid C# namespace: '${namespace}'`);

  templates ??= loadTemplates('unity', TEMPLATES, PARTIALS);
  const set = templates;

  const file: FileView = {
    header: { specVersion: document.specVersion, generatorVersion: GENERATOR_VERSION },
    namespace,
  };
  const save: SaveFileView = {
    ...file,
    saveFormatLiteral: csString(unitySaveFormat(document.specVersion, GENERATOR_VERSION)),
  };
  const catalog: CatalogFileView = { ...file, catalog: catalogView(document, GENERATOR_VERSION) };

  const emitted: EmittedFile[] = [
    { path: 'QuestData.cs', contents: set.render('QuestData.cs', file) },
    { path: 'QuestLog.cs', contents: set.render('QuestLog.cs', file) },
    { path: 'QuestSaveData.cs', contents: set.render('QuestSaveData.cs', save) },
    { path: 'QuestCatalog.cs', contents: set.render('QuestCatalog.cs', catalog) },
    ...document.quests.map((quest) => {
      const view: QuestFileView = { ...file, quest: questView(quest) };
      return { path: `Quests/${view.quest.className}.cs`, contents: set.render('quest.cs', view) };
    }),
  ];

  return finalizeFiles(emitted);
}
