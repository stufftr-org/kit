// @vitest-environment happy-dom
import { rememberUploadLater } from '@stufftr/local/browser';
import type { PostField } from '@stufftr/manifest/types';
import { afterEach, describe, expect, it, vi } from 'vitest';

const prepareUploadLater = vi.fn(async () => ({ url: 'https://mine.example/abc.jpg' }));
const uploadMedia = vi.fn(async () => ({ url: 'https://mine.example/now.jpg' }));
vi.mock('./uploadLater', () => ({ prepareUploadLater }));
vi.mock('./uploadMedia', () => ({ uploadMedia }));
vi.mock('./compress', () => ({
  compressImage: async (file: File) => file,
  preferredQuality: () => 'mid',
}));

const { uploadIntoContent } = await import('./upload');

const text = { id: 'text', type: 'string', mapTo: [] } as unknown as PostField;
const file = () => new File(['x'], 'pub.jpg', { type: 'image/jpeg' });

async function added(uploadLater: boolean) {
  let content = 'Great pub';
  await uploadIntoContent([file()], text, {
    formData: {},
    getFormData: () => ({ text: content }),
    onUpdateField: (_id, value) => {
      content = String(value);
    },
    uploadLater,
  });
  return content;
}

afterEach(() => {
  prepareUploadLater.mockClear();
  uploadMedia.mockClear();
  localStorage.clear();
});

describe('“Add media” and “On Wi-Fi only” (#721, #691 round 7)', () => {
  it('waits for Wi-Fi when the post offers it and the user chose it', async () => {
    rememberUploadLater(true);
    expect(await added(true)).toBe('Great pub\nhttps://mine.example/abc.jpg');
    expect(prepareUploadLater).toHaveBeenCalledTimes(1);
    expect(uploadMedia).not.toHaveBeenCalled();
  });

  it('uploads now when the user didn’t choose it, or the post doesn’t offer it', async () => {
    expect(await added(true)).toBe('Great pub\nhttps://mine.example/now.jpg');
    rememberUploadLater(true);
    expect(await added(false)).toBe('Great pub\nhttps://mine.example/now.jpg');
    expect(prepareUploadLater).not.toHaveBeenCalled();
  });
});
