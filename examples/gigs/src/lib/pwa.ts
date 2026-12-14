/**
 * Gigs as an installed app (@stufftr/pwa): the service worker (in the build; the dev server
 * has none), and shares from other apps: a gig's post, link or poster opens Add a gig with it.
 */

import { registerShareAction, type SharedPayload, sharedText } from '@stufftr/pwa';
import { onShare, registerServiceWorker } from '@stufftr/pwa/browser';

export interface GigShare {
  text: string;
  poster?: File;
}

let latest: GigShare | undefined;
const listeners = new Set<(share: GigShare) => void>();

const toGigShare = (payload: SharedPayload): GigShare => {
  const image = payload.files.find((file) => file.type.startsWith('image/'));
  return {
    text: sharedText(payload),
    poster: image ? new File([image.blob], image.name, { type: image.type }) : undefined,
  };
};

if (import.meta.env.PROD) void registerServiceWorker();

const openGigShare = (payload: SharedPayload) => {
  latest = toGigShare(payload);
  for (const listener of listeners) listener(latest);
  location.hash = '#/add';
};

registerShareAction({
  id: 'add-gig',
  label: 'Add a gig',
  description: 'Read a post or poster and publish it as a gig',
  run: openGigShare,
});

onShare(openGigShare);

/** The share Add a gig opens with (once), and any that comes while it's open */
export function onGigShare(listener: (share: GigShare) => void): () => void {
  if (latest) {
    listener(latest);
    latest = undefined;
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
