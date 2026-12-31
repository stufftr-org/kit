import '@testing-library/jest-dom';
import '@stufftr/test-fixtures/igniteDom';
import { afterAll, vi } from 'vitest';

// Mock window.nostr for all tests
global.window = global.window || {};
window.nostr = {
  getPublicKey: vi.fn(),
  signEvent: vi.fn(),
  getRelays: vi.fn(),
};

// Mock localStorage
const localStorageMock = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
};
vi.stubGlobal('localStorage', localStorageMock);

// What a test drew may still load its code: a file that ends before that fails the run
afterAll(() => vi.dynamicImportSettled());
