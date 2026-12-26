# Fields

A post type's fields are elements of its spec: `StrText`, `StrNumber`, `StrSelect` and the other plain ones come with `@stufftr/web`; the rest are field plugins, one package each.
Each element says what it holds (`type`, `schema`) and where it goes in the events (`mapTo`); its other props are the component's own, listed on its page under [Components](/components/).
The keys every field takes are in the [manifest reference](/reference/manifest.md#fields).

A field plugin loads when a post type uses it, once its stub is registered (`import '@stufftr/plugin-stars/stub'`); the CDN bundle and `@stufftr/web` register the common ones.
A field holding a list (`string[]`, `geo[]`, `ref[]`) needs a component that takes lists: `StrTextarea` with `string[]` is a load issue (`plugin-type`, see [Errors and fixes](/guide/errors.md#a-field-shows-as-an-error-or-not-at-all)).

Below, for each field plugin: an element and what it publishes.

## Rating (`StrStars`)

<!--@include: ../../packages/plugin-stars/README.md#manifest-->

## Point on a map (`StrGeo`)

<!--@include: ../../packages/plugin-geo/README.md#manifest-->

## Place (`StrVenue`)

<!--@include: ../../packages/plugin-venue/README.md#manifest-->

How a place becomes a page that reviews, photos and events link: [Places and venue pages](/guide/example-venues.md).

## Photos and videos (`StrMedia`)

<!--@include: ../../packages/plugin-media/README.md#manifest-->

## Formatted text (`StrMarkdown`)

<!--@include: ../../packages/plugin-markdown/README.md#manifest-->

## Hashtags (`StrHashtag`)

<!--@include: ../../packages/plugin-hashtag/README.md#manifest-->

## Other field plugins

| Plugin | Element | Holds |
| --- | --- | --- |
| [`@stufftr/plugin-wiki-entity`](https://github.com/stufftr-org/kit/blob/main/packages/plugin-wiki-entity/README.md) | `StrEntity` | Wiki pages picked or created (`ref[]`), e.g. a review's beer: [Beers and breweries](/guide/example-beers.md) |
| [`@stufftr/plugin-group`](https://github.com/stufftr-org/kit/blob/main/packages/plugin-group/README.md) | `StrGroup` | Fields together, once or as rows of a table ([groups](/reference/manifest.md#groups)) |
| [`@stufftr/plugin-reference`](https://github.com/stufftr-org/kit/blob/main/packages/plugin-reference/README.md) | `StrReference` | Links to other posts and pages |
| [`@stufftr/plugin-profile`](https://github.com/stufftr-org/kit/blob/main/packages/plugin-profile/README.md) | `StrProfile` | People (`p` tags) |
| [`@stufftr/plugin-identifier`](https://github.com/stufftr-org/kit/blob/main/packages/plugin-identifier/README.md) | `StrIdentifier` | Ids on other sites (`i` tags) |
| [`@stufftr/plugin-spec`](https://github.com/stufftr-org/kit/blob/main/packages/plugin-spec/README.md) | `StrSpec` | A json-render spec, e.g. a page's body in the dashboard editor |
| [`@stufftr/list`](https://github.com/stufftr-org/kit/blob/main/packages/list/README.md) | `StrList` | The lists the author saves to ([saving to lists](/reference/manifest.md#saving-to-lists)) |

A field of your own is a plugin: [Plugins](/guide/plugins.md).
