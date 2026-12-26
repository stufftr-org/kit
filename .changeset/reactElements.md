---
"@stufftr/ai": minor
"@stufftr/article": minor
"@stufftr/calendar": minor
"@stufftr/chat": minor
"@stufftr/embed": minor
"@stufftr/list": minor
"@stufftr/local": minor
"@stufftr/plugin-date": minor
"@stufftr/plugin-geo": minor
"@stufftr/plugin-group": minor
"@stufftr/plugin-hashtag": minor
"@stufftr/plugin-links": minor
"@stufftr/plugin-markdown": minor
"@stufftr/plugin-media": minor
"@stufftr/plugin-payment": minor
"@stufftr/plugin-profile": minor
"@stufftr/plugin-qr": minor
"@stufftr/plugin-reference": minor
"@stufftr/plugin-spec": minor
"@stufftr/plugin-stars": minor
"@stufftr/plugin-venue": minor
"@stufftr/plugin-wiki-entity": minor
"@stufftr/pwa": minor
"@stufftr/react": minor
"@stufftr/ui": minor
"@stufftr/web": minor
"@stufftr/wiki": minor
---

React components for every element people place (#824): each package has them in its own `/react` entry (`StrAgenda` in `@stufftr/calendar/react`, `StrStarsInput` and `StrStarsView` in `@stufftr/plugin-stars/react`, …), those of `@stufftr/ui` and `@stufftr/web` are in `@stufftr/react`.

Changed: `NostrChat`, `NostrChatList` and `NostrChatPanel` of `@stufftr/chat/react` are now `StrChat`, `StrChatList` and `StrChatPanel`, and their `on…` props get the DOM event (the conversation is its `detail`). `strComponent` moved from `@stufftr/react/str-component` to `@stufftr/ui/react` and takes a loader, not a component id; `@stufftr/react` still exports it. `StrButton` has `onPress`.
