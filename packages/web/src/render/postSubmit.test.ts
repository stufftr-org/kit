// @vitest-environment happy-dom

import { registerManifestAt } from '@stufftr/manifest/lookup';
import { registerAction } from '@stufftr/plugins/actions';
import { startActivity } from '@stufftr/plugins/activity';
import { registerField } from '@stufftr/plugins/fields';
import type { PublishRequest } from '@stufftr/posts';
import { signEvent } from '@stufftr/signer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setComposerDefaults } from '../composerDefaults';
import './postElement';
import type { StrPost } from './postElement';
import type { StrRender } from './renderElement';

// The plain Publish button, without ▾'s options
setComposerDefaults({ drafts: false });

// Publishing as StrPost does it (#698), moved from <str-post-composer>'s tests: the steps it
// shows, publish hooks that hang, the signer it waits for, and uploads still running

const pubkey = 'a'.repeat(64);
const text = (el: Element | null | undefined) =>
  el?.shadowRoot?.textContent?.replace(/\s+/g, ' ') ?? '';

/** A post type of one field (`type`: a registered field's id) mapped to kind 1 */
const envelopeOf = (id: string, type: string, extra: Record<string, unknown> = {}) => ({
  $schema: 'stufftr:manifest@0.1.0',
  id,
  version: '1.0.0',
  metadata: { name: id },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'post',
        elements: {
          post: { type: 'StrPost', props: extra, children: ['x'] },
          x: {
            type,
            props: { label: 'X', type: 'string', mapTo: [{ kind: 1, target: 'content' }] },
            children: [],
          },
        },
      },
    },
  ],
});

const signer = (sign: () => Promise<unknown>) => {
  window.nostr = { getPublicKey: async () => pubkey, signEvent: sign } as typeof window.nostr;
};

/** A StrPost composing `postType` with `values`, once its type's StrPost is drawn */
async function compose(postType: string, values: Record<string, unknown>, own = {}) {
  const el = document.createElement('str-post') as StrPost;
  Object.assign(el, { mode: 'compose', postType, values, ...own });
  document.body.append(el);
  const inner = () =>
    (el.shadowRoot?.querySelector('str-render') as StrRender | null)?.shadowRoot?.querySelector(
      'str-post'
    ) as StrPost | null;
  // Until its publish button is drawn: the first draw loads its parts, slower on a busy machine
  await vi.waitFor(
    () => expect(inner()?.shadowRoot?.querySelector('button.str-filled')).toBeTruthy(),
    { timeout: 5000 }
  );
  return { el, inner };
}

const publish = (inner: StrPost | null) =>
  inner?.shadowRoot?.querySelector<HTMLButtonElement>('button.str-filled')?.click();

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('publishing a StrPost (#698)', () => {
  it('a format without kinds runs the publish hooks and after-publish steps, publishes no post', async () => {
    signer(async () => {
      throw new Error('nothing to sign');
    });
    const after = vi.fn(async () => undefined);
    registerField({ id: 'save-test', type: 'string' });
    registerAction({
      id: 'save-test-link',
      field: 'save-test',
      trigger: 'beforePublish',
      run: async () => ({ tags: [['a', '30818:hub:tap-house-venue']] }),
    });
    registerAction({
      id: 'save-test-save',
      field: 'save-test',
      trigger: 'afterPublish',
      run: after,
    });
    const unregister = registerManifestAt(
      'save-only',
      envelopeOf('save-only', 'StrSaveTest', {
        publishFormats: [{ id: 'save', label: 'Save', kinds: [], default: true }],
      })
    );
    const published: unknown[] = [];
    document.addEventListener('str-post-published', (e) =>
      published.push((e as CustomEvent).detail.events)
    );
    const { inner } = await compose('save-only', { x: 'v' });
    publish(inner());
    await vi.waitFor(() =>
      expect(after).toHaveBeenCalledWith(
        expect.objectContaining({ value: 'v', events: [], formData: { x: 'v' } })
      )
    );
    expect(published).toEqual([[]]);
    await vi.waitFor(() => expect(text(inner())).toContain('Done!'));
    unregister();
  });

  it('shows the running step, then a timeout error when a hook never settles', async () => {
    signer(() => new Promise(() => {}));
    registerField({ id: 'hang', type: 'string' });
    registerAction({
      id: 'hang-step',
      field: 'hang',
      trigger: 'beforePublish',
      run: () => new Promise(() => {}),
    });
    const unregister = registerManifestAt('hangs', envelopeOf('hangs', 'StrHang'));
    const { inner } = await compose('hangs', { x: 'v' });
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    publish(inner());
    await vi.advanceTimersByTimeAsync(10);
    await inner()?.updateComplete;
    expect(text(inner())).toContain('Publishing linked pages…');
    await vi.advanceTimersByTimeAsync(91_000);
    await inner()?.updateComplete;
    expect(text(inner())).toContain('Publishing linked pages took too long');
    unregister();
  });

  it('says it waits for the signer, and blames the signer when that times out', async () => {
    signer(() => new Promise(() => {}));
    registerField({ id: 'signs', type: 'string' });
    registerAction({
      id: 'signs-step',
      field: 'signs',
      trigger: 'beforePublish',
      run: async () => {
        await signEvent({ kind: 30818, created_at: 0, tags: [], content: '', pubkey: '' });
        return undefined;
      },
    });
    const unregister = registerManifestAt('signs', envelopeOf('signs', 'StrSigns'));
    const { inner } = await compose('signs', { x: 'v' });
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    publish(inner());
    await vi.advanceTimersByTimeAsync(10);
    await inner()?.updateComplete;
    expect(text(inner())).toContain('Waiting for your signer to approve…');
    await vi.advanceTimersByTimeAsync(91_000);
    await inner()?.updateComplete;
    expect(text(inner())).toContain("Your signer didn't answer the signing request");
    unregister();
  });

  it('says a failed publish once, also after trying again; none left once it works (#705)', async () => {
    let fails = true;
    signer(async () => ({}));
    let tries = 0;
    const publisher = async () => {
      tries++;
      if (fails) throw new Error("Your signer didn't answer.");
      return { events: [], afterPublishErrors: [] };
    };
    registerField({ id: 'once', type: 'string' });
    const unregister = registerManifestAt('once', envelopeOf('once', 'StrOnce'));
    const { el, inner } = await compose('once', { x: 'v' }, { publisher });
    const render = () => el.shadowRoot?.querySelector('str-render') as StrRender;
    const told = () => `${text(render())} ${text(inner())}`.split("didn't answer").length - 1;
    const again = async () => {
      const before = tries;
      publish(inner());
      // Until the publish has run and its outcome is drawn
      await vi.waitFor(() => expect(tries).toBe(before + 1));
      await inner()?.updateComplete;
      await render().updateComplete;
    };
    await again();
    await vi.waitFor(() => expect(told()).toBe(1));
    await again();
    expect(told()).toBe(1);
    fails = false;
    await again();
    await vi.waitFor(() => expect(told()).toBe(0));
    unregister();
  });

  it('waits for running uploads before publishing, stops when one failed', async () => {
    const unregister = registerManifestAt('uploads', envelopeOf('uploads', 'StrTextarea'));
    const requests: PublishRequest[] = [];
    const publisher = async (request: PublishRequest) => {
      requests.push(request);
      return { events: [], afterPublishErrors: [] };
    };
    const { inner } = await compose('uploads', { x: 'Nice bar' }, { publisher });

    const upload = startActivity('Uploading a.jpg', { blocksPublish: true });
    publish(inner());
    await vi.waitFor(() => expect(text(inner())).toContain('Waiting for uploads to finish…'));
    expect(requests).toEqual([]);
    upload.done();
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    await vi.waitFor(() => expect(text(inner())).not.toContain('Waiting for uploads'));

    const failing = startActivity('Uploading b.jpg', { blocksPublish: true });
    publish(inner());
    await vi.waitFor(() => expect(text(inner())).toContain('Waiting for uploads to finish…'));
    failing.fail('HTTP 500');
    await vi.waitFor(() =>
      expect(text(inner())).toContain('Not published: Uploading b.jpg failed')
    );
    expect(requests).toHaveLength(1);
    // A failed upload doesn't block: publishing again posts without it
    publish(inner());
    await vi.waitFor(() => expect(requests).toHaveLength(2));
    unregister();
  });
});
