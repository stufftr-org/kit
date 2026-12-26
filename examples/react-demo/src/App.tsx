import '@stufftr/chat-marmot/register';
import { StrChatPanel } from '@stufftr/chat/react';
import { NostrPostFeed, type NostrPostFeedRef, StrPost, useNostrAuth } from '@stufftr/react';
import { useEffect, useRef, useState } from 'react';
import { OtherPackages } from './OtherPackages';

const styles = {
  container: {
    maxWidth: 600,
    margin: '0 auto',
    padding: 20,
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  title: {
    margin: 0,
    fontSize: 24,
  },
  loginBtn: {
    padding: '8px 16px',
    borderRadius: 8,
    border: 'none',
    background: '#6366f1',
    color: 'white',
    cursor: 'pointer',
    fontSize: 14,
  },
  userInfo: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
  },
  pubkey: {
    fontSize: 12,
    opacity: 0.7,
    fontFamily: 'monospace',
  },
  section: {
    marginTop: 32,
  },
  chat: {
    height: 500,
  },
  sectionTitle: {
    fontSize: 18,
    marginBottom: 16,
  },
};

export default function App() {
  const { pubkey, isLoggedIn, isLoading, checkAuth, logout } = useNostrAuth();
  const feedRef = useRef<NostrPostFeedRef>(null);
  const [isDark, setIsDark] = useState(false);

  // Detect dark mode from system preferences
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    setIsDark(mediaQuery.matches);

    const handler = (e: MediaQueryListEvent) => setIsDark(e.matches);
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  // Sign-in/out via nostr-shard-signer (replays the current state on subscribe)
  useEffect(
    () =>
      window.NostrBridge?.onAuthChange(({ loggedIn }) => {
        if (loggedIn) checkAuth();
        else logout();
      }),
    [checkAuth, logout]
  );

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <h1 style={styles.title}>@stufftr/react</h1>
        {isLoading ? (
          <span>Loading...</span>
        ) : isLoggedIn ? (
          <div style={styles.userInfo}>
            <span style={styles.pubkey}>{pubkey?.slice(0, 12)}...</span>
            <button
              type="button"
              style={styles.loginBtn}
              onClick={() => window.NostrBridge?.logout()}
            >
              Logout
            </button>
          </div>
        ) : (
          <button
            type="button"
            style={styles.loginBtn}
            onClick={() => window.NostrBridge?.login().catch(console.error)}
          >
            Login with Nostr
          </button>
        )}
      </header>
      {/* A post to compose (StrPost) - with no post type, a kind 1 note */}
      <StrPost
        className={isDark ? 'dark' : ''}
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

      {/* Chat - private chats of the signed-in user; Marmot (MLS) groups load when it opens */}
      {pubkey && (
        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>Your Chats</h2>
          <div style={styles.chat} className={isDark ? 'dark' : ''}>
            <StrChatPanel layout="stacked" />
          </div>
        </div>
      )}

      <div style={styles.section} className={isDark ? 'dark' : ''}>
        <h2 style={styles.sectionTitle}>From other packages</h2>
        <OtherPackages />
      </div>

      {/* Feed - shows user's posts */}
      {pubkey && (
        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>Your Posts</h2>
          {/* Use pubkey as key to ensure feed persists across re-renders */}
          <NostrPostFeed
            key={pubkey}
            ref={feedRef}
            authors={[pubkey]}
            kinds={[1]}
            limit={10}
            dark={isDark}
          />
        </div>
      )}
    </div>
  );
}
