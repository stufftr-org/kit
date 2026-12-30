/** Text about asking to join a group, a part of `ChatMessages` */

export interface JoinMessages {
  askToJoin: (group: string) => string;
  askSignIn: (group: string) => string;
  /** Instead of the button, to an admin */
  askersComeHere: string;
  /** To an admin who has no such group yet */
  startGroup: (group: string) => string;
  /** Added to it when their other devices may have the group already */
  startGroupNewDevice: string;
  /** What the page is missing, to who makes it */
  askMissing: string;
  askPreview: (admins: string) => string;
  /** The message to the admins; `page`: the address it was asked on */
  askText: (group: string, page: string) => string;
  /** Added to it when the asker's app can't be added to a group yet */
  askNotReady: string;
  asked: (date: string) => string;
  askAgain: string;
  askAccepted: (group: string) => string;
  addTo: (group: string) => string;
  /** Which group to add them to */
  addToWhich: string;
  decline: string;
  declined: string;
  declineUndo: string;
  noGroupToAdd: string;
  alreadyIn: (group: string) => string;
  /** The message to who asked */
  addedYou: (group: string) => string;
  youAdded: (name: string) => string;
  afterAdding: string;
  followThem: (name: string) => string;
  putOnList: (name: string, list: string) => string;
  saveTicked: string;
  tickedSaved: string;
}

export const DEFAULT_JOIN_MESSAGES: JoinMessages = {
  askToJoin: (group) => `Ask to join ${group}`,
  askSignIn: (group) => `Sign in first to ask to join ${group}.`,
  askersComeHere:
    'People who ask to join write to you: their requests are in your chats, under “Requests” when you don’t know them.',
  startGroup: (group) => `Start the group ${group}`,
  startGroupNewDevice:
    'If you started it on another device, add this device there first: it would be a second group.',
  askMissing: 'This needs an admin’s address and the group’s name.',
  askPreview: (admins) => `This goes to ${admins} as a private message:`,
  askText: (group, page) => `I’d like to join “${group}”. I asked on ${page}`,
  askNotReady: 'My app can’t be added to a group yet.',
  asked: (date) => `You asked to join on ${date}. The answer comes to your chats.`,
  askAgain: 'Ask again',
  askAccepted: (group) => `You were added to ${group}. It’s in your chats.`,
  addTo: (group) => `Add to ${group}`,
  addToWhich: 'Group',
  decline: 'Decline',
  declined: 'You declined. They aren’t told.',
  declineUndo: 'Undo',
  noGroupToAdd: 'You aren’t an admin of a group you could add them to.',
  alreadyIn: (group) => `Already in ${group}`,
  addedYou: (group) => `I added you to “${group}”.`,
  youAdded: (name) => `You added ${name}.`,
  afterAdding: 'Also, for everyone to see:',
  followThem: (name) => `Follow ${name}`,
  putOnList: (name, list) => `Put ${name} on your public list “${list}”`,
  saveTicked: 'Save',
  tickedSaved: 'Saved',
};
