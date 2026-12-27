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
Which chat or manifest is open is [private](/reference/manifest.md#private-values): the rest of the manifest only sees that something is.

## Saved manifests

`StrAppNav` also shows the manifests in the reader's private lists, and those their groups share, with the group's name.
One that was found in "New" stays in the menu until the page is left; "Save for me" in its "⋯" menu adds it to the private list "My manifests", "Remove" takes it out.
Private lists are only on the reader's devices, synced once sync is on (`startEvolustrSync`, or `openOwnSpace` without it; see [lists](https://github.com/stufftr-org/kit/blob/main/packages/list/README.md#who-sees-a-list)).
A list holds the manifest's address, so its author's updates arrive, and it is gone when they delete it.
`"saved": false` leaves them out; for `<str-app-nav>` itself set `saved` and load `@stufftr/list/components` (in `split/dashboard.js` already).

A list shows the same with `from`, e.g. what the reader saved:

```json
{
  "type": "StrFeed",
  "props": {
    "kinds": [30078],
    "tags": { "l": ["manifest", "dashboard"] },
    "from": ["private"]
  }
}
```

## Chats in the menu

Load `split/chat.js` too, and add a page whose section places the chat list (`StrChatList`).
The user's chats show there, and "New" beside the search starts one:

```js
nav.entryProps = { 'str-chat-list': { chat } }; // your chat; without it, the signed-in user's
```

A chat that is picked is `item` in `str-menu-open`. `chatEntryTarget(item)` gives its `conversation` and, for a thread, `thread`, for `<str-chat>`.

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
