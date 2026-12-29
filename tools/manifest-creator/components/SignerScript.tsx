'use client';

/**
 * nostr-shard-signer sign-in, loaded after hydration (it injects its widget into the DOM).
 * Without a client ID: Nostr-only sign-in (extension, NIP-46 bunker). Set
 * NEXT_PUBLIC_WEB3AUTH_CLIENT_ID to add Google/Apple/X:
 * https://saintego.github.io/nostr-shard-signer/portal/
 */

import { setSignerColorScheme } from '@stufftr/ui/browser';
import Script from 'next/script';
import { keptColorScheme } from './ThemeSwitch';

export function SignerScript() {
  return (
    <Script
      src="https://signer.shardsigner.com/nostr-bridge.js"
      // The signer asks these together with its first question
      data-permissions="posting,lists,uploads"
      data-client-id={process.env.NEXT_PUBLIC_WEB3AUTH_CLIENT_ID ?? ''}
      strategy="afterInteractive"
      // The kept theme's light or dark: the header's editor applied it before this script was there
      onReady={() => void keptColorScheme().then(setSignerColorScheme)}
    />
  );
}
