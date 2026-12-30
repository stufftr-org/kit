/** Styles of the chat list and the parts it is put together from */

import { css } from 'lit';

export const listStyles = css`
  :host {
    display: block;
    height: 100%;
    background: var(--str-color-surface);
    color: var(--str-color-on-surface);
    overflow: hidden;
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
  .device,
  .notice {
    margin: 0 var(--str-space-3) var(--str-space-2);
  }
  .device p,
  .notice p {
    margin: 0;
  }
  .device .str-toolbar,
  .notice .str-toolbar {
    margin-top: var(--str-space-2);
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
`;

/** A dialog's fields under each other */
export const formStyles = css`
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-3);
  }
`;

export const peopleStyles = css`
  :host {
    display: block;
  }
  .picked {
    display: flex;
    flex-wrap: wrap;
    gap: var(--str-space-1);
  }
  .person .str-avatar {
    width: 1.5em;
    height: 1.5em;
  }
`;
