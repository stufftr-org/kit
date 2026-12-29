// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import './unencryptedFiles';
import type { StrUnencryptedFiles } from './unencryptedFiles';

const deleteFile = vi.hoisted(() => vi.fn());
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  deleteFile,
}));

afterEach(() => document.body.replaceChildren());

const url = `https://files.example/${'a'.repeat(64)}.jpg`;

it('asks a file’s server to delete it only after a question, and says what came of it (#790)', async () => {
  const el = document.createElement('str-unencrypted-files') as StrUnencryptedFiles;
  el.files = [url, 'https://example.com/pic.jpg'];
  const deleted: string[] = [];
  el.addEventListener('str-file-deleted', (e) => deleted.push((e as CustomEvent<string>).detail));
  document.body.append(el);
  await el.updateComplete;
  const root = el.shadowRoot as ShadowRoot;
  const dialog = () => root.querySelector('str-confirm-dialog') as HTMLElement & { open: boolean };
  // Only the one on a Blossom server has a button
  expect(root.querySelector('.message')?.textContent).toContain('2 photos or files');
  expect(root.querySelectorAll('li button')).toHaveLength(1);

  const press = async () => {
    // The question's `close` event of the last time comes later
    await new Promise((resolve) => setTimeout(resolve, 0));
    root.querySelector<HTMLButtonElement>('li button')?.click();
    await el.updateComplete;
    expect(dialog().open).toBe(true);
  };
  await press();
  dialog().dispatchEvent(new CustomEvent('str-cancel'));
  await el.updateComplete;
  expect(deleteFile).not.toHaveBeenCalled();

  deleteFile.mockResolvedValueOnce({ state: 'refused', reason: 'Not yours' });
  await press();
  dialog().dispatchEvent(new CustomEvent('str-confirm'));
  await vi.waitFor(() => expect(root.textContent).toContain('Not yours'));
  expect(deleted).toEqual([]);

  deleteFile.mockResolvedValueOnce({ state: 'deleted' });
  await press();
  dialog().dispatchEvent(new CustomEvent('str-confirm'));
  await vi.waitFor(() => expect(deleted).toEqual([url]));
  el.files = [];
  await el.updateComplete;
  expect(root.textContent).toContain('files.example deleted the file');
  expect(dialog().open).toBe(false);
});
