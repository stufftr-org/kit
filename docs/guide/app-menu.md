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

## Chats in the menu

Load `split/chat.js` too, and add a page whose section places the chat list (`StrChatList`).
The user's chats show there, with "New chat" beside the section's name:

```js
nav.entryProps = { 'str-chat-list': { chat } }; // your chat; without it, the signed-in user's
```

A chat that is picked is `item` in `str-menu-open`: its id, for `<str-chat conversation="…">`.

The parts are elements of their own, for a list you put together yourself: `<str-chat-rows>` (the entries), `<str-chat-new>` and `<str-chat-notices>`; see the [chat's README](https://github.com/stufftr-org/kit/blob/main/packages/chat/README.md).

## Only chats

`<str-chat-list>`, and so `<str-chat-panel>`, is this menu in its flat form, with the chats as its only page.
It needs no manifest, and the code that reads them isn't loaded:

```js
nav.flat = true;
nav.pages = [{ id: 'chats', label: 'Chats', entries: ['str-chat-list'] }];
```

## Entries of your own components

A component can show its own entries where a section places it:

```js
registerMenuEntries({
  id: 'my-list', // `StrMyList` in a manifest
  tagName: 'my-list-rows', // gets `selected` and `query`
  event: 'my-pick',
  picked: (detail) => detail.id,
});
```

## Search

The box filters the menu.
A search beyond it, such as `peopleMenuSearch()` or `manifestMenuSearch()`, is a button that runs only when pressed, because the text then goes to relays:

```js
registerMenuSearch(manifestMenuSearch());
nav.addEventListener('str-menu-found', ({ detail }) => open(detail.result.id));
```

Pins, folded entries and the app's own actions: see [`@stufftr/web`](https://github.com/stufftr-org/kit/blob/main/packages/web/README.md).
