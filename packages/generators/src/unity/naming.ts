/**
 * Authored ids → C# identifiers.
 *
 * The conversion is INJECTIVE by construction, so two distinct ids can never
 * produce the same identifier and no collision check is needed:
 *
 * - an id is `^[a-z0-9]+(-[a-z0-9]+)*$` — lowercase letters and digits in
 *   hyphen-separated segments;
 * - a segment starting with a letter has that letter upper-cased;
 * - a segment starting with a digit is prefixed with `_` (which also keeps an
 *   identifier from starting with a digit).
 *
 * Everything else in a segment is lowercase or a digit, so each upper-case
 * letter and each `_` marks exactly one segment boundary and the id can be read
 * back unambiguously. `a-1` → `A_1` and `a1` → `A1` stay distinct, which naive
 * PascalCase (`A1` for both) does not.
 *
 * No result can be a C# keyword: keywords are all lowercase, and every result
 * starts with an upper-case letter or `_`.
 */

export function pascalFromId(id: string): string {
  return id
    .split('-')
    .map((segment) => (/^[0-9]/.test(segment) ? `_${segment}` : segment.charAt(0).toUpperCase() + segment.slice(1)))
    .join('');
}

/**
 * `bandit-camp` → `BanditCampQuest`. The suffix keeps quest classes clear of
 * the shared runtime types, none of which ends in `Quest`.
 */
export function questClassName(questId: string): string {
  return `${pascalFromId(questId)}Quest`;
}

/**
 * `reach-camp` → `ReachCampObjective`, a constant on its quest's class. The
 * suffix keeps it clear of the class's own `Id` and `Data` members and of the
 * class name, which ends in `Quest`.
 */
export function objectiveConstName(objectiveId: string): string {
  return `${pascalFromId(objectiveId)}Objective`;
}

export const DEFAULT_UNITY_NAMESPACE = 'OpenQuest.Generated';

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Reserved C# keywords. Contextual keywords are legal identifiers and are not listed. */
const CSHARP_KEYWORDS = new Set([
  'abstract', 'as', 'base', 'bool', 'break', 'byte', 'case', 'catch', 'char', 'checked', 'class',
  'const', 'continue', 'decimal', 'default', 'delegate', 'do', 'double', 'else', 'enum', 'event',
  'explicit', 'extern', 'false', 'finally', 'fixed', 'float', 'for', 'foreach', 'goto', 'if',
  'implicit', 'in', 'int', 'interface', 'internal', 'is', 'lock', 'long', 'namespace', 'new', 'null',
  'object', 'operator', 'out', 'override', 'params', 'private', 'protected', 'public', 'readonly',
  'ref', 'return', 'sbyte', 'sealed', 'short', 'sizeof', 'stackalloc', 'static', 'string', 'struct',
  'switch', 'this', 'throw', 'true', 'try', 'typeof', 'uint', 'ulong', 'unchecked', 'unsafe',
  'ushort', 'using', 'virtual', 'void', 'volatile', 'while',
]);

/** A dotted C# namespace: identifier segments, none of them a keyword. ASCII only. */
export function isValidNamespace(namespace: string): boolean {
  const segments = namespace.split('.');
  return segments.every((segment) => IDENTIFIER.test(segment) && !CSHARP_KEYWORDS.has(segment));
}
