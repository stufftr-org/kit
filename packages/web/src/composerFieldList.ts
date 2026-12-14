import { fieldsAttachedTo, isAttached } from '@stufftr/manifest/manifestActions';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { isExcludedButPrefilled, isFieldExcluded } from '@stufftr/posts';
import type { FieldRenderContext } from './composerField';
import { renderExpandableField, renderField } from './composerField';

export const renderFieldList = (
  manifest: NostrPostManifest,
  ctx: Omit<FieldRenderContext, 'attachedByTarget'>,
  excludeFields: string[] | undefined,
  prefill: Record<string, unknown> | undefined
) => {
  // The fields attached to each text field (`attachTo`, an `extract` action)
  const attachedByTarget = new Map<string, PostField[]>(
    manifest.fields.map((field) => [field.id, fieldsAttachedTo(manifest, field.id)])
  );

  const fullCtx: FieldRenderContext = { ...ctx, attachedByTarget };

  // Only the chosen publish format's fields: a photo post doesn't ask for a video
  const forActiveKinds = (field: PostField) =>
    ctx.activeKinds.length === 0 ||
    field.mapTo.some((target) => ctx.activeKinds.includes(target.kind));

  return manifest.fields.map((field) => {
    if (!forActiveKinds(field)) return '';
    if (isAttached(manifest, field.id) && field.visibility?.edit !== 'hidden') return '';
    if (
      isFieldExcluded(field, excludeFields) &&
      !isExcludedButPrefilled(field, excludeFields, prefill)
    ) {
      return '';
    }

    const isHidden =
      isExcludedButPrefilled(field, excludeFields, prefill) || field.visibility?.edit === 'hidden';

    if (!isHidden && (field.input as Record<string, unknown>)?.expandable) {
      return renderExpandableField(field, fullCtx);
    }
    return renderField(field, isHidden, fullCtx);
  });
};
