import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PACKAGES = fileURLToPath(new URL('../../packages/', import.meta.url));
const REPO = 'https://github.com/stufftr-org/kit/tree/main/packages';

/** The tiers of AGENTS.md ("Package tiers"), in the order a reader meets them */
const GROUPS = [
  {
    title: 'Base, without UI',
    names: ['core', 'manifest', 'signer', 'plugins', 'posts', 'render', 'local'],
  },
  { title: 'Components', names: ['ui', 'web', 'react', 'json-render-lit'] },
  {
    title: 'Domains',
    names: ['wiki', 'calendar', 'article', 'list', 'map', 'chat', 'chat-marmot', 'chat-concord'],
  },
  { title: 'Fields', test: (name) => name.startsWith('plugin-') },
  { title: 'Putting it online', names: ['cdn', 'embed', 'nsite', 'pwa', 'ai'] },
];

/**
 * Every package of the repo with its package.json's description, by group, so the packages page
 * and llms-full.txt can't drift from the packages
 */
export function packageGroups() {
  const packages = readdirSync(PACKAGES)
    .filter((dir) => existsSync(`${PACKAGES}${dir}/package.json`))
    .map((dir) => {
      const json = JSON.parse(readFileSync(`${PACKAGES}${dir}/package.json`, 'utf8'));
      return {
        dir,
        name: json.name,
        description: json.description ?? '',
        /** The description as plain text, for the page's table */
        text: (json.description ?? '').replaceAll('`', ''),
        npm: json.private !== true,
        url: `${REPO}/${dir}#readme`,
      };
    });
  const inGroup = (group, pkg) =>
    group.test ? group.test(pkg.dir) : group.names.includes(pkg.dir);
  const groups = GROUPS.map((group) => ({
    title: group.title,
    packages: packages
      .filter((pkg) => inGroup(group, pkg))
      .sort((a, b) =>
        group.names
          ? group.names.indexOf(a.dir) - group.names.indexOf(b.dir)
          : a.dir.localeCompare(b.dir)
      ),
  }));
  const rest = packages.filter((pkg) => !GROUPS.some((group) => inGroup(group, pkg)));
  return rest.length > 0 ? [...groups, { title: 'Other', packages: rest }] : groups;
}

/** The same as Markdown, for llms-full.txt */
export function packagesMarkdown() {
  return packageGroups()
    .map(
      (group) =>
        `### ${group.title}\n\n${group.packages
          .map(
            (pkg) =>
              `- [${pkg.name}](${pkg.url})${pkg.npm ? '' : ' (not on npm)'}: ${pkg.description}`
          )
          .join('\n')}`
    )
    .join('\n\n');
}
