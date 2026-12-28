/** The texts of what goes with a message: photos, files and manifests (part of `ChatMessages`) */

export interface FileMessages {
  tooLarge: (names: readonly string[]) => string;
  removeFile: (name: string) => string;
  /** A draft's file that was added on the user's other device */
  fileElsewhere: (name: string) => string;
  /** What a card of a manifest somebody sent says it is; `manifest`: published, not read yet */
  page: string;
  postType: string;
  manifest: string;
  untitledManifest: string;
  writtenBy: (name: string) => string;
  openManifest: string;
  /** Shows the message as it was sent */
  asSent: string;
}

export const DEFAULT_FILE_MESSAGES: FileMessages = {
  tooLarge: (names) => `Too large to send: ${names.join(', ')}`,
  removeFile: (name) => `Remove ${name}`,
  fileElsewhere: (name) => `${name} is on your other device. Send it there, or remove it.`,
  page: 'Page',
  postType: 'Post type',
  manifest: 'Manifest',
  untitledManifest: 'Untitled',
  writtenBy: (name) => `Written by ${name}`,
  openManifest: 'Open',
  asSent: 'As it was sent',
};
