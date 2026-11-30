import { describe, expect, it } from 'vitest';
import { isValidNamespace, objectiveConstName, pascalFromId, questClassName } from './naming.js';

/** Every valid id up to `maxLength` characters over a small alphabet. */
function idsUpTo(maxLength: number): string[] {
  const alphabet = ['a', 'b', '1', '-'];
  const out: string[] = [];
  const walk = (prefix: string): void => {
    if (prefix.length > 0 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(prefix)) out.push(prefix);
    if (prefix.length === maxLength) return;
    for (const char of alphabet) walk(prefix + char);
  };
  walk('');
  return out;
}

describe('pascalFromId', () => {
  it('upper-cases each segment', () => {
    expect(pascalFromId('bandit-camp')).toBe('BanditCamp');
    expect(pascalFromId('reach-location')).toBe('ReachLocation');
    expect(pascalFromId('a')).toBe('A');
  });

  it('prefixes digit-led segments with _, so the result is a legal identifier', () => {
    expect(pascalFromId('1st-quest')).toBe('_1stQuest');
    expect(pascalFromId('act-2')).toBe('Act_2');
  });

  it('keeps ids apart that naive PascalCase merges', () => {
    // Naive conversion gives A1 for both; the generated constants would collide.
    expect(pascalFromId('a-1')).not.toBe(pascalFromId('a1'));
  });

  it('is injective over every id of up to six characters', () => {
    const ids = idsUpTo(6);
    expect(ids.length).toBeGreaterThan(1000);

    const seen = new Map<string, string>();
    for (const id of ids) {
      const name = pascalFromId(id);
      expect(seen.get(name), `${id} and ${seen.get(name)} both become ${name}`).toBeUndefined();
      seen.set(name, id);
    }
  });

  it('always produces a C# identifier that cannot be a keyword', () => {
    for (const id of idsUpTo(5)) {
      expect(pascalFromId(id)).toMatch(/^[A-Z_][A-Za-z0-9_]*$/);
    }
  });
});

describe('member names', () => {
  it('suffix quests and objectives so they cannot meet each other or the runtime types', () => {
    expect(questClassName('bandit-camp')).toBe('BanditCampQuest');
    expect(objectiveConstName('reach-camp')).toBe('ReachCampObjective');
    // The members every quest class already has.
    expect(objectiveConstName('id')).not.toBe('Id');
    expect(objectiveConstName('data')).not.toBe('Data');
  });
});

describe('isValidNamespace', () => {
  it.each(['OpenQuest.Generated', 'Arcanus', 'A.B.C', '_private', 'Game2'])('accepts %s', (ns) => {
    expect(isValidNamespace(ns)).toBe(true);
  });

  it.each(['', 'A..B', '.A', 'A.', '2Fast', 'class', 'My.namespace.Quests', 'has space', 'Über', 'A-B'])(
    'rejects %j',
    (ns) => {
      expect(isValidNamespace(ns)).toBe(false);
    },
  );
});
