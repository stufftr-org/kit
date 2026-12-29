// @vitest-environment happy-dom
import { deferredUpload } from '@stufftr/local';
import { prefersEncryptedFiles, rememberEncryptedFiles } from '@stufftr/local/browser';
import { afterEach, expect, it, vi } from 'vitest';
import './input';
import type { StrMediaInput } from './input';

vi.mock('../browser/compress', () => ({
  compressImage: async (file: File) => file,
  preferredQuality: () => 'mid',
  rememberQuality: () => {},
}));

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
});

const option = (input: StrMediaInput) =>
  input.shadowRoot?.querySelector<HTMLInputElement>('[part=encrypt-files] input');

it('offers encryption where the post can go to a private space; the photo then waits (#790)', async () => {
  const fetched = vi.fn();
  vi.stubGlobal('XMLHttpRequest', fetched);
  const input = document.createElement('str-media-input') as StrMediaInput;
  document.body.append(input);
  await input.updateComplete;
  expect(option(input)).toBeNull();

  input.encryptFiles = true;
  await input.updateComplete;
  expect(option(input)?.checked).toBe(false); // Off until the author chooses it
  option(input)?.click();
  expect(prefersEncryptedFiles()).toBe(true);
  await input.addFiles?.([new File(['x'], 'a.jpg', { type: 'image/jpeg' })]);
  const [url = ''] = input.value;
  expect(url).toMatch(/^pending:/);
  expect(deferredUpload(url)?.upload.atPublish).toBe(true);
  expect(fetched).not.toHaveBeenCalled();

  // Another place changed it
  rememberEncryptedFiles(false);
  await input.updateComplete;
  expect(option(input)?.checked).toBe(false);
  vi.unstubAllGlobals();
});
