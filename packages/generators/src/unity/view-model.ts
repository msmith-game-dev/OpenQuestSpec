/**
 * QuestDocument → the typed view models the Unity templates render.
 *
 * Every decision about WHAT to emit is made here, in TypeScript, where it is
 * typed and unit-tested (ADR-0003). Templates receive finished C# literals and
 * lists to iterate; they never choose between alternatives.
 *
 * Ordering is inherited from `core`, which sorts quests, objectives and
 * `requires` by id during normalization (BR-008). Params and extensions are
 * plain objects, so they are sorted here, by key, for the same reason.
 *
 * `params` are interpreted only as far as their JSON kind — the specification
 * has no type vocabulary yet, so the meaning of a param belongs to the host
 * game (ADR-0012). `x-` values are never interpreted at all: they become
 * canonical JSON text and are emitted as opaque metadata (ADR-0010).
 */

import type { Extensions, Objective, Params, Quest, QuestDocument, Reward } from '@openquest/core';
import { canonicalJson, csBool, csDouble, csString, docLines } from './csharp.js';
import { objectiveConstName, questClassName } from './naming.js';

export interface HeaderView {
  readonly specVersion: string;
  readonly generatorVersion: string;
}

export type ParamKind = 'String' | 'Number' | 'Boolean' | 'Null' | 'Json';

export interface ParamView {
  readonly keyLiteral: string;
  readonly kind: ParamKind;
  readonly stringLiteral: string;
  readonly numberLiteral: string;
  readonly booleanLiteral: string;
}

export interface ExtensionView {
  readonly keyLiteral: string;
  readonly jsonLiteral: string;
}

export interface ObjectiveView {
  readonly constName: string;
  readonly idLiteral: string;
  readonly typeLiteral: string;
  readonly titleLiteral: string;
  readonly descriptionLiteral: string;
  readonly summaryLines: readonly string[];
  /** Constant names of the required objectives, sorted by id. */
  readonly requires: readonly string[];
  readonly params: readonly ParamView[];
  readonly extensions: readonly ExtensionView[];
}

export interface RewardView {
  readonly typeLiteral: string;
  readonly descriptionLiteral: string;
  readonly params: readonly ParamView[];
  readonly extensions: readonly ExtensionView[];
}

export interface QuestView {
  readonly className: string;
  readonly idLiteral: string;
  readonly titleLiteral: string;
  readonly descriptionLiteral: string;
  readonly summaryLines: readonly string[];
  readonly objectives: readonly ObjectiveView[];
  readonly rewards: readonly RewardView[];
  readonly extensions: readonly ExtensionView[];
}

export interface CatalogView {
  readonly specVersionLiteral: string;
  readonly generatorVersionLiteral: string;
  readonly titleLiteral: string;
  readonly versionLiteral: string;
  readonly descriptionLiteral: string;
  readonly summaryLines: readonly string[];
  readonly extensions: readonly ExtensionView[];
  readonly quests: readonly { readonly className: string }[];
}

/** Shared by every template: the header partial and the namespace. */
export interface FileView {
  readonly header: HeaderView;
  readonly namespace: string;
}

export interface QuestFileView extends FileView {
  readonly quest: QuestView;
}

export interface CatalogFileView extends FileView {
  readonly catalog: CatalogView;
}

export interface SaveFileView extends FileView {
  readonly saveFormatLiteral: string;
}

export function questView(quest: Quest): QuestView {
  return {
    className: questClassName(quest.id),
    idLiteral: csString(quest.id),
    titleLiteral: csString(quest.title),
    descriptionLiteral: csString(quest.description),
    summaryLines: docLines(quest.title, quest.description),
    objectives: quest.objectives.map(objectiveView),
    rewards: quest.rewards.map(rewardView),
    extensions: extensionViews(quest.extensions),
  };
}

function objectiveView(objective: Objective): ObjectiveView {
  return {
    constName: objectiveConstName(objective.id),
    idLiteral: csString(objective.id),
    typeLiteral: csString(objective.type),
    titleLiteral: csString(objective.title),
    descriptionLiteral: csString(objective.description),
    summaryLines: docLines(`${objective.title ?? objective.id} (${objective.type})`, objective.description),
    // core guarantees every entry names an objective of the same quest (SEM-1),
    // so the constant it names is emitted on the same class.
    requires: objective.requires.map(objectiveConstName),
    params: paramViews(objective.params),
    extensions: extensionViews(objective.extensions),
  };
}

function rewardView(reward: Reward): RewardView {
  return {
    typeLiteral: csString(reward.type),
    descriptionLiteral: csString(reward.description),
    params: paramViews(reward.params),
    extensions: extensionViews(reward.extensions),
  };
}

export function catalogView(document: QuestDocument, generatorVersion: string): CatalogView {
  return {
    specVersionLiteral: csString(document.specVersion),
    generatorVersionLiteral: csString(generatorVersion),
    titleLiteral: csString(document.info.title),
    versionLiteral: csString(document.info.version),
    descriptionLiteral: csString(document.info.description),
    summaryLines: docLines(document.info.title, document.info.description),
    extensions: extensionViews(document.extensions),
    quests: document.quests.map((quest) => ({ className: questClassName(quest.id) })),
  };
}

export function paramViews(params: Params): ParamView[] {
  return sortedEntries(params).map(([key, value]) => paramView(key, value));
}

function paramView(key: string, value: unknown): ParamView {
  const base = { keyLiteral: csString(key), stringLiteral: 'null', numberLiteral: '0d', booleanLiteral: 'false' };

  if (typeof value === 'string') return { ...base, kind: 'String', stringLiteral: csString(value) };
  if (typeof value === 'number') return { ...base, kind: 'Number', numberLiteral: csDouble(value) };
  if (typeof value === 'boolean') return { ...base, kind: 'Boolean', booleanLiteral: csBool(value) };
  if (value === null) return { ...base, kind: 'Null' };
  return { ...base, kind: 'Json', stringLiteral: csString(canonicalJson(value)) };
}

export function extensionViews(extensions: Extensions): ExtensionView[] {
  return sortedEntries(extensions).map(([key, value]) => ({
    keyLiteral: csString(key),
    jsonLiteral: csString(canonicalJson(value)),
  }));
}

function sortedEntries(record: Readonly<Record<string, unknown>>): [string, unknown][] {
  return Object.entries(record).sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
}
