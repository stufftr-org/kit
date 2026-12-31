# A store of pages and post types

A page that lists the pages and post types people published, each with its reviews.
It is a manifest like any other, so you can change it, or make one for your own community.
The three are in [`tools/manifest-creator/lib/manifests`](https://github.com/stufftr-org/kit/tree/main/tools/manifest-creator/lib/manifests); [the manifest creator](https://stufftr.org/kit/manifest-creator/) opens their JSON.

| Manifest | What it is |
| --- | --- |
| `manifest-store-v1` | The page: a list of published manifests |
| `manifest-page-v1` | One of them: its description, "Open", "Write a review" and its reviews |
| `manifest-review-v1` | A review: stars and a text. It is a [review other apps read](/guide/reviews.md) (kind 34259) |

## The list

A published manifest is an event of kind 30078 with a label that says so.
`manifest` draws each with `manifest-page-v1`, and `itemHeight` shows them as boxes; a press opens one.
"+ Filter" narrows the list, for example by a topic.

<!--@manifest: manifestStoreV1#list-->

To show only your community's, add `authors` to the filter.

## One of them

Its fields read the manifest's JSON, and its reviews are a list of what links it:

<!--@manifest: manifestPageV1#name,reviews,add-->

"Open" shows beside the author where the app says how it opens a manifest (`registerManifestOpener`). There it can be tried, and [added to the menu](/guide/app-menu.md#the-reader-s-own-manifests).

## A review

"Write a review" fills in what it is about. The field isn't shown (`visible: false`), but it is published.

<!--@manifest: manifestReviewV1#about-->

There is one review per person and manifest: the reviewed address is in the review's `d` tag, so a second one replaces the first.

<!--@manifest: manifestReviewV1#@post.props-->

There is no overall score, as anyone can write reviews under many names.

Name the three by their addresses (`30078:<pubkey>:stufftr:manifest-page-v1`) when you publish them: by the id alone, another author's may be found.
