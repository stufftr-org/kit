/**
 * @stufftr/web/components - The components for dashboards (#458) of this package and the layout and
 * controls of `@stufftr/ui` (which can't register them itself: it depends on nothing of ours),
 * registered as stubs: each element loads when a dashboard places it. Domains register their own
 * (`@stufftr/calendar/components`, …).
 */

import { registerComponent, strictInput } from '@stufftr/plugins/components';
import { flag, schemaObject as object, text, texts } from '@stufftr/plugins/contractSchemas';
import { registerManifestListing } from '@stufftr/render/manifestListing';
import './appNav/component';
import './builtInFields';
import './listComponents';
// The renderer's own components (StrPost, StrDashboard, StrAggregate) with their elements' loads
import './render/renderLoaders';

// How a list draws published manifests
registerManifestListing();

/** An entry of tabs or a drawer */
const entries = {
  type: 'array',
  items: object(
    {
      id: { ...text, description: "The entry's id: what `selected` names" },
      label: { ...text, description: 'Its text' },
      icon: { ...text, description: "An icon's name or an emoji" },
      disabled: { ...flag, description: "true: it can't be chosen" },
    },
    ['id', 'label']
  ),
};

/** A CSS length or percentage of a pane */
const size = (what: string) => ({ ...text, description: `${what}: a CSS length or percentage` });

// ── Layout ───────────────────────────────────────────────────────────

registerComponent({
  id: 'str-split',
  tagName: 'str-split',
  load: () => import('@stufftr/ui/web/split'),
  slots: ['start', 'end'],
  input: strictInput(
    {
      orientation: {
        enum: ['horizontal', 'vertical'],
        description: '`horizontal` (default): the panes side by side; `vertical`: above each other',
      },
      startSize: size("The first pane's size"),
      endSize: size("The second pane's size"),
      startMin: size('The smallest the first pane gets'),
      endMin: size('The smallest the second pane gets'),
      startMax: size('The largest the first pane gets'),
      endMax: size('The largest the second pane gets'),
      fixed: { ...flag, description: "true: the reader can't resize the panes" },
      fill: {
        ...flag,
        description: 'true: as high as the screen, each pane scrolling by itself, for a whole app',
      },
      collapsible: { ...flag, description: 'true: buttons on the bar collapse a pane' },
      collapsed: {
        enum: ['start', 'end', ''],
        description: 'The collapsed pane: `start` or `end`; `""`: both open',
      },
    },
    {
      description:
        'Two panes (slots `start` and `end`) with a bar between them that the reader drags to resize them',
    }
  ),
  output: object({ collapsed: text }),
  events: { collapsed: 'str-collapse' },
});

registerComponent({
  id: 'str-tabs',
  tagName: 'str-tabs',
  load: () => import('@stufftr/ui/web/tabs'),
  // Its tabs: `StrSection` children, one shown at a time; or `tabs` with a slot per tab id
  slots: ['default'],
  input: strictInput(
    {
      tabs: {
        ...entries,
        description:
          'The tabs, each with a slot of its id; without them, its `StrSection` children',
      },
      selected: { ...text, description: "The shown tab's id" },
      align: {
        enum: ['start', 'center', 'end', 'justify'],
        description: 'Where the tab bar puts its tabs; `justify`: spread over the whole width',
      },
    },
    { description: 'Tabs: its `StrSection` children, one shown at a time' }
  ),
  output: object({ selected: text }),
  events: { selected: 'str-select' },
});

registerComponent({
  id: 'str-menu',
  tagName: 'str-section-menu',
  load: () => import('@stufftr/ui/web/section-menu'),
  // Its `StrSection` children as a menu beside them, one shown at a time; sub-sections as sub-entries
  slots: ['default'],
  input: strictInput(
    { selected: { ...text, description: "The shown section's id" } },
    {
      description:
        'A menu beside its `StrSection` children, one shown at a time; sub-sections are sub-entries',
    }
  ),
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
  input: strictInput(
    {
      label: { ...text, description: 'Its heading, or its tab or menu entry' },
      icon: { ...text, description: "An icon's name or an emoji beside the label" },
      disabled: { ...flag, description: "true: its tab or menu entry can't be chosen" },
    },
    {
      description:
        'A part of the page: a tab of `StrTabs`, an entry of `StrMenu`, else a heading; its id is its anchor (`#<id>`)',
    }
  ),
  properties: (input, { id }) => ({ ...input, id }),
});

registerComponent({
  id: 'str-grid',
  tagName: 'str-grid',
  load: () => import('@stufftr/ui/web/grid'),
  // Its children side by side in responsive columns, each a card (Q10 on #698)
  slots: ['default'],
  input: strictInput(
    {},
    { description: 'Its children side by side in responsive columns, each a card' }
  ),
});

registerComponent({
  id: 'str-disclosure',
  tagName: 'str-disclosure',
  load: () => import('@stufftr/ui/web/disclosure'),
  // Its children behind a header that opens them, e.g. a post's optional fields (#698); in view
  // mode its children show as they are
  slots: ['default'],
  input: strictInput(
    {
      label: { ...text, description: 'The header that opens it' },
      open: { ...flag, description: 'true: its children show' },
      openWith: {
        description:
          'A value of its children, e.g. `{ "$state": "/post/source" }`: it opens once that is filled, so it is not overlooked',
      },
      foldIn: {
        enum: ['view'],
        description: '`view`: it folds in a view, e.g. a list there, and not in a form',
      },
    },
    {
      required: ['label'],
      description:
        "Its children behind a header that opens them, e.g. a post's optional fields; in a view they show as they are, unless `foldIn` says so",
    }
  ),
  takesMode: true,
  output: object({ open: flag }),
  events: { open: 'str-toggle' },
});

registerComponent({
  id: 'str-drawer',
  tagName: 'str-drawer',
  load: () => import('@stufftr/ui/web/drawer'),
  input: strictInput(
    {
      items: { ...entries, description: 'Its entries; without them, its children' },
      selected: { ...text, description: "The chosen entry's id" },
      open: { ...flag, description: 'true: it is open' },
      position: {
        enum: ['start', 'end', 'top', 'bottom', 'inline'],
        description:
          'The edge it slides in from over the page (default `start`); `inline`: it stands in the page',
      },
      label: { ...text, description: 'Its accessible name' },
      keepOpen: {
        ...flag,
        description:
          'true: choosing an entry leaves it open (one that slides in closes by default)',
      },
    },
    { description: 'A navigation drawer that slides in from an edge, or stands in the page' }
  ),
  output: object({ selected: text, open: flag }),
  events: { selected: 'str-select', open: 'str-toggle' },
});

// ── Controls ─────────────────────────────────────────────────────────

const control = {
  label: { ...text, description: 'Shown above the input' },
  placeholder: { ...text, description: 'Shown in the empty input' },
  hint: { ...text, description: 'Help text under the input' },
  disabled: { ...flag, description: "true: it can't be changed" },
};

registerComponent({
  id: 'str-button',
  tagName: 'str-button',
  load: () => import('@stufftr/ui/web/button'),
  input: strictInput(
    {
      label: { ...text, description: 'Its text' },
      icon: { ...text, description: "An icon's name or an emoji before the text" },
      variant: {
        enum: ['filled', 'outlined', 'text', 'icon'],
        description:
          '`filled` (default), `outlined` or `text`: how much it stands out; `icon`: only its icon, the label is read out',
      },
      disabled: { ...flag, description: "true: it can't be pressed" },
    },
    { description: 'A button; its `press` event runs actions' }
  ),
  events: { press: 'click' },
});

registerComponent({
  id: 'str-notice',
  tagName: 'str-notice',
  load: () => import('@stufftr/ui/web/notice'),
  slots: ['default'],
  input: strictInput(
    {
      text: { ...text, description: 'What it says' },
      label: { ...text, description: 'A heading over it' },
      kind: {
        enum: ['info', 'success', 'warning', 'error', 'beta'],
        description:
          '`info` (default), `success`, `warning` or `error`; `beta`: a warning that the app is not finished, with a text of its own',
      },
      hideable: { ...flag, description: 'true: the reader can hide it' },
      hidden: {
        ...flag,
        description:
          "true: it doesn't show; bind it, and keep it with `persist`, so it stays hidden",
      },
    },
    { description: 'Something the reader should know, which they can hide' }
  ),
  output: object({ hidden: flag }),
  events: { hidden: 'str-hide' },
});

registerComponent({
  id: 'str-dialog-button',
  tagName: 'str-dialog-button',
  load: () => import('@stufftr/ui/web/dialog-button'),
  slots: ['default'],
  input: strictInput(
    {
      label: { ...text, description: "The button's text" },
      heading: { ...text, description: "The dialog's title; default the label" },
      variant: {
        enum: ['tonal', 'filled', 'outlined', 'text'],
        description: '`tonal` (default), `filled`, `outlined` or `text`: how much it stands out',
      },
    },
    {
      required: ['label'],
      description:
        'A button that opens its children in a dialog, e.g. a form, which closes it once published',
    }
  ),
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
        description: 'The options: texts, or `{ value, label?, group? }`',
      },
      value: {
        anyOf: [text, texts],
        description: 'The chosen options\' values; with `single` the one chosen (`""`: none)',
      },
      single: { ...flag, description: 'true: one option, not several' },
    },
    { required: ['options'], description: 'One or more options of a list, found by typing' }
  ),
  output: object({ value: { anyOf: [text, texts] } }),
  events: { value: 'str-change' },
});

registerComponent({
  id: 'str-segmented',
  tagName: 'str-segmented',
  load: () => import('@stufftr/ui/web/segmented'),
  input: strictInput(
    {
      label: { ...text, description: "The choice's name, read out by screen readers" },
      options: {
        type: 'array',
        items: object({ value: text, label: text }, ['value', 'label']),
        description: 'The options, `{ value, label }`; more than four are a select',
      },
      value: { ...text, description: "The chosen option's value; default the first one's" },
    },
    {
      required: ['options'],
      description: 'One of a few options as a row of buttons, e.g. a view: one is always chosen',
    }
  ),
  output: object({ value: text }),
  events: { value: 'str-segmented-change' },
});

registerComponent({
  id: 'str-date-picker',
  tagName: 'str-date-picker',
  load: () => import('@stufftr/ui/web/date-picker'),
  input: strictInput(
    {
      ...control,
      value: { ...text, description: 'The day, a calendar date (`2026-12-15`, no time zone)' },
      min: { ...text, description: 'The first day that can be chosen' },
      max: { ...text, description: 'The last day that can be chosen' },
      dialog: { ...flag, description: 'true: the calendar opens in a dialog, not a dropdown' },
    },
    { description: 'A day, typed or chosen in a calendar' }
  ),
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
        'CSS of parts by element (`*`: every one): {"str-post": {"media": {"filter": "grayscale(1)"}}}',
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
  input: strictInput(
    {
      theme: { ...theme, description: 'The theme it edits' },
      presets: {
        type: 'array',
        items: {
          anyOf: [
            object({ label: text, theme }, ['label', 'theme']),
            object(
              {
                src: {
                  ...text,
                  description: 'A published theme: `36767:<pubkey>:<d>` or its `naddr`',
                },
                label: { ...text, description: 'Instead of its own name' },
              },
              ['src']
            ),
          ],
        },
        description:
          'Themes offered to start from, each with its label, or by the address of a published one. Inside an app, those to add to its themes',
      },
      looks: {
        type: 'array',
        items: object({ label: text, theme }, ['label', 'theme']),
        description:
          "For an app's own settings: the looks its user added from pages. Bound to state (also an empty list), the pages in the app can offer their presets",
      },
      fonts: { ...texts, description: 'The fonts offered (CSS font families)' },
      mode: {
        enum: ['compact', 'full'],
        description:
          '`full` (default): everything; `compact`: a switch of auto, light, dark and the presets, and Customize opening the full editor',
      },
      customizeBelow: {
        ...flag,
        description: '`compact`: Customize opens under the switch, not in a panel over the page',
      },
      apply: {
        anyOf: [{ enum: ['preview', 'page'] }, { type: 'boolean' }],
        description:
          "`preview` (or `true`): the theme is on the page while the editor is; `page`: it stays when the editor leaves. Drawn inside an app or another page, the look is theirs: the editor with it only offers its presets, for the user to add to the app's themes",
      },
      hideCode: { ...flag, description: 'Leaves out the theme as JSON and CSS' },
    },
    { description: "An editor of the page's theme: light or dark, colors, font, roundness, …" }
  ),
  output: object({
    theme,
    looks: { type: 'array', items: object({ label: text, theme }, ['label', 'theme']) },
  }),
  events: { theme: 'str-theme-change', looks: 'str-looks-change' },
  wholePage: ['apply', 'looks'],
  offers: true,
});

registerComponent({
  id: 'str-post-local',
  tagName: 'str-post-local',
  // Its drafts can be looked at
  load: async () => {
    const [{ setDraftPreview }, { outboxPreview }] = await Promise.all([
      import('@stufftr/local/web'),
      import('./outboxPreview'),
    ]);
    setDraftPreview(outboxPreview);
    return import('@stufftr/local/web/local');
  },
  input: strictInput(
    {
      parts: {
        type: 'array',
        items: { enum: ['outbox', 'sync', 'relays', 'storage', 'kept', 'backup'] },
        description:
          "Shows only these; default all. `relays`: the user's Nostr relays, the check for dropped posts and the relays manifests name; `kept`: where settings are kept; `backup`: saving all of it in an encrypted file",
      },
    },
    {
      description:
        'What is kept on this device: posts that wait, sync, storage, the relay check, kept settings, a backup file and the relays manifests name',
    }
  ),
  viewOnly: true,
  // Nothing on a page made from a manifest opens a draft
  properties: ({ parts }) => ({ noEdit: true, ...(parts ? { parts } : {}) }),
});

registerComponent({
  id: 'str-store-settings',
  tagName: 'str-store-settings',
  load: () => import('@stufftr/local/web/storeSettings'),
  input: strictInput(
    {
      of: {
        ...text,
        description:
          'Only the data under this path, e.g. `services/ai`, `chats` or `drafts`; default everything the page stores',
      },
      noHeading: { ...flag, description: 'true: without the heading, inside something with one' },
    },
    {
      description:
        "Where the reader's data is kept, for them to change: on this device, on all of theirs, or shared with a group",
    }
  ),
  viewOnly: true,
});
