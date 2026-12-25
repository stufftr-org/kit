/**
 * @stufftr/map - What a place's card shows, for any UI: its links, facts and Google's card
 */

import { itemCardUrl } from './google';
import {
  googleCidOf,
  googleLink,
  googlePlaceIdOf,
  type MapItem,
  osmLink,
  osmOf,
  webLink,
} from './mapItem';
import type { MapMessages } from './mapMessages';

export interface PlaceDetails {
  photo?: string;
  /** Category, rating and price, on one line */
  summary: string;
  /** Its address, opening hours, website and phone, as rows of a table */
  facts: readonly { id: string; label: string; value: string; href?: string }[];
  /** The place elsewhere */
  links: readonly { id: 'osm' | 'google'; label: string; href: string }[];
  /** The place's id on Google Maps, e.g. to find it elsewhere */
  googleId?: string;
  /** Google's card (Maps Embed API), when the app or user has a key */
  googleCard?: string;
  /** Known from Google only: it has no pin */
  googleOnly: boolean;
}

export function placeDetails(item: MapItem, text: MapMessages): PlaceDetails {
  const website = webLink(item.website);
  const phone = item.phone?.trim();
  const cid = googleCidOf(item);
  const googleId = googlePlaceIdOf(item) ?? (cid ? `cid ${cid}` : undefined);
  return {
    photo: webLink(item.photo),
    summary: [
      item.category,
      item.rating === undefined ? undefined : text.rating(item.rating, item.reviewCount),
      item.price,
    ]
      .filter(Boolean)
      .join(' · '),
    facts: [
      ...(item.address ? [{ id: 'address', label: text.address, value: item.address }] : []),
      ...(item.hours ? [{ id: 'hours', label: text.hours, value: item.hours }] : []),
      ...(website
        ? [
            {
              id: 'website',
              label: text.website,
              value: new URL(website).hostname.replace(/^www\./, ''),
              href: website,
            },
          ]
        : []),
      ...(phone
        ? [
            {
              id: 'phone',
              label: text.phone,
              value: phone,
              href: `tel:${phone.replace(/[^\d+]/g, '')}`,
            },
          ]
        : []),
    ],
    links: [
      ...(osmOf(item) || !item.offMap
        ? [{ id: 'osm' as const, label: text.openStreetMap, href: osmLink(item) }]
        : []),
      { id: 'google' as const, label: text.googleMaps, href: googleLink(item) },
    ],
    googleId,
    googleCard: itemCardUrl(item),
    googleOnly: item.offMap === true,
  };
}
