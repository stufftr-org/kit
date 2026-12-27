/**
 * User-facing text of <str-render>, with English defaults. Apps override any of it through its
 * `messages` property (e.g. translations).
 */

export interface RenderMessages {
  /** An element whose type no registered component has */
  unknownType: (type: string) => string;
  /** An element its component couldn't draw (a prop it can't take, Q24 on #698) */
  elementFailed: (id: string, reason: string) => string;
  /** An action that failed, with its error */
  actionFailed: (action: string, message: string) => string;
  /** An element placed inside itself, or nested deeper than the limit */
  tooDeep: (id: string) => string;
  /** State changes stopped: components kept changing each other's values */
  loopStopped: string;
  /** The buttons of an action's confirmation, when the spec names none */
  confirm: string;
  cancel: string;
  /** Publishing waits: a field's value isn't right */
  checkFields: string;
  /** The dialog when a check before publishing couldn't tell (Q23 on #698): heading and button */
  uncheckedTitle: string;
  /** The dialog when posts that may be the same one are already there (#956) */
  similarTitle: string;
  publishAnyway: string;
  /** Required fields the page or preset hides with no value (Q22 on #698), by label */
  hiddenRequired: (labels: string[]) => string;
  /** A post with no post type to publish (its fields weren't loaded) */
  noPost: string;
  /** While publishing waits for the signer to approve */
  stepSigning: string;
  /** Published nothing but its steps (a format without kinds, e.g. "Save") */
  doneWithoutPost: string;
  /** Published, but after-publish steps failed */
  afterPublishFailed: (errors: string[]) => string;
  /** A synced draft's files are on another device */
  filesElsewhere: string;
  /** A kept value (`persist`), when the user is asked where it goes: the page's name and pointer */
  keptValue: (page: string, pointer: string) => string;
  /** A kept value couldn't be saved (#705): `label` names it, `reason` says why */
  unsaved: (label: string, reason: string) => string;
  /** Over the relays a page would add that the reader hasn't answered (device set to ask, #705) */
  relaysAsk: string;
  /** Remembers the ticked ones as connected, the others as not */
  relaysRemember: string;
  /**
   * The app's own question when a part of the page, not the post's Publish, asks to publish
   * (review on #705): heading, text over the events it would sign, and its button
   */
  publishAskTitle: string;
  publishAskMessage: string;
  /** Over it when the values changed while the user was asked */
  publishAskAgain: string;
  /** The user said no when asked again */
  notPublished: string;
  publishAskConfirm: string;
  /** A part of a post shown (view mode) asked to publish: refused */
  publishInView: string;
}

export const DEFAULT_RENDER_MESSAGES: RenderMessages = {
  unknownType: (type) => `“${type}” can’t be shown here: no component of that type is loaded.`,
  elementFailed: (id, reason) => `“${id}” can’t be shown here: ${reason}`,
  actionFailed: (action, message) => `“${action}” didn’t work: ${message}`,
  tooDeep: (id) => `“${id}” isn’t shown: it is inside itself, or nested too deep.`,
  loopStopped: 'Some values stopped updating: parts of the page kept changing each other.',
  confirm: 'OK',
  cancel: 'Cancel',
  checkFields: 'Check the marked fields.',
  uncheckedTitle: 'Couldn’t check this post. Publish anyway?',
  similarTitle: 'This may be posted already. Publish anyway?',
  publishAnyway: 'Publish anyway',
  hiddenRequired: (labels) =>
    `${labels.join(', ')} ${labels.length > 1 ? 'are' : 'is'} required but hidden and ${labels.length > 1 ? 'have' : 'has'} no value.`,
  noPost: 'This post can’t be published here: its post type isn’t loaded.',
  stepSigning: 'Waiting for your signer to approve…',
  doneWithoutPost: 'Done!',
  afterPublishFailed: (errors) => `Published, but: ${errors.join('; ')}`,
  filesElsewhere:
    'Photos of this draft are on another device: publish it there, or remove those photos to publish it here.',
  keptValue: (page, pointer) => `${page}: ${pointer.slice(1).split('/').join(' › ')}`,
  unsaved: (label, reason) =>
    `Couldn’t save ${label}: it will be gone when you close the page (${reason})`,
  relaysAsk:
    'Parts of this page may be missing: it also names these relays, which aren’t read without asking you. To add some, tick the ones to read from (they can see what you pick or look at on this page, such as the area of a map)',
  relaysRemember: 'Remember',
  publishAskTitle: 'Publish under your name?',
  publishAskMessage:
    'A part of this page, not its Publish button, asks to publish. This is what you would sign:',
  publishAskAgain: 'What you would sign changed while you were asked. This is it now:',
  publishAskConfirm: 'Publish',
  notPublished: 'Not published.',
  publishInView: 'A post being shown can’t be published from it.',
};
