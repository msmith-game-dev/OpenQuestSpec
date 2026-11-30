/**
 * The version of this package, as written into every emitted file header.
 *
 * A constant rather than a read of package.json: generation stays pure (no file
 * access beyond bundled templates), and `version.test.ts` fails the moment the
 * two disagree, so a release cannot ship a header naming the wrong version.
 */
export const GENERATOR_VERSION = '0.1.0-draft.0';

/**
 * The part of a semver version that changes when output breaks: the major from
 * 1.0, and `0.minor` before it (semver treats a 0.x minor as breaking).
 */
export function breakingVersion(version: string): string {
  const match = /^(\d+)\.(\d+)\./.exec(version);
  if (match === null) throw new Error(`Not a semver version: ${version}`);
  const [, major, minor] = match;
  return major === '0' ? `0.${minor}` : `${major}`;
}
