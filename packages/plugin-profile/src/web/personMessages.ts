/** User-facing text of <str-person>, <str-person-scan> and <str-follow>, with English defaults apps can override */
export interface PersonMessages {
  follow: string;
  following: string;
  unfollow: string;
  /** Following or unfollowing failed; the reason follows */
  failed: (reason: string) => string;
  /** Opens the person's QR code */
  qrCode: string;
  copyKey: string;
  /** Without a `person`, nobody signed in */
  signIn: string;
  startChat: string;
  scan: string;
  scanAgain: string;
  /** The scanned code names nobody; its text follows */
  noPerson: string;
}

export const DEFAULT_PERSON_MESSAGES: PersonMessages = {
  follow: 'Follow',
  following: 'Following',
  unfollow: 'Unfollow',
  failed: (reason) => `Nothing was changed: ${reason}`,
  qrCode: 'QR code',
  copyKey: 'Copy the public key',
  signIn: 'Sign in to see your profile here',
  startChat: 'Start chat',
  scan: 'Scan a QR code',
  scanAgain: 'Scan another',
  noPerson: 'This code names no person. It says:',
};
