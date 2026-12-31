# An app's menu

`<str-app-nav>` is the menu of an app made of pages.
You give it the pages' manifests, and their sections (`StrSection`) become its entries: a page that gets a section gets a line in the menu.

<AppMenuExample />

```html
<str-app-nav id="nav"></str-app-nav>
<str-dashboard id="page"></str-dashboard>
<script type="module">
  import 'https://stufftr.org/kit/split/dashboard.js';

  const nav = document.getElementById('nav');
  const page = document.getElementById('page');
  nav.pages = [
    { id: 'gigs', icon: '🎸', manifest: gigsManifest },
    { id: 'beer', icon: '🍺', src: '30078:<pubkey>:stufftr:beer' },
  ];
  nav.addEventListener('str-menu-open', ({ detail }) => {
    const { manifest, src } = nav.pages.find((p) => p.id === detail.page);
    Object.assign(page, { manifest, src: src ?? '', section: detail.section ?? [] });
    nav.selected = detail;
  });
</script>
```

## In a manifest

The whole app can be a manifest: the menu writes what is open to the state, and a chat and a page beside it show it.

<<< ../components/examples/StrAppNav.json

On a phone (`/host/screen/width`) one side shows at a time: the menu, or what is open with a Back button.
`space` is the private space a [group's manifest](#a-group-s-own-manifest) runs in; without it in the state, that page opens without the group's values.
Which chat or manifest is open is [private](/reference/manifest.md#private-values): the rest of the manifest only sees that something is.

`fill` makes the split as high as the screen, each side scrolling by itself. Below a bar of your own, say how high in CSS: `--str-fill-height: calc(100dvh - 3rem)`.

### What is open, in the address

An app can keep what is open in the page's address (`#chat=…`, `#manifest=…&section=…`): Back, a reload and links to it work.
Only the app does this, not the manifest, as the address belongs to the whole page:

```js
import { registerAddressKeeper } from 'https://stufftr.org/kit/split/dashboard.js';

registerAddressKeeper();
page.persist = { '/chat': 'address', '/manifest': 'address', '/section': 'address', '/openPost': 'address' };
page.manifest = app;
```

To open something from elsewhere (a notification), change the address: `location.hash = 'manifest=30078:…'`.
[app.stufftr.org](https://app.stufftr.org) is made this way ([its code](https://github.com/stufftr-org/app)).

### The reader's own manifests

A manifest found in "New" has "Add to the menu" in its "⋯" menu; an added one has "Remove from the menu".
`added` holds their addresses, a value of the page like the pins.
To keep them, name it in the manifest's [`persist`](/reference/manifest#keeping-state-persist): `private` is on this device, and on all the reader's devices once sync is on:

```json
"persist": { "/added": "private", "/pinned": "private" }
```

An address stays the same when the author publishes a new version, so updates arrive.

### Pinned posts

Any post can stand under "Pinned", such as the reader's own list of bands during a festival.
Bind `post` and show it with a `StrPost`, as the example above does (at a path of its own, not `/post`, where a post's own values are); then posts have "Pin to the menu" in their "⋯" menu.
The reader names the pin and says how long it stays: until they unpin it, for a week, or until the event the post is about is over.
It is kept in `pinned` beside the other pins:

```json
["[\"30078:<pubkey>:stufftr:zine\",\"gigs\"]", { "post": "30078:<pubkey>:stufftr:picks", "label": "My picks", "until": 1783900800 }]
```

### From JSON or a file

"New" also has "From JSON or a file": paste a manifest, e.g. one an AI wrote, or load it from a file.
"Save draft" opens it. Only you have a draft, on your devices; it is found in "New", can be added to the menu, and stays at the same address when you publish it.

## Chats in the menu

Load `split/chat.js` too, and add a page whose section places the chat list (`StrChatList`).
The user's chats show there, and "New" beside the search starts one:

```js
nav.entryProps = { 'str-chat-list': { chat } }; // your chat; without it, the signed-in user's
```

A chat that is picked is `item` in `str-menu-open`. `chatEntryTarget(item)` gives its `conversation` and, for a thread, `thread`, for `<str-chat>`.

### A group's own manifest

A private group can have a manifest, e.g. its plans or its shopping list: "Manifest of the group" in the chat's Details (Marmot and NIP-17 groups).
An admin sets it, in a group without admins any member, and every member gets it: the menu then shows the group once, as that manifest with its sections and the chat in it.
It runs in the group's [private space](https://github.com/stufftr-org/kit/blob/main/packages/chat/README.md#private-posts-of-a-group), so its `community` values and posts are the group's.

The manifest can be:

- **published:** anybody can open it, only the group knows that it is theirs.
- **only the group's:** pick one of your drafts and press "Give it to this group only". The members get it with the group's storage, up to about 60 KB. When you change the draft, the same place offers to give the group the changes. The post types it names have to be published or be in it. A public post made with it doesn't name it, and somebody who leaves the group keeps the copy they have.

In `str-menu-open` such a manifest has no entry in `pages`, so `detail` brings its address and space, for `<str-dashboard>`: `{ page, src, space, section?, item? }`. With `item`, its chat was picked.

## Only chats

`<str-chat-list>`, and so `<str-chat-panel>`, is this menu in its flat form, with the chats as its only page.
It needs no manifest, and the code that reads them isn't loaded:

```js
nav.flat = true;
nav.pages = [{ id: 'chats', label: 'Chats', entries: ['str-chat-list'] }];
```

## Entries of your own components

A component can show its own entries where a section places it.
It gives plain data, and the menu draws it, folds it, searches it and counts it:

```js
registerMenuEntries({
  id: 'my-tasks', // `StrMyTasks` in a manifest
  source: () => ({
    entries: () => [
      // A row: with a second line, a time and something to count
      { id: 'a', label: 'Swap', detail: 'Waits for you', time: 1766600000, count: 1,
        actions: [{ id: 'stop', label: 'Stop' }] },
      // With children, a tree
      { id: 'done', label: 'Done', group: true, folded: true,
        children: [{ id: 'b', label: 'Import' }] },
    ],
    subscribe: (listener) => tasks.onChange(listener), // returns the function that stops it
    set: () => {}, // what the app sets for it in `entryProps`
    act: (id, action) => tasks.run(id, action), // its "⋯" menu; true when done
  }),
});
```

Each entry has its own "⋯" items, so a group can offer something else than what is in it.
An entry with `pinned: true` also shows at the menu's top.

## Search

The box filters the menu.
"New" finds what isn't in it yet: people, where the chats are in the menu, and manifests, with their search registered (`StrAppNav` registers it itself).
A person starts a chat, a manifest opens beside the menu, and a button there starts a group or community or opens an invite link:

```js
registerMenuSearch(manifestMenuSearch());
nav.addEventListener('str-menu-found', ({ detail }) => open(detail.result.id));
```

Pins, folded entries and the app's own actions: see [`@stufftr/web`](https://github.com/stufftr-org/kit/blob/main/packages/web/README.md).
