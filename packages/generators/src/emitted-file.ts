/**
 * What a generator returns. Generators never write: `cli` does (ADR-0007 keeps
 * the filesystem out of everything but `cli`).
 */
export interface EmittedFile {
  /** Relative, `/`-separated, inside the output directory. */
  readonly path: string;
  /** Always `\n` line endings, ending in exactly one newline. */
  readonly contents: string;
}

/**
 * Applies the determinism rules every target shares: `\n` line endings
 * regardless of how templates were checked out, one trailing newline, and files
 * sorted by path (codepoint order, never locale order).
 */
export function finalizeFiles(files: readonly EmittedFile[]): EmittedFile[] {
  return files
    .map((file) => ({ path: file.path, contents: normalizeText(file.contents) }))
    .sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0));
}

function normalizeText(text: string): string {
  return `${text.replace(/\r\n?/g, '\n').replace(/\n+$/, '')}\n`;
}
