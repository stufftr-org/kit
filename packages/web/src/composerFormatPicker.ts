import {
  getDefaultPublishFormat,
  getSelectablePublishFormats,
} from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest, PublishFormat } from '@stufftr/manifest/types';
import '@stufftr/ui/web/segmented';
import { html } from 'lit';

/** Up to this many formats are a row of buttons (`<str-segmented>`), more a select (#691 finding 8) */
export const SEGMENTED_FORMATS = 4;

export const renderPublishFormatPicker = (
  formats: PublishFormat[],
  selectedId: string,
  hide: boolean,
  onChange: (id: string) => void,
  label = 'Publish as'
) => {
  if (hide || formats.length <= 1) return '';

  const selectedFormat = formats.find((f) => f.id === selectedId);
  const segmented = formats.length <= SEGMENTED_FORMATS;
  const picker = segmented
    ? html`<str-segmented
          class="publish-format"
          exportparts="button"
          .label=${label}
          .options=${formats.map((format) => ({ value: format.id, label: format.label }))}
          .value=${selectedId}
          @str-segmented-change=${(e: CustomEvent<{ value: string }>) => onChange(e.detail.value)}
        ></str-segmented>`
    : html`<select
          id="publish-format-select"
          class="str-input"
          part="input"
          .value=${selectedId}
          @change=${(e: Event) => onChange((e.target as HTMLSelectElement).value)}
        >
          ${formats.map(
            (format: PublishFormat) => html`<option value=${format.id}>${format.label}</option>`
          )}
        </select>`;

  // The selected format's description under it
  return html`
    <div class="publish-format-panel str-field">
      ${
        segmented
          ? html`<span class="str-label" aria-hidden="true">${label}</span>`
          : html`<label class="str-label" for="publish-format-select">${label}</label>`
      }
      ${picker}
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
