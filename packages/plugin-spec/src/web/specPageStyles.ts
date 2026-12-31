/** Styles of <str-spec-page> (tokens only) */

import { css } from 'lit';

export const specPageStyles = css`
  :host {
    display: block;
    min-width: 0;
  }
  /* Room above for the name of the outermost element */
  .stage {
    position: relative;
    margin-block-start: var(--str-space-6);
  }
  .box {
    position: absolute;
    padding: 0;
    border: 0;
    border-radius: var(--str-radius-sm);
    background: none;
    font: inherit;
    cursor: pointer;
    outline: 1px dashed transparent;
    scroll-margin-block: var(--str-space-8) var(--_covered-below, var(--str-space-2));
  }
  .box.same {
    outline-color: var(--str-color-primary);
  }
  .box:hover,
  .box:focus-visible,
  .box[aria-pressed='true'] {
    outline: 2px solid var(--str-color-primary);
  }
  .name {
    display: none;
    position: absolute;
    inset-block-end: 100%;
    inset-inline-start: 0;
    z-index: 1;
    width: max-content;
    max-width: 20rem;
    padding: var(--str-space-1) var(--str-space-2);
    border-radius: var(--str-radius-sm);
    background: var(--str-color-primary);
    color: var(--str-color-on-primary);
    font-size: var(--str-text-xs);
    text-align: start;
    pointer-events: none;
  }
  .box:hover .name,
  .box:focus-visible .name,
  .box.first[aria-pressed='true'] .name {
    display: block;
  }
  .typed {
    position: absolute;
    z-index: 2;
    box-sizing: content-box;
    margin: calc(-1 * var(--str-space-1));
    padding: var(--str-space-1);
    border: 0;
    border-radius: var(--str-radius-sm);
    outline: 2px solid var(--str-color-primary);
    background: var(--str-color-surface);
    color: var(--str-color-on-surface);
    resize: none;
    field-sizing: content;
  }
`;
