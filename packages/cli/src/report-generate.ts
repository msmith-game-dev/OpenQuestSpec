/**
 * Human-readable output for `generate`. Lists every file and whether it was
 * written or already up to date, so a user can see what regeneration touched
 * without diffing the folder.
 */

import type { GenerateCommand } from './args.js';
import type { FileWrite } from './write.js';

const GREEN = '\u001b[32m';
const DIM = '\u001b[2m';
const RESET = '\u001b[0m';

export function renderGenerated(command: GenerateCommand, writes: readonly FileWrite[]): string {
  const paint = (text: string, code: string): string => (command.color ? `${code}${text}${RESET}` : text);

  const lines = [`${paint('ok', GREEN)} ${command.file}`];
  for (const write of writes) {
    const status = write.status === 'written' ? 'wrote    ' : paint('unchanged', DIM);
    lines.push(`  ${status} ${write.path}`);
  }

  const written = writes.filter((write) => write.status === 'written').length;
  lines.push(
    '',
    paint(
      `${writes.length} ${writes.length === 1 ? 'file' : 'files'} generated for ${command.target} in ` +
        `${command.outDir} (${written} written, ${writes.length - written} unchanged)`,
      GREEN,
    ),
  );
  return `${lines.join('\n')}\n`;
}
