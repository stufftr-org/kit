import type { CSSProperties } from 'react';

export const styles = {
  panel: {
    background: 'var(--str-color-surface-container-lowest)',
    borderRadius: 'var(--str-radius-sm)',
    border: '1px solid var(--str-color-outline-variant)',
    overflow: 'hidden',
  },
  body: {
    padding: '1.25rem',
  },
  infoBox: {
    background: 'var(--str-color-primary-container)',
    border: '1px solid color-mix(in srgb, var(--str-color-primary) 40%, transparent)',
    borderRadius: 'var(--str-radius-sm)',
    padding: '0.75rem 1rem',
    fontSize: 'var(--str-text-sm)',
    color: 'var(--str-color-primary)',
    marginBottom: '1rem',
  },
  eventCard: {
    background: 'var(--str-color-inverse-surface)',
    borderRadius: 'var(--str-radius-sm)',
    padding: '1rem',
    marginTop: '0.75rem',
  },
  eventJson: {
    color: 'var(--str-color-success)',
    fontFamily: "'Monaco', 'Courier New', monospace",
    fontSize: 'var(--str-text-sm)',
    whiteSpace: 'pre-wrap' as const,
    margin: 0,
    overflowX: 'auto' as const,
  },
  sectionTitle: {
    fontSize: 'var(--str-text-sm)',
    fontWeight: 600,
    color: 'var(--str-color-on-surface-variant)',
    marginBottom: '0.5rem',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
  },
  searchRow: {
    display: 'flex',
    gap: '0.5rem',
    padding: '1rem 1.25rem 0.75rem',
  },
  input: {
    flex: 1,
    padding: '0.5rem 0.75rem',
    border: '1px solid var(--str-color-outline-variant)',
    borderRadius: 'var(--str-radius-sm)',
    fontSize: 'var(--str-text-md)',
  },
  list: {
    maxHeight: '240px',
    overflowY: 'auto' as const,
    borderTop: '1px solid var(--str-color-outline-variant)',
    borderBottom: '1px solid var(--str-color-outline-variant)',
  },
  listItem: (selected: boolean): CSSProperties => ({
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
    width: '100%',
    padding: '0.55rem 1.25rem',
    border: 'none',
    borderBottom: '1px solid var(--str-color-outline-variant)',
    background: selected
      ? 'var(--str-color-primary-container)'
      : 'var(--str-color-surface-container-lowest)',
    boxShadow: selected ? 'inset 3px 0 0 var(--str-color-primary)' : 'none',
    textAlign: 'left',
    cursor: 'pointer',
    font: 'inherit',
  }),
  itemMain: {
    flex: 1,
    minWidth: 0,
  },
  itemTitle: {
    fontSize: 'var(--str-text-md)',
    fontWeight: 500,
    color: 'var(--str-color-on-surface)',
  },
  itemMeta: {
    fontSize: 'var(--str-text-sm)',
    color: 'var(--str-color-on-surface-variant)',
    whiteSpace: 'nowrap' as const,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  status: {
    padding: '0.6rem 1.25rem',
    fontSize: 'var(--str-text-sm)',
    color: 'var(--str-color-on-surface-variant)',
  },
  entityHeader: {
    display: 'flex',
    alignItems: 'baseline',
    gap: '0.5rem',
    padding: '0.75rem 1.25rem 0',
  },
  entityTitle: {
    fontSize: 'var(--str-text-lg)',
    fontWeight: 600,
    color: 'var(--str-color-on-surface)',
    margin: 0,
  },
  mono: {
    fontFamily: 'var(--str-font-family-mono)',
    fontSize: 'var(--str-text-sm)',
    color: 'var(--str-color-on-surface-variant)',
  },
} as const;
