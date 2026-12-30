/** User-facing text of <str-post-pin>, with English defaults apps can override */

export interface PostPinMessages {
  /** The field with what the menu calls the post */
  name: string;
  /** How long it stays */
  stays: string;
  forever: string;
  week: string;
  /** `event`: its title, when it has one */
  eventOver: (event: string) => string;
  pin: string;
  unpin: string;
  pinned: string;
  /** The suggested name of a post about something: "My picks: Summer Fest" */
  about: (type: string, title: string) => string;
  /** The suggested name of a post without a title, a type or a text */
  post: string;
}

export const DEFAULT_POST_PIN_MESSAGES: PostPinMessages = {
  name: 'Name in the menu',
  stays: 'Keep it there',
  forever: 'Until I unpin it',
  week: 'For a week',
  eventOver: (event) => (event ? `Until “${event}” is over` : 'Until the event is over'),
  pin: 'Pin',
  unpin: 'Unpin',
  pinned: 'It is in the menu, under “Pinned”.',
  about: (type, title) => `${type}: ${title}`,
  post: 'Post',
};
