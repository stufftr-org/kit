---
"@stufftr/manifest": minor
"@stufftr/render": minor
"@stufftr/web": patch
"@stufftr/plugin-spec": patch
---

A feed of a post type written inside a page (`"postType": "<page address>#<element id>"`) asks for the kinds that type publishes, not only for notes. `fetchManifestByATag` and `fetchManifestForEvent` find such post types too, so posts of them queued to be signed later can be published. `postTypePart`, `inlineParts`, `inlinePostTypes`, `partAsManifest` and `withPartPublished` moved: import them from `@stufftr/manifest/postTypePart` instead of `@stufftr/render/postTypePart`.
