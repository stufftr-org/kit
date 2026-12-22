/** User-facing text of <str-place-detail> */
export interface PlaceDetailMessages {
  loading: string;
  /** Above a place without a wiki page */
  noPage: string;
  createPage: string;
  close: string;
  /** Neither a page nor an entity type to draw it with */
  notFound: string;
}

export const DEFAULT_PLACE_DETAIL_MESSAGES: PlaceDetailMessages = {
  loading: 'Loading…',
  noPage: 'This place has no wiki page yet.',
  createPage: 'Create its page',
  close: 'Close',
  notFound: 'Nothing more is known about this place',
};
