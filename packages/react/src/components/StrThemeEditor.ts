import { type StrComponent, strComponent } from '@stufftr/ui/react';
import type { StrThemeEditor as StrThemeEditorElement } from '@stufftr/ui/web/theme-editor';

const EVENTS = {
  onThemeChange: 'str-theme-change',
  onLooksChange: 'str-looks-change',
  onKeepError: 'str-theme-keep-error',
} as const;

/**
 * Edits a theme (`StrTheme`; `mode`, `apply`, `keep`, `keepKey` as the element's); `onThemeChange` gets each
 * change (`detail.theme`), `onLooksChange` the looks added from pages (`looks`, `detail.looks`), `onKeepError` a failure to keep it (`detail.error`)
 */
export const StrThemeEditor: StrComponent<StrThemeEditorElement, typeof EVENTS> =
  /* @__PURE__ */ strComponent<StrThemeEditorElement, typeof EVENTS>(
    'str-theme-editor',
    () => Promise.all([import('@stufftr/ui/web/theme-editor'), import('@stufftr/local/web/keep')]),
    EVENTS
  );
