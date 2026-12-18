/**
 * @stufftr/render/postComponent - `StrPost` (registry id `str-post`, #695): a post's scope. Its
 * field children hold the post's values (`/post/<id>`); in compose and edit mode it publishes
 * them (`submit` runs `publish`); in view mode it shows them, or the post at `address`. With
 * `postType` (a manifest's address) it loads that post type and draws its body. Other children
 * (lists of what links to an entity page) are drawn too, without values of the post.
 *
 * Registered as a stub; the element (`<str-post-form>`) loads when a spec places it.
 */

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
      postType: {
        type: 'string',
        description: "A post type: its manifest's address (30078:<pubkey>:stufftr:<id>)",
      },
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
