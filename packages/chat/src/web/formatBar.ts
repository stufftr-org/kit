/**
 * The format bar of the chat input (from its + menu): plugin-markdown's toolbar with the same
 * formats as a long text field, and a close button
 */

import type { MarkdownFormat } from '@stufftr/plugin-markdown';
import '@stufftr/plugin-markdown/web/toolbar';
import { icon } from '@stufftr/ui/web';
import { html } from 'lit';
import type { ChatMessages } from '../chatMessages';

export const formatBar = (
  m: ChatMessages,
  onFormat: (format: MarkdownFormat) => void,
  onClose: () => void
) =>
  html`<div class="format">
    <str-markdown-toolbar
      .messages=${{ toolbar: m.formatting, formats: m.formats }}
      @markdown-format=${(e: CustomEvent<MarkdownFormat>) => onFormat(e.detail)}
    ></str-markdown-toolbar>
    <button
      type="button"
      class="str-icon-button close"
      part="button"
      title=${m.hideFormatting}
      aria-label=${m.hideFormatting}
      @click=${onClose}
    >
      ${icon('close')}
    </button>
  </div>`;
