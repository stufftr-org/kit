import type { Metadata } from 'next';
import Script from 'next/script';
import '@stufftr/ui/ui.css';
import '../../shared/examplePage.css';
import { ExampleHeader } from './ExampleHeader';

export const metadata: Metadata = {
  title: 'Next.js example',
  description: 'Demo of stufftr React components with Next.js App Router',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="str-app example">
        <ExampleHeader />
        {/* nostr-shard-signer sign-in, loaded after hydration (it injects its widget into the DOM).
            Without a client ID: Nostr-only sign-in (extension, NIP-46 bunker). Set
            NEXT_PUBLIC_WEB3AUTH_CLIENT_ID to add Google/Apple/X: https://saintego.github.io/nostr-shard-signer/portal/ */}
        <Script
          src="https://signer.shardsigner.com/nostr-bridge.js"
          // The signer asks these together with its first question
          data-permissions="posting,uploads,chats,marmot"
          data-client-id={process.env.NEXT_PUBLIC_WEB3AUTH_CLIENT_ID ?? ''}
          strategy="afterInteractive"
        />
        {children}
      </body>
    </html>
  );
}
