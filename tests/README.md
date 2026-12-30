# Tests

This directory contains the test suite for the stufftr project, including unit tests and end-to-end (E2E) tests.

## Structure

```
tests/
├── e2e/                      # End-to-end integration tests
│   ├── manifest-workflow.test.ts  # Tests for manifest publishing and retrieval
│   └── plugin-integration.test.ts # Tests for plugin integration
├── helpers/                  # Test utilities and mocks
│   └── mock-relay.ts         # Mock Nostr relay for testing
├── vitest.config.ts          # Vitest configuration for E2E tests
└── tsconfig.json             # TypeScript configuration for tests
```

## Running Tests

### All Tests

```bash
pnpm test:all
```

### Unit Tests Only

```bash
# Run all package unit tests
pnpm test

# Run specific package tests
pnpm --filter @stufftr/manifest test

# Watch mode
pnpm test:watch
```

### E2E Tests Only

```bash
# Run E2E tests
pnpm test:e2e

# Watch mode
pnpm test:e2e:watch
```

### Browser Tests

The hand tests of #729 as Playwright tests (tests/browser), against the built pages served
locally, in Chromium, Firefox and WebKit, at desktop and 390 px, light and dark (12 projects).

```bash
pnpm build:pages                 # once, and after changing code
pnpm test:browser                # all projects
pnpm test:browser --project=webkit-phone-dark -g "Relays set to Ask"
```

- Nothing leaves the machine: every WebSocket is answered by the tests' local relay
  (`support/localRelay.ts`, one store per relay URL), and every request to another host is
  blocked. A worker's sockets can't be answered there, so Chromium finds no host but the
  local one, and what a group shares goes through Evolu's own relay (`@evolu/relay`), started
  beside the pages. Signing uses a test `window.nostr` with throwaway keys made per run
  (`support/testSigner.ts`).
- Each item of #729 is one test, named after it. An item that can't be tested in a browser is
  skipped with its reason.
- `postTypes.spec.ts` (#755) takes every example post type of the manifest creator through
  compose, each publish format, publish, read, edit and someone else's edit, with sample values
  from the type's fields (`support/postTypes.ts`). It reads the examples from
  `tools/manifest-creator/lib/examples.ts`, so a new one is covered by itself, and runs in
  `chromium-desktop-light` only. A type that fails for a known bug is listed in its `KNOWN`, with
  the issue: expected to fail until that is fixed.
- `docsExamples.spec.ts` (#872) opens every live example of the docs' component pages
  (`docs/components/examples`, not the code-only ones) and checks that it draws its own spec and
  has each of its labels, in `chromium-desktop-light`.
- CI runs all of them on every pull request in `chromium-desktop-light` and `chromium-phone-light`
  (`ci.yml`, job `browser`); on failure the results page and traces are the run's
  `browser-test-results-<size>` artifact. Dark, Firefox and WebKit run by hand.
- `tests/browser/results/index.html` shows every item per project, passed, failed or not
  testable, with its screenshots; failed tests keep a trace
  (`pnpm exec playwright show-trace <path>`).
- The browsers come with Playwright: `pnpm exec playwright install` if they are missing.
- Real Safari, a short check over WebDriver: `node tests/browser/safari.mjs` (once:
  `safaridriver --enable`, and Safari → Settings → Developer → Allow remote automation). It
  loads each page light and dark and tries the demo's header links; screenshots go to
  `tests/browser/results/safari/`. Safari can't be routed, so the pages are served with a
  Content-Security-Policy that allows no host but the local one (`serve.mjs --isolate`), and
  nothing is signed.

### Individual Package Tests

```bash
# Core package
cd packages/core && pnpm test

# Hashtag plugin
cd packages/plugin-hashtag && pnpm test

# Geo plugin
cd packages/plugin-geo && pnpm test
```

## Test Coverage

### Unit Tests

Each package has its own unit tests:

- **@stufftr/manifest**: Tests for manifest validation, event coordination, NIP-78 utilities
- **@stufftr/core**: Tests for the Nostr and plain helpers
  - `manifest.test.ts`: Manifest validation and utility functions
  - `coordinator.test.ts`: Event coordination and form data validation
  - `nip78.test.ts`: NIP-78 manifest storage utilities

- **@stufftr/plugin-hashtag**: Tests for hashtag plugin
  - `core.test.ts`: Hashtag normalization, extraction, validation, serialization

- **@stufftr/plugin-geo**: Tests for geo location plugin
  - `core.test.ts`: Geohash encoding/decoding, validation, formatting

### E2E Tests

End-to-end tests use a mock Nostr relay to simulate real-world workflows:

- **manifest-workflow.test.ts**: Full workflow tests
  - Publishing manifests to relay
  - Creating posts with manifest references
  - Multi-kind event bundles
  - Geohash prefix queries (NIP-52)
  - Hashtag queries
  - Parameterized replaceable events

- **plugin-integration.test.ts**: Plugin integration tests
  - Plugin validation workflows
  - Hashtag normalization in real posts
  - Geo coordinate encoding
  - Complex multi-plugin posts
  - Auto-extraction of hashtags from content
  - Plugin serialize/deserialize round-trips

## Mock Relay

The mock Nostr relay (`helpers/mock-relay.ts`) provides:

- Event storage and retrieval
- Filter-based queries
- Support for all NIPs implemented in the project
- Parameterized replaceable event handling
- Tag-based filtering (hashtags, geohash, etc.)

Example usage:

```typescript
import {
  MockNostrRelay,
  generateMockKeypair,
  mockSignEvent,
} from "../helpers/mock-relay";

const relay = new MockNostrRelay();
const keypair = generateMockKeypair();

// Publish an event
const unsignedEvent = {
  /* ... */
};
const signedEvent = mockSignEvent(unsignedEvent, keypair.privkey);
await relay.publish(signedEvent);

// Query events
const events = await relay.query([{ kinds: [1], authors: [keypair.pubkey] }]);
```

## Writing Tests

### Unit Tests

Unit tests should be colocated with the source files:

```typescript
// packages/core/src/example.test.ts
import { describe, it, expect } from "vitest";
import { myFunction } from "./example";

describe("myFunction", () => {
  it("should do something", () => {
    expect(myFunction()).toBe("expected");
  });
});
```

Data that several packages' tests share (the example manifests of #691, `formatExamples`; specs such as `twoPosts`) is in `tools/test-fixtures` (`@stufftr/test-fixtures`, private, never published): a package's tests import it as a dev dependency (`import { reviewManifest } from '@stufftr/test-fixtures/formatExamples'`), so it stays out of the packages' source.

### E2E Tests

E2E tests go in the `tests/e2e/` directory:

```typescript
// tests/e2e/my-workflow.test.ts
import { describe, it, expect, beforeEach } from "vitest";
import { MockNostrRelay, generateMockKeypair } from "../helpers/mock-relay";

describe("My Workflow", () => {
  let relay: MockNostrRelay;
  let keypair: ReturnType<typeof generateMockKeypair>;

  beforeEach(() => {
    relay = new MockNostrRelay();
    keypair = generateMockKeypair();
  });

  it("should handle the workflow", async () => {
    // Test implementation
  });
});
```

## CI Integration

Tests are run automatically on:

- Pre-commit (via lefthook)
- Pull requests
- Main branch pushes

## Test Philosophy

1. **Unit tests** focus on individual functions and modules in isolation
2. **E2E tests** verify complete workflows with mocked external dependencies
3. Nostr relay interactions are always mocked for deterministic, fast tests
4. Tests should be independent and not rely on shared state
5. Use descriptive test names that explain the expected behavior
