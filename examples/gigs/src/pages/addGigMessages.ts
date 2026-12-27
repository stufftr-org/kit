/** User-facing text of Add a gig, with English defaults ready for translation */

export interface AddGigMessages {
  heading: string;
  hint: string;
  published: string;
  publishedInTestMode: string;
  openGig: string;
}

export const DEFAULT_ADD_GIG_MESSAGES: AddGigMessages = {
  heading: 'Add a gig',
  hint: 'Fill in what you know, then have AI fill in the rest from the poster or a post; or fill it all in yourself.',
  published: 'Published:',
  publishedInTestMode: 'Published (test mode: not sent to relays):',
  openGig: 'open the gig',
};
