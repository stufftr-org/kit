import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ADR = fileURLToPath(new URL('../../../adr/', import.meta.url));

/**
 * The architecture decision records of `adr/` as pages: one per file, `adr/README.md` (the index)
 * as `index`. Their links to each other (`0016-….md`) stay as they are: the pages sit side by side
 */
export default {
  watch: ['../../../adr/*.md'],
  paths: () =>
    readdirSync(ADR)
      .filter((file) => file.endsWith('.md'))
      .map((file) => ({
        params: { adr: file === 'README.md' ? 'index' : file.replace(/\.md$/, '') },
        content: readFileSync(`${ADR}${file}`, 'utf8').replace(
          /^# Architecture decision records/,
          '# Decisions'
        ),
      })),
};
