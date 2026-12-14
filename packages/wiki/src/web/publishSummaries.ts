/**
 * The summaries of the actions that run when the page is published, next to the wiki composer's
 * publish button, e.g. the venue's "Also create/update the venue's wiki page" panel. Each gets its
 * step's field, value, declared input and the author's choice (`str-action-choice` changes it).
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { consentScope, publishChoices, rememberChoice } from '@stufftr/plugins/consent';
import { publishSummaries, stepEnabled } from '@stufftr/plugins/publish';
import type { TemplateResult } from 'lit';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';

/** The summaries, with the author's choices: `onPick` gets the picks after a change */
export const renderPublishSummaries = (
  manifest: NostrPostManifest,
  formData: Record<string, unknown>,
  on: {
    manifestRef?: string;
    picked: Record<string, boolean>;
    onPick: (picked: Record<string, boolean>) => void;
    fieldChange: (fieldId: string, value: unknown) => void;
  }
): TemplateResult[] => {
  const choices = choicesFor(manifest, formData, on.manifestRef, on.picked);
  return publishSummaries(manifest, formData).map((s) => {
    const tag = unsafeStatic(s.tagName);
    const choose = (e: CustomEvent<{ enabled: boolean }>) =>
      on.onPick(pick(manifest, on.manifestRef, on.picked, s.id, e.detail.enabled));
    return staticHtml`<${tag}
      .value=${s.value}
      .field=${s.field}
      .input=${s.input}
      .enabled=${stepEnabled(s, choices)}
      @str-value-changed=${(e: CustomEvent) => s.field && on.fieldChange(s.field.id, e.detail.value)}
      @str-action-choice=${choose}
    ></${tag}>`;
  });
};

/** What publishing runs with: this publish's picks, else the remembered choices, else defaults */
export const choicesFor = (
  manifest: NostrPostManifest,
  formData: Record<string, unknown>,
  manifestRef: string | undefined,
  picked: Record<string, boolean>
): Record<string, boolean> =>
  publishChoices(manifest, formData, consentScope(manifest, manifestRef), picked);

/** The picks with the author's new choice, remembered as the next default */
export function pick(
  manifest: NostrPostManifest,
  manifestRef: string | undefined,
  picked: Record<string, boolean>,
  stepId: string,
  enabled: boolean
): Record<string, boolean> {
  rememberChoice(consentScope(manifest, manifestRef), stepId, enabled);
  return { ...picked, [stepId]: enabled };
}
