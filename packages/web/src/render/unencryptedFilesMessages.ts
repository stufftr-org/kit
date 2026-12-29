/** Text of the warning about a private post's files that anyone can open (#790), English defaults */

export interface UnencryptedFilesMessages {
  /** The post goes to a private space with `count` files anyone can open */
  warning: (count: number) => string;
  /** The button at a file, and the question's */
  deleteFile: string;
  /** Asked before the server is */
  deleteFileHeading: string;
  deleteFileQuestion: (server: string) => string;
  deletingFile: string;
  /** What came of it */
  fileDeleted: (server: string) => string;
  fileKept: (server: string) => string;
  fileNotDeleted: (server: string, reason: string) => string;
}

export const DEFAULT_UNENCRYPTED_FILES_MESSAGES: UnencryptedFilesMessages = {
  warning: (count) =>
    count === 1
      ? "A photo or file in this post isn't encrypted: it's on a public server, where anyone with its address can open it."
      : `${count} photos or files in this post aren't encrypted: they're on public servers, where anyone with their address can open them.`,
  deleteFile: 'Ask to delete',
  deleteFileHeading: 'Ask the server to delete this file?',
  deleteFileQuestion: (server) =>
    `${server} is asked to delete it, signed with your key. If it does, the file is also taken out of this post, and it no longer shows in other posts that use it. The server may refuse, and copies elsewhere stay.`,
  deletingFile: 'Asking…',
  fileDeleted: (server) => `${server} deleted the file. It was taken out of this post.`,
  fileKept: (server) =>
    `${server} accepted the request, but the file can still be opened there: someone else may have uploaded it too, or it takes a while. It was taken out of this post.`,
  fileNotDeleted: (server, reason) =>
    `${server} didn't delete the file (${reason}). It is still in this post.`,
};
