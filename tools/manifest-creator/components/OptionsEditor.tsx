'use client';

import { toEnumOption } from '@stufftr/manifest/enumOptions';
import type { EnumOption, FieldOption, PostField } from '@stufftr/manifest/types';
import { styles } from './fieldEditorStyles';

interface OptionsEditorProps {
  field: PostField;
  onChange: (field: PostField) => void;
}

const OPTION_KEYS = ['value', 'label', 'group', 'description'] as const;
type OptionKey = (typeof OPTION_KEYS)[number];

const PLACEHOLDERS: Record<OptionKey, string> = {
  value: 'Stored value, e.g. american-ipa',
  label: 'Label (default: value)',
  group: 'Group',
  description: 'Description',
};

/** An option's other keys as text: `code=21A, category=21` */
const extraText = (option: EnumOption): string =>
  Object.entries(option)
    .filter(([k, v]) => !(OPTION_KEYS as readonly string[]).includes(k) && v)
    .map(([k, v]) => `${k}=${v}`)
    .join(', ');

/** The option with its other keys replaced by those in `text` (`key=value, …`) */
const withExtraText = (option: EnumOption, text: string): EnumOption => {
  const base: EnumOption = { value: option.value };
  for (const key of OPTION_KEYS) if (option[key]) base[key] = option[key];
  for (const pair of text.split(',')) {
    const [key = '', ...rest] = pair.split('=');
    const value = rest.join('=').trim();
    if (key.trim() && value && !(OPTION_KEYS as readonly string[]).includes(key.trim())) {
      base[key.trim()] = value;
    }
  }
  return base;
};

/** An option as stored: a plain string when it has nothing but a value */
const compact = (option: EnumOption): FieldOption => {
  const entries = Object.entries(option).filter(([, v]) => v !== undefined && v !== '');
  return entries.length === 1 && option.value
    ? option.value
    : (Object.fromEntries(entries) as EnumOption);
};

// Two inputs per line (the description spans both) so the card fits the field
// editor's width; minWidth 0 lets inputs shrink instead of overflowing.
const rowStyle = {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) auto',
  gap: '0.375rem',
  alignItems: 'center',
  padding: '0.375rem',
  border: '1px solid var(--str-color-outline-variant)',
  borderRadius: 'var(--str-radius-sm)',
  background: 'var(--str-color-surface-container-lowest)',
} as const;

/** Where each input sits in an option card; the extra data input takes row 2, column 2 */
const GRID_POSITION: Record<OptionKey, { gridRow: number; gridColumn: number | string }> = {
  value: { gridRow: 1, gridColumn: 1 },
  label: { gridRow: 1, gridColumn: 2 },
  group: { gridRow: 2, gridColumn: 1 },
  description: { gridRow: 3, gridColumn: '1 / span 2' },
};

const optionInputStyle = { ...styles.input, minWidth: 0 } as const;

/** Edits an enum field's options. Renders nothing for other field types. */
export function OptionsEditor({ field, onChange }: OptionsEditorProps) {
  if (field.type !== 'enum') return null;
  const options = (field.input?.options ?? []).map(toEnumOption);
  const setOptions = (next: EnumOption[]) =>
    onChange({ ...field, input: { ...field.input, options: next.map(compact) } });

  const updateOption = (index: number, key: OptionKey, value: string) =>
    setOptions(options.map((o, i) => (i === index ? { ...o, [key]: value || undefined } : o)));
  const removeOption = (index: number) => setOptions(options.filter((_, i) => i !== index));
  const moveOption = (index: number, by: number) => {
    const target = index + by;
    if (target < 0 || target >= options.length) return;
    const next = [...options];
    [next[index], next[target]] = [next[target] as EnumOption, next[index] as EnumOption];
    setOptions(next);
  };

  return (
    <div style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap' as const,
          gap: '0.5rem',
          alignItems: 'center',
        }}
      >
        <div>
          <div style={styles.label}>Options</div>
          <div style={styles.helperText}>
            The value is published; the label is shown. Options with a group are listed under it.
            Extra data (e.g. <code>code=21A</code>) isn't published; link templates can read it.
          </div>
        </div>
        <button
          type="button"
          className="str-button str-small"
          onClick={() => setOptions([...options, { value: '' }])}
        >
          + Add Option
        </button>
      </div>

      {options.map((option, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: options are edited in place, values may repeat while typing
        <div key={index} style={rowStyle}>
          {OPTION_KEYS.map((key) => (
            <input
              key={key}
              style={{
                ...optionInputStyle,
                ...GRID_POSITION[key],
              }}
              type="text"
              aria-label={`Option ${index + 1} ${key}`}
              value={option[key] ?? ''}
              onChange={(e) => updateOption(index, key, e.target.value)}
              placeholder={PLACEHOLDERS[key]}
            />
          ))}
          {/* Parsed on blur: reformatting while typing would move the cursor */}
          <input
            key={`extra-${extraText(option)}`}
            style={{ ...optionInputStyle, gridRow: 2, gridColumn: 2 }}
            type="text"
            aria-label={`Option ${index + 1} extra data`}
            defaultValue={extraText(option)}
            onBlur={(e) =>
              setOptions(
                options.map((o, i) => (i === index ? withExtraText(o, e.target.value) : o))
              )
            }
            placeholder="Extra data, e.g. code=21A"
          />
          <div style={{ display: 'flex', gap: '0.25rem', gridColumn: 3, gridRow: '1 / span 3' }}>
            <button
              type="button"
              className="str-button str-small"
              onClick={() => moveOption(index, -1)}
            >
              ↑
            </button>
            <button
              type="button"
              className="str-button str-small"
              onClick={() => moveOption(index, 1)}
            >
              ↓
            </button>
            <button
              type="button"
              className="str-button str-text str-small str-danger"
              onClick={() => removeOption(index)}
            >
              ×
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
