import type { ImportGroup, ImportStep } from '../importEntries';
import type { ImportProblem, ImportStepCounts } from '../importStore';
import type { RsvpStatus } from '../rsvp';
import { DEFAULT_RSVP_MESSAGES } from './rsvpMessages';

/**
 * User-facing text of <str-calendar-import>. Apps can override any of it with the element's
 * `messages` property (e.g. for translations).
 */
export interface CalendarImportMessages {
  choose: string;
  chooseHint: string;
  /** The entries of another file replace these */
  chooseOther: string;
  /** An entry without a title */
  untitled: string;
  /** What is kept, as the question where to keep it names it */
  kept: string;
  /** Saved links to calendar files */
  links: string;
  linksHint: string;
  addLink: string;
  linkName: string;
  linkUrl: string;
  linkUrlHint: string;
  linkInvalid: string;
  removeLink: (name: string) => string;
  save: string;
  cancel: string;
  close: string;
  noEvents: string;
  notRead: (reason: string) => string;
  searching: string;
  /** The post type wasn't found */
  noPostType: string;
  /** The tags every event gets */
  tags: (tags: readonly string[]) => string;
  testMode: string;
  signedOut: string;
  /** Names the filters */
  filters: string;
  groups: Record<ImportGroup, string>;
  hidden: (count: number) => string;
  nothingShown: string;
  select: (title: string) => string;
  selectAll: string;
  selectNone: string;
  /** What an action does with the entries ticked */
  ticked: (count: number, steps: ImportStepCounts) => string;
  noneTicked: string;
  publish: (count: number) => string;
  /** Opens the calendars and answer: everything ticked is there already, or not */
  addTo: string;
  publishTo: string;
  skip: string;
  unskip: string;
  removeAction: (name: string) => string;
  /** The dialog of an action */
  actionHeading: string;
  calendars: string;
  answer: string;
  noAnswer: string;
  answers: Record<RsvpStatus, string>;
  actionName: string;
  actionNameHint: string;
  doNow: (count: number) => string;
  progress: (done: number, count: number) => string;
  stop: string;
  /** What was done with an entry */
  done: Record<ImportStep, string>;
  suggested: string;
  summary: (done: number, failed: number) => string;
  failed: (reason: string) => string;
  calendarsFailed: (reason: string) => string;
  /** Links the entry's page, by its site */
  page: (site: string) => string;
  /** After signing in, some entries are something else than they seemed */
  checkedAgain: string;
  /** An opened entry */
  yours: string;
  theirs: string;
  missing: string;
  maybe: string;
  open: string;
  differences: string;
  /** What the event says and what the file says */
  change: (theirs: string, ours: string) => string;
  fixedDate: string;
  fixedField: string;
  /** Both the file and the user changed it */
  bothChanged: string;
  same: string;
  otherEvent: string;
  sameEvent: string;
  publishOne: string;
  update: string;
  suggest: string;
  addOne: string;
  inForm: string;
  keepPublished: string;
}

const events = (count: number): string => (count === 1 ? '1 event' : `${count} events`);

export const DEFAULT_CALENDAR_IMPORT_MESSAGES: CalendarImportMessages = {
  choose: 'Choose a calendar file (.ics)',
  chooseHint: 'Or drop it here. It is read on this device: nothing is published until you say so.',
  chooseOther: 'Choose another file',
  untitled: 'Untitled event',
  kept: 'Your calendar links, import actions and skipped events',
  links: 'Your calendar links',
  linksHint: 'A link downloads its file; then choose or drop it here.',
  addLink: 'Save a link',
  linkName: 'Name',
  linkUrl: 'Link to the .ics file',
  linkUrlHint:
    'Whoever has this link can read your calendar. It is kept for you only, and never published.',
  linkInvalid: 'This is no https:// or webcal:// link.',
  removeLink: (name) => `Remove the link “${name}”`,
  save: 'Save',
  cancel: 'Cancel',
  close: 'Close',
  noEvents: 'No events in this file.',
  notRead: (reason) => `The file couldn't be read: ${reason}`,
  searching: 'Looking for what is published already…',
  noPostType: 'The post type to publish these events as was not found.',
  tags: (tags) => `Each event gets: ${tags.join(' ')}`,
  testMode: 'Test mode: nothing is sent to relays.',
  signedOut: 'Sign in to see which of these you published already.',
  filters: 'Show',
  groups: {
    new: 'New',
    changed: 'Changed',
    published: 'Published',
    elsewhere: 'By others',
    missing: 'Not found anymore',
    private: 'Private',
    past: 'Past',
    skipped: 'Skipped',
  },
  hidden: (count) =>
    `${events(count)} marked private in the file ${count === 1 ? "isn't" : "aren't"} shown, nor searched for.`,
  nothingShown: 'No events under these filters.',
  page: (site) => `Open on ${site}`,
  select: (title) => `Select ${title}`,
  selectAll: 'Select all shown',
  selectNone: 'Select none',
  ticked: (count, { publish, update, add }) =>
    `${count} selected: ${[
      publish && `${publish} to publish`,
      update && `${update} to update`,
      add && `${add} there already`,
    ]
      .filter(Boolean)
      .join(', ')}`,
  noneTicked: 'Select events to publish them, or to add them to your calendars.',
  publish: (count) => `Publish ${count}`,
  addTo: 'Add to…',
  publishTo: 'Publish and add to…',
  skip: 'Skip',
  unskip: "Don't skip",
  removeAction: (name) => `Remove the action “${name}”`,
  actionHeading: 'Calendars and answer',
  calendars: 'Add them to',
  answer: 'Your answer',
  noAnswer: 'None',
  answers: {
    accepted: DEFAULT_RSVP_MESSAGES.accepted,
    tentative: DEFAULT_RSVP_MESSAGES.tentative,
    declined: DEFAULT_RSVP_MESSAGES.declined,
  },
  actionName: 'Name, to keep it as a button',
  actionNameHint: 'E.g. Techno. Kept for you only.',
  doNow: (count) => `Go on with ${events(count)}`,
  progress: (done, count) => `${done + 1} of ${count}… Your signer may ask for each.`,
  stop: 'Stop',
  done: { publish: 'Published', update: 'Updated', add: 'Added' },
  suggested: 'Suggested',
  summary: (done, failed) => `${events(done)} done${failed ? `, ${failed} failed` : ''}.`,
  failed: (reason) => `Failed: ${reason}`,
  calendarsFailed: (reason) => `Not added to the calendars: ${reason}`,
  checkedAgain:
    'Now that you are signed in, some of these are published already. Check them, then go on.',
  yours: 'You published this event.',
  theirs: 'Someone published what is likely this event:',
  missing:
    "You published this before, but it isn't found now: deleted, or a relay doesn't answer. Publish it again in the form.",
  maybe: 'Maybe the same event:',
  open: 'Open',
  differences: 'The file says something else. Take over:',
  change: (theirs, ours) => `${theirs || '–'} → ${ours}`,
  fixedDate: "An all-day event can't become a timed one, or the other way round.",
  fixedField: "This can't be suggested in a comment.",
  bothChanged: 'You changed this too',
  same: 'The file says nothing else.',
  otherEvent: "It's another event",
  sameEvent: "It's the same event",
  publishOne: 'Publish',
  update: 'Update',
  suggest: 'Suggest the changes',
  addOne: 'Add to…',
  inForm: 'Open in the form',
  keepPublished: 'Keep as published',
};

export const problemText = ({ type, reason }: ImportProblem, m: CalendarImportMessages): string => {
  if (type === 'notRead') return m.notRead(reason);
  return m.failed(type === 'noPostType' ? m.noPostType : reason);
};
