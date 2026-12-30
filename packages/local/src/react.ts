/** @stufftr/local/react - What is kept on the device, as React components (the outbox is `NostrPostOutbox` of `@stufftr/react`) */

import { strComponent } from '@stufftr/ui/react';
import type { StrPostBackup as StrPostBackupElement } from './web/backupElement';
import type { NostrPostDestination } from './web/destinationElement';
import type { StrKeptSettings as StrKeptSettingsElement } from './web/keep';
import type { StrKeptPlace as StrKeptPlaceElement } from './web/keptPlace';
import type { NostrPostLocal } from './web/localElement';
import type { NostrPostPrivate } from './web/privateElement';
import type { NostrPostRelayHealth } from './web/relayHealthElement';
import type { NostrPostStorage } from './web/storageElement';
import type { StrStoreSettings as StrStoreSettingsElement } from './web/storeSettings';
import type { NostrPostSync } from './web/syncElement';

/** Drafts, storage, relays and sync in one panel */
export const StrPostLocal = /* @__PURE__ */ strComponent<NostrPostLocal>(
  'str-post-local',
  () => import('./web/localElement')
);

/** Turns on sync between the user’s devices */
export const StrPostSync = /* @__PURE__ */ strComponent<NostrPostSync>(
  'str-post-sync',
  () => import('./web/syncElement')
);

/** Saves what is kept here in an encrypted file, and loads one back */
export const StrPostBackup = /* @__PURE__ */ strComponent<StrPostBackupElement>(
  'str-post-backup',
  () => import('./web/backupElement')
);

/** How much is kept on the device, and clearing it */
export const StrPostStorage = /* @__PURE__ */ strComponent<NostrPostStorage>(
  'str-post-storage',
  () => import('./web/storageElement')
);

const POST_RELAY_HEALTH_EVENTS = { onOther: 'relay-health-other' } as const;

/** Which relays answer */
export const StrPostRelayHealth = /* @__PURE__ */ strComponent<
  NostrPostRelayHealth,
  typeof POST_RELAY_HEALTH_EVENTS
>('str-post-relay-health', () => import('./web/relayHealthElement'), POST_RELAY_HEALTH_EVENTS);

const POST_DESTINATION_EVENTS = { onChange: 'destination-change' } as const;

/** Where a post goes: public, or a private space */
export const StrPostDestination = /* @__PURE__ */ strComponent<
  NostrPostDestination,
  typeof POST_DESTINATION_EVENTS
>('str-post-destination', () => import('./web/destinationElement'), POST_DESTINATION_EVENTS);

const POST_PRIVATE_EVENTS = { onMadePublic: 'made-public' } as const;

/** Who sees a private post, and making it public */
export const StrPostPrivate = /* @__PURE__ */ strComponent<
  NostrPostPrivate,
  typeof POST_PRIVATE_EVENTS
>('str-post-private', () => import('./web/privateElement'), POST_PRIVATE_EVENTS);

const KEPT_PLACE_EVENTS = { onChange: 'str-kept-place-change' } as const;

/** Where a page's community values go: "Shared with: <group> ▾" (`value`) */
export const StrKeptPlace = /* @__PURE__ */ strComponent<
  StrKeptPlaceElement,
  typeof KEPT_PLACE_EVENTS
>('str-kept-place', () => import('./web/keptPlace'), KEPT_PLACE_EVENTS);

/** `StrKeptData` with the user's choices; a switch moves the value (`setKeepChoice`) */
export const StrKeptSettings = /* @__PURE__ */ strComponent<StrKeptSettingsElement>(
  'str-kept-settings',
  () => import('./web/keep')
);

const STORE_SETTINGS_EVENTS = { onChange: 'str-store-change' } as const;

/** Where each sort of the user’s data is kept, for them to change (`of`: only under a path) */
export const StrStoreSettings = /* @__PURE__ */ strComponent<
  StrStoreSettingsElement,
  typeof STORE_SETTINGS_EVENTS
>('str-store-settings', () => import('./web/storeSettings'), STORE_SETTINGS_EVENTS);
