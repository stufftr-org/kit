/**
 * User-facing text of "Relays named by manifests" in <str-post-local> (#705), with English defaults;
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
  /** Over the relays answered on this device (ticked: read from) */
  answered: string;
  /** Storage refused the change */
  notSaved: string;
}

export const DEFAULT_MANIFEST_RELAYS_MESSAGES: ManifestRelaysMessages = {
  heading: 'Relays named by manifests',
  hint: 'A manifest can name relays to read from. Ask reads from the usual relays and asks you about each one, once; Allow all uses them without asking.',
  mode: 'Relays named by manifests',
  allow: 'Allow all',
  ask: 'Ask',
  answered: 'Relays you answered (ticked: read from)',
  notSaved: 'This device didn’t save the change',
};
