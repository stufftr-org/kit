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
  .top,
  .line {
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
  .line {
    gap: var(--str-space-1);
    padding-inline-start: var(--str-space-1);
  }
  .name {
    flex: 1;
    min-width: 0;
    justify-content: start;
    padding-inline: var(--str-space-1);
    color: inherit;
    font-weight: 600;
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
  /* A component's entry as a row, and its "⋯" */
  .entry {
    display: flex;
    align-items: center;
    padding-inline-end: var(--str-space-1);
  }
  .entry > .str-list-item {
    flex: 1;
    min-width: 0;
    padding-inline-end: var(--str-space-1);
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
