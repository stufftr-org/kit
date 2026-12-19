/**
 * @stufftr/render/renderComponents - The contracts of the components the renderer itself places
 * (registered when the catalog is first read). Their elements are `@stufftr/web`'s: its
 * `/components` registers them again with how each loads (`load`), when a spec places it.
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

import { TEMPLATE_SCHEMA } from '@stufftr/manifest/template';
import { registerAction } from '@stufftr/plugins/actions';
import { registerComponent, strictInput } from '@stufftr/plugins/components';
import { POST_PARTS } from './postParts';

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
  'titleTemplate',
  'dTagTemplate',
] as const;

registerComponent({
  id: 'str-post',
  tagName: 'str-post-form',
  scope: 'post',
  slots: ['default'],
  events: { submit: 'str-post-submit' },
  input: strictInput(
    {
      postType,
      address: { type: 'string', description: 'One post by its address, shown in view mode' },
      thread: flag,
      // In view mode, leave out fields without a value (default true; Q13 on #698)
      hideEmpty: flag,
      // Field ids whose views aren't drawn; still published and in the values (Q12 on #698)
      hideFields: texts,
      // Parts of the card and the composer left out (Q18, Q19 on #698); the page's list wins
      hideParts: { type: 'array', items: { enum: [...POST_PARTS] } },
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
      // A template (#698): `{ "pattern": "${name} at ${venue}", "mode": "text" }`
      alt: TEMPLATE_SCHEMA,
      // The title and d tags of its events, filled with its values (Q20 on #698)
      titleTemplate: TEMPLATE_SCHEMA,
      dTagTemplate: TEMPLATE_SCHEMA,
    },
    { bindable: ['postType', 'address', 'thread', 'relays'] }
  ),
});

registerComponent({
  id: 'str-dashboard',
  tagName: 'str-dashboard',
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
 * "Add" beside a list on an entity page (#698): a post of another type linking the viewed page and
 * pages it links, format 2's section `add` with `also`. `<str-render>` dispatches it as
 * `str-compose-linked` with the page from `/host/event`; `<str-compose-linked>` opens that post
 * type's composer (`composeLinked` of this package)
 */
registerAction({
  id: 'composeLinked',
  label: 'Add',
  input: object(
    {
      manifest: { ...text, description: "The post type: its manifest's id or address" },
      links: {
        type: 'array',
        minItems: 1,
        description: 'The pages it links: the viewed page, or those a field of it links',
        items: object(
          {
            from: { ...text, description: '"page", or a field of the viewed post type' },
            to: { ...text, description: 'The new post’s field it fills; else an `a` tag' },
            checked: { type: 'boolean', description: 'Ticked to start with' },
          },
          ['from']
        ),
      },
    },
    ['manifest', 'links']
  ),
});
