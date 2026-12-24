/**
 * @stufftr/react - React wrappers of the registered components (#698, Q14) and of the elements
 * that draw a manifest's spec: each loads its element on first use and takes the element's
 * properties as props (`strComponent`). `StrPost` composes, edits and shows posts.
 */

import type { StrKeptSettings as StrKeptSettingsElement } from '@stufftr/local/web/keep';
import type { StrKeptPlace as StrKeptPlaceElement } from '@stufftr/local/web/kept-place';
import type { StrSpecEditor as StrSpecEditorElement } from '@stufftr/plugin-spec/spec-editor';
import type { StrButton as StrButtonElement } from '@stufftr/ui/web/button';
import type { StrCombo as StrComboElement } from '@stufftr/ui/web/combo';
import type { StrDatePicker as StrDatePickerElement } from '@stufftr/ui/web/date-picker';
import type { StrDrawer as StrDrawerElement } from '@stufftr/ui/web/drawer';
import type { StrGrid as StrGridElement } from '@stufftr/ui/web/grid';
import type { StrKeptData as StrKeptDataElement } from '@stufftr/ui/web/kept-data';
import type { StrSection as StrSectionElement } from '@stufftr/ui/web/section';
import type { StrSectionMenu as StrSectionMenuElement } from '@stufftr/ui/web/section-menu';
import type { StrSplit as StrSplitElement } from '@stufftr/ui/web/split';
import type { StrTabs as StrTabsElement } from '@stufftr/ui/web/tabs';
import type { StrThemeEditor as StrThemeEditorElement } from '@stufftr/ui/web/theme-editor';
import type {
  StrAggregate as StrAggregateElement,
  StrComposeLinked as StrComposeLinkedElement,
  StrDashboard as StrDashboardElement,
  StrPost as StrPostElement,
  StrRender as StrRenderElement,
} from '@stufftr/web/render';
import { type StrComponent, strComponent } from './strComponent';

/** A post (`StrPost`): composed, edited or shown, with its card in view mode */
const POST_EVENTS = {
  onPublished: 'str-post-published',
  onQueued: 'str-post-queued',
  onStatus: 'str-post-status',
  onEditRequest: 'str-post-edit-request',
  onSuggestions: 'str-post-suggestions',
  // Its values as they're typed (from the <str-render> drawing its post type)
  onStateChange: 'str-state-change',
} as const;
export const StrPost: StrComponent<StrPostElement, typeof POST_EVENTS> = strComponent<
  StrPostElement,
  typeof POST_EVENTS
>('str-post', 'str-post', POST_EVENTS);

export const StrDashboard = strComponent<StrDashboardElement, { onStateChange: string }>(
  'str-dashboard',
  'str-dashboard',
  { onStateChange: 'str-state-change' }
);
export const StrAggregate = strComponent<StrAggregateElement, { onChange: string }>(
  'str-aggregate',
  'str-aggregate',
  { onChange: 'str-aggregate-change' }
);
/** Draws a json-render spec with the registered components */
export const StrRender = strComponent<StrRenderElement, { onStateChange: string }>(
  'str-render',
  () => import('@stufftr/web/render'),
  { onStateChange: 'str-state-change' }
);
export const StrComposeLinked = strComponent<StrComposeLinkedElement>(
  'str-compose-linked',
  () => import('@stufftr/web/render')
);
export const StrSpecEditor = strComponent<StrSpecEditorElement, { onSpecChange: string }>(
  'str-spec-editor',
  // An entry of its own: pages that only draw specs don't load the editor
  () => import('@stufftr/plugin-spec/spec-editor'),
  { onSpecChange: 'str-spec-change' }
);

export const StrSplit = strComponent<StrSplitElement, { onResize: string; onCollapse: string }>(
  'str-split',
  'str-split',
  { onResize: 'str-resize', onCollapse: 'str-collapse' }
);
export const StrTabs = strComponent<StrTabsElement, { onSelect: string }>('str-tabs', 'str-tabs', {
  onSelect: 'str-select',
});
/** A part of the page (`label`, `icon`; its `id` the anchor): a tab, a menu entry or a heading */
export const StrSection = strComponent<StrSectionElement>('str-section', 'str-section');
/** Its `StrSection` children as a menu beside them, one shown at a time */
export const StrMenu = strComponent<StrSectionMenuElement, { onSelect: string }>(
  'str-section-menu',
  'str-menu',
  { onSelect: 'str-select' }
);
export const StrGrid = strComponent<StrGridElement>('str-grid', 'str-grid');
export const StrDrawer = strComponent<StrDrawerElement, { onToggle: string; onSelect: string }>(
  'str-drawer',
  'str-drawer',
  { onToggle: 'str-toggle', onSelect: 'str-select' }
);
export const StrButton = strComponent<StrButtonElement>('str-button', 'str-button');
export const StrCombo = strComponent<StrComboElement, { onChange: string }>(
  'str-combo',
  'str-combo',
  {
    onChange: 'str-change',
  }
);
export const StrDatePicker = strComponent<StrDatePickerElement, { onChange: string }>(
  'str-date-picker',
  'str-date-picker',
  { onChange: 'str-change' }
);
/** Where the user keeps their data: `items`, a switch each; `onChange` gets `{ key, on }` */
export const StrKeptData = strComponent<StrKeptDataElement, { onChange: string }>(
  'str-kept-data',
  () => import('@stufftr/ui/web/kept-data'),
  { onChange: 'str-kept-change' }
);
/** `StrKeptData` with the user's choices; a switch moves the value (`setKeepChoice`) */
export const StrKeptSettings = strComponent<StrKeptSettingsElement>(
  'str-kept-settings',
  () => import('@stufftr/local/web/keep')
);
/** Where a page's community values go: "Shared with: <group> ▾" (`value`); `onChange` */
export const StrKeptPlace = strComponent<StrKeptPlaceElement>(
  'str-kept-place',
  () => import('@stufftr/local/web/kept-place'),
  { onChange: 'str-kept-place-change' }
);
/**
 * Edits a theme (`StrTheme`; `mode`, `apply`, `keep`, `keepKey` as the element's; `keep` saves once
 * `@stufftr/local/web/keep` is loaded); `onThemeChange`
 * gets each change (`detail.theme`), `onKeepError` a failure to keep it (`detail.error`)
 */
export const StrThemeEditor = strComponent<
  StrThemeEditorElement,
  { onThemeChange: string; onKeepError: string }
>('str-theme-editor', 'str-theme-editor', {
  onThemeChange: 'str-theme-change',
  onKeepError: 'str-theme-keep-error',
});
