import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { type BuildOptions, build } from 'esbuild';
import { describe, expect, it } from 'vitest';

/** What a page that has this code loads at its start: the bundled files and their text, without lazy chunks */
async function bundledAtStart(contents: string): Promise<{ files: string[]; text: string }> {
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
  const { metafile, outputFiles = [] } = await build(options);
  const outputs = metafile?.outputs ?? {};
  const files = new Set<string>();
  const add = (file: string) => {
    const output = outputs[file];
    if (!output || files.has(file)) return;
    files.add(file);
    for (const { path, kind } of output.imports) if (kind === 'import-statement') add(path);
  };
  add('out/stdin.js');
  const inputs = [...files].flatMap((file) =>
    Object.entries(outputs[file]?.inputs ?? {}).flatMap(([input, { bytesInOutput }]) =>
      bytesInOutput > 0 ? [input] : []
    )
  );
  const text = outputFiles
    .filter(({ path }) => [...files].some((file) => path.endsWith(`/${file}`)))
    .map((file) => file.text)
    .join('\n');
  return { files: inputs, text };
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
    const { files } = await bundledAtStart(code);
    expect(files.length).toBeGreaterThan(0);
    expect(elementCode(files)).toEqual([]);
  });

  // The `/react` entries of the other packages, built (#824)
  const packages = new URL('../../', import.meta.url);
  const entries = readdirSync(packages).filter(
    (name) =>
      name !== 'ui' && name !== 'map' && existsSync(new URL(`${name}/src/react.ts`, packages))
  );
  it.each(entries)(
    '@stufftr/%s/react brings no element before it is shown, one component no other',
    async (name) => {
      const entry = new URL(`${name}/dist/react.js`, packages).pathname;
      const made = [
        ...readFileSync(entry, 'utf8').matchAll(/export const (Str\w+) = .*?\('(str-[a-z-]+)'/g),
      ].map(([, component, tag]) => ({ component, tag }));
      expect(made.length).toBeGreaterThan(0);
      const all = await bundledAtStart(`import * as all from '${entry}'; console.log(all);`);
      expect(elementCode(all.files)).toEqual([]);
      const { text } = await bundledAtStart(`export { ${made[0]?.component} } from '${entry}';`);
      expect(made.filter(({ tag }) => text.includes(`"${tag}"`))).toEqual([made[0]]);
    }
  );
});
