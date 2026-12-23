/**
 * @stufftr/web/components - The components for dashboards (#458) of this package and the layout and
 * controls of `@stufftr/ui` (which can't register them itself: it depends on nothing of ours),
 * registered as stubs: each element loads when a dashboard places it. Domains register their own
 * (`@stufftr/calendar/components`, …).
 */

import { listElementFilters } from '@stufftr/manifest/listFilters';
import { registerComponent, strictInput } from '@stufftr/plugins/components';
import {
  flag,
  listSourceInput,
  schemaObject as object,
  text,
  texts,
} from '@stufftr/plugins/contractSchemas';
import './builtInFields';
// The renderer's own components (StrPost, StrDashboard, StrAggregate) with their elements' loads
import './render/renderLoaders';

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
  // Its tabs: `StrSection` children, one shown at a time; or `tabs` with a slot per tab id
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
  id: 'str-menu',
  tagName: 'str-section-menu',
  load: () => import('@stufftr/ui/web/section-menu'),
  // Its `StrSection` children as a menu beside them, one shown at a time; sub-sections as sub-entries
  slots: ['default'],
  input: strictInput({ selected: text }),
  output: object({ selected: text }),
  events: { selected: 'str-select' },
});

registerComponent({
  id: 'str-section',
  tagName: 'str-section',
  load: () => import('@stufftr/ui/web/section'),
  // A part of the page, its element's id its anchor (`#<id>`): a tab of `StrTabs`, an entry of
  // `StrMenu`, else a heading on a long page; sections nest (#696, Q35)
  slots: ['default'],
  input: strictInput({ label: text, icon: text, disabled: flag }),
  properties: (input, { id }) => ({ ...input, id }),
});

registerComponent({
  id: 'str-grid',
  tagName: 'str-grid',
  load: () => import('@stufftr/ui/web/grid'),
  // Its children side by side in responsive columns, each a card (Q10 on #698)
  slots: ['default'],
  input: strictInput({}),
});

registerComponent({
  id: 'str-disclosure',
  tagName: 'str-disclosure',
  load: () => import('@stufftr/ui/web/disclosure'),
  // Its children behind a header that opens them, e.g. a post's optional fields (#698); in view
  // mode its children show as they are
  slots: ['default'],
  input: strictInput({ label: text, open: flag }, { required: ['label'] }),
  takesMode: true,
  output: object({ open: flag }),
  events: { open: 'str-toggle' },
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

// ── Settings ─────────────────────────────────────────────────────────

const hexColor = { type: 'string', pattern: '^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$' };
const seeds = object({
  primary: hexColor,
  secondary: hexColor,
  tertiary: hexColor,
  surface: hexColor,
  gray: hexColor,
});
/** A theme (`StrTheme` of `@stufftr/ui`); the element checks it again (`parseTheme`) */
const theme = {
  ...object({
    design: { enum: ['material', 'fluent', 'bootstrap', 'indigo'] },
    scheme: { enum: ['light', 'dark', 'auto'] },
    seeds,
    darkSeeds: seeds,
    font: text,
    fontSize: { type: 'number', minimum: 10, maximum: 24 },
    roundness: { type: 'number', minimum: 0, maximum: 1 },
    elevation: { type: 'number', minimum: 0, maximum: 3 },
    size: { enum: ['small', 'medium', 'large'] },
    spacing: { type: 'number', minimum: 0.5, maximum: 2 },
    parts: {
      type: 'object',
      description:
        'CSS of parts by element (`*`: every one): {"str-post-form": {"media": {"filter": "grayscale(1)"}}}',
      additionalProperties: {
        type: 'object',
        additionalProperties: { type: 'object', additionalProperties: text },
      },
    },
  }),
  description: 'A theme: design system, light or dark, seed colors, font, roundness, …',
};

registerComponent({
  id: 'str-theme-editor',
  tagName: 'str-theme-editor',
  // The editor, and the keeping its `keep` saves through (#691)
  load: () =>
    Promise.all([import('@stufftr/ui/web/theme-editor'), import('@stufftr/local/web/keep')]),
  // E.g. on a settings page: the theme it edits goes to the page's state, the page keeps it
  input: strictInput({
    theme,
    presets: { type: 'array', items: object({ label: text, theme }, ['label', 'theme']) },
    fonts: texts,
    mode: {
      enum: ['compact', 'full'],
      description:
        '`full` (default): everything; `compact`: a switch of auto, light, dark and the presets, and Customize opening the full editor',
    },
    apply: {
      anyOf: [{ enum: ['preview', 'page'] }, { type: 'boolean' }],
      description:
        '`preview` (or `true`): the theme is on the page while the editor is; `page`: it stays when the editor leaves',
    },
    hideCode: { ...flag, description: 'Leaves out the theme as JSON and CSS' },
  }),
  output: object({ theme }),
  events: { theme: 'str-theme-change' },
});

// ── Posts ────────────────────────────────────────────────────────────

const manifest = { type: 'string', description: "A published manifest's address (30078:…)" };
/** A feed's or gallery's element properties: format 2's section keys as relay filters, the bar */
const feedProperties = ({
  tags,
  postType: type,
  manifests: ids,
  links: linked,
  manifest: manifestRef,
  itemHide,
  ...input
}: Record<string, unknown>): Record<string, unknown> => ({
  ...input,
  filterBar: true,
  // Fields its posts don't draw, e.g. what the page around the list already shows (Q12, #698)
  ...(itemHide === undefined ? {} : { excludeFields: itemHide }),
  ...listElementFilters({ postType: type, manifests: ids, links: linked, tags }),
  // The manifest its posts are shown with: the post type's
  ...(typeof type === 'string' ? { manifestRef: type } : {}),
  ...(manifestRef === undefined ? {} : { manifestRef }),
});

/** A feed's and a gallery's inputs: a list's source, and posts by id, text and time */
const listInput = {
  ...listSourceInput,
  ids: texts,
  search: text,
  since: { type: 'integer' },
  until: { type: 'integer' },
  limit: { type: 'integer', minimum: 1, maximum: 500 },
  manifest,
};

registerComponent({
  id: 'str-feed',
  tagName: 'str-post-feed',
  load: () => import('./feed'),
  input: strictInput({
    ...listInput,
    commentsEnabled: flag,
    reactionsEnabled: flag,
    manifestRelays: {
      ...flag,
      description:
        "false: its posts don't read their post types from the relays those name (off with the page's)",
    },
    itemHide: {
      ...texts,
      description: "Field ids its posts don't draw, e.g. what the page around it already shows",
    },
  }),
  viewOnly: true,
  properties: feedProperties,
});

// The same list as str-feed, shown as its posts' photos and videos (#696)
registerComponent({
  id: 'str-gallery',
  tagName: 'str-post-gallery',
  load: () => import('./gallery'),
  input: strictInput({
    ...listInput,
    self: {
      type: 'string',
      description:
        'An address or event id whose own media come first, e.g. the viewed post on an entity page (/host/event)',
    },
  }),
  viewOnly: true,
  properties: feedProperties,
});
