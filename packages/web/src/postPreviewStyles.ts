import { css } from 'lit';

/** <str-post-previews>: boxes of one size, as many beside each other as fit */
export const previewsStyles = css`
  .previews {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(var(--item-width), 100%), 1fr));
    grid-auto-rows: var(--item-height);
    gap: var(--str-space-3);
  }
`;

/**
 * <str-post-preview>: the box's own shape decides (container queries), not a named size. What
 * doesn't fit wraps into a second column, outside the box, so it is left out whole
 */
export const previewStyles = css`
  :host {
    display: block;
    container-type: size;
    min-width: 0;
  }
  .box {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 0;
    box-sizing: border-box;
    height: 100%;
    margin: 0;
    padding: 0;
    overflow: hidden;
  }
  .box:hover {
    border-color: var(--str-color-primary);
  }
  .picture {
    position: relative;
    flex: none;
    height: 45%;
    background: var(--str-color-surface-container);
  }
  .picture img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .more {
    position: absolute;
    right: var(--str-space-1);
    bottom: var(--str-space-1);
  }
  .text {
    flex: 1;
    display: flex;
    flex-flow: column wrap;
    min-width: 0;
    min-height: 0;
    margin: var(--str-space-2) var(--str-space-3);
    column-gap: var(--str-space-8, 2rem);
    overflow: hidden;
    font-size: var(--str-text-md);
    line-height: 1.25rem;
  }
  .text > * {
    flex: none;
    width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .text > .long {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: var(--lines, 1);
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .title {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    font-weight: 600;
    text-align: start;
    cursor: pointer;
  }
  /* The whole box is the title's button */
  .title::after {
    content: '';
    position: absolute;
    inset: 0;
  }
  .title:focus-visible {
    outline: none;
  }
  .box:has(.title:focus-visible) {
    outline: 2px solid var(--str-color-primary);
    outline-offset: -2px;
  }
  .by {
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-sm);
  }
  @container (aspect-ratio > 1.4) {
    .box {
      flex-direction: row;
    }
    .picture {
      width: 35%;
      max-width: 14rem;
      height: auto;
    }
  }
  /* A low row: a square picture */
  @container (aspect-ratio > 1.4) and (height < 7rem) {
    .picture {
      width: 100cqh;
    }
  }
  /* One line of text: its values beside each other */
  @container (height < 3.75rem) {
    .text {
      flex-flow: row nowrap;
      align-items: center;
      gap: var(--str-space-3);
      margin-block: 0;
    }
    .text > * {
      flex: none;
      width: auto;
      max-width: 50%;
    }
    .text > .long:not(.title) {
      flex: 0 1 auto;
      max-width: none;
      -webkit-line-clamp: 1;
    }
    .by {
      display: none;
    }
  }
  /* Too low for a picture to say anything */
  @container (height < 3rem) {
    .picture {
      display: none;
    }
  }
`;
