import { type BuildOptions, build } from 'esbuild';
import { describe, expect, it } from 'vitest';

/** What a page that has this code loads at its start: the bundled files, without lazy chunks */
async function loadedAtStart(contents: string): Promise<string[]> {
  const options: BuildOptions = {
    stdin: { contents, resolveDir: import.meta.dirname, loader: 'ts' },
    bundle: true,
    splitting: true,
    format: 'esm',
    outdir: 'out',
    write: false,
    metafile: true,
    jsx: 'automatic',
    logLevel: 'silent',
    external: ['react', 'react/*'],
    loader: { '.css': 'empty', '.png': 'empty' },
  };
  const outputs = (await build(options)).metafile?.outputs ?? {};
  const files = new Set<string>();
  const add = (file: string) => {
    const output = outputs[file];
    if (!output || files.has(file)) return;
    files.add(file);
    for (const { path, kind } of output.imports) if (kind === 'import-statement') add(path);
  };
  add('out/stdin.js');
  return [...files].flatMap((file) =>
    Object.entries(outputs[file]?.inputs ?? {}).flatMap(([input, { bytesInOutput }]) =>
      bytesInOutput > 0 ? [input] : []
    )
  );
}

/** The elements' code: Lit, `/web` folders and what `@stufftr/web` has besides plain helpers */
const elementCode = (files: string[]) =>
  files.filter((file) =>
    /\/lit(-element|-html)?\/|\/dist\/web\/(?!elementProps)|\/web\/dist\/(?!composerDefaults)/.test(
      file
    )
  );

describe('a page loads only what it uses (#814)', () => {
  it.each([
    ['a component', "import { StrButton } from './index'; console.log(StrButton);"],
    ['a post', "import { StrPost } from './index'; console.log(StrPost);"],
    ['a feed', "import { NostrPostFeed } from './index'; console.log(NostrPostFeed);"],
    ['the outbox', "import { NostrPostOutbox } from './index'; console.log(NostrPostOutbox);"],
    ['a draft', "import { openDraft } from './index'; console.log(openDraft);"],
    ['a hook', "import { useNostrAuth } from './index'; console.log(useNostrAuth);"],
    ['an entry', "import { StrPost } from './components/StrPost'; console.log(StrPost);"],
  ])('%s doesn’t bring elements before it is shown', async (_, code) => {
    const files = await loadedAtStart(code);
    expect(files.length).toBeGreaterThan(0);
    expect(elementCode(files)).toEqual([]);
  });
});
