/** @stufftr/pwa/react - An installable app’s parts as React components */

import { strComponent } from '@stufftr/ui/react';
import type { NostrPostInstall } from './web/installElement';
import type { NostrPostOffline } from './web/offlineElement';
import type { NostrShareChooser } from './web/shareChooserElement';
import type { NostrPostUpdate } from './web/updateElement';

const POST_INSTALL_EVENTS = { onInstalled: 'installed' } as const;

/** Offers to install the app */
export const StrPostInstall = /* @__PURE__ */ strComponent<
  NostrPostInstall,
  typeof POST_INSTALL_EVENTS
>('str-post-install', () => import('./web/installElement'), POST_INSTALL_EVENTS);

/** Says when the device is offline */
export const StrPostOffline = /* @__PURE__ */ strComponent<NostrPostOffline>(
  'str-post-offline',
  () => import('./web/offlineElement')
);

/** Offers a new version of the app */
export const StrPostUpdate = /* @__PURE__ */ strComponent<NostrPostUpdate>(
  'str-post-update',
  () => import('./web/updateElement')
);

/** What to do with something shared to the app */
export const StrShareChooser = /* @__PURE__ */ strComponent<NostrShareChooser>(
  'str-share-chooser',
  () => import('./web/shareChooserElement')
);
