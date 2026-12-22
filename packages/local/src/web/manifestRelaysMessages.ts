/**
 * User-facing text of "Relays named by pages" in <str-post-local> (#705), with English defaults;
 * apps override any of it through `<str-post-local>`'s `relaysMessages`
 */

export interface ManifestRelaysMessages {
  heading: string;
  /** What the setting decides */
  hint: string;
  /** The setting's name, and its two choices */
  mode: string;
  allow: string;
  ask: string;
  /** Above the relays answered on this device */
  answered: string;
  connect: string;
  dont: string;
  /** Forgets an answer: the relay is asked about again */
  forget: string;
  /** Storage refused the change */
  notSaved: string;
}

export const DEFAULT_MANIFEST_RELAYS_MESSAGES: ManifestRelaysMessages = {
  heading: 'Relays named by pages',
  hint: 'A page can name relays to read from. Allow all uses them; Ask reads from your relays and asks you about each one, once.',
  mode: 'Relays named by pages',
  allow: 'Allow all',
  ask: 'Ask',
  answered: 'Your answers',
  connect: 'Connect',
  dont: 'Don’t',
  forget: 'Ask again',
  notSaved: 'This device didn’t save the change',
};
