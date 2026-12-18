/**
 * @stufftr/render/components - The components this package draws, registered as stubs: each
 * element loads when a spec places it.
 *
 * `StrPost` (registry id `str-post`, #695): a post's scope. Its
 * field children hold the post's values (`/post/<id>`); in compose and edit mode it publishes
 * them (`submit` runs `publish`); in view mode it shows them, or the post at `address`. With
 * `postType` (a manifest's address) it loads that post type and draws its body. Other children
 * (lists of what links to an entity page) are drawn too, without values of the post.
 *
 * `StrDashboard` (`str-dashboard`, #696): another page (`src`, its address), drawn with its own
 * state. `StrAggregate` (`str-aggregate`): numbers over the posts of a source.
 */

import { registerAction } from '@stufftr/plugins/actions';
import { registerComponent, strictInput } from '@stufftr/plugins/components';

const text = { type: 'string' };
const flag = { type: 'boolean' };
const texts = { type: 'array', items: text };
const object = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: 'object',
  additionalProperties: false,
  properties,
  ...(required.length > 0 ? { required } : {}),
});

const people = {
  anyOf: [text, texts],
  description: 'Pubkeys, or addresses of lists of people (30000:…)',
};
const tags = {
  type: 'object',
  additionalProperties: { anyOf: [text, texts] },
  description: 'Tag values by tag name, e.g. {"t": "punk"}',
};
const postType = {
  type: 'string',
  description: "A post type: its manifest's address (30078:<pubkey>:stufftr:<id>)",
};

const eventContract = object({ kind: { type: 'integer', minimum: 0 }, requiredTags: texts }, [
  'kind',
]);
const rule = object({ id: text, check: {}, message: text }, ['id', 'check']);

/** The props of a post's contract: plain values, never bound to state */
export const POST_CONTRACT_PROPS = [
  'rules',
  'output',
  'publishFormats',
  'actions',
  'linkManifest',
  'lists',
  'listType',
  'wikiConfig',
  'constants',
  'alt',
] as const;

registerComponent({
  id: 'str-post',
  tagName: 'str-post-form',
  load: () => import('./web/postElement'),
  scope: 'post',
  slots: ['default'],
  events: { submit: 'str-post-submit' },
  input: strictInput(
    {
      postType,
      address: { type: 'string', description: 'One post by its address, shown in view mode' },
      thread: flag,
      hideSections: flag,
      relays: texts,
      // The post's contract (#691): names of the envelope's rules, or rules written here
      rules: { type: 'array', items: { anyOf: [text, rule] } },
      output: object({ events: { type: 'array', items: eventContract } }, ['events']),
      publishFormats: { type: 'array', items: { type: 'object' } },
      actions: { type: 'array', items: { type: 'object' } },
      linkManifest: flag,
      lists: { type: 'array', items: { type: 'object' } },
      listType: text,
      // Checked by the package that owns it (`@stufftr/wiki`'s part of the format)
      wikiConfig: { type: 'object' },
      constants: { type: 'object' },
      // A template (`"${name} at ${venue}"`)
      alt: text,
    },
    { bindable: ['postType', 'address', 'thread', 'hideSections', 'relays'] }
  ),
});

registerComponent({
  id: 'str-dashboard',
  tagName: 'str-dashboard',
  load: () => import('./web/dashboardElement'),
  scope: 'dashboard',
  input: strictInput(
    {
      src: { type: 'string', description: "A page's address (30078:…, naddr1…)" },
      relays: texts,
    },
    { required: ['src'] }
  ),
});

const aggregation = {
  type: 'object',
  required: ['as'],
  properties: {
    as: text,
    op: { enum: ['count', 'sum', 'mean', 'median', 'min', 'max', 'distinct'] },
    field: text,
    groupBy: text,
    normalize: flag,
    formula: {},
  },
};

registerComponent({
  id: 'str-aggregate',
  tagName: 'str-aggregate',
  load: () => import('./web/aggregateElement'),
  viewOnly: true,
  input: strictInput(
    {
      label: { ...text, description: "The numbers' heading" },
      postType,
      manifests: texts,
      links: {
        anyOf: [text, texts],
        description: 'Addresses, event ids or i values the posts link to, any of them (#698)',
      },
      authors: people,
      kinds: { type: 'array', items: { type: 'integer' } },
      tags,
      maxEvents: { type: 'integer', minimum: 1, maximum: 5000 },
      hideEmpty: flag,
      aggregate: { type: 'array', minItems: 1, items: aggregation },
      relays: texts,
      // Where its result goes in state (`{ "$bindState": "/stats" }`), e.g. to hide a part
      result: { type: 'object' },
    },
    {
      required: ['aggregate'],
      bindable: [
        'label',
        'postType',
        'manifests',
        'links',
        'authors',
        'kinds',
        'tags',
        'relays',
        'result',
      ],
    }
  ),
  output: object({ result: { type: 'object' } }),
  events: { result: 'str-aggregate-change' },
});

/**
 * "Add" beside a list on an entity page (#698): a post of another type linking the viewed page,
 * format 2's section `add`. `<str-render>` dispatches it as `str-compose-linked` with the page from
 * `/host/event`; `<str-compose-linked>` opens that post type's composer with `field` linking it
 */
registerAction({
  id: 'composeLinked',
  label: 'Add',
  input: object(
    {
      manifest: { ...text, description: "The post type: its manifest's id or address" },
      field: { ...text, description: 'Its field that links the viewed page' },
    },
    ['manifest', 'field']
  ),
});
