# Reviews

How to publish and find reviews of places, beers and other things, for people and for AIs.

## Which kind

| Kind | What it is | Use it for |
| --- | --- | --- |
| 1 | A note with a `rating` tag | A review that followers see in every Nostr app |
| 34259 | A review of anything, one per person and thing | A review that review apps find, count and compare |
| 30078 | App data, how our post types wrote reviews before | Reading only |

A post type can offer both; `venue-review-v1` lets the author choose "Public post", "Only the review" or "Both".
Kind 34259 is no NIP yet. [Brainstorm, Regulars and Unbnd](https://github.com/NosFabrica/brainstorm-ui/blob/staging/docs/dictionary/food-and-drink-places-actions.md) write it too, and ours have the same tags.

## A simple review

```json
{
  "kind": 34259,
  "content": "Great tank beer.\nhttps://example.com/beer.jpg",
  "tags": [
    ["d", "place:osm:node:123456"],
    ["m", "place"],
    ["s", "4"],
    ["rating", "0.800"],
    ["rating", "0.900", "drinks"],
    ["i", "osm:node:123456"],
    ["k", "osm:node"],
    ["a", "30818:<pubkey>:u-sadu-praha-venue"],
    ["g", "u2fkbn"],
    ["location", "U Sadu, Praha"],
    ["t", "stout"],
    ["imeta", "url https://example.com/beer.jpg"],
    ["alt", "Review of U Sadu: 4 of 5 stars"]
  ]
}
```

| Tag | Says |
| --- | --- |
| `d` | What is reviewed: the mark and the thing's id. The same thing gives the same `d`, so a second review replaces the author's first |
| `m` | The mark, what sort of thing it is: `place`, `beer`, `book` |
| `rating` | The score as a fraction of the full one, `0` to `1`. The one without a third value is the overall one and comes first; a third value names a category |
| `s` | The overall score as whole stars from 1 to 5. Left out for half a star; readers take it before `rating` |
| `a`, `i` | The thing: its wiki page, and its ids elsewhere (NIP-73) |
| `g`, `location` | Where a place is |
| `imeta` | Photos (NIP-92); their addresses are in the text too |

A category's `rating` of 0 is a score: none at all of it. An overall `rating` of 0 is read as no score, unless the field's `minimum` is 0.

## In a post type

- `scale` on a rating's `mapTo` writes it as a fraction or as stars, and reads it back in the field's own range.
- `tagExtra` names a category.
- `fixedTags` adds the mark, and `dTagTemplate` with the mode `id` makes the `d`.

<!--@manifest: venueReviewV1#@post.props,rating-->

`cafe-review-v1` extends it with categories:

<!--@manifest: cafeReviewV1#wifiRating-->

### Extend the general review

`review-v1` is a review of anything: what, stars, a text, photos. It is published from the account of stufftr, so `extends` names its address.
A review of one sort of thing `extends` it and adds what is its own, here the mark `album` and a year:

```json
{
  "$schema": "stufftr:manifest@0.1.0",
  "id": "album-review-v1",
  "version": "1.0.0",
  "extends": "30078:5cb8926e9443580638187403cf6e0696cb23be84f670040e1d46f4b52b3cf90c:stufftr:review-v1",
  "metadata": {
    "name": "Album review"
  },
  "body": [
    {
      "format": "json-render@0.24",
      "spec": {
        "elements": {
          "post": {
            "props": {
              "title": "Album review",
              "fixedTags": [
                {
                  "kind": 34259,
                  "tag": [
                    "m",
                    "album"
                  ]
                }
              ],
              "dTagTemplate": {
                "pattern": "${title}-(album)",
                "mode": "raw"
              }
            },
            "children": [
              "...",
              "year"
            ]
          },
          "title": {
            "props": {
              "label": "Which album"
            }
          },
          "year": {
            "type": "StrNumber",
            "props": {
              "label": "Year",
              "type": "number",
              "mapTo": [
                {
                  "kind": 34259,
                  "target": "tag",
                  "tagName": "year"
                }
              ]
            },
            "children": []
          }
        }
      }
    }
  ]
}
```

`"..."` keeps the fields of the general one.
The thing has only a title here, so its `d` is made from that: a second review of the same title replaces the author's first, and two spellings are two things.
For a thing with an address or an id, give the post its own `dTagTemplate` with the mode `id`, as `venue-review-v1` does.

The keys: [manifest reference](/reference/manifest.md).

## Points for chapters

<!--@include: ../../packages/plugin-stars/README.md#chapters-->

`absinthe-tasting-v1` is one, in Czech. Its `fixedTags` say the language (`["l", "cs", "ISO-639-1"]`, NIP-32):

<!--@manifest: absintheTastingV1#@post.props,ratings-->

## Finding them

Ask relays by what is reviewed, never by `d` alone: other apps name the same thing in another way there.

```json
[
  { "kinds": [1, 34259], "#i": ["osm:node:123456"] },
  { "kinds": [1, 34259], "#a": ["30818:<pubkey>:u-sadu-praha-venue"] }
]
```

On a page, `StrFeed` lists them and `StrAggregate` counts them, with `"kinds": [1, 34259, 30078]` to have the older ones too ([places and venue pages](/guide/example-venues.md#the-venue-page)).
"Both" publishes two events for one review, the second naming the first by `e`. `StrAggregate` counts them as one; do the same in a list of your own.
