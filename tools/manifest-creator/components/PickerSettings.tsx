'use client';

import type { PostField } from '@stufftr/manifest/types';
import { styles } from './fieldEditorStyles';

interface PickerSettingsProps {
  field: PostField;
  onInputChange: (key: string, value: unknown) => void;
}

/** Settings of a wiki-entity-picker field; renders nothing for other plugins. */
export function PickerSettings({ field, onInputChange }: PickerSettingsProps) {
  if (field.uiPlugin !== 'wiki-entity-picker') return null;
  return (
    <div style={styles.formGroup}>
      <label style={{ ...styles.label, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <input
          style={styles.checkbox}
          type="checkbox"
          checked={field.input?.multiple === true}
          onChange={(e) => onInputChange('multiple', e.target.checked || undefined)}
        />
        Pick several entities
      </label>
      <div style={styles.helperText}>
        With an infobox target too, the row names the role (e.g. "Brewed at") with wikilinks
      </div>
    </div>
  );
}
