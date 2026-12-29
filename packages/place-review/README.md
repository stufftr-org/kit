# @stufftr/place-review

Place reviews of other apps, read as [Marco](https://gitea.kosmos.org/raucao/marco) drafts them (kind 30360): one review per author and place on OpenStreetMap, with scores from 1 to 10, a text and details of the visit.
They are only read: the draft may still change, so publishing the kind is refused (#473).

```bash
npm install @stufftr/place-review
```

## Main entry (no DOM)

| Export | Does |
| --- | --- |
| `readPlaceReview(content)` | The review in an event's content, as a `Result<PlaceReview>`, checked against the draft: it fails without the one required score (`quality`), other wrong parts are left out |
| `PLACE_REVIEW_KIND` | 30360 |
| `PLACE_REVIEW_ENVELOPE` | The post type the reviews are shown with |
| `placeReviewReader`, `placeReviewPublisher` | How the kind is read, and refused when published; for `registerKindReader` and `registerKindPublisher` |

## `/components`

```ts
import "@stufftr/place-review/components";
```

Registers the three. Feeds then show such reviews with their scores and text, and `@stufftr/map` asks for them: they get pins and show on places' cards.
Without the import nothing asks for the kind. The CDN bundle has it.
