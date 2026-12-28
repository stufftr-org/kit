/** The texts of what goes with a message: photos, files and manifests (part of `ChatMessages`) */

import type { ManifestCardMessages } from '@stufftr/web/manifest-card-messages';

export interface FileMessages {
  tooLarge: (names: readonly string[]) => string;
  removeFile: (name: string) => string;
  /** A draft's file that was added on the user's other device */
  fileElsewhere: (name: string) => string;
  /** The card of a manifest somebody sent: overrides of its texts */
  manifestCard: Partial<ManifestCardMessages>;
  /** Shows the message as it was sent */
  asSent: string;
}

export const DEFAULT_FILE_MESSAGES: FileMessages = {
  tooLarge: (names) => `Too large to send: ${names.join(', ')}`,
  removeFile: (name) => `Remove ${name}`,
  fileElsewhere: (name) => `${name} is on your other device. Send it there, or remove it.`,
  manifestCard: {},
  asSent: 'As it was sent',
};
