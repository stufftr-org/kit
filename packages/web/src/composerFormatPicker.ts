import {
  getDefaultPublishFormat,
  getSelectablePublishFormats,
} from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest, PublishFormat } from '@stufftr/manifest/types';
import '@stufftr/ui/web/segmented';
import { html } from 'lit';

/** The formats as `<str-segmented>`: buttons, or a select when there are many or they don't fit */
export const renderFormatChoice = (
  formats: PublishFormat[],
  selectedId: string,
  onChange: (id: string) => void,
  label: string
) => html`<str-segmented
    class="publish-format"
    exportparts="button, input"
    .label=${label}
    .options=${formats.map((format) => ({ value: format.id, label: format.label }))}
    .value=${selectedId}
    @str-segmented-change=${(e: CustomEvent<{ value: string }>) => onChange(e.detail.value)}
  ></str-segmented>`;

/** The same with its label, and the selected format's description under it */
export const renderPublishFormatPicker = (
  formats: PublishFormat[],
  selectedId: string,
  hide: boolean,
  onChange: (id: string) => void,
  label = 'Publish as'
) => {
  if (hide || formats.length <= 1) return '';

  const selectedFormat = formats.find((f) => f.id === selectedId);
  return html`
    <div class="publish-format-panel str-field">
      <span class="str-label" aria-hidden="true">${label}</span>
      ${renderFormatChoice(formats, selectedId, onChange, label)}
      ${
        selectedFormat?.description
          ? html`<p class="str-hint">${selectedFormat.description}</p>`
          : ''
      }
    </div>
  `;
};

/**
 * The publish format selected when the composer opens: `defaultFormatId` if the manifest has
 * it, else the manifest's default when it's selectable (or the picker is hidden), else the first
 * selectable format
 */
export const initialPublishFormatId = (
  manifest: NostrPostManifest,
  defaultFormatId: string | undefined,
  hideSelector: boolean | undefined
): string => {
  const allFormats = manifest.publishFormats ?? [];
  // If a defaultFormatId is supplied and exists in the manifest, use it
  if (defaultFormatId && allFormats.some((f) => f.id === defaultFormatId)) {
    return defaultFormatId;
  }

  const defaultFormat = getDefaultPublishFormat(manifest);
  if (hideSelector) {
    return defaultFormat?.id ?? '';
  }

  const selectableFormats = getSelectablePublishFormats(manifest);
  if (selectableFormats.length === 0) {
    return defaultFormat?.id ?? '';
  }

  if (defaultFormat && selectableFormats.some((format) => format.id === defaultFormat.id)) {
    return defaultFormat.id;
  }

  return selectableFormats[0]?.id ?? '';
};
