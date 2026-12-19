/**
 * @stufftr/web - Styles of a note's text (`renderNoteContent`): links, #hashtags, embeds, media,
 * code and headings; used by <str-note-text> and the post card
 */

import { css } from 'lit';

export const noteTextStyles = css`
  .note-link,
  .note-hashtag {
    color: var(--str-color-primary);
    text-decoration: none;
    word-break: break-all;
  }

  .note-link:hover {
    text-decoration: underline;
  }

  /* An event or a link shown by its view (a calendar event, a YouTube player) */
  .note-embed {
    display: block;
    margin: 0.5rem 0;
    white-space: normal;
  }

  .note-media {
    display: block;
    width: fit-content;
    max-width: 100%;
    margin: 0.5rem 0;
  }

  .note-media img,
  video.note-media {
    display: block;
    max-width: 100%;
    max-height: 28rem;
    border-radius: var(--str-radius-sm);
  }

  .note-code {
    background: var(--str-color-surface-container);
    padding: 2px 4px;
    border-radius: var(--str-radius-xs);
    font-family: var(--str-font-family-mono);
  }

  .note-heading {
    margin: 1rem 0 0.5rem 0;
    font-size: var(--str-text-xl);
  }
`;
