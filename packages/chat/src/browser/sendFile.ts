/** Sending and reading files: encrypted before they leave the device in private chats */

import { blobUrl, blossomFallbacks } from '@stufftr/core/nostr/blossom';
import { fail, ok, type Result } from '@stufftr/local';
import { mediaDim, withoutMetadata } from '@stufftr/plugin-media/browser';
import { fetchBlossomServers, uploadBlobs } from '@stufftr/signer';
import type { Chat } from '../chat';
import { withFiles } from '../fileDrafts';
import type { Attachment, ChatMessage, MessageDraft } from '../types';

/**
 * Servers that take any file, also encrypted ones (many take only photos and videos): for users
 * without media servers of their own (kind 10063), and when theirs refuse the file
 */
const ANY_FILE_SERVERS = [
  'https://blossom.primal.net',
  'https://blossom.ditto.pub',
  'https://nostr.download',
];

const asError = (error: unknown): Error =>
  error instanceof Error ? error : new Error(String(error));

const serversOf = async (pubkey: string): Promise<string[]> => {
  const own = await fetchBlossomServers(pubkey).catch(() => []);
  return own.length > 0 ? own : ANY_FILE_SERVERS;
};

/**
 * Uploads the file to the account's media servers (each keeps a copy); returns its message.
 * Photos lose their metadata (location) first; in private chats the servers only get encrypted
 * bytes.
 */
async function uploadFile(
  chat: Chat,
  conversation: string,
  file: File
): Promise<Result<MessageDraft>> {
  try {
    const clean = await withoutMetadata(file);
    const dim = await mediaDim(clean);
    const prepared = await chat.prepareFile(conversation, {
      data: new Uint8Array(await clean.arrayBuffer()),
      name: file.name,
      type: file.type || 'application/octet-stream',
      ...(dim ? { dim } : {}),
    });
    if (!prepared.success) return prepared;
    const { data, type, toMessage } = prepared.data;
    const servers = await serversOf(chat.pubkey);
    const uploaded = await uploadBlobs(
      [{ data, type }],
      servers,
      (event) => chat.signer.signEvent(event),
      ANY_FILE_SERVERS
    );
    if (!uploaded.success) return fail(uploaded.error);
    const [blob] = uploaded.data;
    return ok(toMessage(blobUrl(blob?.servers[0] ?? '', blob?.sha256 ?? '', type)));
  } catch (error) {
    return fail(asError(error));
  }
}

/** Uploads the file and sends it */
export async function sendFile(
  chat: Chat,
  conversation: string,
  file: File
): Promise<Result<ChatMessage>> {
  const draft = await uploadFile(chat, conversation, file);
  return draft.success ? chat.send(conversation, draft.data) : draft;
}

/**
 * Uploads the files and sends them with the text: in one message where the transport allows it
 * (`withFiles`). Nothing is sent when an upload fails.
 */
export async function sendWithFiles(
  chat: Chat,
  conversation: string,
  files: readonly File[],
  text?: MessageDraft
): Promise<Result<void>> {
  const drafts: MessageDraft[] = [];
  for (const file of files) {
    const draft = await uploadFile(chat, conversation, file);
    if (!draft.success) return draft;
    drafts.push(draft.data);
  }
  for (const draft of withFiles(text, drafts)) {
    const sent = await chat.send(conversation, draft);
    if (!sent.success) return sent;
  }
  return ok(undefined);
}

/** Downloads without telling the server which page asks */
const download = async (url: string): Promise<Uint8Array | undefined> => {
  const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' }).catch(
    () => undefined
  );
  return response?.ok ? new Uint8Array(await response.arrayBuffer()) : undefined;
};

const firstOf = async (urls: readonly string[]): Promise<Uint8Array | undefined> => {
  for (const url of urls) {
    const data = await download(url);
    if (data) return data;
  }
  return undefined;
};

/** Files loaded on this page, newest last: a photo shown again (re-rendered) isn't downloaded again */
const loaded = new Map<string, Promise<Result<Blob>>>();
/** Their object URLs, made once: revoked when the file leaves `loaded` */
const urls = new Map<string, string>();
const KEEP_LOADED = 60;

const fileKey = (message: ChatMessage, attachment: Attachment): string =>
  `${message.id} ${attachment.url}`;

const forget = (key: string): void => {
  loaded.delete(key);
  const url = urls.get(key);
  if (url) URL.revokeObjectURL(url);
  urls.delete(key);
};

/**
 * A message's file, decrypted; from its sender's other media servers when the first lost it.
 * Kept for the page (the last 60); a failed one is tried again next time.
 */
export function loadFile(
  chat: Chat,
  message: ChatMessage,
  attachment: Attachment
): Promise<Result<Blob>> {
  const key = fileKey(message, attachment);
  const kept = loaded.get(key);
  if (kept) return kept;
  const loading = fetchFile(chat, message, attachment)
    .catch((e: unknown) => fail(e instanceof Error ? e.message : String(e)))
    .then((file) => {
      if (!file.success) loaded.delete(key);
      return file;
    });
  loaded.set(key, loading);
  for (const old of loaded.keys()) {
    if (loaded.size <= KEEP_LOADED) break;
    forget(old);
  }
  return loading;
}

/**
 * A message's file as an object URL (`loadFile`), the same one each time it's shown: a row made
 * again shows it at once. Revoked once the file is no longer kept, so don't keep it elsewhere.
 */
export async function fileUrl(
  chat: Chat,
  message: ChatMessage,
  attachment: Attachment
): Promise<Result<string>> {
  const file = await loadFile(chat, message, attachment);
  if (!file.success) return file;
  const key = fileKey(message, attachment);
  const url = urls.get(key) ?? URL.createObjectURL(file.data);
  // Still kept (it may have left `loaded` meanwhile, then it's this caller's alone)
  if (loaded.has(key)) urls.set(key, url);
  return ok(url);
}

async function fetchFile(
  chat: Chat,
  message: ChatMessage,
  attachment: Attachment
): Promise<Result<Blob>> {
  const { url, type } = attachment;
  const data =
    (await download(url)) ??
    (await firstOf(blossomFallbacks(url, await serversOf(message.pubkey))));
  if (!data) return fail('The file is not on its server anymore');
  const opened = await chat.openFile(message, data);
  return opened.success
    ? { success: true, data: new Blob([opened.data as Uint8Array<ArrayBuffer>], { type }) }
    : opened;
}
