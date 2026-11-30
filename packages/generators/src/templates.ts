/**
 * Loads and compiles a target's bundled Handlebars templates.
 *
 * Templates render, they do not decide (ADR-0003). Two compile options make that
 * hold structurally rather than by review:
 *
 * - `strict` — a template naming a field the view model does not have throws at
 *   render time instead of silently rendering an empty string. A typo in a
 *   template is a failed test, never a quietly broken output file.
 * - `noEscape` — output is C#, not HTML. View models carry already-escaped
 *   target-language literals, built and unit-tested in TypeScript.
 *
 * Each target gets its own isolated Handlebars environment, so partials and
 * helpers registered for one engine cannot leak into another.
 *
 * Reading bundled templates is the only file access in this package. They live
 * at `templates/<target>/`, outside `src`, so the same relative path resolves
 * from `src/` under the test runner and from `dist/` once built.
 */

import { readFileSync } from 'node:fs';
import Handlebars from 'handlebars';

export type Render = (context: object) => string;

export interface TemplateSet {
  readonly render: (name: string, context: object) => string;
}

const COMPILE_OPTIONS = { strict: true, noEscape: true } as const;

export function loadTemplates(
  target: string,
  templates: readonly string[],
  partials: readonly string[],
): TemplateSet {
  const env = Handlebars.create();
  const read = (name: string): string =>
    readFileSync(new URL(`../templates/${target}/${name}.hbs`, import.meta.url), 'utf8');

  for (const partial of partials) {
    env.registerPartial(partial.replace(/\..*$/, ''), env.compile(read(partial), COMPILE_OPTIONS));
  }

  const compiled = new Map<string, Render>();
  for (const name of templates) {
    compiled.set(name, env.compile(read(name), COMPILE_OPTIONS));
  }

  return {
    render(name, context) {
      const template = compiled.get(name);
      if (template === undefined) throw new Error(`No template '${name}' for target '${target}'`);
      return template(context);
    },
  };
}
