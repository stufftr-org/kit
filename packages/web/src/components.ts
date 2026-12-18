/**
 * @stufftr/web/components - The components for dashboards (#458) of this package and the layout and
 * controls of `@stufftr/ui` (which can't register them itself: it depends on nothing of ours),
 * registered as stubs: each element loads when a dashboard places it. Domains register their own
 * (`@stufftr/calendar/components`, …).
 */

import { tagFiltersOf } from '@stufftr/core/nostr/tags';
import { registerComponent, strictInput } from '@stufftr/plugins/components';
import './builtInFields';

const text = { type: 'string' };
const flag = { type: 'boolean' };
const texts = { type: 'array', items: text };
const object = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: 'object',
  additionalProperties: false,
  properties,
  ...(required.length > 0 ? { required } : {}),
});

/** An entry of tabs or a drawer */
const entries = {
  type: 'array',
  items: object({ id: text, label: text, icon: text, disabled: flag }, ['id', 'label']),
};

// ── Layout ───────────────────────────────────────────────────────────

registerComponent({
  id: 'str-split',
  tagName: 'str-split',
  load: () => import('@stufftr/ui/web/split'),
  slots: ['start', 'end'],
  input: strictInput({
    orientation: { enum: ['horizontal', 'vertical'] },
    startSize: text,
    endSize: text,
    startMin: text,
    endMin: text,
    startMax: text,
    endMax: text,
    fixed: flag,
    collapsible: flag,
    collapsed: { enum: ['start', 'end', ''] },
  }),
  output: object({ collapsed: text }),
  events: { collapsed: 'str-collapse' },
});

registerComponent({
  id: 'str-tabs',
  tagName: 'str-tabs',
  load: () => import('@stufftr/ui/web/tabs'),
  // Its tabs: `StrTab` children (#696), or `tabs` (#684's dashboards)
  slots: ['default'],
  input: strictInput({
    tabs: entries,
    selected: text,
    align: { enum: ['start', 'center', 'end', 'justify'] },
  }),
  output: object({ selected: text }),
  events: { selected: 'str-select' },
});

registerComponent({
  id: 'str-tab',
  // A tab of `StrTabs`: its label and icon, its content inside it (#696 draws it)
  slots: ['default'],
  input: strictInput({ label: text, icon: text, disabled: flag }, { required: ['label'] }),
});

registerComponent({
  id: 'str-drawer',
  tagName: 'str-drawer',
  load: () => import('@stufftr/ui/web/drawer'),
  input: strictInput({
    items: entries,
    selected: text,
    open: flag,
    position: { enum: ['start', 'end', 'top', 'bottom', 'inline'] },
    label: text,
    keepOpen: flag,
  }),
  output: object({ selected: text, open: flag }),
  events: { selected: 'str-select', open: 'str-toggle' },
});

// ── Controls ─────────────────────────────────────────────────────────

const control = { label: text, placeholder: text, hint: text, disabled: flag };

registerComponent({
  id: 'str-button',
  tagName: 'str-button',
  load: () => import('@stufftr/ui/web/button'),
  input: strictInput({
    label: text,
    icon: text,
    variant: { enum: ['filled', 'outlined', 'text'] },
    disabled: flag,
  }),
  events: { press: 'click' },
});

registerComponent({
  id: 'str-combo',
  tagName: 'str-combo',
  load: () => import('@stufftr/ui/web/combo'),
  input: strictInput(
    {
      ...control,
      options: {
        type: 'array',
        items: { anyOf: [text, object({ value: text, label: text, group: text }, ['value'])] },
      },
      value: { anyOf: [text, texts] },
      single: flag,
    },
    { required: ['options'] }
  ),
  output: object({ value: { anyOf: [text, texts] } }),
  events: { value: 'str-change' },
});

registerComponent({
  id: 'str-date-picker',
  tagName: 'str-date-picker',
  load: () => import('@stufftr/ui/web/date-picker'),
  input: strictInput({ ...control, value: text, min: text, max: text, dialog: flag }),
  output: object({ value: text }),
  events: { value: 'str-change' },
});

// ── Posts ────────────────────────────────────────────────────────────

const manifest = { type: 'string', description: "A published manifest's address (30078:…)" };
const postType = {
  type: 'string',
  description: "A post type: its manifest's address (30078:<pubkey>:stufftr:<id>)",
};
const authors = {
  anyOf: [text, texts],
  description: 'Pubkeys, or addresses of lists of people (30000:…)',
};
const tags = {
  type: 'object',
  additionalProperties: { anyOf: [text, texts] },
  description: 'Tag values by tag name, e.g. {"t": "punk"}',
};

registerComponent({
  id: 'str-feed',
  tagName: 'str-post-feed',
  load: () => import('./feed'),
  input: strictInput({
    postType,
    authors,
    kinds: { type: 'array', items: { type: 'integer' } },
    ids: texts,
    tags,
    search: text,
    since: { type: 'integer' },
    until: { type: 'integer' },
    limit: { type: 'integer', minimum: 1, maximum: 500 },
    manifest,
    commentsEnabled: flag,
    reactionsEnabled: flag,
    relays: texts,
  }),
  properties: ({ tags, manifest: manifestRef, ...input }) => ({
    ...input,
    ...(tags === undefined ? {} : { tagFilters: tagFiltersOf(tags) }),
    ...(manifestRef === undefined ? {} : { manifestRef }),
  }),
});

const eventContract = object({ kind: { type: 'integer', minimum: 0 }, requiredTags: texts }, [
  'kind',
]);
const rule = object({ id: text, check: {}, message: text }, ['id', 'check']);

registerComponent({
  id: 'str-post',
  tagName: 'str-post-address',
  load: () => import('./addressView'),
  scope: 'post',
  // Its fields inside it, and on entity pages lists of what links to it (#695)
  slots: ['default'],
  input: strictInput(
    {
      postType,
      address: text,
      thread: flag,
      hideSections: flag,
      relays: texts,
      // The post's contract (#691): plain values, never bound
      rules: { type: 'array', items: { anyOf: [text, rule] } },
      output: object({ events: { type: 'array', items: eventContract } }, ['events']),
      publishFormats: { type: 'array', items: { type: 'object' } },
      actions: { type: 'array', items: { type: 'object' } },
      linkManifest: flag,
    },
    { bindable: ['postType', 'address', 'thread', 'hideSections', 'relays'] }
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
  // Numbers over the posts of a type: count, mean, … (#696 draws it)
  input: strictInput(
    {
      postType,
      authors,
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
      bindable: ['postType', 'authors', 'kinds', 'tags', 'relays', 'result'],
    }
  ),
  output: object({ result: { type: 'object' } }),
});

registerComponent({
  id: 'str-composer',
  tagName: 'str-post-composer',
  load: () => import('./composer'),
  input: strictInput({ manifest, prefill: { type: 'object' }, hideHeader: flag, relays: texts }),
  // Its button publishes: a dashboard has no code to take a post from it
  properties: ({ manifest: manifestRef, ...input }) => ({
    ...input,
    autoPublish: true,
    ...(manifestRef === undefined ? {} : { manifestRef }),
  }),
});
