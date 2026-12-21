/**
 * <str-dashboard-composer>'s panels as templates (UI finding 6 on #691): its switches, the
 * preview, a phone's tabs and how the spec editor stands in each layout.
 */

import type { HostState } from '@stufftr/render/runtime';
import '@stufftr/ui/web/segmented';
import { html } from 'lit';
import type { ComposerLayout } from './composerLayout';
import type { DashboardComposerMessages } from './dashboardComposerMessages';

/** A phone's panel: the tree, the picked element's form (or the JSON), the preview */
export type PhoneTab = 'tree' | 'element' | 'preview';

/** One of a few options as a row of buttons */
export function switchTemplate<T extends string>(
  options: readonly T[],
  current: T,
  names: Record<T, string>,
  pick: (value: T) => void
) {
  return html`<str-segmented
    exportparts="button"
    .options=${options.map((value) => ({ value, label: names[value] }))}
    value=${current}
    @str-segmented-change=${(e: CustomEvent<{ value: string }>) => {
      const picked = options.find((option) => option === e.detail.value);
      if (picked !== undefined) pick(picked);
    }}
  ></str-segmented>`;
}

/** A phone's tabs: Tree, Element and Preview; with the JSON, JSON and Preview */
export function phoneTabs(
  view: 'elements' | 'json',
  tab: PhoneTab,
  m: DashboardComposerMessages,
  pick: (tab: PhoneTab) => void
) {
  if (view === 'json') {
    const shown = tab === 'preview' ? 'preview' : 'element';
    return switchTemplate(
      ['element', 'preview'] as const,
      shown,
      { element: m.json, preview: m.preview },
      pick
    );
  }
  return switchTemplate(
    ['tree', 'element', 'preview'] as const,
    tab,
    { tree: m.treeTab, element: m.elementTab, preview: m.preview },
    pick
  );
}

/** How the spec editor stands: side by side when wide, stacked beside the preview, one on a phone */
export function editorLayout(
  layout: ComposerLayout,
  tab: PhoneTab
): 'columns' | 'stacked' | 'tree' | 'element' {
  if (layout === 'wide') return 'columns';
  if (layout === 'notebook') return 'stacked';
  return tab === 'element' ? 'element' : 'tree';
}

/** The page drawn as it is written, in the mode picked */
export function previewTemplate(
  m: DashboardComposerMessages,
  manifest: unknown,
  mode: NonNullable<HostState['mode']>,
  relays: string[] | undefined,
  setMode: (mode: NonNullable<HostState['mode']>) => void
) {
  return html`<section aria-label=${m.preview} part="content">
    <h3 class="str-label">${m.preview}</h3>
    ${switchTemplate(['compose', 'edit', 'view'] as const, mode, m.modes, setMode)}
    ${
      manifest === undefined
        ? html`<p class="str-hint">${m.noPreview}</p>`
        : html`<str-dashboard
            anchors="false"
            .manifest=${manifest}
            .host=${{ mode }}
            .relays=${relays}
            .messages=${m}
          ></str-dashboard>`
    }
  </section>`;
}
