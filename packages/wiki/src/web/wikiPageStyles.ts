import { css } from 'lit';

/** Styles of the wiki page's parts (#698): header, links, versions, infobox, article */
export const wikiPageStyles = css`
  :host {
    display: block;
    font-family: var(--str-font-family);
    font-size: var(--str-text-md);
    line-height: 1.5;
  }
  * { box-sizing: border-box; }

  .wiki-header {
    padding: var(--str-space-3) 0;
    border-bottom: 1px solid var(--str-color-outline-variant);
    display: flex;
    align-items: baseline;
    gap: var(--str-space-2);
    flex-wrap: wrap;
  }
  .wiki-header h2 {
    font-size: var(--str-text-xl);
    font-weight: 500;
    margin: 0;
    color: var(--str-color-on-surface);
    flex: 1 1 10rem;
  }

  .wiki-infobox {
    float: var(--str-wiki-infobox-float, inline-end);
    width: var(--str-wiki-infobox-width, min(20rem, 100%));
    margin: var(--str-wiki-infobox-margin, 0 0 var(--str-space-3) var(--str-space-3));
    padding: var(--str-space-3);
    display: grid;
    gap: var(--str-space-2);
    border: 1px solid var(--str-color-outline-variant);
    border-radius: var(--str-radius-md);
    background: var(--str-color-surface-container-low);
    font-size: var(--str-text-sm);
    /* Its fields as rows of a table: the label beside the value (<str-field-frame>) */
    --str-field-view-display: grid;
    --str-field-view-columns: minmax(5rem, 35%) minmax(0, 1fr);
  }
  @media (max-width: 40rem) {
    .wiki-infobox { float: none; width: 100%; margin: 0 0 var(--str-space-3); }
  }

  .wiki-prose {
    color: var(--str-color-on-surface);
    line-height: 1.7;
    word-break: break-word;
  }

  .wiki-sources {
    padding: var(--str-space-1) 0;
    font-size: var(--str-text-xs);
    color: var(--str-color-on-surface-variant);
  }
  .wiki-sources a { color: inherit; }
  .wiki-links {
    display: flex;
    flex-wrap: wrap;
    gap: var(--str-space-3);
    padding: var(--str-space-2) 0;
    border-top: 1px solid var(--str-color-outline-variant);
    font-size: var(--str-text-sm);
  }
  .wiki-links-label { font-weight: 600; color: var(--str-color-on-surface-variant); }
  .wiki-links a { color: var(--str-color-primary); }

  details {
    border-top: 1px solid var(--str-color-outline-variant);
    padding: var(--str-space-2) 0;
    font-size: var(--str-text-sm);
  }
  summary {
    cursor: pointer;
    color: var(--str-color-primary);
    font-weight: 500;
    user-select: none;
  }
  .wiki-contributor {
    display: flex;
    justify-content: space-between;
    padding: var(--str-space-1) 0;
    color: var(--str-color-on-surface-variant);
    font-family: var(--str-font-family-mono);
  }
  h4 { margin: var(--str-space-2) 0 var(--str-space-1); font-size: var(--str-text-sm); }
  dl { display: grid; grid-template-columns: auto 1fr; gap: var(--str-space-1) var(--str-space-3); margin: 0; }
  dd { margin: 0; }
  ul { margin: 0; padding-left: var(--str-space-4); word-break: break-all; }
  pre {
    margin: 0;
    padding: var(--str-space-2);
    max-height: 16rem;
    overflow: auto;
    white-space: pre-wrap;
    background: var(--str-color-surface-container-low);
    border-radius: var(--str-radius-sm);
  }
  .str-hint { margin: 0; }
`;
