// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';

describe('crossOriginWorker', () => {
  it('starts the same shared worker each time on a page', async () => {
    const urls: string[] = [];
    class FakeSharedWorker {
      constructor(url: string | URL) {
        urls.push(String(url));
      }
    }
    vi.stubGlobal('SharedWorker', FakeSharedWorker);
    const { crossOriginWorker } = await import('./crossOriginWorker');
    const script = new URL('https://cdn.example/Shared.worker.js');
    crossOriginWorker(FakeSharedWorker, script);
    crossOriginWorker(FakeSharedWorker, script);
    expect(urls[0]).toMatch(/^blob:/);
    expect(urls[1]).toBe(urls[0]);
    vi.unstubAllGlobals();
  });
});
