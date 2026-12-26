import { readdirSync, readFileSync } from 'node:fs';
import { checkManifest } from '@stufftr/render/checkManifest';
import { describe, expect, it } from 'vitest';
// The components and fields the example manifests use
import '@stufftr/calendar/components';
import '@stufftr/plugin-group/stub';
import '@stufftr/plugin-stars/stub';
import '@stufftr/web/components';
import '@stufftr/web/standard-fields';

// The manifests the skill for people's AI agents starts from (#773)
const EXAMPLES = new URL('../../../skills/build-with-stufftr/examples/', import.meta.url);

describe("the skill's example manifests", () => {
  it.each(readdirSync(EXAMPLES).filter((file) => file.endsWith('.json')))(
    '%s has only warnings for tags of its own',
    async (file) => {
      const { issues } = await checkManifest(
        JSON.parse(readFileSync(new URL(file, EXAMPLES), 'utf8'))
      );
      expect(issues.filter(({ code }) => code !== 'standard-tag')).toEqual([]);
    }
  );
});
