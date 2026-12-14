/** The composer's hidden-field errors (the form logic is `@stufftr/posts`' formData) */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { hiddenFieldErrorEntries } from '@stufftr/posts';
import { html } from 'lit';

export const renderHiddenFieldErrors = (
  manifest: NostrPostManifest,
  errors: Record<string, string>,
  excludeFields: string[] | undefined,
  prefill: Record<string, unknown> | undefined
) => {
  const hiddenErrors = hiddenFieldErrorEntries({ manifest, errors, excludeFields, prefill });
  if (hiddenErrors.length === 0) return '';

  return html`
    <div class="hidden-field-errors str-message str-error" part="error" role="alert" aria-live="polite">
      <div class="hidden-field-errors-title">Some hidden fields failed validation:</div>
      <ul>
        ${hiddenErrors.map(
          ([fieldId, message]) => html`<li><strong>${fieldId}</strong>: ${message}</li>`
        )}
      </ul>
    </div>
  `;
};
