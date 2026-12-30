/**
 * What the user agrees to in `StrPost` (#598; render/postConsent): next to Publish, the summaries of the
 * actions that sign events of their own (a venue's page) and the tickboxes of the manifest's
 * settings that send data elsewhere; at a field, those of its settings that send data before
 * Publish (an upload server, search relays), shown before first use. The choices themselves are
 * `@stufftr/plugins/consent`.
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { visibleManifest } from '@stufftr/manifest/visibility';
import {
  type ConsentedManifest,
  type ConsentState,
  type ConsentTick,
  consentChoices,
  consentMessages,
  consentTicks,
  type DataSetting,
  withConsent,
} from '@stufftr/plugins/consent';
import { publishSummaries, stepEnabled } from '@stufftr/plugins/publish';
import { html, nothing, type TemplateResult } from 'lit';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import '@stufftr/ui/web/tick-list';

/** The consent of one render: the choices, the manifest as agreed to, the fields it turns off */
export interface ComposerConsent {
  choices: Record<string, boolean>;
  /** The manifest with unticked settings withheld: what the fields and publishing use */
  manifest: NostrPostManifest;
  /** The same with the visibility rules answered for the form as it is: the fields to show */
  shown: NostrPostManifest;
  disabled: Record<string, DataSetting>;
  /** The tickboxes at a field (its own settings and those of the fields attached to it) */
  ticksAt: (fieldId: string, attached?: readonly string[]) => ConsentTick[];
  onTick: (id: string, checked: boolean) => void;
}

// The last answer for a manifest: fields stay the same objects, so their inputs don't load again
const agreedTo = new WeakMap<NostrPostManifest, { key: string; agreed: ConsentedManifest }>();

const agreedManifest = (
  manifest: NostrPostManifest,
  choices: Record<string, boolean>
): ConsentedManifest => {
  const key = JSON.stringify(choices);
  const last = agreedTo.get(manifest);
  if (last?.key === key) return last.agreed;
  const agreed = withConsent(manifest, choices);
  agreedTo.set(manifest, { key, agreed });
  return agreed;
};

/** The composer's consent for the form as it is */
export function composerConsent(
  manifest: NostrPostManifest,
  formData: Record<string, unknown>,
  state: ConsentState,
  onTick: (id: string, checked: boolean) => void
): ComposerConsent {
  const choices = consentChoices(manifest, formData, state);
  const agreed = agreedManifest(manifest, choices);
  return {
    choices,
    manifest: agreed.manifest,
    shown: visibleManifest(agreed.manifest, formData),
    disabled: agreed.disabled,
    ticksAt: (fieldId, attached = []) =>
      [fieldId, ...attached].flatMap((id) => consentTicks(manifest, choices, id)),
    onTick,
  };
}

const tickList = (ticks: ConsentTick[], onTick: ComposerConsent['onTick']) =>
  ticks.length
    ? html`<str-tick-list
        exportparts="card, input"
        .items=${ticks}
        @change=${(e: CustomEvent<{ id: string; checked: boolean }>) =>
          onTick(e.detail.id, e.detail.checked)}
      ></str-tick-list>`
    : nothing;

/**
 * At a field: its unticked before-Publish settings (before first use), and for a field that can't
 * work without one, why it's off
 */
export function renderFieldConsent(
  consent: ComposerConsent,
  fieldId: string,
  attached: readonly string[] = []
): TemplateResult | typeof nothing {
  const ticks = consent.ticksAt(fieldId, attached).filter((t) => !t.checked);
  const off = [fieldId, ...attached].flatMap((id) => consent.disabled[id] ?? []);
  if (!ticks.length && !off.length) return nothing;
  return html`${tickList(ticks, consent.onTick)}
    ${off.map(({ setting }) => html`<p class="str-message" role="note">${consentMessages(setting).disabled}</p>`)}`;
}

/**
 * Next to Publish: the summaries of the steps that sign events (each with the user's choice,
 * `str-action-choice` changes it) and the tickboxes of every data setting
 */
export function renderPublishConsent(
  manifest: NostrPostManifest,
  formData: Record<string, unknown>,
  consent: ComposerConsent,
  onFieldChange: (fieldId: string, value: unknown) => void
): TemplateResult {
  const summaries = publishSummaries(manifest, formData).map((s) => {
    const tag = unsafeStatic(s.tagName);
    return staticHtml`<${tag}
      .value=${s.value}
      .field=${s.field}
      .input=${s.input}
      .enabled=${stepEnabled(s, consent.choices)}
      @str-value-changed=${(e: CustomEvent) => s.field && onFieldChange(s.field.id, e.detail.value)}
      @str-action-choice=${(e: CustomEvent<{ enabled: boolean }>) => consent.onTick(s.id, e.detail.enabled)}
    ></${tag}>`;
  });
  return html`${summaries}${tickList(consentTicks(manifest, consent.choices), consent.onTick)}`;
}
