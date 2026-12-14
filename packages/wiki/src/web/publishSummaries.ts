/**
 * What the author agrees to in the wiki composer (#598): next to the publish button, the
 * summaries of the actions that run when the page is published (the venue's "Also create/update
 * the venue's wiki page" panel; each gets its step's field, value, declared input and the
 * author's choice, `str-action-choice` changes it) and the tickboxes of the manifest's settings
 * that send data elsewhere; at a field, those that send data before Publish, before first use.
 * The choices themselves are `@stufftr/plugins/consent`.
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import {
  type ConsentTick,
  consentChoices,
  consentMessages,
  consentTicks,
  pickConsent,
  withConsent,
} from '@stufftr/plugins/consent';
import { publishSummaries, stepEnabled } from '@stufftr/plugins/publish';
import { html, nothing, type TemplateResult } from 'lit';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import '@stufftr/ui/web/tick-list';

/** A composer's consent for one render */
export interface WikiConsent {
  choices: Record<string, boolean>;
  /** The manifest with unticked settings withheld: what the fields and publishing use */
  manifest: NostrPostManifest;
  /** Whether a field is off (it can't work without an unticked setting) */
  off: (fieldId: string) => boolean;
  /** At a field: its unticked before-Publish settings, and why it's off */
  atField: (fieldId: string) => TemplateResult | typeof nothing;
  /** Next to Publish: the steps' summaries and every setting's tickbox */
  atPublish: (fieldChange: (fieldId: string, value: unknown) => void) => TemplateResult;
}

const tickList = (ticks: ConsentTick[], onTick: (id: string, checked: boolean) => void) =>
  ticks.length
    ? html`<str-tick-list
        exportparts="card, input"
        .items=${ticks}
        @change=${(e: CustomEvent<{ id: string; checked: boolean }>) =>
          onTick(e.detail.id, e.detail.checked)}
      ></str-tick-list>`
    : nothing;

/** The consent of the form as it is; `onPick` gets the picks after a change (remembered) */
export function wikiConsent(
  manifest: NostrPostManifest,
  formData: Record<string, unknown>,
  state: { manifestRef?: string; picked: Record<string, boolean> },
  onPick: (picked: Record<string, boolean>) => void
): WikiConsent {
  const choices = consentChoices(manifest, formData, state);
  const agreed = withConsent(manifest, choices);
  const onTick = (id: string, checked: boolean) =>
    onPick(pickConsent(manifest, state, id, checked));
  return {
    choices,
    manifest: agreed.manifest,
    off: (fieldId) => agreed.disabled[fieldId] !== undefined,
    atField: (fieldId) => {
      const ticks = consentTicks(manifest, choices, fieldId).filter((t) => !t.checked);
      const off = agreed.disabled[fieldId];
      if (!ticks.length && !off) return nothing;
      return html`${tickList(ticks, onTick)}
        ${off ? html`<p class="str-message" role="note">${consentMessages(off.setting).disabled}</p>` : nothing}`;
    },
    atPublish: (fieldChange) => {
      const summaries = publishSummaries(manifest, formData).map((s) => {
        const tag = unsafeStatic(s.tagName);
        return staticHtml`<${tag}
          .value=${s.value}
          .field=${s.field}
          .input=${s.input}
          .enabled=${stepEnabled(s, choices)}
          @str-value-changed=${(e: CustomEvent) => s.field && fieldChange(s.field.id, e.detail.value)}
          @str-action-choice=${(e: CustomEvent<{ enabled: boolean }>) => onTick(s.id, e.detail.enabled)}
        ></${tag}>`;
      });
      return html`${summaries}${tickList(consentTicks(manifest, choices), onTick)}`;
    },
  };
}
