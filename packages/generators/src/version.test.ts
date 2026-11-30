import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { breakingVersion, GENERATOR_VERSION } from './version.js';

describe('GENERATOR_VERSION', () => {
  it('matches package.json, so emitted headers name the version that was published', () => {
    const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
      version: string;
    };
    expect(GENERATOR_VERSION).toBe(manifest.version);
  });
});

describe('breakingVersion', () => {
  it('is 0.minor before 1.0, where semver treats a minor bump as breaking', () => {
    expect(breakingVersion('0.1.0-draft.0')).toBe('0.1');
    expect(breakingVersion('0.12.3')).toBe('0.12');
  });

  it('is the major from 1.0', () => {
    expect(breakingVersion('1.4.2')).toBe('1');
    expect(breakingVersion('12.0.0')).toBe('12');
  });

  it('refuses something that is not semver', () => {
    expect(() => breakingVersion('latest')).toThrow();
  });
});
