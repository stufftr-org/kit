/**
 * @stufftr/web/components - The components for dashboards (#458) of this package and the layout and
 * controls of `@stufftr/ui` (which can't register them itself: it depends on nothing of ours),
 * registered as stubs: each element loads when a dashboard places it. Domains register their own
 * (`@stufftr/calendar/components`, …).
 */

import { tagFiltersOf } from '@stufftr/core/nostr/tags';
import { registerComponent } from '@stufftr/plugins/components';

const text = { type: 'string' };
const flag = { type: 'boolean' };
const texts = { type: 'array', items: text };
const object = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: 'object',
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
  input: object({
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
  input: object(
    { tabs: entries, selected: text, align: { enum: ['start', 'center', 'end', 'justify'] } },
    ['tabs']
  ),
  output: object({ selected: text }),
  events: { selected: 'str-select' },
});

registerComponent({
  id: 'str-drawer',
  tagName: 'str-drawer',
  load: () => import('@stufftr/ui/web/drawer'),
  input: object({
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
  id: 'str-combo',
  tagName: 'str-combo',
  load: () => import('@stufftr/ui/web/combo'),
  input: object(
    {
      ...control,
      options: {
        type: 'array',
        items: { anyOf: [text, object({ value: text, label: text, group: text }, ['value'])] },
      },
      value: { anyOf: [text, texts] },
      single: flag,
    },
    ['options']
  ),
  output: object({ value: { anyOf: [text, texts] } }),
  events: { value: 'str-change' },
});

registerComponent({
  id: 'str-date-picker',
  tagName: 'str-date-picker',
  load: () => import('@stufftr/ui/web/date-picker'),
  input: object({ ...control, value: text, min: text, max: text, dialog: flag }),
  output: object({ value: text }),
  events: { value: 'str-change' },
});

// ── Posts ────────────────────────────────────────────────────────────

const manifest = { type: 'string', description: "A published manifest's address (30078:…)" };

registerComponent({
  id: 'str-feed',
  tagName: 'str-post-feed',
  load: () => import('./feed'),
  input: object({
    authors: {
      anyOf: [text, texts],
      description: 'Pubkeys, or addresses of lists of people (30000:…)',
    },
    kinds: { type: 'array', items: { type: 'integer' } },
    ids: texts,
    tags: {
      type: 'object',
      additionalProperties: { anyOf: [text, texts] },
      description: 'Tag values by tag name, e.g. {"t": "punk"}',
    },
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

registerComponent({
  id: 'str-post',
  tagName: 'str-post-address',
  load: () => import('./addressView'),
  input: object({ address: text, thread: flag, hideSections: flag, relays: texts }, ['address']),
});

registerComponent({
  id: 'str-composer',
  tagName: 'str-post-composer',
  load: () => import('./composer'),
  input: object({ manifest, prefill: { type: 'object' }, hideHeader: flag, relays: texts }),
  // Its button publishes: a dashboard has no code to take a post from it
  properties: ({ manifest: manifestRef, ...input }) => ({
    ...input,
    autoPublish: true,
    ...(manifestRef === undefined ? {} : { manifestRef }),
  }),
});
