---
"@stufftr/web": patch
"@stufftr/posts": patch
"@stufftr/render": patch
"@stufftr/cdn": patch
---

A composer's JSON mode loads files and opens what belongs to another post type in its own form: a manifest in the manifest editor, a post in the post type it names. A manifest can be used before it is published: "Save draft" keeps it, and it opens as a page and stays in the app menu like a published one. "New" in the app menu has "From JSON or a file". `manifestLink` and `readManifestLink` make and read a link that holds a manifest.
