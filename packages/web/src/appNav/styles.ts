import { css } from 'lit';

/** Styles of <str-app-nav> (tokens only) */
export const appNavStyles = css`
  :host {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-width: 0;
    background: var(--str-color-surface);
    color: var(--str-color-on-surface);
    overflow: hidden;
  }
  .top {
    display: flex;
    align-items: center;
    gap: var(--str-space-2);
    padding: var(--str-space-2) var(--str-space-3);
  }
  /* In its dialog the results take the room under the field, instead of lying over the edge */
  .new-button str-search-box {
    min-height: 16rem;
  }
  .new-button str-search-box::part(menu) {
    position: static;
    margin-top: var(--str-space-1);
    box-shadow: none;
  }
  h2 {
    flex: 1;
    margin: 0;
    font-size: var(--str-text-xl);
  }
  .search {
    display: flex;
    padding: 0 var(--str-space-3) var(--str-space-2);
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .content {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }
  /* A page's line and a component's entry are rows as a tree's items are (treeStyles) */
  .line,
  .entry {
    display: flex;
    align-items: center;
    gap: var(--str-space-1);
    margin-inline: var(--str-space-2);
    padding: 0 var(--str-space-1);
    border-radius: var(--str-radius-md);
  }
  .line:hover,
  .entry:hover {
    background: color-mix(in srgb, var(--str-color-on-surface) 8%, transparent);
  }
  .entry:has(> .str-active) {
    background: var(--str-color-secondary-container);
    color: var(--str-color-on-secondary-container);
  }
  .line {
    min-height: 2.5rem;
  }
  .fold {
    flex: none;
    width: 1.5rem;
    min-width: 0;
  }
  .line .name {
    flex: 1;
    min-width: 0;
    justify-content: start;
    padding-inline: 0;
    border-radius: var(--str-radius-md);
    color: inherit;
    font-weight: inherit;
  }
  .line .name:hover {
    background: none;
  }
  .line:has(> .name:focus-visible),
  .entry:has(> .str-list-item:focus-visible) {
    box-shadow: var(--str-focus-ring-inset);
  }
  .line .name:focus-visible,
  .entry > .str-list-item:focus-visible {
    box-shadow: none;
  }
  .label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  h3 {
    margin: 0;
    padding: var(--str-space-2) var(--str-space-3) 0;
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-sm);
  }
  .entry > .str-list-item {
    flex: 1;
    min-width: 0;
    padding-inline: var(--str-space-1);
    border-radius: var(--str-radius-md);
    background: none;
    color: inherit;
  }
  .text {
    flex: 1;
    min-width: 0;
  }
  .text > div {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .detail {
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-sm);
  }
  .side {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: var(--str-space-1);
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-xs);
  }
  .new .title,
  .new .detail {
    font-weight: 600;
  }
`;
