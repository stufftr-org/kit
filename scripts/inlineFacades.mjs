/**
 * Leaves the facades out of a packed build, for nsites (#936): relays refuse a site that lists too
 * many files. Where several modules share a file, Rolldown writes one more file for each
 * `import()`, which holds no code: it loads the shared files, runs its module and passes on what
 * that exports. Here the `import()` does that itself.
 */

const FROM = String.raw`["'\x60]\./([^"'\x60]+)["'\x60]`;
const STATEMENT = new RegExp(
  [
    `import${FROM}`,
    String.raw`(import|export)\{([^{}]*)\}from${FROM}`,
    String.raw`(await )?([\w$]+)\(\)`,
    String.raw`export\{([^{}]*)\}`,
  ]
    .map((form) => `(?:${form})`)
    .join('|'),
  'y'
);

/** `a as b,c` as [[a, b], [c, c]] */
const names = (list) =>
  list
    .split(',')
    .filter(Boolean)
    .map((item) => {
      const [name, as = name] = item.trim().split(' as ');
      return [name, as];
    });

/** A facade's statements, one match of `STATEMENT` each; undefined when there's any other code */
const statements = (code) => {
  const text = code.replace(/\n?\/\/# sourceMappingURL=.*/, '').trim();
  const found = [];
  STATEMENT.lastIndex = 0;
  while (STATEMENT.lastIndex < text.length) {
    const statement = STATEMENT.exec(text);
    if (!statement) return undefined;
    const [, loaded, kind, list, from, awaits = '', run, own] = statement;
    found.push({ kind, file: loaded ?? from, names: names(list ?? own ?? ''), awaits, run });
    const end = STATEMENT.lastIndex;
    if (end < text.length && text[end] !== ';') return undefined;
    STATEMENT.lastIndex = end + 1;
  }
  return found;
};

/**
 * What a facade does, as the expression that stands for its `import()`; undefined for a file with
 * code of its own
 */
export const facadeExpression = (code) => {
  const all = statements(code);
  const files = [...new Set(all?.flatMap(({ file }) => file ?? []))];
  if (!all || files.length === 0) return undefined;
  /** The names a kind of statement gives, each with where its value is */
  const given = (kind) =>
    all
      .filter((s) => s.file && s.kind === kind)
      .flatMap((s) => s.names.map(([name, as]) => [as, `m[${files.indexOf(s.file)}].${name}`]));
  const local = new Map(given('import'));
  const runs = all.filter(({ run }) => run);
  const own = all.filter((s) => !s.file && !s.run).flatMap((s) => s.names);
  if ([...runs.map(({ run }) => run), ...own.map(([name]) => name)].some((n) => !local.has(n)))
    return undefined;
  const exported = [...given('export'), ...own.map(([name, as]) => [as, local.get(name)])];
  // Read when used, as an export is: its module may set it later
  const module = `{${exported.map(([as, value]) => `get ${as}(){return ${value}}`)}}`;
  const steps = runs.map(({ awaits, run }) => `${awaits}(0,${local.get(run)})()`);
  const start = runs.some(({ awaits }) => awaits) ? 'async m' : 'm';
  const loads = files.map((file) => `import("./${file}")`);
  return `Promise.all([${loads}]).then(${start}=>(${[...steps, module]}))`;
};

const isUsed = (file, chunks) => {
  const name = file.split('/').at(-1);
  return chunks.some((chunk) => chunk.fileName !== file && chunk.code.includes(name));
};

/** The Rolldown (and Vite) plugin; facades something else still names are kept */
export const inlineFacades = () => ({
  name: 'inline-facades',
  generateBundle: {
    order: 'post',
    handler(_options, bundle) {
      const chunks = Object.values(bundle).filter((file) => file.type === 'chunk');
      const facades = new Map(
        chunks
          .filter((chunk) => chunk.isDynamicEntry && !chunk.isEntry)
          .map((chunk) => [chunk.fileName, facadeExpression(chunk.code)])
          .filter(([, expression]) => expression)
      );
      const byName = new Map([...facades].map(([file, to]) => [file.split('/').at(-1), to]));
      const rest = chunks.filter((chunk) => !facades.has(chunk.fileName));
      for (const chunk of rest)
        chunk.code = chunk.code.replace(
          /import\((["'\x60])\.\/(?:chunks\/)?([^"'\x60]+)\1\)/g,
          (written, _quote, file) => {
            const expression = byName.get(file);
            if (!expression) return written;
            const folder = written.includes('./chunks/') ? './chunks/' : './';
            return expression.replaceAll('import("./', `import("${folder}`);
          }
        );
      for (const file of facades.keys()) if (!isUsed(file, rest)) delete bundle[file];
    },
  },
});
