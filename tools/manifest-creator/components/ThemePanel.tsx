'use client';

/**
 * Theme: try @stufftr/ui's customization live on the previews, and copy the CSS.
 * The three levels: tokens (a few variables), ::part() rules, and registerStyles overrides.
 * Below them, every shared primitive, as the visual reference.
 */

import { overridesCss, registerStyles, unstyled } from '@stufftr/ui';
import { useEffect, useState } from 'react';

const DEFAULTS = { primary: '#4f46e5', fontSize: 14, radius: 8 };

const STYLE_ID = 'manifest-creator-theme';

/** Put the page CSS in a <style> of its own, replacing the previous one */
const applyPageCss = (css: string) => {
  const existing = document.getElementById(STYLE_ID);
  const style = existing ?? Object.assign(document.createElement('style'), { id: STYLE_ID });
  style.textContent = css;
  if (!existing) document.head.append(style);
};

const EXAMPLE_PARTS = `str-post-form::part(card) {
  border-left: 4px solid var(--str-color-primary);
}`;

const EXAMPLE_OVERRIDE = `.str-button {
  text-transform: uppercase;
  letter-spacing: 0.06em;
}`;

export function ThemePanel() {
  const [primary, setPrimary] = useState<string | undefined>();
  const [fontSize, setFontSize] = useState(DEFAULTS.fontSize);
  const [radius, setRadius] = useState(DEFAULTS.radius);
  const [parts, setParts] = useState('');
  const [override, setOverride] = useState('');
  const [bare, setBare] = useState(false);
  const [copied, setCopied] = useState(false);

  const tokens = overridesCss({
    color: primary ? { primary } : undefined,
    fontSize: fontSize === DEFAULTS.fontSize ? undefined : fontSize,
    radius: radius === DEFAULTS.radius ? undefined : radius,
  });
  const pageCss = [tokens, parts.trim()].filter(Boolean).join('\n');

  useEffect(() => applyPageCss(pageCss), [pageCss]);
  useEffect(() => (override.trim() ? registerStyles('*', override) : undefined), [override]);
  useEffect(() => (bare ? unstyled() : undefined), [bare]);

  const copy = () => {
    const all = [pageCss, override.trim() && `/* registerStyles('*', …) */\n${override}`]
      .filter(Boolean)
      .join('\n\n');
    navigator.clipboard
      ?.writeText(all)
      .then(() => setCopied(true))
      .catch(() => setCopied(false));
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <details className="str-card str-outlined theme-panel">
      <summary className="str-title">Theme and styling</summary>
      <p className="str-hint">
        How a page restyles the components: changes here apply to the previews on this page.
      </p>

      <section className="theme-level">
        <h3 className="str-label">1. Tokens</h3>
        <div className="str-toolbar">
          <label className="str-field theme-control">
            <span className="str-label">Primary color</span>
            <input
              type="color"
              value={primary ?? DEFAULTS.primary}
              onChange={(e) => setPrimary(e.target.value)}
            />
          </label>
          <label className="str-field theme-control">
            <span className="str-label">Font size: {fontSize}px</span>
            <input
              type="range"
              min={12}
              max={18}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
            />
          </label>
          <label className="str-field theme-control">
            <span className="str-label">Corner radius: {radius}px</span>
            <input
              type="range"
              min={0}
              max={20}
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
            />
          </label>
          <button
            type="button"
            className="str-button str-text str-small"
            onClick={() => {
              setPrimary(undefined);
              setFontSize(DEFAULTS.fontSize);
              setRadius(DEFAULTS.radius);
            }}
          >
            Reset
          </button>
        </div>
      </section>

      <section className="theme-level">
        <h3 className="str-label">2. Parts</h3>
        <textarea
          className="str-input theme-code"
          rows={3}
          placeholder={EXAMPLE_PARTS}
          value={parts}
          onChange={(e) => setParts(e.target.value)}
        />
        <button
          type="button"
          className="str-button str-text str-small"
          onClick={() => setParts(EXAMPLE_PARTS)}
        >
          Try the example
        </button>
      </section>

      <section className="theme-level">
        <h3 className="str-label">3. Full override (registerStyles)</h3>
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
        <div className="str-toolbar">
          <h3 className="str-label">Your CSS</h3>
          <span className="str-spacer" />
          <button type="button" className="str-button str-small" onClick={copy}>
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <pre className="theme-code theme-output">{pageCss || '/* Change a setting above */'}</pre>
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
