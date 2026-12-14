// @vitest-environment happy-dom

import { registerAction } from '@stufftr/plugins/actions';
import { registerField } from '@stufftr/plugins/fields';
import { describe, expect, it, vi } from 'vitest';

const text = (el: Element) => el.shadowRoot?.textContent?.replace(/\s+/g, ' ') ?? '';
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('composer submit area', async () => {
  await import('./index');

  const make = async (manifest: unknown, prefill: Record<string, unknown>) => {
    const c = document.createElement('str-post-composer') as unknown as HTMLElement &
      Record<string, unknown>;
    c.manifest = manifest;
    c.autoPublish = true;
    c.pubkey = 'a'.repeat(64);
    c.prefill = prefill;
    document.body.appendChild(c);
    await (c as unknown as { updateComplete: Promise<void> }).updateComplete;
    c.shadowRoot?.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    for (let i = 0; i < 5; i++) await tick();
    await (c as unknown as { updateComplete: Promise<void> }).updateComplete;
    return c;
  };

  it('lists missing required fields next to the button', async () => {
    const manifest = {
      id: 'm',
      version: '1',
      fields: [
        {
          id: 'title',
          type: 'string',
          uiPlugin: 'text',
          required: true,
          mapTo: [{ kind: 1, target: 'tag', tagName: 'title' }],
          metadata: { label: 'Title' },
        },
        {
          id: 'body',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
        },
      ],
    };
    const c = await make(manifest, { body: 'hi' });
    expect(text(c)).toContain('Please fix these fields: Title');
    expect(text(c)).toContain('Create Post');
  });

  it('hooks-only format: runs the publish hooks and after-publish steps, publishes no post', async () => {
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
    const manifest = {
      id: 'save-only',
      version: '1',
      publishFormats: [{ id: 'save', label: 'Save', kinds: [], default: true }],
      fields: [
        {
          id: 'x',
          type: 'string',
          uiPlugin: 'save-test',
          mapTo: [{ kind: 1, target: 'tag', tagName: 'x' }],
        },
      ],
    };
    const published: unknown[] = [];
    document.addEventListener('str-post-published', (e) =>
      published.push((e as CustomEvent).detail)
    );
    const c = await make(manifest, { x: 'v' });
    expect(after).toHaveBeenCalledWith(
      expect.objectContaining({
        value: 'v',
        field: expect.objectContaining({ id: 'x' }),
        events: [],
        formData: { x: 'v' },
      })
    );
    expect(published).toEqual([[]]);
    expect(text(c)).toContain('Done!');
  });

  it('shows the running step, then a timeout error when a hook never settles', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    registerField({ id: 'hang', type: 'string' });
    registerAction({
      id: 'hang-step',
      field: 'hang',
      trigger: 'beforePublish',
      run: () => new Promise(() => {}),
    });
    const manifest = {
      id: 'h',
      version: '1',
      fields: [
        { id: 'x', type: 'string', uiPlugin: 'hang', mapTo: [{ kind: 1, target: 'content' }] },
      ],
    };
    const c = document.createElement('str-post-composer') as unknown as HTMLElement &
      Record<string, unknown>;
    c.manifest = manifest;
    c.autoPublish = true;
    c.pubkey = 'a'.repeat(64);
    c.prefill = { x: 'v' };
    document.body.appendChild(c);
    await (c as unknown as { updateComplete: Promise<void> }).updateComplete;
    c.shadowRoot?.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.advanceTimersByTimeAsync(10);
    await (c as unknown as { updateComplete: Promise<void> }).updateComplete;
    expect(text(c)).toContain('Creating...');
    expect(text(c)).toContain('Publishing linked pages…');
    await vi.advanceTimersByTimeAsync(91_000);
    await (c as unknown as { updateComplete: Promise<void> }).updateComplete;
    expect(text(c)).toContain('Publishing linked pages took too long');
    expect(text(c)).toContain('Create Post');
    vi.useRealTimers();
  });

  it('says it waits for the signer, and blames the signer when that times out', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const { signEvent } = await import('@stufftr/signer');
    window.nostr = {
      getPublicKey: async () => 'a'.repeat(64),
      signEvent: () => new Promise(() => {}),
    } as unknown as typeof window.nostr;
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
    const c = document.createElement('str-post-composer') as unknown as HTMLElement &
      Record<string, unknown>;
    c.manifest = {
      id: 's',
      version: '1',
      fields: [
        { id: 'x', type: 'string', uiPlugin: 'signs', mapTo: [{ kind: 1, target: 'content' }] },
      ],
    };
    c.autoPublish = true;
    c.pubkey = 'a'.repeat(64);
    c.prefill = { x: 'v' };
    document.body.appendChild(c);
    await (c as unknown as { updateComplete: Promise<void> }).updateComplete;
    c.shadowRoot?.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.advanceTimersByTimeAsync(10);
    await (c as unknown as { updateComplete: Promise<void> }).updateComplete;
    expect(text(c)).toContain('Waiting for your signer to approve…');
    await vi.advanceTimersByTimeAsync(91_000);
    await (c as unknown as { updateComplete: Promise<void> }).updateComplete;
    expect(text(c)).toContain("Your signer didn't answer the signing request");
    vi.useRealTimers();
  });

  it('waits for running uploads before building the post, stops when one failed', async () => {
    const { startActivity } = await import('@stufftr/plugins/activity');
    const c = document.createElement('str-post-composer') as unknown as HTMLElement &
      Record<string, unknown>;
    c.manifest = {
      id: 'u',
      version: '1',
      fields: [
        {
          id: 'body',
          type: 'string',
          uiPlugin: 'textarea',
          mapTo: [{ kind: 1, target: 'content' }],
        },
      ],
    };
    c.pubkey = 'a'.repeat(64);
    c.prefill = { body: 'Nice bar' };
    const submitted: unknown[] = [];
    c.addEventListener('str-post-submit', (e) => submitted.push((e as CustomEvent).detail));
    document.body.appendChild(c);
    const updated = () => (c as unknown as { updateComplete: Promise<void> }).updateComplete;
    const submit = async () => {
      c.shadowRoot?.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
      for (let i = 0; i < 5; i++) await tick();
      await updated();
    };
    await updated();

    const upload = startActivity('Uploading a.jpg', { blocksPublish: true });
    await submit();
    expect(text(c)).toContain('Waiting for uploads to finish…');
    expect(submitted).toEqual([]);
    upload.done();
    for (let i = 0; i < 5; i++) await tick();
    expect(submitted).toHaveLength(1);

    c.prefill = { body: 'Again' };
    await updated();
    const failing = startActivity('Uploading b.jpg', { blocksPublish: true });
    await submit();
    failing.fail('HTTP 500');
    for (let i = 0; i < 5; i++) await tick();
    await updated();
    expect(text(c)).toContain('Not published: Uploading b.jpg failed');
    expect(submitted).toHaveLength(1);
    // A failed upload doesn't block: publishing again posts without it
    await submit();
    expect(submitted).toHaveLength(2);
  });
});
