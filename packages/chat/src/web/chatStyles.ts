import { css } from 'lit';

/** The conversation: header, messages as bubbles, and the composer under them */
export const chatStyles = css`
  :host {
    display: flex;
    flex-direction: column;
    min-height: 20rem;
    height: 100%;
    background: var(--str-color-surface);
    color: var(--str-color-on-surface);
    overflow: hidden;
    container-type: inline-size;
  }
  .header {
    display: flex;
    align-items: center;
    gap: var(--str-space-3);
    padding: var(--str-space-2) var(--str-space-3);
    border-bottom: 1px solid var(--str-color-outline-variant);
  }
  .names {
    flex: 1;
    min-width: 0;
  }
  .name {
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .about {
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-xs);
  }
  .header > .str-badge {
    flex-shrink: 0;
  }
  .pinned-bar {
    display: flex;
    align-items: center;
    gap: var(--str-space-2);
    padding: var(--str-space-1) var(--str-space-3);
    background: var(--str-color-surface-container);
    border-bottom: 1px solid var(--str-color-outline-variant);
    font-size: var(--str-text-sm);
  }
  .pinned-jump {
    display: flex;
    flex: 1;
    min-width: 0;
    align-items: baseline;
    gap: var(--str-space-2);
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .pinned-label {
    flex-shrink: 0;
    font-weight: 600;
    color: var(--str-color-primary);
  }
  .pinned-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--str-color-on-surface-variant);
  }
  /* Narrow (phones): the badge is its lock, the name gets the room; its text stays for readers */
  @container (max-width: 30rem) {
    .header .level-text:not(:only-child) {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  }
  /* The newest message stays in view: the box scrolls from its end */
  .scroll {
    display: flex;
    flex: 1;
    flex-direction: column-reverse;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .messages {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-1);
    padding: var(--str-space-3);
  }
  .day {
    align-self: center;
    margin: var(--str-space-3) 0 var(--str-space-1);
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-xs);
  }
  .row {
    display: flex;
    align-items: flex-end;
    gap: var(--str-space-1);
    max-width: min(85%, 40rem);
  }
  .row.own {
    flex-direction: row-reverse;
    align-self: flex-end;
  }
  .row.found .bubble,
  .row.focused .bubble {
    outline: 3px solid var(--str-color-primary);
    outline-offset: 2px;
  }
  .row.first {
    margin-top: var(--str-space-2);
  }
  .row .str-avatar {
    width: 2em;
    height: 2em;
    font-size: var(--str-text-sm);
  }
  .indent {
    flex: none;
    width: 2em;
    font-size: var(--str-text-sm);
  }
  .bubble {
    min-width: 0;
    padding: var(--str-space-2) var(--str-space-3);
    border-radius: var(--str-radius-lg);
    background: var(--str-color-surface-container-high);
    overflow-wrap: anywhere;
  }
  .own .bubble {
    background: var(--str-color-primary);
    color: var(--str-color-on-primary);
  }
  .own .bubble a {
    color: inherit;
  }
  /* Plugins' and apps' views bring their own colours, made for the page's surface */
  .own str-chat-lazy {
    display: block;
    padding: var(--str-space-2);
    border-radius: var(--str-radius-md);
    background: var(--str-color-surface);
    color: var(--str-color-on-surface);
  }
  .bubble :is(p, ul, ol, pre, blockquote) {
    margin: 0 0 var(--str-space-1);
  }
  .bubble pre {
    overflow-x: auto;
  }
  .author {
    color: var(--str-color-primary);
    font-size: var(--str-text-sm);
    font-weight: 600;
  }
  .quote {
    display: block;
    width: 100%;
    padding-block: 0;
    padding-inline-end: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
    margin-bottom: var(--str-space-1);
    padding-inline-start: var(--str-space-2);
    border-inline-start: 3px solid currentColor;
    font-size: var(--str-text-sm);
    opacity: 0.8;
  }
  .meta {
    display: flex;
    justify-content: flex-end;
    gap: var(--str-space-1);
    font-size: var(--str-text-xs);
    opacity: 0.75;
  }
  .gone {
    font-style: italic;
    opacity: 0.75;
  }
  .reactions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--str-space-1);
    margin: var(--str-space-1) 0;
  }
  .own .reactions {
    justify-content: flex-end;
  }
  .reactions img {
    height: 1.2em;
  }
  .quick {
    display: flex;
    padding: 0 var(--str-space-2);
  }
  .column {
    min-width: 0;
  }
  .row str-menu-button {
    opacity: 0.6;
  }
  .row str-menu-button:is(:hover, :focus-within) {
    opacity: 1;
  }
  .notice {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--str-space-2);
    margin: var(--str-space-2) var(--str-space-3);
  }
  .notice p {
    flex: 1 1 14rem;
    margin: 0;
  }
  .choice {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-3);
    max-width: 30rem;
    margin: auto;
    padding: var(--str-space-4);
  }
  .choice p {
    margin: 0;
  }
`;

/** The composer */
export const inputStyles = css`
  :host {
    display: block;
    padding: var(--str-space-2) var(--str-space-3);
    /* Room for a button floating over the page's corner, e.g. the sign-in widget's */
    padding-inline-end: calc(var(--str-space-3) + var(--str-chat-end-space, 0px));
    border-top: 1px solid var(--str-color-outline-variant);
  }
  /* ＋, the box and Send: one height on the box's first line; as the box grows they stay at its
     bottom */
  .line {
    display: flex;
    align-items: flex-end;
    gap: var(--str-space-2);
  }
  .line > str-menu-button::part(button),
  .line > str-field-action-panel::part(button),
  .line > .files,
  .line > .send {
    width: 2.75em;
    height: 2.75em;
  }
  .line > .text {
    flex: 1;
    min-width: 0;
  }
  .staged {
    display: flex;
    flex-wrap: wrap;
    gap: var(--str-space-2);
    padding-bottom: var(--str-space-2);
  }
  .staged-file {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: var(--str-space-1);
    padding: var(--str-space-1);
    border: 1px solid var(--str-color-outline-variant);
    border-radius: var(--str-radius-sm);
  }
  .staged-file img {
    width: 4em;
    height: 4em;
    object-fit: cover;
    border-radius: var(--str-radius-xs);
  }
  .staged-file .name {
    max-width: 12em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--str-text-sm);
  }
  .text {
    flex: 1;
    min-width: 0;
  }
  textarea {
    min-height: 2.75em;
    max-height: 10em;
    field-sizing: content;
    resize: none;
  }
  .format {
    display: flex;
    align-items: center;
    gap: var(--str-space-1);
    padding-bottom: var(--str-space-2);
  }
  .format str-markdown-toolbar {
    flex: 1;
    min-width: 0;
  }
  .context {
    display: flex;
    align-items: center;
    gap: var(--str-space-2);
    padding-bottom: var(--str-space-2);
    font-size: var(--str-text-sm);
  }
  .context span {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .security {
    padding-top: var(--str-space-1);
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-xs);
  }
  .matches {
    max-height: 16em;
    margin-bottom: var(--str-space-2);
    overflow-y: auto;
    border-radius: var(--str-radius-sm);
    background: var(--str-color-surface-container);
  }
  input[type='file'] {
    display: none;
  }
`;

/** The chat list, and the panel of list and conversation */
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
  .rows {
    flex: 1;
    overflow-y: auto;
  }
  .rows .str-list-item + .str-list-item {
    border-top: 0;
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
  .person {
    gap: var(--str-space-1);
    max-width: 100%;
  }
  .person > span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .person .str-avatar,
  .person button {
    flex: none;
  }
  .person .str-avatar {
    width: 1.5em;
    height: 1.5em;
  }
`;

export const panelStyles = css`
  :host {
    display: block;
    height: 100%;
    min-height: 24rem;
    container-type: inline-size;
    overflow: hidden;
  }
  .panel {
    display: grid;
    grid-template-columns: minmax(16rem, 22rem) 1fr;
    height: 100%;
  }
  .panel > str-chat-list {
    border-inline-end: 1px solid var(--str-color-outline-variant);
  }
  .panel > * {
    min-width: 0;
    min-height: 0;
  }
  .stacked {
    grid-template-columns: 1fr;
  }
  .stacked > str-chat-list {
    border: 0;
  }
  .stacked.open > str-chat-list,
  .stacked:not(.open) > :not(str-chat-list) {
    display: none;
  }
  /* Going back only means something where one is shown at a time */
  .back {
    display: none;
  }
  .stacked .back {
    display: inline-grid;
  }
  @container (max-width: 44rem) {
    .auto .back {
      display: inline-grid;
    }
    .auto {
      grid-template-columns: 1fr;
    }
    .auto > str-chat-list {
      border: 0;
    }
    .auto.open > str-chat-list,
    .auto:not(.open) > :not(str-chat-list) {
      display: none;
    }
  }
`;
