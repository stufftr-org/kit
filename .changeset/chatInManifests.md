---
"@stufftr/chat": minor
"@stufftr/ui": minor
"@stufftr/local": minor
"@stufftr/map": minor
"@stufftr/web": minor
"@stufftr/render": minor
"@stufftr/plugins": minor
"@stufftr/json-render-lit": minor
"@stufftr/plugin-profile": minor
"@stufftr/cdn": minor
---

A manifest can place chats (`StrChatPanel`, `StrChat`), "On this device" (`StrPostLocal`), the map's settings (`StrMapSettings`) and an app's menu (`StrAppNav`). `<str-app-nav>`'s box only filters the menu; its "New" finds people, and manifests when `manifestMenuSearch` is registered. `peopleMenuSearch` is gone.

A component can mark a prop as private (`[PRIVATE]: true`, `x-private` in its contract): the state path bound to it gives its value to such props only, and `true` to everything else in the manifest. `StrAppNav`, `StrChat` and `StrDashboard` use it.

`<str-people-search>` is gone: use `<str-search-box>` of `@stufftr/ui` with `peopleSearch()` of `@stufftr/plugin-profile` in `searches`, and `str-search-pick` instead of `str-person-pick` (the public key is `detail.result.id`).

`keepState`, `persistKey` and `pageKeepTarget` moved from `@stufftr/render/persist` to `@stufftr/local`, where any component's state can be kept with them; `pageKeepTarget` takes the space, not the host. `COMMUNITY_PERSIST_TARGET` is `COMMUNITY_KEEPER` there.
