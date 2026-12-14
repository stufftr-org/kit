/**
 * The text of an advanced mode switch, English defaults; apps override any of it. Framework-free,
 * so any UI shows the same warning before the mode is turned on (#671)
 */
export interface AdvancedModeMessages {
  /** The switch */
  label: string;
  /** Shown before turning it on, to confirm */
  warning: string;
  turnOn: string;
  cancel: string;
  /** Shown while it is on */
  isOn: string;
}

export const DEFAULT_ADVANCED_MODE_MESSAGES: AdvancedModeMessages = {
  label: 'Advanced mode (any kind)',
  warning:
    'Advanced mode lets a manifest publish any kind of event. A wrong or malicious manifest could then replace your profile, your follow list or your relay list, or delete your posts, with whatever it puts in the form. Turn it on only while you build or test manifests you trust, and read what your signer asks you to sign.',
  turnOn: 'Turn on advanced mode',
  cancel: 'Cancel',
  isOn: 'Advanced mode is on: manifests may publish any kind of event, your profile and follow list included.',
};
