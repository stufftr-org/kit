import { ARTICLE_MANIFEST } from '@stufftr/article';
import { CALENDAR_EVENT_MANIFEST } from '@stufftr/calendar';
import { listField } from '@stufftr/list';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { STANDARD_KIND1_POST_MANIFEST } from '@stufftr/manifest/types';
import type { WikiManifest } from '@stufftr/wiki';
import { BEER_LISTS, SAVE_PLACE_MANIFEST, VENUE_LISTS } from './listExamples';
import bjcpStyleManifest from './manifests/beerStyleBjcp2021.json';
import { VENUE_MEDIA_MANIFEST, VENUE_SECTIONS } from './manifests/venueMedia';
import { venuePageActions } from './venuePageAction';

export const EXAMPLE_MANIFESTS: Record<string, NostrPostManifest | WikiManifest> = {
  simple: {
    ...STANDARD_KIND1_POST_MANIFEST,
    id: 'kind1-simple-post',
    fields: STANDARD_KIND1_POST_MANIFEST.fields.map((field) =>
      field.id === 'tags' ? { ...field, defaultValue: ['test', 'stufftr'] } : field
    ),
  },

  'geo-review': {
    id: 'geo-review-v1',
    version: '1.0.0',
    view: { order: ['rating', 'review'] },
    fields: [
      {
        id: 'review',
        type: 'string',
        uiPlugin: 'textarea',
        mapTo: [{ kind: 1, target: 'content' }],
        required: true,
        metadata: {
          label: 'Review',
          placeholder: 'What did you think of this place?',
        },
      },
      {
        id: 'rating',
        type: 'number',
        uiPlugin: 'stars',
        input: { value: { schema: { maximum: 5 } }, showNumber: true },
        mapTo: [{ kind: 1, target: 'tag', tagName: 'rating' }],
        required: true,
        metadata: { label: 'Rating' },
      },
      {
        id: 'location',
        type: 'geo',
        uiPlugin: 'geo',
        input: { precision: 6 },
        mapTo: [{ kind: 1, target: 'tag', tagName: 'g' }],
        required: true,
        metadata: { label: 'Location' },
      },
      {
        id: 'photos',
        type: 'string[]',
        uiPlugin: 'media',
        input: { value: { schema: { maxItems: 5 } }, accept: ['image/*'] },
        mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
        attachTo: 'review',
        metadata: { label: 'Photos' },
      },
      {
        id: 'tags',
        type: 'string[]',
        uiPlugin: 'hashtag',
        input: { suggestions: ['restaurant', 'cafe', 'bar', 'park', 'museum', 'hotel'] },
        attachTo: 'review',
        mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
        metadata: { label: 'Tags' },
      },
    ],
    metadata: {
      name: 'Location Review',
      description: 'Review a place with star rating, map location, photos, and hashtags',
    },
  },

  // NIP-52 calendar event (kinds 31922/31923) from @stufftr/calendar, its location
  // linked to the venue's wiki page (venue hub): the package can't name this app's venue manifest
  'calendar-event': {
    ...CALENDAR_EVENT_MANIFEST,
    id: 'calendar-event-venue-v1',
    actions: venuePageActions('location'),
    fields: CALENDAR_EVENT_MANIFEST.fields.map((field) =>
      field.id === 'location'
        ? {
            ...field,
            metadata: {
              ...field.metadata,
              description:
                'Where it takes place: search OpenStreetMap; its venue page is created or linked',
            },
            input: { ...field.input, wikiEntity: 'venue-entity-v1' },
          }
        : field
    ),
  },

  // NIP-23 long-form article (kind 30023) from @stufftr/article
  article: ARTICLE_MANIFEST,

  // The BJCP style list as a base manifest (lib/manifests/beerStyleBjcp2021.json).
  // The beer entity extends it by id; other apps by its address once it's published.
  'beer-style-bjcp-2021': bjcpStyleManifest as NostrPostManifest,

  // ── NIP-54 Wiki Entity (kind:30818) ──────────────────────────────────────

  'wiki-brewery-entity': {
    id: 'brewery-entity-v1',
    version: '1.0.0',
    actions: venuePageActions('location', 'brewing_sites', 'taprooms'),
    // Listed on the brewery's page: beers naming it in their roles
    view: {
      sections: [
        { id: 'beers', label: 'Beers', kinds: [30818], dTagSuffix: '-beer', role: 'breweries' },
        {
          id: 'brewed-here',
          label: 'Brewed here for others',
          kinds: [30818],
          dTagSuffix: '-beer',
          role: 'brewed_at',
        },
      ],
    },
    wikiConfig: {
      titleTemplate: '{name} (Brewery)',
      dTagTemplate: '{name}-(brewery)',
    },
    fields: [
      {
        id: 'name',
        type: 'string',
        uiPlugin: 'text',
        required: true,
        mapTo: [{ kind: 30818, target: 'table' }],
        metadata: { label: 'Brewery Name', placeholder: 'e.g. Russian River Brewing' },
      },
      {
        id: 'type',
        type: 'enum',
        uiPlugin: 'select',
        input: {
          options: [
            {
              value: 'microbrewery',
              label: 'Microbrewery',
              description: 'Small brewery, most beer sold off-site',
            },
            {
              value: 'brewpub',
              label: 'Brewpub',
              description: 'Restaurant-brewery, most beer sold on-site',
            },
            {
              value: 'taproom-brewery',
              label: 'Taproom brewery',
              description: 'Most beer sold in its own taproom',
            },
            {
              value: 'regional-brewery',
              label: 'Regional brewery',
              description: 'Larger independent brewery',
            },
            {
              value: 'large-brewery',
              label: 'Large brewery',
              description: 'Industrial-scale brewery',
            },
            {
              value: 'contract-brewery',
              label: 'Contract / flying brewery',
              description: "Brews its beer on other breweries' equipment",
            },
          ],
        },
        mapTo: [{ kind: 30818, target: 'tag', tagName: 't' }],
        metadata: {
          label: 'Type',
          description: 'Kind of brewery, after the Brewers Association market segments',
        },
      },
      {
        id: 'location',
        type: 'geo[]',
        uiPlugin: 'venue',
        input: {
          value: { schema: { maxItems: 1 } },
          levels: ['country', 'city', 'place'],
          providers: ['osm'],
          // An exact place creates/links the venue's wiki page (venue hub); a city or country doesn't
          wikiEntity: 'venue-entity-v1',
        },
        mapTo: [{ kind: 30818, target: 'tag', tagName: 'g' }],
        metadata: {
          label: 'Location',
          description:
            "Where the brewery is: its exact place, or only its city or country (e.g. when it brews on other breweries' equipment). Tagged with its country (iso3166) for searches; an exact place also gets its venue wiki page",
        },
      },
      {
        id: 'brewing_sites',
        type: 'geo[]',
        uiPlugin: 'venue',
        input: {
          providers: ['osm'],
          linkOnly: true,
          wikiEntity: 'venue-entity-v1',
        },
        // Link only: each venue's page as an `a` tag and in an infobox row naming the role,
        // no venue tags (the brewery's own location has those)
        mapTo: [
          { kind: 30818, target: 'tag', tagName: 'a' },
          { kind: 30818, target: 'table' },
        ],
        metadata: {
          label: 'Other brewing sites',
          description:
            'Further places where it brews, besides its location: search OpenStreetMap; their venue pages are created or linked',
        },
      },
      {
        id: 'taprooms',
        type: 'geo[]',
        uiPlugin: 'venue',
        input: {
          providers: ['osm'],
          linkOnly: true,
          wikiEntity: 'venue-entity-v1',
        },
        // Link only: each venue's page as an `a` tag and in an infobox row naming the role,
        // no venue tags (the brewery's own location has those)
        mapTo: [
          { kind: 30818, target: 'tag', tagName: 'a' },
          { kind: 30818, target: 'table' },
        ],
        metadata: {
          label: 'Taprooms',
          description:
            'Its taprooms and bars: search OpenStreetMap; their venue pages are created or linked',
        },
      },
      {
        id: 'external_ids',
        type: 'string',
        uiPlugin: 'text',
        mapTo: [{ kind: 30818, target: 'tag', tagName: 'i' }],
        metadata: {
          label: 'External IDs',
          description:
            'The brewery on other sites, as namespace:id (e.g. untappd:brewery:3264), so other apps can match it',
          placeholder: 'untappd:brewery:3264',
        },
      },
      {
        id: 'description',
        type: 'string',
        uiPlugin: 'textarea',
        mapTo: [{ kind: 30818, target: 'content' }],
        metadata: { label: 'About', placeholder: 'A short history of the brewery…' },
      },
    ],
    metadata: {
      name: 'Brewery Entity (NIP-54 wiki)',
      description: 'Collaborative wiki entity for a brewery — kind:30818.',
    },
  },

  'wiki-beer-entity': {
    id: 'beer-entity-v1',
    version: '1.0.0',
    // Lists people save beers to; `beer` names them across versions (stufftr:beer:liked)
    lists: BEER_LISTS,
    listType: 'beer',
    // The style field comes from the BJCP base manifest
    extends: 'beer-style-bjcp-2021',
    wikiConfig: {
      titleTemplate: '{title} (Beer)',
      dTagTemplate: '{title}-(beer)',
      // The style's page in the BJCP guidelines; local styles (X1…) have none and get no link
      links: [
        {
          id: 'bjcp',
          label: 'BJCP',
          url: 'https://www.bjcp.org/style/2021/{style.category}/{style.code}/',
        },
      ],
    },
    // On the beer's page: reviews linking it (any author's version), and their photos
    view: {
      sections: [
        {
          id: 'reviews',
          label: 'Reviews',
          kinds: [1, 30078],
          manifests: ['beer-review-v1'],
          aggregate: [
            { op: 'count', as: 'reviewsCount' },
            { op: 'mean', field: 'rating', as: 'reviewsMean' },
          ],
          add: { manifest: 'beer-review-v1', field: 'beer' },
        },
        { id: 'photos', label: 'Photos', view: 'gallery', self: true },
      ],
    },
    fields: [
      {
        id: 'title',
        type: 'string',
        uiPlugin: 'text',
        required: true,
        mapTo: [{ kind: 30818, target: 'table' }],
        metadata: { label: 'Beer Name', placeholder: 'e.g. Pliny the Elder' },
      },
      {
        id: 'breweries',
        type: 'ref[]',
        uiPlugin: 'wiki-entity-picker',
        input: { entityManifest: 'brewery-entity-v1', emitExtraTags: false },
        // Plain `a` tags (found by `#a` queries) plus an infobox row of wikilinks naming the role
        mapTo: [
          { kind: 30818, target: 'tag', tagName: 'a' },
          { kind: 30818, target: 'table' },
        ],
        metadata: {
          label: 'Breweries',
          description:
            'The breweries whose beer it is: one, or several for a collaboration. Pick their wiki pages or create them',
        },
      },
      {
        id: 'brewed_at',
        type: 'ref[]',
        uiPlugin: 'wiki-entity-picker',
        input: { entityManifest: 'brewery-entity-v1', emitExtraTags: false },
        mapTo: [
          { kind: 30818, target: 'tag', tagName: 'a' },
          { kind: 30818, target: 'table' },
        ],
        metadata: {
          label: 'Brewed at',
          description:
            "Where it was brewed, when that isn't one of its breweries (contract brewing, flying breweries)",
        },
      },
      {
        id: 'abv',
        type: 'number',
        uiPlugin: 'number',
        input: { step: 0.1 },
        mapTo: [{ kind: 30818, target: 'table' }],
        metadata: { label: 'ABV %', description: 'Alcohol by volume', placeholder: '8.0' },
      },
      {
        id: 'ibu',
        type: 'number',
        uiPlugin: 'number',
        mapTo: [{ kind: 30818, target: 'table' }],
        metadata: {
          label: 'IBU',
          description: 'International Bitterness Units',
          placeholder: '100',
        },
      },
      {
        id: 'external_ids',
        type: 'string',
        uiPlugin: 'text',
        mapTo: [{ kind: 30818, target: 'tag', tagName: 'i' }],
        metadata: {
          label: 'External IDs',
          description:
            'The beer on other sites, as namespace:id (e.g. untappd:beer:4892), so other apps can match it',
          placeholder: 'untappd:beer:4892',
        },
      },
      {
        id: 'description',
        type: 'string',
        uiPlugin: 'textarea',
        mapTo: [{ kind: 30818, target: 'content' }],
        metadata: {
          label: 'Description',
          placeholder: 'Collaborative description of this beer…',
        },
      },
    ],
    metadata: {
      name: 'Beer Entity (NIP-54 wiki)',
      description:
        'Collaborative wiki entity for a beer — kind:30818. Multiple pubkeys can contribute.',
    },
  },

  'wiki-beer-review': {
    id: 'beer-review-v1',
    version: '1.0.0',
    actions: venuePageActions('tasting_at', 'purchase_at'),
    publishFormats: [
      { id: 'note', label: 'Note', kinds: [1], default: true },
      { id: 'app-data', label: 'App Data', kinds: [30078] },
    ],
    fields: [
      {
        id: 'beer',
        type: 'ref[]',
        uiPlugin: 'wiki-entity-picker',
        input: { value: { schema: { maxItems: 1 } }, entityManifest: 'beer-entity-v1' },
        required: true,
        mapTo: [
          { kind: 1, target: 'tag', tagName: 'a' },
          { kind: 30078, target: 'tag', tagName: 'a' },
        ],
        metadata: { label: 'Beer' },
      },
      listField({ saveField: 'beer', label: 'Save the beer to lists' }),
      {
        id: 'rating',
        type: 'number',
        uiPlugin: 'stars',
        input: { value: { schema: { maximum: 5 } }, showNumber: true },
        mapTo: [
          { kind: 1, target: 'tag', tagName: 'rating' },
          { kind: 30078, target: 'tag', tagName: 'rating' },
        ],
        metadata: { label: 'Rating', description: 'Your overall impression' },
      },
      {
        id: 'review',
        type: 'string',
        uiPlugin: 'textarea',
        mapTo: [
          { kind: 1, target: 'content' },
          { kind: 30078, target: 'content' },
        ],
        required: true,
        metadata: { label: 'Review', placeholder: 'Your tasting notes...' },
      },
      {
        id: 'tasting_at',
        type: 'geo[]',
        uiPlugin: 'venue',
        input: {
          value: { schema: { maxItems: 1 } },
          providers: ['osm'],
          linkOnly: true,
          wikiEntity: 'venue-entity-v1',
        },
        // Link only: the venue's page as an `a` tag plus the role (kind 1: a mention line
        // "Tasted at: nostr:naddr1…"; NIP-78: the address under this key), no venue tags,
        // so the two venues don't mix
        mapTo: [
          { kind: 1, target: 'tag', tagName: 'a' },
          { kind: 1, target: 'content' },
          { kind: 30078, target: 'tag', tagName: 'a' },
          { kind: 30078, target: 'content', path: 'tasting_at' },
        ],
        metadata: {
          label: 'Tasted at',
          description:
            'Where you had it: search OpenStreetMap; its venue page is created or linked',
        },
      },
      {
        id: 'purchase_at',
        type: 'geo[]',
        uiPlugin: 'venue',
        input: {
          value: { schema: { maxItems: 1 } },
          providers: ['osm'],
          linkOnly: true,
          wikiEntity: 'venue-entity-v1',
        },
        // Link only: the venue's page as an `a` tag plus the role (kind 1: a mention line
        // "Purchased at: nostr:naddr1…"; NIP-78: the address under this key), no venue tags,
        // so the two venues don't mix
        mapTo: [
          { kind: 1, target: 'tag', tagName: 'a' },
          { kind: 1, target: 'content' },
          { kind: 30078, target: 'tag', tagName: 'a' },
          { kind: 30078, target: 'content', path: 'purchase_at' },
        ],
        metadata: {
          label: 'Purchased at',
          description:
            'Where you bought it, if you did: search OpenStreetMap; its venue page is created or linked',
        },
      },
      {
        id: 'tags',
        type: 'string[]',
        uiPlugin: 'hashtag',
        input: {
          suggestions: [
            'hoppy',
            'crisp',
            'smooth',
            'bitter',
            'sweet',
            'fruity',
            'crafted',
            'seasonal',
          ],
        },
        attachTo: 'review',
        mapTo: [
          { kind: 1, target: 'tag', tagName: 't' },
          { kind: 30078, target: 'tag', tagName: 't' },
        ],
        metadata: { label: 'Tags' },
      },
      {
        id: 'media',
        type: 'string[]',
        uiPlugin: 'media',
        input: { value: { schema: { maxItems: 2 } }, accept: ['image/*'], expandable: true },
        attachTo: 'review',
        mapTo: [
          { kind: 1, target: 'tag', tagName: 'r' },
          { kind: 30078, target: 'tag', tagName: 'r' },
        ],
        metadata: { label: 'Beer Photo' },
      },
    ],
    metadata: {
      name: 'Beer Review',
      description:
        'Review a beer entity — links to the wiki entity via `a` tag and copies all `i` tags for cross-platform lookup.',
    },
  },

  // ── Venue hub (NIP-54 kind:30818), filled from OpenStreetMap ─────────────
  // `input?.sources.osm` names the OSM tag(s) a field comes from (`a|b`: first
  // present; `@name`, `@street`, `@city` from the picked venue). Fields without a
  // source (description) are community-written and never overwritten by OSM.
  'wiki-venue-entity': {
    id: 'venue-entity-v1',
    version: '1.0.0',
    view: { sections: VENUE_SECTIONS },
    // Lists people save venues to; the beer venue inherits them (stufftr:venue:visited)
    lists: VENUE_LISTS,
    listType: 'venue',
    wikiConfig: {
      titleTemplate: '{name} ({city})',
      dTagTemplate: '{name}-{city}-(venue)',
      // Derived when shown, not stored: BTC Map lists the places OSM marks as accepting bitcoin
      links: [
        {
          id: 'btc-map',
          label: 'BTC Map',
          url: 'https://btcmap.org/merchant/{i:osm}',
          when: { field: 'bitcoin', equals: 'yes' },
        },
      ],
    },
    fields: [
      {
        id: 'name',
        type: 'string',
        uiPlugin: 'text',
        input: { sources: { osm: '@name' } },
        required: true,
        mapTo: [{ kind: 30818, target: 'table' }],
        metadata: { label: 'Name', description: 'From OpenStreetMap (name)' },
      },
      {
        id: 'category',
        type: 'string',
        uiPlugin: 'text',
        input: { sources: { osm: 'amenity|shop|craft|tourism|leisure' } },
        mapTo: [{ kind: 30818, target: 'tag', tagName: 't' }],
        metadata: {
          label: 'Category',
          description:
            'Kind of place, from OpenStreetMap (amenity, shop, craft, tourism or leisure)',
        },
      },
      {
        id: 'street',
        type: 'string',
        uiPlugin: 'text',
        input: { sources: { osm: '@street' } },
        mapTo: [{ kind: 30818, target: 'table' }],
        metadata: { label: 'Street', description: 'Street and house number, from OpenStreetMap' },
      },
      {
        id: 'city',
        type: 'string',
        uiPlugin: 'text',
        input: { sources: { osm: '@city' } },
        mapTo: [{ kind: 30818, target: 'table' }],
        metadata: { label: 'City', description: 'From OpenStreetMap' },
      },
      {
        id: 'opening_hours',
        type: 'string',
        uiPlugin: 'text',
        input: { sources: { osm: 'opening_hours' } },
        mapTo: [{ kind: 30818, target: 'table' }],
        metadata: { label: 'Opening hours', description: 'In OpenStreetMap opening_hours syntax' },
      },
      {
        id: 'website',
        type: 'string',
        uiPlugin: 'text',
        input: { sources: { osm: 'website|contact:website' } },
        mapTo: [{ kind: 30818, target: 'table' }],
        metadata: { label: 'Website', description: 'From OpenStreetMap' },
      },
      {
        id: 'phone',
        type: 'string',
        uiPlugin: 'text',
        input: { sources: { osm: 'phone|contact:phone' } },
        mapTo: [{ kind: 30818, target: 'table' }],
        metadata: { label: 'Phone', description: 'From OpenStreetMap' },
      },
      // Bitcoin payments, as mapped on OSM for BTC Map (wikiConfig.links adds the BTC Map link)
      {
        id: 'bitcoin',
        type: 'string',
        uiPlugin: 'text',
        input: { sources: { osm: 'currency:XBT|payment:bitcoin' } },
        mapTo: [{ kind: 30818, target: 'table' }],
        metadata: {
          label: 'Bitcoin accepted',
          description:
            'yes/no: the place accepts bitcoin, from OpenStreetMap currency:XBT (the data BTC Map shows)',
        },
      },
      {
        id: 'lightning',
        type: 'string',
        uiPlugin: 'text',
        input: { sources: { osm: 'payment:lightning' } },
        mapTo: [{ kind: 30818, target: 'table' }],
        metadata: {
          label: 'Lightning',
          description: 'yes/no: Lightning payments, from OpenStreetMap payment:lightning',
        },
      },
      {
        id: 'lightning_contactless',
        type: 'string',
        uiPlugin: 'text',
        input: { sources: { osm: 'payment:lightning_contactless' } },
        mapTo: [{ kind: 30818, target: 'table' }],
        metadata: {
          label: 'Contactless Lightning',
          description:
            'yes/no: tap-to-pay Lightning cards (e.g. Bolt Card), from OpenStreetMap payment:lightning_contactless',
        },
      },
      {
        id: 'onchain',
        type: 'string',
        uiPlugin: 'text',
        input: { sources: { osm: 'payment:onchain' } },
        mapTo: [{ kind: 30818, target: 'table' }],
        metadata: {
          label: 'On-chain',
          description: 'yes/no: on-chain bitcoin payments, from OpenStreetMap payment:onchain',
        },
      },
      {
        id: 'bitcoin_checked',
        type: 'string',
        uiPlugin: 'text',
        input: { sources: { osm: 'check_date:currency:XBT|survey:date|check_date' } },
        mapTo: [{ kind: 30818, target: 'table' }],
        metadata: {
          label: 'Bitcoin payments checked on',
          description: 'When someone last confirmed the bitcoin payment data on OpenStreetMap',
        },
      },
      {
        id: 'description',
        type: 'string',
        uiPlugin: 'textarea',
        mapTo: [{ kind: 30818, target: 'content' }],
        metadata: {
          label: 'About',
          description: 'Written by the community; never overwritten from OpenStreetMap',
          placeholder: 'What the community knows about this place…',
        },
      },
    ],
    metadata: {
      name: 'Venue Entity (NIP-54 wiki)',
      description:
        'Venue hub — kind:30818, filled from OpenStreetMap when a venue review is published; reviews link to it.',
    },
  },

  'wiki-beer-venue-entity': {
    id: 'beer-venue-entity-v1',
    version: '1.0.0',
    // Venue pages seen from the beer world: inherits everything (same pages: same title and
    // d-tag templates) and adds the beer sections (`sections` merge by id)
    extends: 'venue-entity-v1',
    metadata: {
      name: 'Beer venue',
      description:
        'A venue page with beer reviews tasted or bought there and the breweries it is a taproom of',
    },
    view: {
      sections: [
        {
          id: 'beer-reviews',
          label: 'Beer reviews',
          kinds: [1, 30078],
          manifests: ['beer-review-v1'],
        },
        {
          id: 'taproom-of',
          label: 'Taproom of',
          kinds: [30818],
          dTagSuffix: '-brewery',
          role: 'taprooms',
        },
      ],
    },
    fields: [],
  },
  'save-place': SAVE_PLACE_MANIFEST,
  'venue-media': VENUE_MEDIA_MANIFEST,
  'venue-review': {
    id: 'venue-review-v1',
    version: '1.0.0',
    actions: venuePageActions('venue'),
    // Reviews themselves can be saved too (Save in the review's view)
    lists: [{ id: 'saved', label: 'Saved reviews' }],
    listType: 'venue-review',
    // The rating above the review text in views
    view: { order: ['rating', 'review'] },
    publishFormats: [
      {
        id: 'kind1-note',
        label: 'Kind 1 note',
        description: 'Publish a regular public note that works in any Nostr client.',
        kinds: [1],
        default: true,
        userSelectable: true,
      },
      {
        id: 'nip78-review',
        label: 'NIP-78 review',
        description: 'Publish only structured venue review data for richer clients and filtering.',
        kinds: [30078],
        userSelectable: true,
      },
      {
        id: 'hybrid-review',
        label: 'Kind 1 + NIP-78',
        description: 'Publish both a public note and a structured companion review event.',
        kinds: [1, 30078],
        userSelectable: true,
      },
    ],
    fields: [
      {
        id: 'review',
        type: 'string',
        uiPlugin: 'textarea',
        mapBehavior: 'all-active',
        mapTo: [
          { kind: 1, target: 'content' },
          { kind: 30078, target: 'content', path: 'review' },
        ],
        required: true,
        metadata: {
          label: 'Review',
          placeholder: 'What did you think of this venue?',
        },
      },
      {
        id: 'rating',
        type: 'number',
        uiPlugin: 'stars',
        input: { value: { schema: { maximum: 5 } }, showNumber: true },
        mapBehavior: 'all-active',
        mapTo: [
          { kind: 1, target: 'tag', tagName: 'rating' },
          { kind: 30078, target: 'content', path: 'ratings.overall' },
        ],
        required: true,
        metadata: { label: 'Rating' },
      },
      {
        id: 'venue',
        type: 'geo[]',
        uiPlugin: 'venue',
        input: {
          value: { schema: { maxItems: 1 } },
          precision: 6,
          providers: ['osm'],
          // Create/update the venue's wiki page (the venue hub) from OSM and link it
          wikiEntity: 'venue-entity-v1',
        },
        mapBehavior: 'all-active',
        mapTo: [
          { kind: 1, target: 'tag', tagName: 'g' },
          { kind: 30078, target: 'content', path: 'venue' },
        ],
        required: true,
        metadata: {
          label: 'Venue',
          description:
            'Search OpenStreetMap for the place; its wiki page is created or updated when you publish',
        },
      },
      listField({ saveField: 'venue', label: 'Save the venue to lists' }),
      {
        id: 'photos',
        type: 'string[]',
        uiPlugin: 'media',
        input: { value: { schema: { maxItems: 5 } }, accept: ['image/*'] },
        mapBehavior: 'all-active',
        mapTo: [
          { kind: 1, target: 'tag', tagName: 'r' },
          { kind: 30078, target: 'content', path: 'media.photos' },
        ],
        attachTo: 'review',
        metadata: { label: 'Photos' },
      },
      {
        id: 'refs',
        type: 'string[]',
        uiPlugin: 'reference',
        input: { expandable: true },
        attachTo: 'review',
        mapBehavior: 'all-active',
        mapTo: [
          { kind: 1, target: 'tag', tagName: 'r' },
          { kind: 30078, target: 'content', path: 'references' },
        ],
        visibility: { view: 'hidden' },
        metadata: { label: 'Links' },
      },
      {
        id: 'tags',
        type: 'string[]',
        uiPlugin: 'hashtag',
        input: { suggestions: ['restaurant', 'cafe', 'bar', 'park', 'museum', 'hotel'] },
        attachTo: 'review',
        mapBehavior: 'all-active',
        mapTo: [
          { kind: 1, target: 'tag', tagName: 't' },
          { kind: 30078, target: 'content', path: 'hashtags' },
        ],
        metadata: { label: 'Tags' },
      },
    ],
    metadata: {
      name: 'Venue Review',
      description:
        'Review a venue as a public Kind 1 note, a structured NIP-78 review, or both using one form.',
      tags: ['venue', 'review', 'kind1', 'nip78'],
    },
  },

  'blog-post': {
    id: 'blog-post-v1',
    version: '1.0.0',
    publishFormats: [
      {
        id: 'nip23-article',
        label: 'NIP-23 Article',
        kinds: [30023],
        default: true,
        userSelectable: true,
      },
    ],
    fields: [
      {
        id: 'title',
        type: 'string',
        uiPlugin: 'text',
        mapTo: [{ kind: 30023, target: 'tag', tagName: 'title' }],
        required: true,
        metadata: {
          label: 'Title',
          placeholder: 'Post title...',
        },
      },
      {
        id: 'image',
        type: 'string[]',
        uiPlugin: 'media',
        input: { accept: 'image/*' },
        mapTo: [{ kind: 30023, target: 'tag', tagName: 'image' }],
        metadata: { label: 'Header Image' },
      },
      {
        id: 'content',
        type: 'string',
        uiPlugin: 'markdown',
        input: { defaultMode: 'wysiwyg', minHeight: 300 },
        mapTo: [{ kind: 30023, target: 'content' }],
        required: true,
        metadata: { label: 'Content', placeholder: 'Write your blog post...' },
      },
    ],
    metadata: {
      name: 'Blog Post',
      description: 'Long-form blog post with header image and markdown editor',
    },
  },

  'cafe-review': {
    id: 'cafe-review-v1',
    version: '1.0.0',
    fields: [
      // Kind 1: the main review text (visible to all Nostr clients)
      {
        id: 'review',
        type: 'string',
        uiPlugin: 'textarea',
        mapTo: [{ kind: 1, target: 'content' }],
        required: true,
        metadata: {
          label: 'Review',
          placeholder: 'Share your cafe experience...',
        },
      },
      {
        id: 'cafeName',
        type: 'string',
        uiPlugin: 'text',
        mapTo: [{ kind: 1, target: 'tag', tagName: 'venue' }],
        required: true,
        metadata: {
          label: 'Cafe Name',
          placeholder: 'Name of the cafe',
        },
      },
      {
        id: 'overallRating',
        type: 'number',
        uiPlugin: 'stars',
        input: { value: { schema: { maximum: 5 } } },
        mapTo: [{ kind: 1, target: 'tag', tagName: 'rating' }],
        required: true,
        metadata: { label: 'Overall Rating' },
      },
      {
        id: 'location',
        type: 'geo',
        uiPlugin: 'geo',
        input: { precision: 7 },
        mapTo: [{ kind: 1, target: 'tag', tagName: 'g' }],
        metadata: { label: 'Location' },
      },
      {
        id: 'tags',
        type: 'string[]',
        uiPlugin: 'hashtag',
        input: { suggestions: ['cafe', 'coffee', 'coworking', 'wifi', 'food'] },
        attachTo: 'review',
        mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
        metadata: { label: 'Tags' },
      },
      // Kind 30078: structured aspect ratings (for advanced search/filtering)
      {
        id: 'wifiRating',
        type: 'number',
        uiPlugin: 'stars',
        input: { value: { schema: { maximum: 5 } } },
        mapTo: [{ kind: 30078, target: 'content', path: 'ratings.wifi' }],
        metadata: { label: 'WiFi Quality' },
      },
      {
        id: 'laptopFriendly',
        type: 'number',
        uiPlugin: 'stars',
        input: { value: { schema: { maximum: 5 } } },
        mapTo: [
          {
            kind: 30078,
            target: 'content',
            path: 'ratings.laptopFriendly',
          },
        ],
        metadata: { label: 'Laptop Friendly' },
      },
      {
        id: 'coffeeQuality',
        type: 'number',
        uiPlugin: 'stars',
        input: { value: { schema: { maximum: 5 } } },
        mapTo: [{ kind: 30078, target: 'content', path: 'ratings.coffee' }],
        metadata: { label: 'Coffee Quality' },
      },
      {
        id: 'foodQuality',
        type: 'number',
        uiPlugin: 'stars',
        input: { value: { schema: { maximum: 5 } } },
        mapTo: [{ kind: 30078, target: 'content', path: 'ratings.food' }],
        metadata: { label: 'Food Quality' },
      },
      {
        id: 'vibeRating',
        type: 'number',
        uiPlugin: 'stars',
        input: { value: { schema: { maximum: 5 } } },
        mapTo: [{ kind: 30078, target: 'content', path: 'ratings.vibe' }],
        metadata: { label: 'Vibe & Atmosphere' },
      },
      {
        id: 'noiseLevel',
        type: 'number',
        uiPlugin: 'stars',
        input: { value: { schema: { maximum: 5 } } },
        mapTo: [{ kind: 30078, target: 'content', path: 'ratings.quietness' }],
        metadata: { label: 'Quietness' },
      },
    ],
    metadata: {
      name: 'Cafe Review',
      description:
        'Multi-event cafe review: main review as Kind 1 (visible everywhere) + detailed aspect ratings in NIP-78 (wifi, laptop-friendly, coffee, food, vibe) for advanced discovery',
      tags: ['cafe', 'review', 'coworking'],
    },
  },

  'movie-review': {
    id: 'movie-review-v1',
    version: '1.0.0',
    fields: [
      {
        id: 'review',
        type: 'string',
        uiPlugin: 'textarea',
        mapTo: [{ kind: 1, target: 'content' }],
        required: true,
        metadata: {
          label: 'Review',
          placeholder: 'Share your thoughts about this movie...',
        },
      },
      {
        id: 'rating',
        type: 'number',
        uiPlugin: 'stars',
        input: { value: { schema: { maximum: 10 } } },
        mapTo: [{ kind: 1, target: 'tag', tagName: 'rating' }],
        required: true,
        metadata: { label: 'Rating' },
      },
      {
        id: 'title',
        type: 'string',
        uiPlugin: 'text',
        mapTo: [{ kind: 1, target: 'tag', tagName: 'title' }],
        required: true,
        metadata: {
          label: 'Movie Title',
          placeholder: 'e.g. The Matrix',
        },
      },
      {
        id: 'isan',
        type: 'string',
        uiPlugin: 'identifier',
        input: { prefix: 'isan' },
        mapTo: [{ kind: 1, target: 'tag', tagName: 'i' }],
        metadata: { label: 'ISAN', placeholder: '0000-0000-2CEA-0000-O-0000-0000-2' },
      },
      {
        id: 'genres',
        type: 'string[]',
        uiPlugin: 'hashtag',
        input: {
          suggestions: [
            'drama',
            'action',
            'sci-fi',
            'comedy',
            'thriller',
            'romance',
            'horror',
            'documentary',
          ],
        },
        attachTo: 'review',
        mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
        metadata: { label: 'Genres' },
      },
      {
        id: 'media',
        type: 'string[]',
        uiPlugin: 'media',
        input: { value: { schema: { maxItems: 2 } }, accept: ['image/*'], expandable: true },
        attachTo: 'review',
        mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
        metadata: { label: 'Media' },
      },
    ],
    metadata: {
      name: 'Movie Review (IMDb-style)',
      description:
        'Movie review with 10-star rating, ISAN identifier (NIP-73), genres, and optional poster/screenshot',
      tags: ['movie', 'review', 'film', 'cinema'],
    },
  },

  'product-review': {
    id: 'product-review-v1',
    version: '1.0.0',
    fields: [
      {
        id: 'review',
        type: 'string',
        uiPlugin: 'textarea',
        mapTo: [{ kind: 1, target: 'content' }],
        required: true,
        metadata: {
          label: 'Review',
          placeholder: 'Share your experience with this product...',
        },
      },
      {
        id: 'rating',
        type: 'number',
        uiPlugin: 'stars',
        input: { value: { schema: { maximum: 5 } } },
        mapTo: [{ kind: 1, target: 'tag', tagName: 'rating' }],
        required: true,
        metadata: { label: 'Rating' },
      },
      {
        id: 'productName',
        type: 'string',
        uiPlugin: 'text',
        mapTo: [{ kind: 1, target: 'tag', tagName: 'title' }],
        required: true,
        metadata: {
          label: 'Product Name',
          placeholder: 'e.g. Sony WH-1000XM5 Headphones',
        },
      },
      {
        id: 'gtin',
        type: 'string',
        uiPlugin: 'identifier',
        input: { prefix: 'gtin' },
        mapTo: [{ kind: 1, target: 'tag', tagName: 'i' }],
        metadata: { label: 'GTIN (i tag)', placeholder: '09506000134352' },
      },
      {
        id: 'ean',
        type: 'string',
        uiPlugin: 'identifier',
        input: { prefix: 'ean' },
        mapTo: [{ kind: 1, target: 'tag', tagName: 'i' }],
        metadata: { label: 'EAN (i tag)', placeholder: '4006381333931' },
      },
      {
        id: 'upc',
        type: 'string',
        uiPlugin: 'identifier',
        input: { prefix: 'upc' },
        mapTo: [{ kind: 1, target: 'tag', tagName: 'i' }],
        metadata: { label: 'UPC (i tag)', placeholder: '036000291452' },
      },
      {
        id: 'asin',
        type: 'string',
        uiPlugin: 'identifier',
        input: { prefix: 'asin' },
        mapTo: [{ kind: 1, target: 'tag', tagName: 'i' }],
        metadata: { label: 'ASIN (i tag)', placeholder: 'B08N5WRWNW' },
      },
      {
        id: 'media',
        type: 'string[]',
        uiPlugin: 'media',
        input: { value: { schema: { maxItems: 6 } }, accept: ['image/*'], expandable: true },
        attachTo: 'review',
        mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
        metadata: { label: 'Product Photos' },
      },
      {
        id: 'tags',
        type: 'string[]',
        uiPlugin: 'hashtag',
        input: {
          suggestions: ['quality', 'value', 'durable', 'eco-friendly', 'shipping', 'packaging'],
        },
        attachTo: 'review',
        mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
        metadata: { label: 'Tags' },
      },
    ],
    metadata: {
      name: 'Product Review (Amazon-style)',
      description:
        'Product review with 5-star rating and product identifiers (gtin/ean/upc/asin) as i tags',
      tags: ['product', 'review', 'shopping', 'retail'],
    },
  },

  // Demonstrates single-parent inheritance: extends venue-review-v1 (venue, location,
  // rating, photos, kind1/nip78 publish formats) and overrides the review field with a
  // coffee-specific label, then adds coffee-specific fields on top.
  'coffee-in-cafe': {
    id: 'coffee-in-cafe',
    version: '1.0.0',
    extends:
      '30078:6a19c89b2694b307aae6dc40256264071a47bdad89d8ddae6d1ab7139a94015d:stufftr:venue-review-v1',
    fields: [
      // Override the inherited 'review' field (venue-review-v1 uses id: 'review')
      {
        id: 'review',
        type: 'string',
        uiPlugin: 'textarea',
        mapBehavior: 'all-active',
        mapTo: [
          { kind: 1, target: 'content' },
          { kind: 30078, target: 'content', path: 'review' },
        ],
        required: true,
        metadata: {
          label: 'Review',
          placeholder: 'How was the coffee and the cafe?',
        },
      },
      // Coffee-specific fields not in the parent
      {
        id: 'origin',
        type: 'string',
        uiPlugin: 'text',
        mapTo: [{ kind: 1, target: 'tag', tagName: 'origin' }],
        metadata: { label: 'Coffee Origin', placeholder: 'e.g. Ethiopia Yirgacheffe' },
      },
      {
        id: 'roast',
        type: 'string',
        uiPlugin: 'text',
        mapTo: [{ kind: 1, target: 'tag', tagName: 'roast' }],
        metadata: { label: 'Roast Level', placeholder: 'e.g. Light / Medium / Dark' },
      },
      {
        id: 'brew',
        type: 'string',
        uiPlugin: 'text',
        mapTo: [{ kind: 1, target: 'tag', tagName: 'brew' }],
        metadata: { label: 'Brew Method', placeholder: 'e.g. V60, Aeropress, Espresso' },
      },
    ],
    metadata: {
      name: 'Coffee-in-Cafe Review',
      description:
        'Review both the coffee and the cafe in one form. Extends venue-review-v1 (venue, location, rating, photos, kind1+nip78 publishing) and adds coffee-specific fields.',
      tags: ['coffee', 'cafe', 'review'],
    },
  },
};
