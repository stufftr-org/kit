/** Texts of asking about a link's relays */
export interface LinkRelaysMessages {
  /** Over the relays the link to a page that wasn't found names (#705) */
  linkRelaysAsk: string;
  /** The button that keeps the answers */
  relaysRemember: string;
}

export const DEFAULT_LINK_RELAYS_MESSAGES: LinkRelaysMessages = {
  linkRelaysAsk:
    'The link says it may be on these relays, which aren’t read without asking you: tick the ones to read from',
  relaysRemember: 'Remember',
};
