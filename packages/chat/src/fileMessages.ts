/** The texts of the photos and files that go with a message (part of `ChatMessages`) */

export interface FileMessages {
  tooLarge: (names: readonly string[]) => string;
  removeFile: (name: string) => string;
  /** A draft's file that was added on the user's other device */
  fileElsewhere: (name: string) => string;
}

export const DEFAULT_FILE_MESSAGES: FileMessages = {
  tooLarge: (names) => `Too large to send: ${names.join(', ')}`,
  removeFile: (name) => `Remove ${name}`,
  fileElsewhere: (name) => `${name} is on your other device. Send it there, or remove it.`,
};
