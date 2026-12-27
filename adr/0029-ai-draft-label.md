# ADR-0029: Posts drafted with AI say so, with a label

- **Status:** Accepted (Jan, 2026-12-27)
- **Date:** 2026-12-27
- **Issues:** #509, #347

## Context

"Fill with AI" and "Enhance with AI" write parts of posts and wiki pages, which their author checks and signs.
Readers and other clients can't tell such a page from one a person wrote.
Published events stay, so the format is costly to change.

## Decision

1. **The tags:** a NIP-32 label on the event itself, `["L", "stufftr.ai"]` and `["l", "ai-draft", "stufftr.ai"]`.
   Relays can be asked for it, and clients that know labels can show it.
2. **When:** a post whose form an AI filled in, in any part, whichever way the answer came (with a key, or pasted).
   Values taken from other people's versions of a page don't count.
   A new version of a labelled post keeps the label, as the AI's text is likely still in it.
3. **Shown** as "Drafted with AI, checked by the author", in the post's card and in a wiki page's heading.
4. **Which version of a wiki page readers see doesn't change:** the newest, unless it defers.
   Putting AI drafts below pages written by people would hide a good page behind a one-line one, so nobody would see what was added.
   An app that wants another order passes its own resolver, which can read the label (`isAiDraft`).

## Rejected

- A tag of our own (`["ai", "draft"]`): other clients don't know it, and relays index only one-letter tags.
- Naming the model or provider: it says nothing about whether the text is right, and tells which service the author uses.
- Marking each field: a reader can't use it, and the marks go stale with the next edit.

## Consequences

- Drafts, timed posts and posts waiting for uploads keep the label until they are published.
- An author can't turn the label off in the form.
