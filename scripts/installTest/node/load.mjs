// Loads every entry of the installed stufftr packages in plain Node, each in a process of its own
import { execFile } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { promisify } from 'node:util';

const run = promisify(execFile);
const scope = 'node_modules/@stufftr';
const entriesOf = (name) => {
  const { exports } = JSON.parse(readFileSync(`${scope}/${name}/package.json`, 'utf8'));
  return Object.keys(exports)
    .filter((path) => !/\*|\.css$/.test(path))
    .map((path) => `@stufftr/${name}${path.slice(1)}`);
};
const queue = readdirSync(scope).flatMap(entriesOf);
const count = queue.length;
const failed = [];
const worker = async () => {
  for (let entry = queue.shift(); entry; entry = queue.shift()) {
    const script = `import('${entry}').then(() => process.exit(0))`;
    await run('node', ['-e', script], { timeout: 30_000 }).catch(({ stderr }) =>
      failed.push(`${entry}: ${/^.*Error.*$/m.exec(stderr)?.[0] ?? 'did not load'}`)
    );
  }
};
await Promise.all(Array.from({ length: 4 }, worker));
if (count === 0 || failed.length > 0) {
  console.error(`${failed.length} of ${count} entries don't load in Node\n${failed.join('\n')}`);
  process.exit(1);
}
