import { css } from 'lit';

/** Styles of <str-wiki-view> */
export const viewStyles = css`
  :host {
    display: block;
    font-family: var(--str-font-family);
    font-size: var(--str-text-md);
    line-height: 1.5;
  }

  * { box-sizing: border-box; }

  .wiki-view {
    border: 1px solid var(--str-color-outline-variant);
    border-radius: var(--str-radius-md);
    background: var(--str-color-surface);
  }

  /* ── Header ── */
  .wiki-header {
    /* Round like the card, which can't clip: the menu opens over its edge */
    border-radius: var(--str-radius-md) var(--str-radius-md) 0 0;
    padding: 0.875rem 1.25rem;
    border-bottom: 1px solid var(--str-color-outline-variant);
    background: var(--str-color-surface-container-low);
    display: flex;
    align-items: baseline;
    gap: 0.625rem;
    flex-wrap: wrap;
  }
  .wiki-header h2 {
    font-size: var(--str-text-xl);
    font-weight: 500;
    margin: 0;
    color: var(--str-color-on-surface);
    flex: 1;
    flex: 1 1 10rem;
  }

  /* ── The post's fields and lists (#698): the same side padding as the text ── */
  str-post-form { display: block; padding: 0.5rem 1.25rem; }

  /* ── Prose ── */
  .wiki-prose {
    padding: 0.875rem 1.25rem;
    color: var(--str-color-on-surface);
    line-height: 1.7;
    font-size: var(--str-text-md);
    white-space: pre-wrap;
    word-break: break-word;
  }
  /* A plugin's view (e.g. formatted Markdown) lays out its own text */
  .wiki-prose > * { white-space: normal; }

  /* ── Contributors ── */
  details.wiki-contributors { border-top: 1px solid var(--str-color-outline-variant); }
  details.wiki-contributors summary {
    padding: 0.5rem 1.25rem;
    cursor: pointer;
    font-size: var(--str-text-sm);
    color: var(--str-color-primary);
    font-weight: 500;
    user-select: none;
  }
  .wiki-contributor {
    display: flex;
    justify-content: space-between;
    padding: 0.2rem 1.25rem;
    font-size: var(--str-text-sm);
    color: var(--str-color-on-surface-variant);
    font-family: var(--str-font-family-mono);
  }

  /* ── State messages ── */
  p {
    padding: 1.5rem;
    text-align: center;
    color: var(--str-color-on-surface-variant);
    margin: 0;
  }

  .wiki-sources {
    padding: 0.4rem 1.25rem;
    border-top: 1px solid var(--str-color-outline-variant);
    font-size: var(--str-text-xs);
    color: var(--str-color-on-surface-variant);
  }
  .wiki-sources a { color: inherit; }
  .wiki-links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    padding: 0.5rem 1.25rem;
    border-top: 1px solid var(--str-color-outline-variant);
    font-size: var(--str-text-sm);
  }
  .wiki-links-label {
    font-weight: 600;
    color: var(--str-color-on-surface-variant);
  }
  .wiki-links a { color: var(--str-color-primary); }
  details.wiki-all-data {
    border-top: 1px solid var(--str-color-outline-variant);
    padding: 0.5rem 1.25rem;
    font-size: var(--str-text-sm);
  }
  details.wiki-all-data summary {
    cursor: pointer;
    color: var(--str-color-on-surface-variant);
    font-weight: 500;
  }
  details.wiki-all-data h4 { margin: 0.6rem 0 0.25rem; font-size: var(--str-text-sm); }
  details.wiki-all-data dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.15rem 0.75rem;
    margin: 0;
  }
  details.wiki-all-data dd { margin: 0; }
  details.wiki-all-data ul { margin: 0; padding-left: 1rem; word-break: break-all; }
  details.wiki-all-data pre {
    margin: 0;
    padding: 0.5rem;
    max-height: 16rem;
    overflow: auto;
    white-space: pre-wrap;
    background: var(--str-color-surface-container-low);
    border-radius: var(--str-radius-sm);
  }
`;
