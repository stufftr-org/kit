import { readFile, realpath } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Ignite UI (the library behind `<str-split>`, `<str-tabs>`, …; #645) in the bundle: loaded on
 * demand, one chunk per wrapped component and one for what they share.
 *
 * The package exports only its root, and esbuild assigns every file the root reaches to one shared
 * chunk, so a splitter would bring the calendar along. `@stufftr/ui`'s modules that import it
 * (`dist/web/ignite/*.js`) get the component files' paths instead.
 */

const LIBRARY = 'igniteui-webcomponents';
const IMPORT = /import\s*\{([^}]*)\}\s*from\s*['"]igniteui-webcomponents['"];?/g;

const uiEntry = fileURLToPath(import.meta.resolve('@stufftr/ui'));
/** Where the modules that load the library are */
export const IGNITE_DIR = join(dirname(uiEntry), 'web/ignite');

/** What the library's root exports, by name: `{ from, name }` */
async function libraryExports(root) {
  const index = await readFile(join(root, 'index.js'), 'utf8');
  const found = new Map();
  for (const [, names, from] of index.matchAll(/export\s*\{([^}]*)\}\s*from\s*'([^']+)'/g)) {
    for (const entry of names
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean)) {
      const [name, as = name] = entry.split(/\s+as\s+/);
      found.set(as, { name, from });
    }
  }
  return found;
}

/** Imports from the library's root, as imports from its files */
function direct(code, exports, root) {
  return code.replace(IMPORT, (_all, names) =>
    names
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean)
      .map((as) => {
        const target = exports.get(as);
        if (!target) throw new Error(`${LIBRARY} doesn't export ${as}`);
        const path = target.from.startsWith('.') ? join(root, target.from) : target.from;
        return `import { ${target.name} as ${as} } from ${JSON.stringify(path)};`;
      })
      .join('\n')
  );
}

/** esbuild plugin: the library's components in chunks of their own (builds with `splitting`) */
export const ignitePlugin = {
  name: 'ignite',
  async setup(build) {
    // @stufftr/ui's own dependency: pnpm links it in its node_modules
    const root = await realpath(join(dirname(uiEntry), '../node_modules', LIBRARY));
    const exports = await libraryExports(root);
    build.onLoad({ filter: /[\\/]web[\\/]ignite[\\/][A-Za-z]+\.js$/ }, async ({ path }) => {
      const code = await readFile(path, 'utf8');
      return { contents: direct(code, exports, root), resolveDir: dirname(path) };
    });
    // `#internals/…` and the library's dependencies resolve from the library itself
    build.onResolve({ filter: /^(#|igniteui-i18n-core$)/ }, (args) =>
      args.resolveDir === root || args.pluginData === 'ignite'
        ? undefined
        : build.resolve(args.path, { kind: args.kind, resolveDir: root, pluginData: 'ignite' })
    );
  },
};

/**
 * esbuild plugin for the bundles that are one file: the library stays outside, imported from
 * `ignite/` next to the bundle when a wrapped component is first on the page
 */
export const igniteExternalPlugin = {
  name: 'ignite-external',
  setup(build) {
    build.onResolve({ filter: /^\.\/[A-Za-z]+$/ }, (args) =>
      args.kind === 'dynamic-import' && args.resolveDir === IGNITE_DIR
        ? { path: `./ignite/${basename(args.path)}.js`, external: true }
        : undefined
    );
  },
};

/** The components loaded on demand (the dynamic imports of `load.js`) */
export const ignitePieces = async () =>
  [
    ...(await readFile(join(IGNITE_DIR, 'load.js'), 'utf8')).matchAll(
      /import\('\.\/([A-Za-z]+)(?:\.js)?'\)/g
    ),
  ].map(([, name]) => name);
