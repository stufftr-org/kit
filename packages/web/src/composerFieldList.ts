import { fieldsAttachedTo, isAttached } from '@stufftr/manifest/manifestActions';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { isExcludedButPrefilled, isFieldExcluded } from '@stufftr/posts';
import { html } from 'lit';
import { renderFieldConsent } from './composerConsent';
import type { FieldRenderContext } from './composerField';
import { renderExpandableField, renderField } from './composerField';

export const renderFieldList = (
  manifest: NostrPostManifest,
  ctx: Omit<FieldRenderContext, 'attachedByTarget'>,
  excludeFields: string[] | undefined,
  prefill: Record<string, unknown> | undefined
) => {
  // The fields attached to each text field (their `attachTo`)
  const attachedByTarget = new Map<string, PostField[]>(
    manifest.fields.map((field) => [field.id, fieldsAttachedTo(manifest, field.id)])
  );

  const fullCtx: FieldRenderContext = { ...ctx, attachedByTarget };

  // Only the chosen publish format's fields: a photo post doesn't ask for a video
  const forActiveKinds = (field: PostField) =>
    ctx.activeKinds.length === 0 ||
    field.mapTo.some((target) => ctx.activeKinds.includes(target.kind));

  // Before first use: the settings that send data at this field (or the fields attached to it)
  const fieldConsent = (id: string) => {
    const attached = (attachedByTarget.get(id) ?? []).map((f) => f.id);
    return ctx.consent ? renderFieldConsent(ctx.consent, id, attached) : '';
  };

  // Not shown: another format's, attached to a text field, or excluded without a prefilled value
  const leftOut = (field: PostField) =>
    !forActiveKinds(field) ||
    (isAttached(manifest, field.id) && field.visibility?.edit !== 'hidden') ||
    (isFieldExcluded(field, excludeFields) &&
      !isExcludedButPrefilled(field, excludeFields, prefill));

  return manifest.fields.map((field) => {
    if (leftOut(field)) return '';

    const isHidden =
      isExcludedButPrefilled(field, excludeFields, prefill) || field.visibility?.edit === 'hidden';

    const consent = isHidden ? '' : fieldConsent(field.id);
    if (ctx.consent?.disabled[field.id]) return consent;
    if (!isHidden && (field.input as Record<string, unknown>)?.expandable) {
      return html`${consent}${renderExpandableField(field, fullCtx)}`;
    }
    return html`${consent}${renderField(field, isHidden, fullCtx)}`;
  });
};
