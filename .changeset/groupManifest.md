---
"@stufftr/chat": patch
"@stufftr/web": patch
"@stufftr/plugins": patch
"@stufftr/render": patch
---

A private group can have a manifest of its own: "Manifest of the group" in the chat's Details sets it, and every member's menu shows the group as that manifest with the chat in it. It runs in the group's private space. In a manifest, bind `StrAppNav`'s new `space` to the state, and give it to `StrDashboard`'s `space`. For an app's own UI: `chatManifests` and `maySetManifest`; a component of the menu gives manifests of its entries with `MenuSource.manifests`.
