/** User-facing text of <str-store-settings>, with English defaults apps can override */

import type { StorePresetName } from '../storePreset';

export interface StoreSettingsMessages {
  heading: string;
  /** Above the list */
  hint: string;
  /** The three choices for everything at once, and none of them */
  presets: Record<StorePresetName | 'own', string>;
  presetsLabel: string;
  thisDevice: string;
  myDevices: string;
  /** Shares the user's own with a group */
  share: string;
  /** Shows them what the others share */
  seeOthers: string;
  /** Under a key or password; `readers`: what uses it */
  secret: (readers: readonly string[]) => string;
  /** Some paths below have a choice of their own */
  apart: (count: number) => string;
  /** They follow this one again */
  followAll: string;
  /** Kept only here now, and the user's other devices still have it */
  leftBehind: (label: string) => string;
  removeThere: string;
  leaveThere: string;
  removed: string;
  /** Another of the user's devices keeps things elsewhere */
  differs: string;
  join: string;
  keepOwn: string;
  nothing: string;
}

export const DEFAULT_STORE_SETTINGS_MESSAGES: StoreSettingsMessages = {
  heading: 'Where your data is kept',
  hint: 'Your devices sync encrypted: only you can read it.',
  presetsLabel: 'What goes to your devices',
  presets: {
    nothing: 'Nothing',
    exceptTexts: 'Everything except texts',
    everything: 'Everything',
    own: 'As below',
  },
  thisDevice: 'This device',
  myDevices: 'My devices',
  share: 'Share mine with the group',
  seeOthers: 'See the others’',
  secret: (readers) =>
    `A key. On all your devices, whoever has your Nostr sign-in could read it.${
      readers.length > 0 ? ` Used by: ${readers.join(', ')}.` : ''
    }`,
  apart: (count) => (count === 1 ? 'One is set differently.' : `${count} are set differently.`),
  followAll: 'Same for all',
  leftBehind: (label) =>
    `${label}: kept only here from now on. Your other devices still have what synced before.`,
  removeThere: 'Remove the synced copy',
  leaveThere: 'Leave it there',
  removed: 'The synced copy is removed. A device that keeps it too still has its own.',
  differs:
    'You chose differently on another device. This device keeps its own choices unless you use the same here.',
  join: 'Use the same here',
  keepOwn: 'Keep mine',
  nothing: 'Nothing here can leave this device.',
};
