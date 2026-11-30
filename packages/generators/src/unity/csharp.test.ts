import { describe, expect, it } from 'vitest';
import { canonicalJson, csBool, csDouble, csString, docLines } from './csharp.js';

describe('csString', () => {
  it('quotes plain text', () => {
    expect(csString('riverwood.camp')).toBe('"riverwood.camp"');
  });

  it('is null for an absent value, and "" for an empty one', () => {
    expect(csString(undefined)).toBe('null');
    expect(csString('')).toBe('""');
  });

  it('escapes what would end or corrupt the literal', () => {
    expect(csString('say "hi"')).toBe('"say \\"hi\\""');
    expect(csString('C:\\quests')).toBe('"C:\\\\quests"');
    expect(csString('a\nb\r\tc')).toBe('"a\\nb\\r\\tc"');
    expect(csString('\u0000')).toBe('"\\u0000"');
  });

  it('escapes everything outside printable ASCII, so file encoding cannot matter', () => {
    expect(csString('café')).toBe('"caf\\u00e9"');
    expect(csString('\u007f')).toBe('"\\u007f"');
    // Outside the BMP: two surrogate escapes, which is how C# spells it.
    expect(csString('🗡')).toBe('"\\ud83d\\udde1"');
  });
});

describe('csDouble', () => {
  it.each([
    [250, '250d'],
    [0.1, '0.1d'],
    [-3, '-3d'],
    [1e21, '1e+21d'],
    [1e-7, '1e-7d'],
    [-0, '-0d'],
  ])('%s → %s', (value, literal) => {
    expect(csDouble(value)).toBe(literal);
  });

  it('refuses non-finite values, which JSON cannot hold', () => {
    expect(() => csDouble(Number.NaN)).toThrow();
    expect(() => csDouble(Number.POSITIVE_INFINITY)).toThrow();
  });
});

describe('csBool', () => {
  it('spells booleans', () => {
    expect(csBool(true)).toBe('true');
    expect(csBool(false)).toBe('false');
  });
});

describe('docLines', () => {
  it('escapes XML and prefixes each line with the space after ///', () => {
    expect(docLines('Fight <the> boss & win')).toEqual([' Fight &lt;the&gt; boss &amp; win']);
  });

  it('splits multi-line text, leaves blank lines empty, and drops absent paragraphs', () => {
    expect(docLines('Title', undefined, 'one\r\n\ntwo  ')).toEqual([' Title', ' one', '', ' two']);
    expect(docLines(undefined, '   ')).toEqual([]);
  });
});

describe('canonicalJson', () => {
  it('sorts keys at every depth, so key order cannot reach the output (BR-008)', () => {
    expect(canonicalJson({ b: 1, a: { d: [3, { z: 1, y: 2 }], c: null } })).toBe(
      '{"a":{"c":null,"d":[3,{"y":2,"z":1}]},"b":1}',
    );
    expect(canonicalJson({ b: 1, a: 2 })).toBe(canonicalJson({ a: 2, b: 1 }));
  });

  it('keeps array order, which is meaningful', () => {
    expect(canonicalJson([2, 1])).toBe('[2,1]');
  });

  it('handles scalars', () => {
    expect(canonicalJson('x')).toBe('"x"');
    expect(canonicalJson(1.5)).toBe('1.5');
    expect(canonicalJson(false)).toBe('false');
    expect(canonicalJson(null)).toBe('null');
  });
});
