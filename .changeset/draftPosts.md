---
"@stufftr/web": minor
"@stufftr/posts": patch
"@stufftr/calendar": patch
"@stufftr/plugin-media": patch
"@stufftr/plugins": patch
"@stufftr/render": patch
"@stufftr/core": patch
"@stufftr/manifest": patch
"@stufftr/cdn": patch
---

Drafts show as posts: feeds and agendas show the reader's own drafts where the posts will be, with edit, publish (to everyone or a private space) and delete, and "My drafts" shows only them. "Save draft" is now offered in every form, replies too, and photos in such a form upload when the post is published; turn both off with `setComposerDefaults({ drafts: false })` or `drafts: false` on a form. A text field shows the photos linked in it below, each with a button that takes it out (`field-below`, a new place for field actions). `previewUrl` of `@stufftr/plugin-media/browser` is gone: `shownUrl` of `@stufftr/posts/browser` does it.
