/**
 * Argument parsing, on `node:util.parseArgs`.
 *
 * No dependency: the runtime `engines` already requires provides this, and the
 * surface is two commands and a handful of flags. Hand-written help is the
 * accepted cost. All parsing lives in this file, so adopting a library later is
 * a single-file change rather than a refactor.
 */

import { parseArgs } from 'node:util';
import { DEFAULT_UNITY_NAMESPACE, isTarget, isValidNamespace, TARGETS, type Target } from '@openquest/generators';

export type OutputFormat = 'text' | 'json';

export interface ValidateCommand {
  readonly kind: 'validate';
  readonly files: readonly string[];
  readonly format: OutputFormat;
  readonly color: boolean;
}

export interface GenerateCommand {
  readonly kind: 'generate';
  readonly target: Target;
  readonly file: string;
  readonly outDir: string;
  readonly namespace: string;
  readonly color: boolean;
}

/**
 * One literal per member. A single interface with `kind: 'help' | 'version'`
 * reads more compactly and does not narrow: checking both literals separately
 * still leaves the union member in play, so the caller cannot reach
 * `ValidateCommand` by elimination.
 */
export interface HelpCommand {
  readonly kind: 'help';
}

export interface VersionCommand {
  readonly kind: 'version';
}

export interface UsageError {
  readonly kind: 'usage-error';
  readonly message: string;
}

export type Command = ValidateCommand | GenerateCommand | HelpCommand | VersionCommand | UsageError;

export interface Environment {
  readonly NO_COLOR?: string | undefined;
  readonly OPENQUEST_NO_COLOR?: string | undefined;
}

/**
 * Colour is off when either variable is set to anything at all — the NO_COLOR
 * convention is presence-based, not value-based, so `NO_COLOR=0` still means no
 * colour. Also off when stdout is not a terminal, because nobody wants escape
 * codes in a redirected file.
 */
export function shouldUseColor(env: Environment, isTty: boolean): boolean {
  if (env.NO_COLOR !== undefined || env.OPENQUEST_NO_COLOR !== undefined) return false;
  return isTty;
}

export function parseCommand(argv: readonly string[], env: Environment, isTty: boolean): Command {
  if (argv.length === 0) return { kind: 'help' };

  let parsed;
  try {
    parsed = parseArgs({
      args: [...argv],
      allowPositionals: true,
      strict: true,
      options: {
        format: { type: 'string' },
        out: { type: 'string' },
        namespace: { type: 'string' },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
        'no-color': { type: 'boolean' },
      },
    });
  } catch (error) {
    // parseArgs throws for an unknown option with a terse message. A raw Node
    // error is not a usable CLI error, so it is re-reported as a usage error.
    return { kind: 'usage-error', message: error instanceof Error ? error.message : String(error) };
  }

  const { values, positionals } = parsed;

  if (values.help === true) return { kind: 'help' };
  if (values.version === true) return { kind: 'version' };

  const [command, ...rest] = positionals;
  const color = values['no-color'] === true ? false : shouldUseColor(env, isTty);

  if (command === undefined) return { kind: 'help' };

  if (command === 'validate') {
    if (values.out !== undefined || values.namespace !== undefined) {
      return usage('--out and --namespace apply to generate, not validate');
    }
    if (rest.length === 0) return usage('validate needs at least one file');

    const format = values.format ?? 'text';
    if (format !== 'text' && format !== 'json') {
      return usage(`Unknown format '${format}' — expected 'text' or 'json'`);
    }
    return { kind: 'validate', files: rest, format, color };
  }

  if (command === 'generate') {
    const [target, file, ...extra] = rest;
    if (values.format !== undefined) return usage('--format applies to validate, not generate');
    if (target === undefined) return usage(`generate needs a target: ${TARGETS.join(', ')}`);
    if (!isTarget(target)) return usage(`Unknown target '${target}' — expected one of: ${TARGETS.join(', ')}`);
    if (file === undefined) return usage('generate needs a quest document');
    if (extra.length > 0) {
      // Ids are unique within a document, and nothing yet defines identity
      // across documents. Merging several would mean inventing that rule here.
      return usage('generate takes exactly one quest document');
    }
    if (values.out === undefined || values.out.length === 0) return usage('generate needs --out <dir>');

    const namespace = values.namespace ?? DEFAULT_UNITY_NAMESPACE;
    if (!isValidNamespace(namespace)) {
      return usage(`'${namespace}' is not a valid C# namespace`);
    }
    return { kind: 'generate', target, file, outDir: values.out, namespace, color };
  }

  return usage(`Unknown command '${command}'`);
}

function usage(message: string): UsageError {
  return { kind: 'usage-error', message };
}

export const HELP_TEXT = `openquest — validate OpenQuestSpec quest documents and generate code from them

USAGE
  openquest validate <file...> [options]
  openquest generate <target> <file> --out <dir> [options]

COMMANDS
  validate   Check documents against the specification
  generate   Validate one document, then write generated code for a target.
             Nothing is written unless the document is valid. Files whose
             contents are unchanged are left untouched; files from earlier
             runs that are no longer generated are NOT deleted.

TARGETS
  unity      Self-contained C# (Unity 2021.2+): quest data, the quest state
             machine and save handling. No runtime package

OPTIONS
  --format <text|json>  validate: output format. Default: text
  --out <dir>           generate: output directory (required)
  --namespace <ns>      generate: C# namespace. Default: ${DEFAULT_UNITY_NAMESPACE}
  --no-color            Disable ANSI colour. NO_COLOR and OPENQUEST_NO_COLOR
                        are also honoured, and colour is off when stdout is
                        not a terminal
  -h, --help            Show this help
  -v, --version         Show the version

EXIT CODES
  0   Every document is valid (and, for generate, the code was written)
  1   A document was read and has validation errors
  2   Usage error — a bad flag, a missing file, an unreadable or unwritable path
  70  Internal error — please report this, it is a defect and not your document

NOTES
  Two rules cannot be expressed in JSON Schema and a stock schema validator
  will not catch them: that every 'requires' entry resolves, and that objective
  dependencies contain no cycle. Both commands check both.

  The specification is a DRAFT. No compatibility is promised between draft
  versions. See https://github.com/msmith-game-dev/OpenQuestSpec
`;
