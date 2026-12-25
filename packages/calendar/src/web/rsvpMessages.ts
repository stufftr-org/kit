/**
 * User-facing text of <str-rsvp>. Apps can override any of it with the component's
 * `messages` property (e.g. for translations).
 */
export interface RsvpMessages {
  accepted: string;
  tentative: string;
  declined: string;
  /** Accessible name of the buttons */
  label: string;
  /** While the answers (and the user's own) load */
  loading: string;
  /** While the answer is signed and published */
  saving: string;
  /** The answer wasn't published; the reason follows */
  failed: (reason: string) => string;
  /** Button that shows who answered; the number of answers follows */
  who: (count: number) => string;
  /** Closes the people who answered */
  close: string;
  /** Nobody answered yet */
  noAnswers: string;
}

export const DEFAULT_RSVP_MESSAGES: RsvpMessages = {
  accepted: 'Going',
  tentative: 'Maybe',
  declined: "Can't go",
  label: 'Will you attend?',
  loading: 'Loading answers…',
  saving: 'Saving…',
  failed: (reason) => `Couldn't save your answer: ${reason}`,
  who: (count) => `Who (${count})`,
  close: 'Close',
  noAnswers: 'No answers yet',
};
