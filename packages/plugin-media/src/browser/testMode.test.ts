// @vitest-environment happy-dom
import type { PostField } from '@stufftr/manifest/types';
import { clearDryRunEntries, dryRunFile, setDryRun } from '@stufftr/signer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../web/input';
import type { StrMediaInput } from '../web/input';
import '../web/view';
import { handleMediaDrop, handleMediaPaste, uploadIntoContent } from './upload';

const servers: string[] = [];
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchBlossomServers: async () => servers,
}));
vi.mock('./compress', () => ({
  compressImage: async (file: File) => file,
  preferredQuality: () => 'mid',
  rememberQuality: () => {},
}));

const send = vi.fn();
const signEvent = vi.fn(async (event: object) => ({ ...event, id: 'id', sig: 'sig' }));
const file = () => new File(['photo'], 'a.jpg', { type: 'image/jpeg' });

beforeEach(() => {
  servers.splice(0, servers.length, 'https://mine.example');
  vi.stubGlobal('fetch', send);
  vi.stubGlobal(
    'XMLHttpRequest',
    class {
      constructor() {
        send();
      }
    }
  );
  Object.assign(window, { nostr: { getPublicKey: async () => 'pk', signEvent } });
  setDryRun(true);
});
afterEach(() => {
  clearDryRunEntries();
  setDryRun(false);
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

const text = { id: 'text', type: 'string', mapTo: [] } as unknown as PostField;

/** What the text says after `add` */
async function textAfter(add: (ctx: Parameters<typeof uploadIntoContent>[2]) => Promise<void>) {
  let content = '';
  await add({
    formData: {},
    getFormData: () => ({ text: content }),
    onUpdateField: (_id, value) => {
      content = String(value);
    },
  });
  return content;
}

describe('test mode asks no file server (#827)', () => {
  it('from the media field, which shows the photo, as the post does', async () => {
    const input = document.createElement('str-media-input') as StrMediaInput;
    document.body.append(input);
    await input.addFiles?.([file()]);
    const [url = ''] = input.value;
    expect(url).toMatch(/^https:\/\/mine\.example\/[0-9a-f]{64}\.jpg$/);
    expect(await (await dryRunFile(url))?.text()).toBe('photo');

    const view = Object.assign(document.createElement('str-media-view'), { value: [url] });
    document.body.append(view);
    await vi.waitFor(() => {
      for (const shown of [input, view]) {
        expect(shown.shadowRoot?.querySelector('img')?.getAttribute('src')).toMatch(/^blob:/);
      }
    });
    expect(send).not.toHaveBeenCalled();
    expect(signEvent).not.toHaveBeenCalled();
  });

  it('from the text: “Add media”, paste and drop, also without a server of their own', async () => {
    servers.length = 0;
    const event = (key: string) =>
      ({
        preventDefault: () => {},
        [key]: { files: [file()], items: [{ kind: 'file', type: 'image/jpeg', getAsFile: file }] },
      }) as never;
    const added = await textAfter((ctx) => uploadIntoContent([file()], text, ctx));
    const pasted = await textAfter((ctx) => handleMediaPaste(event('clipboardData'), text, ctx));
    const dropped = await textAfter((ctx) => handleMediaDrop(event('dataTransfer'), text, ctx));
    for (const url of [added, pasted, dropped]) {
      expect(await (await dryRunFile(url))?.text()).toBe('photo');
    }
    expect(send).not.toHaveBeenCalled();
  });
});
