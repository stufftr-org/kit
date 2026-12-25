import type { StrKeptSettings as StrKeptSettingsElement } from '@stufftr/local/web/keep';
import { type StrComponent, strComponent } from './strComponent';

/** `StrKeptData` with the user's choices; a switch moves the value (`setKeepChoice`) */
export const StrKeptSettings: StrComponent<StrKeptSettingsElement> =
  strComponent<StrKeptSettingsElement>(
    'str-kept-settings',
    () => import('@stufftr/local/web/keep')
  );
