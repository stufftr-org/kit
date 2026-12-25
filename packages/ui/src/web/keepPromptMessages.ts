/**
 * User-facing text of `<str-keep-prompt>` and `<str-kept-data>`, with English defaults apps can
 * override (`messages`): where a value would be kept and who can read it, by reach (a
 * community's by its group's name).
 */

/** Who a value kept there reaches (`KeepReach` of the keeping logic) */
export type KeepPromptReach = 'device' | 'devices' | 'community' | 'apps' | 'app';

export interface KeepPromptMessages {
  /** The question before a value is first kept outside this device */
  heading: string;
  /** What is kept, when the component names nothing */
  something: string;
  /** Where `what` would go and who could read it; `group`: a community's group, when named */
  where: Record<KeepPromptReach, (what: string, group?: string) => string>;
  /** What the shared settings it writes hold ("Use for all apps"), each setting's description */
  settings: (descriptions: string[]) => string;
  keepThere: string;
  keepHere: string;
  /** The question's heading when it is about several values */
  severalHeading: string;
  /** The question about several values: what the page keeps outside this device, a switch each */
  several: (what: string) => string;
  /** The answer keeping each value as switched */
  keepChosen: string;
  /** The answer keeping every value on this device */
  allHere: string;
  /** The list of several values (`<str-kept-data>`'s text) */
  list: Partial<KeptDataMessages>;
  /** The question when values kept on this device could now move (sync became active) */
  moveHeading: string;
  move: (count: number) => string;
  moveConfirm: string;
}

export const DEFAULT_KEEP_PROMPT_MESSAGES: KeepPromptMessages = {
  heading: 'Keep this outside this device?',
  severalHeading: 'Keep these outside this device?',
  something: 'Your data on this page',
  where: {
    device: (what) => `${what} stays on this device.`,
    devices: (what) =>
      `${what} would be kept in your private space and synced between your devices. Only you can read it.`,
    community: (what, group) =>
      group
        ? `${what} would be kept in the group space of ${group}. Members of ${group} will see this.`
        : `${what} would be shared with the members of a community, and they can read it.`,
    apps: (what) =>
      `${what} would be kept in your settings on Nostr, encrypted to you. Any app you let decrypt your data can read it, so keep only harmless preferences there.`,
    app: (what) => `${what} would be sent to this app's own storage, and the app can read it.`,
  },
  settings: (descriptions) => `It writes: ${descriptions.join('; ')}.`,
  keepThere: 'Keep it there',
  keepHere: 'Only on this device',
  several: (what) =>
    `${what} keeps these outside this device. Switch off what should stay only here.`,
  keepChosen: 'Keep as chosen',
  allHere: 'All only on this device',
  list: { heading: 'Where each goes' },
  moveHeading: 'Sync your kept settings?',
  move: (count) =>
    `${count === 1 ? 'A setting' : `${count} settings`} kept on this device can now sync between your devices. Only you can read them.`,
  moveConfirm: 'Sync them',
};

/** User-facing text of `<str-kept-data>` */
export interface KeptDataMessages {
  /** Above the list */
  heading: string;
  /** Nothing is kept outside this device */
  empty: string;
  /** Where each entry is kept while its switch is on */
  place: Record<KeepPromptReach, string>;
  /** Where a community's entry is kept, naming its group */
  sharedWith: (group: string) => string;
  /** What an entry is, when it has no label */
  unnamed: (key: string) => string;
}

export const DEFAULT_KEPT_DATA_MESSAGES: KeptDataMessages = {
  heading: 'Where your data is kept',
  empty: 'Everything is kept on this device.',
  place: {
    device: 'On this device',
    devices: 'Synced to your devices',
    community: 'Shared with a community',
    apps: 'In your settings for all apps (Nostr)',
    app: "In the app's own storage",
  },
  sharedWith: (group) => `Shared with the members of ${group}`,
  unnamed: (key) => key,
};
