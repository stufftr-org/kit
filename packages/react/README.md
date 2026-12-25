# @stufftr/react

stufftr for React: components for post forms, posts and feeds, and hooks to sign in, read and publish.
The components wrap the web components of [`@stufftr/web`](../web/README.md), so they look and work the same.

```bash
npm install @stufftr/react
```

React 18 or 19.

## Components

```tsx
import { NostrPostFeed, StrPost } from '@stufftr/react';
import { createRoot } from 'react-dom/client';

const App = () => (
  <main>
    <StrPost mode="compose" onPublished={(event) => console.log(event.detail.events)} />
    <NostrPostFeed kinds={[1]} limit={20} />
  </main>
);

createRoot(document.getElementById('root') as HTMLElement).render(<App />);
```

In Next.js, put them in a file with `'use client'`.

| Component | Shows |
| --- | --- |
| `StrPost` | A post, or with `mode="compose"` the form to write one; `postType` names its type |
| `NostrPostFeed` | Posts from relays, by `kinds`, `authors`, `tagFilters`, … |
| `NostrPostOutbox` | Posts waiting to be sent, and drafts |
| `StrDashboard`, `StrAggregate`, `StrRender` | Pages and summaries made of post types |
| `StrButton`, `StrTabs`, `StrGrid`, `StrMenu`, `StrDatePicker`, … | Pieces of [`@stufftr/ui`](../ui/README.md) |

Each component's code loads when it is first shown, so a page downloads only what it uses.
With Vite, webpack and Next.js the main entry is enough for that.
esbuild keeps more of it; there, use the entry each component has of its own: `@stufftr/react/post`, `/feed`, `/outbox`, `/button`, `/date-picker` and so on (the element's name without `str-`).
Importing the package doesn't register `<str-…>` elements for your own markup; import those from [`@stufftr/web`](../web/README.md).

They take the elements' properties as props and their events as `on…` props; `ref` is the element (its methods, such as a feed's `refresh`, are there once it has loaded).
`strComponent()` makes such a component from any registered stufftr element.

A field of another package (a map, stars, a date) loads when a post type uses it, once its stub is imported, e.g. `import '@stufftr/plugin-stars/stub'`.

## Hooks (`/hooks`)

Also exported by the main entry.

```tsx
import { useNostrAuth, useNostrPublish } from '@stufftr/react';
import { createRoot } from 'react-dom/client';

function Hello() {
  const { pubkey, login, isLoading } = useNostrAuth();
  const { publishContent, isPublishing, error } = useNostrPublish();

  if (isLoading) return <p>Loading…</p>;
  if (!pubkey) return <button onClick={login}>Sign in</button>;
  return (
    <>
      <button disabled={isPublishing} onClick={() => publishContent('Hello Nostr')}>
        Say hello
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(<Hello />);
```

| Hook | Gives |
| --- | --- |
| `useNostrAuth()` | `pubkey`, `isLoggedIn`, `isLoading`, `error`, `login()`, `logout()`, `checkAuth()`. Signs in with the page's signer (`window.nostr`) |
| `useNostrEvents(options)` | `events`, `isLoading`, `error`, `refetch()`, `addEvent()`. Always give `kinds`, and give all lists (`kinds`, `authors`, `relays`) as constants or from `useMemo`: a new list on each render loads again, without end |
| `useNostrPublish(options)` | `publish(values)` for a post type, `publishContent(text)` for a note, `isPublishing`, `error` |

The main entry also exports the functions of [`@stufftr/signer`](../signer/README.md) that apps need most, such as `fetchEvents`, `signAndPublish` and `fetchProfile`.
