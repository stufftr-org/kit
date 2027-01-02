# @stufftr/plugin-stars

Rating fields for stufftr: stars (a number from 1 to 5, or another range, with half stars if you want), and points for the chapters of a review, read from its text.

```bash
npm install @stufftr/plugin-stars
```

## Main entry (no UI)

```ts
import { starsPlugin, starsRange } from '@stufftr/plugin-stars';
import { checkNow } from '@stufftr/plugins/checks';
import type { PostField } from '@stufftr/plugins/types';

const rating: PostField = { id: 'rating', type: 'number', uiPlugin: 'stars', mapTo: [] };

starsRange(rating); // { min: 1, max: 5 }
checkNow(starsPlugin, 4, rating)?.errors; // []
checkNow(starsPlugin, 9, rating)?.errors; // ['Rating must be between 1 and 5']
```

| Export | Does |
| --- | --- |
| `starsPlugin` | The field: checks a rating, writes it to a tag and reads it back |
| `starsRange(field?)` | The rating's range: the value schema's `minimum` and `maximum`, default 1 to 5 |
| `REVIEW_ENVELOPE` | The general review (`review-v1`), for reviews of one sort of thing to `extends` ([guide](https://stufftr.org/kit/docs/guide/reviews#extend-the-general-review)) |
| `chapterRatingsPlugin` | The field of [chapter ratings](#strchapterratings-in-a-post-type): checks the points (`ChapterPoints`), writes their `rating` tags and reads them back |
| `chapterActions` | Its field action: the points from the text, when it is published |
| `chaptersOf(field)` | The field's chapters (`RatedChapter`) |
| `readChapters(text, chapters)` | What a text says about each (`ReadChapter`: its points, or the `ChapterProblem`), and its other headings (`unknown`) |
| `chapterAverage(value, field)` | The average, `0` to `1` |
| `DEFAULT_CHAPTER_RATINGS_MESSAGES` | The texts of `<str-chapter-ratings-view>` (`ChapterRatingsMessages`) |

## `/react`

- `StrStarsInput` (`<str-stars-input>`, `onChange`): The input of a `StrStars` field
- `StrStarsView` (`<str-stars-view>`): A `StrStars` field’s value
- `StrChapterRatingsView` (`<str-chapter-ratings-view>`): The points of a `StrChapterRatings` field

## `/web`

```ts
import '@stufftr/plugin-stars/web';

const input = document.createElement('str-stars-input');
input.addEventListener('str-value-changed', (event) => {
  console.log((event as CustomEvent<{ value: number }>).detail.value);
});
document.body.append(input);
```

- `<str-stars-input>`: `.value`, `.field`; dispatches `str-value-changed`.
- `<str-stars-view>`: `.value`, `.field`.
- `<str-chapter-ratings-view>`: the points of each chapter and their average. `.value`, `.field`, `.messages`; with `.text`, the points of a text being written, and why a chapter has none.

The composer and view load it for post types with a `StrStars` field once its stub is registered: `import '@stufftr/plugin-stars/stub'` (small: it loads `/web` when needed). The CDN bundle registers it.

## `StrStars` in a post type

<!-- #region manifest -->
A `StrStars` element; the value schema's `minimum` and `maximum` are the scale (default 1 to 5):

```json
"stars": {
  "type": "StrStars",
  "props": {
    "label": "Stars",
    "type": "number",
    "step": 0.5,
    "schema": { "minimum": 1, "maximum": 5 },
    "mapTo": [{ "kind": 1, "target": "tag", "tagName": "rating" }]
  },
  "children": []
}
```

A rating of 4 is published as `["rating", "4/5"]`: the value and the scale's maximum, so another app knows what 4 means.
Reading takes `4/5` and a plain `4`.
<!-- #endregion manifest -->

[Manifest reference](https://stufftr.org/kit/docs/reference/manifest#component-props) has the props of `StrStars` (`step`, `showNumber`).

## `StrChapterRatings` in a post type

<!-- #region chapters -->
For a review that rates several things in one text. Each chapter is a `##` heading, with its points on a line of their own:

```
## Colour
9/10
Olive green, nothing to complain about.

## Aroma
15/20
```

A `StrChapterRatings` element is attached to the text field and names the chapters:

```json
"ratings": {
  "type": "StrChapterRatings",
  "props": {
    "label": "Points",
    "type": "object",
    "attachTo": "text",
    "chapters": [
      { "value": "color", "label": "Colour", "max": 10 },
      { "value": "aroma", "label": "Aroma", "max": 20 }
    ],
    "mapTo": [{ "kind": 34259, "target": "tag", "tagName": "rating" }]
  },
  "children": []
}
```

- `label` is the heading in the text. `value` is published, and reviews are compared by it: a second post type in another language uses the same ones.
- The points are published as fractions, after their average: `["rating", "0.825", "average"]`, `["rating", "0.900", "color"]`, `["rating", "0.750", "aroma"]`. Leave out `scale` in `mapTo`.
- Give the text field a `default` in its `schema` with the headings and a `/10` under each, so nobody types them.
- Under the text, a list shows what was read, and why a chapter has no points: no heading, no line like `9/10`, or points that are too many or of another full score. `0/10` is a rating like any other. Such a review can be published, without that rating. Points under a heading that is no chapter count for none.
- An edit reads the points from the text again.
- The writer's own main rating is a `StrStars` field, placed before this one: other apps take the `rating` without a name.
<!-- #endregion chapters -->
