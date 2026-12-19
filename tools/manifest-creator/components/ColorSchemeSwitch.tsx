'use client';

/** Light, dark or the system's: remembered in this browser, applied to the whole page */

import { type ColorScheme, colorSchemes, parseColorScheme } from '@stufftr/ui';
import { followColorScheme } from '@stufftr/ui/web';
import { useEffect, useState } from 'react';
import { useDefined } from '../lib/useDefined';

const KEY = 'manifest-creator:color-scheme';
const LABELS: Record<ColorScheme, string> = { system: 'Auto', light: 'Light', dark: 'Dark' };

const loadSegmented = () => import('@stufftr/ui/web/segmented');

export const storedColorScheme = (): ColorScheme => {
  try {
    return parseColorScheme(localStorage.getItem(KEY));
  } catch {
    return 'system';
  }
};

export function ColorSchemeSwitch() {
  const [scheme, setScheme] = useState<ColorScheme>('system');
  const defined = useDefined(loadSegmented);
  useEffect(() => setScheme(storedColorScheme()), []);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, scheme);
    } catch {
      // Private mode: the choice lasts until reload
    }
    return followColorScheme(scheme);
  }, [scheme]);

  if (!defined) return null;
  return (
    <str-segmented
      label="Theme"
      options={colorSchemes.map((value) => ({ value, label: LABELS[value] }))}
      value={scheme}
      onstr-segmented-change={(e: CustomEvent<{ value: string }>) =>
        setScheme(parseColorScheme(e.detail.value))
      }
    />
  );
}
