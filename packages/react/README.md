# @stufftr/react

stufftr for React: components for post forms, posts and feeds, and hooks to sign in, read and publish.
The components wrap the web components of [`@stufftr/web`](https://github.com/stufftr-org/kit/blob/main/packages/web/README.md), so they look and work the same.

```bash
npm install @stufftr/react
```

React 18 or 19.

## Components

<!-- #region components -->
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
| `StrButton`, `StrDialog`, `StrTabs`, `StrGrid`, `StrMenu`, `StrDatePicker`, … | Pieces of [`@stufftr/ui`](https://github.com/stufftr-org/kit/blob/main/packages/ui/README.md) |

Each component's code loads when it is first shown, so a page downloads only what it uses.
With Vite, webpack and Next.js the main entry is enough for that.
esbuild keeps more of it; there, use the entry each component has of its own: `@stufftr/react/post`, `/feed`, `/outbox`, `/button`, `/date-picker` and so on (the element's name without `str-`).
Importing the package doesn't register `<str-…>` elements for your own markup; import those from [`@stufftr/web`](https://github.com/stufftr-org/kit/blob/main/packages/web/README.md).

They take the elements' properties as props and their events as `on…` props; `ref` is the element (its methods, such as a feed's `refresh`, are there once it has loaded).

Other packages have theirs in a `/react` entry of their own, listed in their READMEs and made the same way ([Wrappers](#wrappers)): `StrAgenda` in `@stufftr/calendar/react`, `StrChatPanel` in `@stufftr/chat/react`, `StrMap` in `@stufftr/map/react`, `StrWikiPage` in `@stufftr/wiki/react`, and each field's input and view, e.g. `StrStarsInput` and `StrStarsView` in `@stufftr/plugin-stars/react`.
In a post you don't place fields yourself: a field loads when a post type uses it, once its stub is imported, e.g. `import '@stufftr/plugin-stars/stub'`.

### Wrappers

`StrPost` wraps `<str-post>` (`@stufftr/web/render`): a post composed, edited or shown with its card, with the element's properties as props (`mode`, `postType`, `event`, `values`, `replyTo`, `format`, `space`, `schedule`, `drafts`, `draftId`, `uploadLater`, `interactionEvents`, `editable`, `hideParts`, `thread`, …) and its events as `onPublished`, `onQueued`, `onStatus`, `onEditRequest`, `onSuggestions` and `onStateChange` (each gets the DOM event). A prop left out on a later render gets the element's own value back: its class's default, as in `<str-render>` (`@stufftr/web/element-props`).

```tsx
import { StrPost } from "@stufftr/react";

<StrPost mode="compose" postType="30078:<pubkey>:stufftr:venue-review" onPublished={(e) => console.log(e.detail.events)} />
<StrPost mode="view" event={event} interactionEvents={replies} editable />
```

The others are made the same way.
A wrapper loads its element on first use, sets its props as the element's properties (objects and arrays too), and keeps `className`, `slot`, `id`, `style` and `children` as React's.
Where an element's event has data, it is in `event.detail`.

| Component | Element | Does | Events |
| --- | --- | --- | --- |
| `StrAccountSwitcher` | `<str-account-switcher>` | The active account, and a list to switch between them | `onSelect`, `onAdd`, `onRemove` |
| `StrActivity` | `<str-activity>` | What is being signed, uploaded and published |  |
| `StrAggregate` | `<str-aggregate>` | Numbers over posts, e.g. an average rating | `onChange` |
| `StrAppNav` | `<str-app-nav>` | An app’s menu, made from its manifests | `onOpen`, `onSelect`, `onFold`, `onAction`, `onPin`, `onFound` |
| `StrButton` | `<str-button>` | A button (`label`, `icon`, `variant`) | `onPress` |
| `StrChoiceList` | `<str-choice-list>` | One of a few options, each with a description | `onChange` |
| `StrCombo` | `<str-combo>` | A choice from a list, one or several | `onChange` |
| `StrConfirmDialog` | `<str-confirm-dialog>` | Asks before an action | `onConfirm`, `onCancel` |
| `StrCopy` | `<str-copy>` | A button that copies text and says so | `onCopied` |
| `StrDashboard` | `<str-dashboard>` | A page made from a manifest | `onStateChange` |
| `StrDatePicker` | `<str-date-picker>` | A date field with a calendar | `onChange` |
| `StrDialog` | `<str-dialog>` | A dialog with a title, Close and its children | `onClose` |
| `StrDialogButton` | `<str-dialog-button>` | A button that opens its children in a dialog | `onOpen`, `onClose` |
| `StrDisclosure` | `<str-disclosure>` | Its children behind a header that opens and closes them | `onToggle` |
| `StrDrawer` | `<str-drawer>` | A menu that slides in from a side | `onToggle`, `onSelect` |
| `StrDropZone` | `<str-drop-zone>` | Takes files dropped on its children | `onFiles`, `onChoose` |
| `StrDryRunPublish` | `<str-dry-run-publish>` | Publishes what test mode kept back | `onPublished` |
| `StrEventData` | `<str-event-data>` | A Nostr event’s data: facts, tags and JSON |  |
| `StrGallery` | `<str-post-gallery>` | A feed as its posts’ photos and videos |  |
| `StrGrid` | `<str-grid>` | Its children side by side in responsive columns |  |
| `StrKeepPrompt` | `<str-keep-prompt>` | Asks before values first leave this device | `onAnswer` |
| `StrKeptData` | `<str-kept-data>` | Where the user keeps their data: `items`, a switch each; `onChange` gets `{ key, on }` | `onChange` |
| `StrLightbox` | `<str-lightbox>` | Photos and videos large, one at a time |  |
| `StrListFilters` | `<str-list-filters>` | A feed’s filters | `onChange` |
| `StrMenu` | `<str-section-menu>` | Its `StrSection` children as a menu beside them, one shown at a time | `onSelect` |
| `StrMenuButton` | `<str-menu-button>` | A ⋯ button that opens a menu of `items` or its children | `onOpen`, `onSelect` |
| `StrNotice` | `<str-notice>` | Something the reader should know, which they can hide | `onHide` |
| `StrPopoverPanel` | `<str-popover-panel>` | A panel beside its button | `onClose` |
| `StrPost` | `<str-post>` | A post: composed, edited or shown, with its card in view mode. `onStateChange` gets its values as they're typed | `onPublished`, `onQueued`, `onStatus`, `onEditRequest`, `onSuggestions`, `onStateChange` |
| `StrPostAddress` | `<str-post-address>` | One event by its address or id, shown by its kind |  |
| `StrPostFields` | `<str-post-fields>` | A manifest’s fields as a form that doesn’t publish | `onChange` |
| `StrPostMenu` | `<str-post-menu>` | A post’s ⋯ menu | `onDeleted` |
| `StrPromptDialog` | `<str-prompt-dialog>` | Asks for one value | `onSubmit`, `onCancel` |
| `StrRemovableChip` | `<str-removable-chip>` | A chip the reader can remove | `onRemove` |
| `StrRender` | `<str-render>` | Draws a json-render spec with the registered components | `onStateChange` |
| `StrReorder` | `<str-reorder>` | Moves one item of a list up or down, or removes it | `onMove`, `onRemove` |
| `StrSearchBox` | `<str-search-box>` | A field that finds things as you type, with the searches it is given | `onPick` |
| `StrSearchList` | `<str-search-list>` | The results of a search, under its text field | `onPick`, `onClose` |
| `StrSection` | `<str-section>` | A part of the page (`label`, `icon`; its `id` the anchor): a tab, a menu entry or a heading |  |
| `StrSegmented` | `<str-segmented>` | One of a few options as a row of buttons | `onChange` |
| `StrSnackbar` | `<str-snackbar>` | A short message at the bottom of the screen, with an action | `onAction`, `onDismiss` |
| `StrSplit` | `<str-split>` | Two parts side by side, the user moves the border | `onResize`, `onCollapse` |
| `StrSplitButton` | `<str-split-button>` | An action with its options in a menu | `onPress` |
| `StrTabs` | `<str-tabs>` | Tabs: its `StrSection` children, one shown at a time | `onSelect` |
| `StrThemeEditor` | `<str-theme-editor>` | Edits a theme (`StrTheme`; `mode`, `apply`, `keep`, `keepKey` as the element's); `onThemeChange` gets each change (`detail.theme`), `onLooksChange` the looks added from pages (`looks`, `detail.looks`), `onKeepError` a failure to keep it (`detail.error`) | `onThemeChange`, `onLooksChange`, `onKeepError` |
| `StrTickList` | `<str-tick-list>` | Several of a few options | `onChange` |
| `StrTree` | `<str-tree>` | Items in a tree, one picked | `onSelect`, `onFold`, `onAdd`, `onAction` |
| `StrKeptPlace`, `StrKeptSettings` | | From [`@stufftr/local/react`](https://github.com/stufftr-org/kit/blob/main/packages/local/README.md#react) | |
| `StrSpecEditor` | | From [`@stufftr/plugin-spec/react`](https://github.com/stufftr-org/kit/blob/main/packages/plugin-spec/README.md#react) | `onSpecChange`, `onSpecViewChange` |

For your own custom element, `strComponent(tagName, load, events)` (`@stufftr/ui/react`) makes one: `load` imports the module that defines it, `events` names its `on…` props.

### `NostrPostFeed`

With `onEditRequest`, its Edit button calls it instead of opening the inline editor:

```tsx
import { NostrPostFeed } from "@stufftr/react";

function EditableFeed({ pubkey }: { pubkey: string }) {
  const handleEdit = (event, dTag) => {
    console.log("Edit requested:", event.id, dTag);
    // Open your own editor here; the inline composer is suppressed when
    // onEditRequest is provided.
  };

  return (
    <NostrPostFeed
      authors={[pubkey]}
      kinds={[30023]}
      limit={20}
      editable
      onEditRequest={handleEdit}
    />
  );
}
```

### `NostrPostOutbox`

React wrapper for `<str-post-outbox>` (`@stufftr/local/web`): posts not published yet (drafts, timed posts, photos to upload later), kept in this browser.
Props: `outbox?`, `pubkey?` (default the signer's), `messages?`, `onEdit?(item)` (a draft to edit: `openDraft(item)` gives its `manifest`/`manifestRef`, `prefill`, `dTag` and `draftId`, for a `StrPost`'s `postType`, `values`, `dTag` and `draftId`), `dark?`.

<!-- #endregion components -->

## Hooks (`/hooks`)

<!-- #region hooks -->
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
| `useNostrEvents(options)` | `events`, `isLoading`, `error`, `refetch()`, `addEvent()`. Loads again when an option changes; lists (`kinds`, default `[1]`, `authors`, `relays`) count as changed when what is in them does, so they can be written inline |
| `useNostrPublish(options)` | `publish(values)` for a post type, `publishContent(text)` for a note, `isPublishing`, `error` |

The main entry also exports the functions of [`@stufftr/signer`](https://github.com/stufftr-org/kit/blob/main/packages/signer/README.md) that apps need most, such as `fetchEvents`, `signAndPublish` and `fetchProfile`.

### `useNostrPublish`

Publish a post of a manifest the way `<str-post>` does (`publishPost` of `@stufftr/posts`): the values checked, mapped into events under the post's d tag (an edit's `dTag`, else its template's), with the plugins' tags, within the post's `output` and the kind publishers' checks, the manifest's actions, then the signer.

Options: `publishPost`'s request without `post` and `values` (`dTag`, `format`, `manifestRef`, `extraTags`, `replyTo`, `output`, `confirmUnchecked`, …), and:

```typescript
{
  manifest?: NostrPostManifest;          // Default STANDARD_KIND1_POST_MANIFEST
  relays?: string[];                     // Relay URLs
  onSuccess?: (events: SignedEvent[]) => void;
  onError?: (error: Error) => void;
}
```

It returns:

```typescript
{
  // `more` overrides the options for this post (e.g. `dTag` of the post being edited)
  publish: (formData: Record<string, unknown>, more?: NostrPublishRequest) => Promise<SignedEvent[]>;
  publishContent: (content: string) => Promise<SignedEvent>; // Simple Kind 1
  isPublishing: boolean;
  error: string | null;
  refusal: PublishRefusal | null; // Field errors by id, and one for the post
}
```

A refused post throws an `Error` whose `refusal` holds the refusal (`refusalMessage(refusal)` is its message).

```tsx
import { useNostrPublish } from "@stufftr/react";

function CustomPublisher() {
  const { publish, isPublishing } = useNostrPublish({
    relays: ["wss://relay.damus.io", "wss://relay.primal.net"],
    onSuccess: () => alert("Published!"),
    onError: (err) => alert(`Error: ${err.message}`),
  });

  const handleSubmit = async (formData) => {
    await publish(formData);
  };

  return <button disabled={isPublishing}>Publish</button>;
}
```
<!-- #endregion hooks -->
