'use client';

import { getFieldTargets, isStructuredContentKind } from '@stufftr/manifest/manifestMappings';
import type { ManifestAction, NostrTarget, PostField } from '@stufftr/manifest/types';
import { fieldDefault } from '@stufftr/manifest/valueSchema';
import { AdditionalMappings } from './AdditionalMappings';
import { EntityManifestInput, WIKI_MANIFEST_KEYS } from './EntityManifestInput';
import { styles } from './fieldEditorStyles';
import { formatKindLabel } from './kindLabels';
import { OptionsEditor } from './OptionsEditor';
import { PickerSettings } from './PickerSettings';
import { VenueSettings } from './VenueSettings';

interface FieldEditorProps {
  field: PostField;
  kinds: number[];
  fieldIds?: string[];
  onChange: (field: PostField) => void;
  onDelete: () => void;
  /** The manifest's declared actions (a venue field's page) */
  actions?: readonly ManifestAction[];
  onActionsChange?: (actions: ManifestAction[]) => void;
}

/** Default value as shown in the text input (lists comma-separated) */
const formatDefaultValue = (field: PostField): string => {
  if (fieldDefault(field) === undefined) return '';
  return Array.isArray(fieldDefault(field))
    ? (fieldDefault(field) as string[]).join(', ')
    : String(fieldDefault(field));
};

/** Default value from the text input, typed for the field */
const parseDefaultValue = (field: PostField, raw: string): unknown => {
  if (!raw) return undefined;
  if (field.uiPlugin === 'hashtag') return raw.split(/[,\s]+/).filter(Boolean);
  if (field.type === 'number') return Number(raw);
  return raw;
};

/** The visibility to select: the fixed value, or `rule` for a JSON Logic rule */
const visibilityChoice = (field: PostField, mode: 'edit' | 'view'): string => {
  const value = field.visibility?.[mode];
  return typeof value === 'object' ? 'rule' : (value ?? 'visible');
};

/** Field visibility with `mode` set; "visible" is the default, so it's stored as unset */
const withVisibility = (field: PostField, mode: 'edit' | 'view', value: string) => ({
  ...field.visibility,
  [mode]: value === 'visible' ? undefined : value,
});

/** The field's wiki entity manifest setting (picker or venue), if its plugin has one */
const wikiManifestFor = (field: PostField) =>
  field.uiPlugin ? WIKI_MANIFEST_KEYS[field.uiPlugin] : undefined;

/** A target with only the keys its type uses (tagName for tags, path for content) */
const normalizeTarget = (target: NostrTarget): NostrTarget => ({
  kind: target.kind,
  target: target.target,
  ...(target.target === 'tag' && target.tagName ? { tagName: target.tagName } : {}),
  ...(target.target === 'content' && target.path ? { path: target.path } : {}),
});

/** A new mapping: the manifest's first kind, into the content */
const defaultTarget = (kinds: number[]): NostrTarget => ({
  kind: kinds[0] ?? 1,
  target: 'content',
});

/** The primary target's tag name (tag targets) or JSON path (structured content) */
function TargetDetailInputs({
  target,
  onChange,
}: {
  target: NostrTarget;
  onChange: (key: 'tagName' | 'path', value: string | undefined) => void;
}) {
  if (target.target === 'tag') {
    return (
      <div style={styles.formGroup}>
        <label style={styles.label} htmlFor="field-tag-name">
          Tag Name:
        </label>
        <input
          id="field-tag-name"
          style={styles.input}
          type="text"
          value={target.tagName || ''}
          onChange={(e) => onChange('tagName', e.target.value)}
          placeholder="tagName"
        />
      </div>
    );
  }
  if (target.target === 'content' && isStructuredContentKind(target.kind)) {
    return (
      <div style={styles.formGroup}>
        <label style={styles.label} htmlFor="field-path">
          JSON Path:
        </label>
        <input
          id="field-path"
          style={styles.input}
          type="text"
          value={target.path || ''}
          onChange={(e) => onChange('path', e.target.value || undefined)}
          placeholder="e.g. ratings.wifi"
        />
      </div>
    );
  }
  return null;
}

export function FieldEditor({
  field,
  kinds,
  fieldIds = [],
  onChange,
  onDelete,
  actions = [],
  onActionsChange = () => {},
}: FieldEditorProps) {
  const currentTargets = getFieldTargets(field);
  const primaryTarget = currentTargets[0] ?? defaultTarget(kinds);

  const update = (key: keyof PostField, value: unknown) => {
    onChange({
      ...field,
      [key]: value,
    });
  };

  const updateInput = (key: string, value: unknown) => {
    onChange({ ...field, input: { ...field.input, [key]: value } });
  };

  /** Writes the default value into the field's value schema */
  const updateDefault = (value: unknown) => {
    const given = field.input?.value?.schema;
    const schema: Record<string, unknown> = {
      ...(typeof given === 'object' ? given : {}),
      default: value,
    };
    if (value === undefined) delete schema.default;
    onChange({ ...field, input: { ...field.input, value: { ...field.input?.value, schema } } });
  };

  const updateMetadata = (key: string, value: unknown) => {
    onChange({
      ...field,
      metadata: {
        ...field.metadata,
        [key]: value,
      },
    });
  };

  const commitTargets = (targets: NostrTarget[]) => {
    const normalizedTargets = targets.map(normalizeTarget);
    onChange({
      ...field,
      mapTo: normalizedTargets,
    });
  };

  const updateTargetAt = (index: number, patch: Partial<NostrTarget>) => {
    const nextTargets = [...currentTargets];
    const existing = nextTargets[index] ?? defaultTarget(kinds);
    nextTargets[index] = { ...existing, ...patch };
    commitTargets(nextTargets);
  };

  const updateMapTo = (key: string, value: unknown) => {
    updateTargetAt(0, { [key]: value } as Partial<NostrTarget>);
  };

  const addMapping = () => {
    commitTargets([...currentTargets, defaultTarget(kinds)]);
  };

  const removeMapping = (index: number) => {
    const nextTargets = currentTargets.filter((_, targetIndex) => targetIndex !== index);
    if (nextTargets.length > 0) {
      commitTargets(nextTargets);
    }
  };

  const label = field.metadata?.label || field.id;
  const wikiManifest = wikiManifestFor(field);
  const placeholder = field.metadata?.placeholder;

  return (
    <div style={styles.fieldItem}>
      <div style={styles.fieldHeader}>
        <span style={styles.fieldTitle}>{label}</span>
        <button
          type="button"
          className="str-button str-text str-small str-danger"
          onClick={onDelete}
        >
          Delete
        </button>
      </div>

      <div style={styles.grid}>
        <div style={styles.formGroup}>
          <label style={styles.label} htmlFor="field-id">
            Field ID:
          </label>
          <input
            id="field-id"
            style={styles.input}
            type="text"
            value={field.id}
            onChange={(e) => update('id', e.target.value)}
            placeholder="fieldId"
          />
        </div>

        <div style={styles.formGroup}>
          <label style={styles.label} htmlFor="field-label">
            Label:
          </label>
          <input
            id="field-label"
            style={styles.input}
            type="text"
            value={label}
            onChange={(e) => updateMetadata('label', e.target.value)}
            placeholder="Field Label"
          />
        </div>

        <div style={styles.formGroup}>
          <label style={styles.label} htmlFor="field-type">
            Type:
          </label>
          <select
            id="field-type"
            style={styles.select}
            value={field.type}
            onChange={(e) => update('type', e.target.value)}
          >
            <option value="string">string</option>
            <option value="number">number</option>
            <option value="boolean">boolean</option>
            <option value="enum">enum</option>
            <option value="geo">geo</option>
            <option value="ref">ref</option>
          </select>
        </div>

        <div style={styles.formGroup}>
          <label style={styles.label} htmlFor="field-ui-plugin">
            UI Plugin:
          </label>
          <select
            id="field-ui-plugin"
            style={styles.select}
            value={field.uiPlugin || 'text'}
            onChange={(e) => update('uiPlugin', e.target.value)}
          >
            <option value="text">text</option>
            <option value="select">select</option>
            <option value="identifier">identifier</option>
            <option value="textarea">textarea</option>
            <option value="markdown">markdown</option>
            <option value="stars">stars</option>
            <option value="media">media</option>
            <option value="geo">geo</option>
            <option value="venue">venue</option>
            <option value="hashtag">hashtag</option>
            <option value="reference">reference</option>
            <option value="list">list</option>
            <option value="wiki-entity-picker">wiki-entity-picker</option>
          </select>
        </div>

        <div style={styles.formGroup}>
          <label style={styles.label} htmlFor="field-attach-to">
            Attach To:
          </label>
          <select
            id="field-attach-to"
            style={styles.select}
            value={field.attachTo || ''}
            onChange={(e) => update('attachTo', e.target.value || undefined)}
          >
            <option value="">Standalone field</option>
            {fieldIds
              .filter((candidateId) => candidateId !== field.id)
              .map((candidateId) => (
                <option key={candidateId} value={candidateId}>
                  {candidateId}
                </option>
              ))}
          </select>
        </div>

        <div style={styles.formGroup}>
          <label style={styles.label} htmlFor="field-map-kind">
            Map To Kind:
          </label>
          <select
            id="field-map-kind"
            style={styles.select}
            value={primaryTarget.kind}
            onChange={(e) => updateMapTo('kind', Number(e.target.value))}
          >
            {kinds.map((kind) => (
              <option key={kind} value={kind}>
                {formatKindLabel(kind)}
              </option>
            ))}
          </select>
        </div>

        <div style={styles.formGroup}>
          <label style={styles.label} htmlFor="field-target">
            Target:
          </label>
          <select
            id="field-target"
            style={styles.select}
            value={primaryTarget.target}
            onChange={(e) => updateMapTo('target', e.target.value)}
          >
            <option value="content">content</option>
            <option value="tag">tag</option>
          </select>
        </div>

        <TargetDetailInputs target={primaryTarget} onChange={updateMapTo} />

        <div style={styles.formGroup}>
          <label style={styles.label} htmlFor="field-map-behavior">
            Map Behavior:
          </label>
          <select
            id="field-map-behavior"
            style={styles.select}
            value={field.mapBehavior || 'first-active'}
            onChange={(e) => update('mapBehavior', e.target.value)}
          >
            <option value="first-active">first-active</option>
            <option value="all-active">all-active</option>
          </select>
        </div>

        <div style={styles.formGroup}>
          <label style={styles.label} htmlFor="field-placeholder">
            Placeholder:
          </label>
          <input
            id="field-placeholder"
            style={styles.input}
            type="text"
            value={placeholder || ''}
            onChange={(e) => updateMetadata('placeholder', e.target.value)}
            placeholder="Placeholder text..."
          />
        </div>

        <div style={styles.formGroup}>
          <label style={styles.label} htmlFor="field-description">
            Description:
          </label>
          <input
            id="field-description"
            style={styles.input}
            type="text"
            value={field.metadata?.description ?? ''}
            onChange={(e) => updateMetadata('description', e.target.value || undefined)}
            placeholder="What it means, where the value comes from"
          />
        </div>

        {wikiManifest && (
          <EntityManifestInput
            label={wikiManifest.label}
            inputId={`field-${wikiManifest.key}`}
            value={(field.input?.[wikiManifest.key] as string | undefined) ?? ''}
            onChange={(v) => updateInput(wikiManifest.key, v || undefined)}
          />
        )}

        <PickerSettings field={field} onInputChange={updateInput} />
        <VenueSettings
          field={field}
          onInputChange={updateInput}
          actions={actions}
          onActionsChange={onActionsChange}
        />

        <div style={styles.formGroup}>
          <label style={styles.label} htmlFor="field-default">
            Default Value:
          </label>
          <input
            id="field-default"
            style={styles.input}
            type="text"
            value={formatDefaultValue(field)}
            onChange={(e) => updateDefault(parseDefaultValue(field, e.target.value))}
            placeholder={field.uiPlugin === 'hashtag' ? 'tag1, tag2, ...' : 'Default value'}
          />
        </div>

        <div style={styles.formGroup}>
          <label style={styles.label} htmlFor="field-edit-vis">
            Edit Visibility:
          </label>
          <select
            id="field-edit-vis"
            style={styles.select}
            value={visibilityChoice(field, 'edit')}
            onChange={(e) => update('visibility', withVisibility(field, 'edit', e.target.value))}
          >
            {visibilityChoice(field, 'edit') === 'rule' && (
              <option value="rule" disabled>
                by a rule (edit it in the JSON)
              </option>
            )}
            <option value="visible">visible</option>
            <option value="hidden">hidden</option>
            <option value="readonly">readonly</option>
          </select>
        </div>

        <div style={styles.formGroup}>
          <label style={styles.label} htmlFor="field-view-vis">
            View Visibility:
          </label>
          <select
            id="field-view-vis"
            style={styles.select}
            value={visibilityChoice(field, 'view')}
            onChange={(e) => update('visibility', withVisibility(field, 'view', e.target.value))}
          >
            {visibilityChoice(field, 'view') === 'rule' && (
              <option value="rule" disabled>
                by a rule (edit it in the JSON)
              </option>
            )}
            <option value="visible">visible</option>
            <option value="hidden">hidden</option>
          </select>
        </div>

        <div style={styles.formGroup}>
          <label style={{ ...styles.label, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <input
              style={styles.checkbox}
              type="checkbox"
              checked={field.required || false}
              onChange={(e) => update('required', e.target.checked)}
            />
            Required
          </label>
        </div>

        <OptionsEditor field={field} onChange={onChange} />

        <AdditionalMappings
          field={field}
          kinds={kinds}
          targets={currentTargets}
          onAddMapping={addMapping}
          onRemoveMapping={removeMapping}
          onUpdateTarget={updateTargetAt}
        />
      </div>
    </div>
  );
}
