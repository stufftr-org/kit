/** Styles of the chat list and the parts it is put together from */

import { css } from 'lit';

export const listStyles = css`
  :host {
    display: flex;
    flex-direction: column;
    height: 100%;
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
  .top h2 {
    flex: 1;
    margin: 0;
    font-size: var(--str-text-xl);
  }
  .search {
    padding: 0 var(--str-space-3) var(--str-space-2);
  }
  .rows {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }
`;

export const rowsStyles = css`
  :host {
    display: block;
    min-width: 0;
  }
  /* A chat and its "⋯" */
  .chat {
    display: flex;
    align-items: center;
    padding-inline-end: var(--str-space-1);
  }
  .chat > .str-list-item {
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
  .last {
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
  .unread .name,
  .unread .last {
    font-weight: 600;
  }
`;

export const noticesStyles = css`
  :host {
    display: block;
  }
  .top {
    display: flex;
    align-items: center;
    gap: var(--str-space-2);
    padding: var(--str-space-2) var(--str-space-3);
  }
  .device {
    margin: 0 var(--str-space-3) var(--str-space-2);
  }
  .device p {
    margin: 0;
  }
  .device code {
    display: block;
    margin: var(--str-space-2) 0;
    font-size: var(--str-text-lg);
  }
`;

export const newChatStyles = css`
  /* Its dialogs are inside it: open, they take no place in the row it is in */
  :host {
    display: block;
    flex: none;
  }
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-3);
  }
  .picked {
    display: flex;
    flex-wrap: wrap;
    gap: var(--str-space-1);
  }
  .person .str-avatar {
    display: block;
    width: 1.5em;
    height: 1.5em;
  }
`;
