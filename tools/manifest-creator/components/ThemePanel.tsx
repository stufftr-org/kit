'use client';

/**
 * Theme: try @stufftr/ui's customization live on the previews, and copy it.
 * A theme (`<str-theme-editor>`: tokens, and parts in its JSON; the page's theme, which the
 * header's switch edits and applies too), then what no theme can carry:
 * a full override (registerStyles) and unstyled components.
 * Below them, every shared primitive, as the visual reference.
 */

import { registerStyles, type StrTheme, unstyled } from '@stufftr/ui';
import { useEffect, useState } from 'react';
import { useDefined } from '../lib/useDefined';

const EXAMPLE_OVERRIDE = `.str-button {
  text-transform: uppercase;
  letter-spacing: 0.06em;
}`;

const loadThemeEditor = () => import('@stufftr/ui/web/theme-editor');

export function ThemePanel({
  theme,
  onThemeChange,
}: {
  theme: StrTheme;
  onThemeChange: (theme: StrTheme) => void;
}) {
  const defined = useDefined(loadThemeEditor);
  const [override, setOverride] = useState('');
  const [bare, setBare] = useState(false);

  useEffect(() => (override.trim() ? registerStyles('*', override) : undefined), [override]);
  useEffect(() => (bare ? unstyled() : undefined), [bare]);

  return (
    <details className="str-card str-outlined theme-panel">
      <summary className="str-title">Theme and styling</summary>
      <p className="str-hint">
        How a page restyles the components: changes here apply to the previews on this page.
      </p>

      <section className="theme-level">
        <h3 className="str-label">1. Theme (tokens, and parts in its JSON)</h3>
        {defined ? (
          <str-theme-editor
            theme={theme}
            onstr-theme-change={(e: CustomEvent<{ theme: StrTheme }>) =>
              onThemeChange(e.detail.theme)
            }
          />
        ) : null}
      </section>

      <section className="theme-level">
        <h3 className="str-label">2. Full override (registerStyles)</h3>
        <textarea
          className="str-input theme-code"
          rows={3}
          placeholder={EXAMPLE_OVERRIDE}
          value={override}
          onChange={(e) => setOverride(e.target.value)}
        />
        <div className="str-toolbar">
          <button
            type="button"
            className="str-button str-text str-small"
            onClick={() => setOverride(EXAMPLE_OVERRIDE)}
          >
            Try the example
          </button>
          <label className="str-checkbox">
            <input type="checkbox" checked={bare} onChange={(e) => setBare(e.target.checked)} />
            Unstyled components
          </label>
        </div>
      </section>

      <section className="theme-level">
        <h3 className="str-label">Primitives</h3>
        <div className="str-toolbar">
          <button type="button" className="str-button str-filled">
            Filled
          </button>
          <button type="button" className="str-button str-tonal">
            Tonal
          </button>
          <button type="button" className="str-button">
            Outlined
          </button>
          <button type="button" className="str-button str-text">
            Text
          </button>
          <button type="button" className="str-button str-text str-danger">
            Delete
          </button>
        </div>
        <label className="str-field">
          <span className="str-label str-required">Text field</span>
          <input className="str-input" placeholder="Placeholder" />
          <span className="str-hint">A hint below the field</span>
        </label>
        <div className="str-toolbar">
          <span className="str-chip">Chip</span>
          <span className="str-chip str-selected">Selected</span>
          <span className="str-badge str-success">Success</span>
          <span className="str-badge str-warning">Warning</span>
          <span className="str-badge str-error">Error</span>
          <span className="str-badge str-info">Info</span>
        </div>
        <div className="str-message str-info">An info message</div>
        <div className="str-message str-error">An error message</div>
      </section>
    </details>
  );
}
