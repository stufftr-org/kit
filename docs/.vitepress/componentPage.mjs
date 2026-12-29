/** One component's page (Markdown): description, live example, its code, props, slots, events, styling */

import { strPart } from '@stufftr/ui';

import {
  CDN,
  CODE_ONLY,
  contractOf,
  exampleManifest,
  exampleSpec,
  groupOf,
  isPostType,
} from './componentData.mjs';
import { READS_SAMPLES, SAMPLE_NOTES } from './componentGroups.mjs';
import { sampleEvents } from './sampleEvents.mjs';

/** Text for Markdown and Vue: `<`, `>`, `{{` and `|` escaped outside code spans */
const escapeText = (text) =>
  String(text)
    .split(/(`[^`]*`)/)
    .map((part, index) =>
      index % 2 === 1
        ? part.replace(/\|/g, '\\|')
        : part
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/\{\{/g, '&#123;&#123;')
            .replace(/\|/g, '\\|')
    )
    .join('');

/** A description as a sentence, so the notes after it read on: a full stop unless it has one */
const sentence = (text) =>
  /[.!?)]$/.test(String(text).trim()) ? String(text).trim() : `${String(text).trim()}.`;

const code = (text) => `\`${String(text).replace(/\|/g, '\\|')}\``;

const propsTable = (props) =>
  props.length === 0
    ? 'It takes no props.'
    : [
        '| Prop | Type | Description |',
        '| ---- | ---- | ----------- |',
        ...props.map((prop) => {
          const notes = [
            prop.required ? '**Required.**' : '',
            prop.default === undefined ? '' : `Default ${code(JSON.stringify(prop.default))}.`,
            prop.bindable ? 'Can be bound to state.' : '',
          ].filter(Boolean);
          const description = escapeText(sentence(prop.description));
          return `| ${code(prop.name)} | ${code(prop.type)} | ${[description, ...notes].join(' ')} |`;
        }),
      ].join('\n');

/** The example as a plain HTML page: the CDN bundle, the element, its manifest */
const htmlExample = (manifest, postType, type) => {
  const tag = postType ? 'str-post' : 'str-dashboard';
  const json = JSON.stringify(manifest, null, 2).replace(/\n/g, '\n  ');
  return [
    `<${tag} id="example"${postType ? ' mode="compose"' : ''}></${tag}>`,
    '<script type="module">',
    `  import '${CDN}/split/base.js';`,
    `  import '${CDN}/split/plugins.js';`,
    `  import '${CDN}/split/dashboard.js';`,
    // Not in the others: AI fill and its settings
    ...(type === 'StrAiSettings' ? [`  import '${CDN}/split/ai.js';`] : []),
    `  document.getElementById('example').manifest = ${json};`,
    '</script>',
  ].join('\n');
};

const UI_README = 'https://github.com/stufftr-org/kit/blob/main/packages/ui/README.md';

/**
 * How to style it: the theme's tokens for every component; its element and parts as the live
 * example drew them (`<ExampleStyling>`), else the shared part names
 */
const stylingSection = (type, live) => [
  '## Styling',
  '',
  `It takes its colors, font, roundness, shadows and spacing from the theme's tokens (\`--str-*\`), as every component does: see [Themes](${UI_README}#themes).`,
  `${live ? "Try it in another theme with the example's **Theme** menu. " : ''}A page puts its theme on with \`applyTheme(theme)\` or \`<str-theme-editor apply>\`, and the \`dark\` class on an ancestor switches it to dark.`,
  '',
  ...(live
    ? [`<ExampleStyling type="${type}" />`, '']
    : [
        `Its key elements are parts with the names every component shares ([Parts](${UI_README}#parts)): ${Object.values(strPart).map(code).join(', ')}.`,
        'A theme styles them with its `parts`, a key per element or `"*"` for all, in every component, also inside others:',
        '',
        '```json',
        JSON.stringify(
          { parts: { '*': { card: { 'box-shadow': '0 0 0 2px var(--str-color-primary)' } } } },
          null,
          2
        ),
        '```',
        '',
      ]),
];

/** The live example, and what it reads when it reads the docs' sample events */
const liveExampleLines = (type) => [
  '<LiveExample :type="$params.type" :manifest="$params.manifest" :post-type="$params.postType" :samples="$params.samples" />',
  '',
  ...(READS_SAMPLES.has(type)
    ? [
        'The example reads sample events made for these docs (their author is a key of the docs), not relays.',
        '',
      ]
    : []),
  ...(SAMPLE_NOTES.has(type) ? [SAMPLE_NOTES.get(type), ''] : []),
];

/** `{ params, content }` of the page of `type`, for VitePress's dynamic route */
export function componentPage(schema, type) {
  const contract = contractOf(schema, type);
  const spec = exampleSpec(type);
  const manifest = spec ? exampleManifest(type, spec) : undefined;
  const postType = spec ? isPostType(spec) : false;
  const live = manifest && !CODE_ONLY.has(type);
  const lines = [
    `# ${type}`,
    '',
    `<p class="component-group">${escapeText(groupOf(type))}</p>`,
    '',
    escapeText(contract.description),
    '',
    '## Example',
    '',
  ];
  if (live) {
    lines.push(...liveExampleLines(type));
    lines.push(
      '::: tip Test mode',
      'Test mode is on when the page loads: what an example would publish is signed and shown, never sent to relays.',
      'Turn it off with the switch to publish for real with your signer; reloading the page turns it on again.',
      ':::',
      ''
    );
  } else if (manifest) {
    lines.push(
      '::: info',
      `${CODE_ONLY.get(type)}, so this page shows its example as code only.`,
      ':::',
      ''
    );
  }
  if (manifest) {
    lines.push(
      '::: code-group',
      '',
      '```html [HTML]',
      htmlExample(manifest, postType, type),
      '```',
      '',
      '```json [Manifest]',
      JSON.stringify(manifest, null, 2),
      '```',
      '',
      ':::',
      ''
    );
  } else {
    lines.push('No example yet.', '');
  }
  lines.push('## Props', '', propsTable(contract.props), '');
  lines.push(
    '## Slots',
    '',
    contract.slots.length > 0
      ? `Named slots: ${contract.slots.map(code).join(', ')}; its \`children\` go in the default slot.`
      : 'Its `children`, if it takes any, go in the default slot; no named slots.',
    ''
  );
  lines.push(
    '## Events',
    '',
    contract.events.length > 0
      ? `A spec handles these in \`on\`: ${contract.events.map(code).join(', ')}.`
      : 'No events for a spec to handle.',
    ''
  );
  lines.push(...stylingSection(type, live));
  const samples = live && READS_SAMPLES.has(type) ? sampleEvents() : null;
  return {
    params: { type, manifest: manifest ?? null, postType, samples },
    content: lines.join('\n'),
  };
}
