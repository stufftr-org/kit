/**
 * Gigs: concerts and parties on Nostr (NIP-52), a thin React app on stufftr's packages.
 * The packages' web entries define the custom elements it uses; the field plugins they don't
 * import are loaded on demand (`@stufftr/web`'s plugin autoload).
 */

import '@stufftr/ui/ui.css';
import '@stufftr/ui/web/copy';
import '@stufftr/ui/web/segmented';
import './gigs.css';
// "Fill with AI" in the forms' menus (its AIs: lib/aiProviders.ts)
import '@stufftr/ai/web';
import '@stufftr/web';
import '@stufftr/calendar/web';
import '@stufftr/web/render';
// What the post types' bodies place besides fields: lists, buttons, layout
import '@stufftr/web/components';
import '@stufftr/embed/web';
import '@stufftr/wiki/web';
import '@stufftr/plugin-wiki-entity/web';
import '@stufftr/plugin-links/web';
// Fields of the gigs manifests the web package doesn't register (it has the kind-1 note's)
import '@stufftr/plugin-group/stub';
import '@stufftr/plugin-markdown/stub';
import { onSignInNeeded } from '@stufftr/plugins/signIn';
import { setKnownPublicKey } from '@stufftr/signer';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { loadStore } from './lib/store';

// Sign-in: start the bridge here instead of relying on its script tag (init() is safe to call
// again). It installs window.nostr and its sign-in widget in the bottom-right corner
window.NostrBridge?.init({ layout: 'floating' }).catch((err: unknown) => {
  console.error('nostr-bridge: sign-in could not start', err);
});
// Who is signed in, for views that mark the user's own answers (RSVPs) without asking the signer
window.NostrBridge?.onAuthChange((state) => setKnownPublicKey(state.pubkey ?? undefined));
// An upload or a publish without a signed-in user opens the sign-in
onSignInNeeded(() => {
  window.NostrBridge?.login().catch((err: unknown) => console.error('nostr-bridge: sign-in', err));
});

const root = document.getElementById('root');
// The synced settings (AI keys, cities) are read before the pages render
await loadStore();
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}
