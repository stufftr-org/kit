/**
 * Styles for ManifestNostrPanel - extracted to keep the component under 500 lines.
 */
export const styles = {
  panel: {
    background: 'var(--str-color-surface-container-lowest)',
    borderRadius: 'var(--str-radius-sm)',
    border: '1px solid var(--str-color-outline-variant)',
    padding: '1.5rem',
    marginTop: '1rem',
  },
  panelTitle: {
    fontSize: 'var(--str-text-xl)',
    fontWeight: 600,
    margin: '0 0 1rem 0',
  },
  buttonGroup: {
    display: 'flex',
    gap: '0.5rem',
    flexWrap: 'wrap' as const,
  },
  statusSuccess: {
    padding: '0.5rem 0.75rem',
    background: 'var(--str-color-success-container)',
    color: 'var(--str-color-success)',
    borderRadius: 'var(--str-radius-sm)',
    fontSize: 'var(--str-text-md)',
    marginTop: '0.5rem',
  },
  statusError: {
    padding: '0.5rem 0.75rem',
    background: 'var(--str-color-error-container)',
    color: 'var(--str-color-error)',
    borderRadius: 'var(--str-radius-sm)',
    fontSize: 'var(--str-text-md)',
    marginTop: '0.5rem',
  },
} as const;
