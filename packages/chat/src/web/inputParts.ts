/**
 * Parts of <str-chat-input> from its form: the + menu (each item with its icon and name; photos and
 * files first), the dialog of a value to attach, photos and files (the long text field's panel:
 * choose or drop them, the photo quality; they're kept to be sent encrypted; in the menu, or as a
 * button of their own with `files-button`) and the files waiting to be sent.
 */

import { deferredUpload } from '@stufftr/local';
import type { MediaPluginConfig } from '@stufftr/plugin-media';
import { loadShownUrl, shownUrl } from '@stufftr/posts/browser';
import '@stufftr/web/field-action-panel';
import type { StrIconName } from '@stufftr/ui';
import { icon, iconOrText } from '@stufftr/ui/web';
import '@stufftr/ui/web/choice-list';
import '@stufftr/ui/web/drop-zone';
import '@stufftr/ui/web/removable-chip';
import { fieldActions, type ToolbarAction } from '@stufftr/plugins/actions';
import type { PanelFieldAction } from '@stufftr/web/field-action-panel';
import { html, nothing } from 'lit';
import { live } from 'lit/directives/live.js';
import { until } from 'lit/directives/until.js';
import { type ChatField, formParts, writesMarkdown } from '../chatForm';
import { fieldForm } from '../fieldMessages';
import type { MessageDraft } from '../types';
import './askElement';
import './askFormElement';
import type { StrChatInput } from './inputElement';

/** The field's name in the + menu: its label, the plugin's name, its id */
const fieldLabel = (input: StrChatInput, field: ChatField): string =>
  field.metadata?.label ?? input.messages.plugins[field.uiPlugin] ?? field.id;

/** The + menu's icon of each field plugin; others show their name only */
const PLUGIN_ICONS: Record<string, StrIconName> = {
  media: 'image',
  geo: 'location',
  date: 'date',
  stars: 'star',
  venue: 'place',
  reference: 'link',
  hashtag: 'tag',
  payment: 'payment',
};

const menuItem = (label: string, onClick: () => void, iconName?: StrIconName) =>
  html`<button type="button" class="str-menu-item" role="menuitem" @click=${onClick}>
    ${iconName ? icon(iconName) : nothing}${label}
  </button>`;

/** The media plugin's action for the form's files field, once the plugin has loaded */
function mediaAction(input: StrChatInput) {
  const files = formParts(input.form).files;
  if (!files || !input._mediaReady) return undefined;
  const label = fieldLabel(input, files);
  const [field] = fieldForm('media', label, files).fields;
  // The media plugin's toolbar button (its `field-toolbar` action)
  const toolbar = fieldActions<ToolbarAction>('media', { place: 'field-toolbar' });
  const [media] = field ? toolbar.flatMap((a) => a.buttons(field)) : [];
  if (!media) return undefined;
  const config = files.input as MediaPluginConfig | undefined;
  return { media, label, run: () => pickFiles(input, config?.accept) };
}

export function attachMenu(input: StrChatInput) {
  const { messages: m, form } = input;
  const { attach } = formParts(form);
  const markdown = writesMarkdown(form);
  const files = input.filesButton ? undefined : mediaAction(input);
  if (!markdown && attach.length === 0 && !files && !input.questions && !input.forms)
    return nothing;
  // With a choice (photo quality) the panel opens, else the file picker
  const openFiles = () => {
    if (files?.media.setting) input._filesOpen = true;
    else files?.run();
  };
  return html`<str-menu-button label=${m.attach}>
    <span slot="icon">${icon('add')}</span>
    ${files ? menuItem(files.label, openFiles, 'image') : nothing}
    ${
      markdown
        ? menuItem(
            input._formatting ? m.hideFormatting : m.formatting,
            () => {
              input._formatting = !input._formatting;
              input._box?.focus();
            },
            'format'
          )
        : nothing
    }
    ${attach.map((field) =>
      menuItem(
        fieldLabel(input, field),
        () => void input._openField(field),
        PLUGIN_ICONS[field.uiPlugin]
      )
    )}
    ${
      input.questions
        ? menuItem(
            m.ask,
            () => {
              input._asking = 'choices';
            },
            'list'
          )
        : nothing
    }
    ${
      input.forms
        ? menuItem(
            m.askForm,
            () => {
              input._asking = 'form';
            },
            'list'
          )
        : nothing
    }
  </str-menu-button>`;
}

/** The open field's input in a dialog, with what the value is about */
export function fieldDialog(input: StrChatInput) {
  const { _field: field, messages: m } = input;
  if (!field) return nothing;
  const label = fieldLabel(input, field);
  const onChange = (e: CustomEvent<{ value: Record<string, unknown> }>) => {
    input._value = e.detail.value.value;
  };
  // A place picked by name names the value, unless the user wrote something
  const onValue = (e: CustomEvent<{ label?: string }>) => {
    const named = e.detail?.label;
    if (named && !input._about) input._about = named;
  };
  return html`<str-dialog
    open
    heading=${label}
    @close=${() => {
      input._field = undefined;
    }}
  >
    <str-post-fields
      .manifest=${fieldForm(field.uiPlugin, label, field)}
      @change=${onChange}
      @str-value-changed=${onValue}
    ></str-post-fields>
    <label class="str-field">
      <span class="str-label">${m.fieldAbout}</span>
      <input
        class="str-input"
        part="input"
        .value=${live(input._about)}
        @input=${(e: Event) => {
          input._about = (e.target as HTMLInputElement).value;
        }}
      />
    </label>
    <div class="str-dialog-actions">
      <button
        type="button"
        class="str-button str-filled"
        ?disabled=${input._value === undefined || input._value === ''}
        @click=${() => input._sendField(field, label)}
      >
        ${m.send}
      </button>
    </div>
  </str-dialog>`;
}

/** A question answered by emoji, or by a form, in a dialog */
export function askDialog(input: StrChatInput) {
  const { _asking: asking, messages: m } = input;
  if (!asking) return nothing;
  const close = () => {
    input._asking = undefined;
  };
  const send = (e: CustomEvent<MessageDraft>) => {
    close();
    input._fire('chat-send', { draft: e.detail });
  };
  return html`<str-dialog open heading=${asking === 'form' ? m.askForm : m.ask} @close=${close}>
    ${
      asking === 'form'
        ? html`<str-chat-ask-form
            exportparts="input, button, primary, menu, error"
            .messages=${m}
            @chat-ask=${send}
          ></str-chat-ask-form>`
        : html`<str-chat-ask
            exportparts="input, button, primary"
            .messages=${m}
            @chat-ask=${send}
          ></str-chat-ask>`
    }
  </str-dialog>`;
}

/** The system's file picker; the files picked wait with the message */
function pickFiles(input: StrChatInput, accept?: readonly string[]): void {
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.multiple = true;
  if (accept?.length) picker.accept = accept.join(',');
  // In the page until the user has picked: a browser may drop one that isn't, with what was picked
  picker.hidden = true;
  picker.onchange = () => {
    picker.remove();
    input._keep([...(picker.files ?? [])]);
  };
  picker.oncancel = () => picker.remove();
  document.body.append(picker);
  picker.click();
}

/**
 * Photos and files as a button of their own (`files-button`): the media plugin's Add media panel,
 * as the long text field shows it (its icon, button, drop zone and photo quality), but the files
 * wait with the message instead of uploading
 */
export function filesPanel(input: StrChatInput) {
  const files = input.filesButton ? mediaAction(input) : undefined;
  if (!files) return nothing;
  const { media, label, run } = files;
  if (!media.setting) {
    return html`<button
      type="button"
      class="files str-icon-button"
      part="button"
      title=${label}
      aria-label=${label}
      @click=${run}
    >
      ${iconOrText(media.icon)}
    </button>`;
  }
  const action: PanelFieldAction = {
    icon: media.icon,
    label,
    runLabel: media.runLabel,
    setting: media.setting,
    run,
    dropLabel: media.dropLabel,
    dropFiles: (dropped) => input._keep(dropped),
  };
  return html`<str-field-action-panel .action=${action}></str-field-action-panel>`;
}

/** Photos and files from the + menu: the same panel's drop zone and photo quality, in a dialog */
export function filesDialog(input: StrChatInput) {
  const files = input._filesOpen ? mediaAction(input) : undefined;
  const setting = files?.media.setting;
  if (!files || !setting) return nothing;
  const close = () => {
    input._filesOpen = false;
  };
  return html`<str-dialog open heading=${files.label} @close=${close}>
    <str-drop-zone
      pick="none"
      label=${files.media.runLabel ?? files.label}
      hint=${files.media.dropLabel ?? ''}
      @choose=${() => {
        close();
        files.run();
      }}
      @files=${(e: CustomEvent<File[]>) => {
        close();
        input._keep(e.detail);
      }}
    ></str-drop-zone>
    <str-choice-list
      label=${setting.label}
      hint=${setting.hint ?? ''}
      value=${setting.value}
      .options=${setting.options}
      @change=${(e: CustomEvent<string>) => setting.onChange(e.detail)}
    ></str-choice-list>
  </str-dialog>`;
}

/** The files waiting to go with the message: a preview each, and remove */
export function stagedFiles(input: StrChatInput) {
  if (input.files.length === 0) return nothing;
  const m = input.messages;
  return html`<div class="staged">
    ${input.files.map(
      ({ name, type, url }) => html`<str-removable-chip
        class="staged-file"
        part="chip"
        label=${name}
        remove-label=${m.removeFile(name)}
        @str-remove=${() => input._fire('chat-file-remove', url)}
      >
        ${type.startsWith('image/') && deferredUpload(url) ? html`<img slot="start" src=${shownUrl(url) ?? until(loadShownUrl(url), nothing)} alt="" />` : nothing}
      </str-removable-chip>`
    )}
  </div>`;
}
