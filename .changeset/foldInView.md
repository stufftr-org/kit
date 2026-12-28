---
"@stufftr/render": patch
"@stufftr/ui": patch
"@stufftr/web": patch
"@stufftr/cdn": patch
---

`<str-disclosure>` (`StrDisclosure`) can fold on a page being read: `fold-in="view"` (`foldIn` in a manifest), e.g. around a page's lists. Inside a post, `visible` may read what an element of the post writes (`$bindState`), so a list shows and loads only once it is opened.
