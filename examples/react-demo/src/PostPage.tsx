'use client';

import '@stufftr/chat-marmot/register';
import { StrChatPanel } from '@stufftr/chat/react';
import { NostrPostFeed, type NostrPostFeedRef, StrPost, useNostrAuth } from '@stufftr/react';
import { type ReactNode, useEffect, useRef } from 'react';
import { OtherPackages } from './OtherPackages';

interface PostPageProps {
  title: string;
  intro: string;
  /** Beside the sign-in button */
  links?: ReactNode;
}

/** A post form, the signed-in user's chats and posts: the React and the Next.js example's page */
export function PostPage({ title, intro, links }: PostPageProps) {
  const { pubkey, isLoggedIn, isLoading, checkAuth, logout } = useNostrAuth();
  const feedRef = useRef<NostrPostFeedRef>(null);

  // Sign-in and sign-out of nostr-shard-signer. Where its script loads after the page (Next.js),
  // there is no NostrBridge yet: then its window event
  useEffect(() => {
    const show = (loggedIn: boolean) => (loggedIn ? checkAuth() : logout());
    if (window.NostrBridge) return window.NostrBridge.onAuthChange((state) => show(state.loggedIn));
    const onAuth = (e: WindowEventMap['nostr-bridge:auth']) => show(e.detail.loggedIn);
    window.addEventListener('nostr-bridge:auth', onAuth);
    return () => window.removeEventListener('nostr-bridge:auth', onAuth);
  }, [checkAuth, logout]);

  return (
    <main className="example-page">
      <h1>{title}</h1>
      <p className="example-intro">{intro}</p>
      <div className="str-toolbar">
        {isLoading ? (
          <span className="str-hint">Loading…</span>
        ) : isLoggedIn ? (
          <>
            <code>{pubkey?.slice(0, 12)}…</code>
            <button
              type="button"
              className="str-button str-tonal"
              onClick={() => window.NostrBridge?.logout()}
            >
              Sign out
            </button>
          </>
        ) : (
          <button
            type="button"
            className="str-button str-filled"
            onClick={() => window.NostrBridge?.login().catch(console.error)}
          >
            Sign in with Nostr
          </button>
        )}
        {links}
      </div>

      {/* A post to compose (StrPost) - with no post type, a kind 1 note */}
      <StrPost
        onPublished={async (e) => {
          const { events } = (e as CustomEvent<{ events: unknown[] }>).detail;
          console.log('Published events:', events);
          // Refresh the feed to show the new post
          if (feedRef.current?.refresh) {
            await feedRef.current.refresh();
          }
          alert(`Published ${events.length} event(s)!`);
        }}
      />

      <section>
        <h2>From other packages</h2>
        <OtherPackages />
      </section>

      {/* Chat - private chats of the signed-in user; Marmot (MLS) groups load when it opens */}
      {pubkey && (
        <section>
          <h2>Your Chats</h2>
          <div style={{ height: '32rem' }}>
            <StrChatPanel layout="stacked" />
          </div>
        </section>
      )}

      {/* Feed - shows user's posts */}
      {pubkey && (
        <section>
          <h2>Your Posts</h2>
          {/* Use pubkey as key to ensure feed persists across re-renders */}
          <NostrPostFeed key={pubkey} ref={feedRef} authors={[pubkey]} kinds={[1]} limit={10} />
        </section>
      )}
    </main>
  );
}
