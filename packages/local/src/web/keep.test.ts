// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@stufftr/ui/web/theme-editor';
import { THEME_KEEP_DELAY_MS } from '@stufftr/ui/web/theme-editor';
import { type Keeper, readKept, registerKeeper } from '../keep';
import { clearKeepChoices, keepChoiceOf } from '../keepChoices';
import { hasKeepPrompt } from '../keepQuestion';
import { writeKeptValue } from '../keptValues';
import { ensureKeepPrompt } from './keep';

const stops: (() => void)[] = [];
afterEach(() => {
  document.body.replaceChildren();
  for (const stop of stops.splice(0)) stop();
  clearKeepChoices();
  localStorage.clear();
  vi.useRealTimers();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** The open question's dialog, once the prompt shows one */
async function dialog() {
  const prompt = document.querySelector('str-keep-prompt');
  await prompt?.updateComplete;
  const confirm = prompt?.shadowRoot?.querySelector('str-confirm-dialog');
  await confirm?.updateComplete;
  return confirm ?? undefined;
}

/** `<str-kept-settings>` on the page: its `<str-kept-data>`, drawn */
async function keptData() {
  const settings = document.createElement('str-kept-settings');
  document.body.append(settings);
  await settings.updateComplete;
  const list = settings.shadowRoot?.querySelector('str-kept-data');
  await list?.updateComplete;
  return list ?? undefined;
}

const button = (el: Element | undefined, text: string) =>
  [...(el?.shadowRoot?.querySelectorAll('button') ?? [])].find(
    (b) => b.textContent?.trim() === text
  );

function sharedKeeper() {
  const written: Record<string, unknown>[] = [];
  const keeper: Keeper = {
    read: async () => ({ success: true, data: undefined }),
    write: async () => ({ success: false, error: new Error('one write: writeAll') }),
    writeAll: async (values) => {
      written.push({ ...values });
      return { success: true, data: undefined };
    },
    explicit: true,
    shared: true,
  };
  return { keeper, written };
}

describe('<str-keep-prompt>', () => {
  it('asks where the value goes and who can read it; "Only on this device" keeps it here', async () => {
    const values = new Map<string, unknown>();
    stops.push(
      registerKeeper('private', {
        read: async (key) => ({ success: true, data: values.get(key) }),
        write: async (key, value) => {
          values.set(key, value);
          return { success: true, data: undefined };
        },
      })
    );
    ensureKeepPrompt();
    expect(hasKeepPrompt()).toBe(true);
    const writing = writeKeptValue('private', 'k', 1, { label: 'Your genre' });
    const confirm = await dialog();
    expect(confirm?.heading).toBe('Keep this outside this device?');
    expect(confirm?.message).toContain('Your genre would be kept in your private space');
    expect(confirm?.message).toContain('Only you can read it');
    button(confirm, 'Only on this device')?.click();
    expect(await writing).toEqual({ success: true, data: 'device' });
    expect(values.size).toBe(0);
    expect(keepChoiceOf('k')?.keep).toBe('device');
    // Asked once: the choice holds
    expect(await writeKeptValue('private', 'k', 2)).toEqual({ success: true, data: 'device' });
    expect(await dialog()).toBeUndefined();
  });
});

describe('<str-keep-prompt> for a community', () => {
  it('names the group whose members will see the value (#713)', async () => {
    stops.push(
      registerKeeper('community:group-1', {
        read: async () => ({ success: true, data: undefined }),
        write: async () => ({ success: true, data: undefined }),
        reach: 'community',
        group: 'Jazz club',
      })
    );
    ensureKeepPrompt();
    const writing = writeKeptValue('community:group-1', 'k', 1, { label: 'Your genre' });
    const confirm = await dialog();
    expect(confirm?.message).toBe(
      'Your genre would be kept in the group space of Jazz club. Members of Jazz club will see this.'
    );
    button(confirm, 'Keep it there')?.click();
    expect(await writing).toEqual({ success: true, data: 'community:group-1' });
    const list = await keptData();
    expect(list?.shadowRoot?.textContent).toContain('Shared with the members of Jazz club');
  });
});

describe('<str-keep-prompt> closed', () => {
  it('keeps the value on this device for this page and asks again later (Q30 on #713)', async () => {
    const values = new Map<string, unknown>();
    stops.push(
      registerKeeper('private', {
        read: async (key) => ({ success: true, data: values.get(key) }),
        write: async (key, value) => {
          values.set(key, value);
          return { success: true, data: undefined };
        },
      })
    );
    ensureKeepPrompt();
    const writing = writeKeptValue('private', 'k', 1, { label: 'Your genre' });
    const confirm = await dialog();
    confirm?.close();
    expect(await writing).toEqual({ success: true, data: 'device' });
    expect(values.size).toBe(0);
    // No choice kept: the question comes back on the next visit
    expect(keepChoiceOf('k')).toBeUndefined();
    // On this page it isn't asked again
    expect(await writeKeptValue('private', 'k', 2)).toEqual({ success: true, data: 'device' });
    expect(await readKept('device', 'k')).toEqual({ success: true, data: 2 });
  });
});

describe('<str-theme-editor keep="nostr">', () => {
  it('keeps changes on this device and writes the shared settings only on "Use for all apps"', async () => {
    const { keeper, written } = sharedKeeper();
    stops.push(registerKeeper('nostr', keeper));
    vi.useFakeTimers();
    const el = document.createElement('str-theme-editor');
    el.keep = 'nostr';
    document.body.append(el);
    await el.updateComplete;
    await vi.advanceTimersByTimeAsync(0);
    el.theme = { scheme: 'dark', roundness: 0.5 };
    await el.updateComplete;
    await vi.advanceTimersByTimeAsync(THEME_KEEP_DELAY_MS);
    expect(written).toEqual([]);
    expect(await readKept('device', 'theme')).toEqual({
      success: true,
      data: { scheme: 'dark', roundness: 0.5 },
    });
    expect(await dialog()).toBeUndefined();
    vi.useRealTimers();

    button(el, 'Use for all apps')?.click();
    await settle();
    const confirm = await dialog();
    expect(confirm?.message).toContain('Any app you let decrypt your data can read it');
    // What each shared setting holds, as the theme editor registered them (Q31 on #713)
    expect(confirm?.message).toContain('Light, dark or system');
    expect(confirm?.message).toContain('Your theme: its design system');
    button(confirm, 'Keep it there')?.click();
    await settle();
    expect(written).toEqual([
      { theme: 'dark', 'x-stufftr-theme': { scheme: 'dark', roundness: 0.5 } },
    ]);
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('.share [role="status"]')?.textContent).toContain(
      'Your other apps get this theme'
    );
  });

  it('shows no "Use for all apps" for a target written as values change', async () => {
    const el = document.createElement('str-theme-editor');
    el.keep = 'device';
    document.body.append(el);
    await el.updateComplete;
    expect(button(el, 'Use for all apps')).toBeUndefined();
  });
});

describe('<str-kept-settings>', () => {
  it('lists the user’s choices; switching one off keeps the value on this device', async () => {
    const values = new Map<string, unknown>([['page#/genre', 'jazz']]);
    stops.push(
      registerKeeper('private', {
        read: async (key) => ({ success: true, data: values.get(key) }),
        write: async (key, value) => {
          values.set(key, value);
          return { success: true, data: undefined };
        },
      })
    );
    ensureKeepPrompt();
    const writing = writeKeptValue('private', 'page#/genre', 'jazz', { label: 'Genre' });
    button(await dialog(), 'Keep it there')?.click();
    await writing;

    const list = await keptData();
    const box = list?.shadowRoot?.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(list?.shadowRoot?.textContent).toContain('Genre');
    expect(list?.shadowRoot?.textContent).toContain('Synced to your devices');
    expect(box.checked).toBe(true);
    box.checked = false;
    box.dispatchEvent(new Event('change'));
    await settle();
    expect(keepChoiceOf('page#/genre')?.keep).toBe('device');
    expect(await readKept('device', 'page#/genre')).toEqual({ success: true, data: 'jazz' });
  });
});
