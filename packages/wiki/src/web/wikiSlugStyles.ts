import { css } from 'lit';

/** `<str-wiki-slug>`: the slug's status and the detail that tells entities apart */
export const wikiSlugStyles = css`
  :host {
    display: block;
  }
  .wiki-disambiguation {
    margin: 0 0 var(--str-space-4);
  }
  .wiki-disambiguation p {
    margin: 0 0 var(--str-space-2);
    padding: 0;
    text-align: start;
    color: inherit;
  }
  .wiki-disambiguation label {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-1);
    font-weight: 500;
  }
  .wiki-suggestions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--str-space-2);
    margin-bottom: var(--str-space-2);
  }
  .wiki-dtag-status {
    margin: 0 0 var(--str-space-3);
    padding: 0;
    text-align: start;
  }
`;
