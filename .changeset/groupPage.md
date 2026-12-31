---
"@stufftr/chat": patch
"@stufftr/web": patch
"@stufftr/plugins": patch
"@stufftr/render": patch
---

A private group can have a manifest of its own: "Manifest of the group" in the chat's Details sets it, and every member's menu shows the group as that page with the chat in it. The page runs in the group's private space. In a manifest, bind `StrAppNav`'s new `space` to the state, and give it to `StrDashboard`'s `space`. For an app's own UI: `groupPages` and `maySetPage`; a component of the menu gives pages of its entries with `MenuSource.pages`.
