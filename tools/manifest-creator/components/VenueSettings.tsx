'use client';

import type { PostField } from '@stufftr/manifest/types';
import { styles } from './fieldEditorStyles';

interface VenueSettingsProps {
  field: PostField;
  onInputChange: (key: string, value: unknown) => void;
}

const LEVELS = [
  { id: 'country', label: 'Country' },
  { id: 'city', label: 'City' },
  { id: 'place', label: 'Exact place' },
] as const;

/** A venue field's levels, link-only mode and wiki page; renders nothing for other plugins. */
export function VenueSettings({ field, onInputChange }: VenueSettingsProps) {
  if (field.uiPlugin !== 'venue') return null;
  const current = Array.isArray(field.input?.levels)
    ? (field.input?.levels as string[])
    : ['place'];
  const toggle = (id: string, on: boolean) => {
    const next = LEVELS.map((l) => l.id).filter((l) => (l === id ? on : current.includes(l)));
    // Exact places only is the default
    const isDefault = next.length === 1 && next[0] === 'place';
    onInputChange('levels', next.length === 0 || isDefault ? undefined : next);
  };
  const linkOnly = field.input?.linkOnly === true;
  return (
    <div style={styles.formGroup}>
      <div style={styles.label}>Levels:</div>
      <div style={{ display: 'flex', gap: '0.75rem' }}>
        {LEVELS.map((level) => (
          <label key={level.id} style={{ ...styles.label, display: 'flex', gap: '0.25rem' }}>
            <input
              style={styles.checkbox}
              type="checkbox"
              checked={current.includes(level.id)}
              onChange={(e) => toggle(level.id, e.target.checked)}
            />
            {level.label}
          </label>
        ))}
      </div>
      <div style={styles.helperText}>Only an exact place gets a venue wiki page</div>
      <label style={{ ...styles.label, display: 'flex', gap: '0.25rem' }}>
        <input
          style={styles.checkbox}
          type="checkbox"
          checked={linkOnly}
          onChange={(e) => onInputChange('linkOnly', e.target.checked || undefined)}
        />
        Link only
      </label>
      <label style={{ ...styles.label, display: 'flex', gap: '0.25rem' }}>
        <input
          style={styles.checkbox}
          type="checkbox"
          checked={field.input?.multiple === true}
          onChange={(e) => onInputChange('multiple', e.target.checked || undefined)}
        />
        Several venues
      </label>
      <div style={styles.helperText}>
        Only the venue page's link and its role (needs a wiki page manifest), no venue tags: for
        several venues in one post
      </div>
      {field.input?.wikiEntity ? (
        <>
          <label style={{ ...styles.label, display: 'flex', gap: '0.25rem' }}>
            <input
              style={styles.checkbox}
              type="checkbox"
              // Link only has nothing but the page's link: the page is always required
              checked={linkOnly || field.input?.requirePage === true}
              disabled={linkOnly}
              onChange={(e) => onInputChange('requirePage', e.target.checked || undefined)}
            />
            Require the wiki page
          </label>
          <div style={styles.helperText}>
            Otherwise the user may publish without creating or updating the venue's page (one more
            event to sign); the post keeps the venue's own tags
          </div>
        </>
      ) : null}
    </div>
  );
}
