/**
 * C# literal formatting. View models carry finished literals so templates only
 * place them (ADR-0003); everything that could be got wrong is here, typed and
 * unit-tested.
 */

/** A regular C# string literal, or `null`. Non-ASCII is escaped so the file encoding cannot matter. */
export function csString(value: string | undefined): string {
  if (value === undefined) return 'null';

  // Code units, not code points: a character outside the BMP becomes its two
  // surrogate escapes, which is exactly how C# spells it.
  let out = '"';
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code === 0x5c) out += '\\\\';
    else if (code === 0x22) out += '\\"';
    else if (code === 0x0a) out += '\\n';
    else if (code === 0x0d) out += '\\r';
    else if (code === 0x09) out += '\\t';
    else if (code < 0x20 || code > 0x7e) out += `\\u${code.toString(16).padStart(4, '0')}`;
    else out += value.charAt(i);
  }
  return `${out}"`;
}

/**
 * A C# `double` literal that round-trips: JavaScript's shortest round-trip
 * formatting is valid C# real-literal syntax once suffixed with `d`
 * (`250d`, `0.1d`, `1e+21d`).
 */
export function csDouble(value: number): string {
  if (!Number.isFinite(value)) throw new Error(`Not a finite number: ${value}`);
  return Object.is(value, -0) ? '-0d' : `${String(value)}d`;
}

export function csBool(value: boolean): string {
  return value ? 'true' : 'false';
}

/**
 * Lines for a `///` XML doc comment, each already escaped and prefixed with the
 * space that follows `///` — empty lines stay empty, so no line ends in
 * whitespace.
 */
export function docLines(...paragraphs: readonly (string | undefined)[]): string[] {
  return paragraphs
    .filter((paragraph): paragraph is string => paragraph !== undefined && paragraph.trim().length > 0)
    .flatMap((paragraph) => paragraph.split(/\r\n?|\n/))
    .map((line) => line.trimEnd())
    .map((line) => (line.length === 0 ? '' : ` ${escapeXml(line)}`));
}

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * JSON text with object keys sorted at every depth. Key order carries no
 * meaning (BR-008), so it must not reach the output either.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;

  const entries = Object.entries(value as Record<string, unknown>).sort(([left], [right]) =>
    left < right ? -1 : left > right ? 1 : 0,
  );
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(',')}}`;
}
