/**
 * @stufftr/web/render - The host's context a page is drawn with (#696): the signed-in user and the
 * screen, kept current (`/host/user`, `/host/signedIn`, `/host/screen`), under what the app gives.
 */

import type { HostState } from '@stufftr/render/runtime';
import { knownPublicKey, onKnownPublicKeyChange } from '@stufftr/signer';

/** The context now: view mode, the user known to be signed in, the window's size */
export function pageHost(given: HostState = {}): HostState {
  const pubkey = knownPublicKey();
  return {
    mode: 'view',
    signedIn: pubkey !== undefined,
    ...(pubkey ? { user: { pubkey } } : {}),
    ...(typeof window === 'undefined'
      ? {}
      : { screen: { width: window.innerWidth, height: window.innerHeight } }),
    ...given,
  };
}

/** Calls `changed` when the user or the screen changes; returns its stop */
export function watchPageHost(changed: () => void): () => void {
  const stopUser = onKnownPublicKeyChange(changed);
  if (typeof window === 'undefined') return stopUser;
  window.addEventListener('resize', changed);
  return () => {
    stopUser();
    window.removeEventListener('resize', changed);
  };
}

/** Whether `element` is drawn by a manifest (inside a `<str-render>`, in any shadow root) */
export function isDrawnByManifest(element: Element): boolean {
  const root = element.getRootNode();
  if (!(root instanceof ShadowRoot)) return false;
  return root.host.localName === 'str-render' || isDrawnByManifest(root.host);
}
