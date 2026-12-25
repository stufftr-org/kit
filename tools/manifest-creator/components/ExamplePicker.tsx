'use client';

/** Opens an example manifest, or a new post type to start from */

import type { Envelope } from '@stufftr/manifest/envelope';
import { EXAMPLES, NEW_POST_TYPE } from '../lib/examples';

export function ExamplePicker({
  current,
  onOpen,
}: {
  /** The id of the manifest open now */
  current?: string;
  onOpen: (manifest: Envelope) => void;
}) {
  const selected = Object.entries(EXAMPLES).find(([, example]) => example.id === current)?.[0];
  return (
    <div className="example-picker">
      <label className="str-field">
        <span className="str-label">Example</span>
        <select
          className="str-input"
          value={selected ?? ''}
          onChange={(e) => {
            const example = EXAMPLES[e.target.value];
            if (example) onOpen(example);
          }}
        >
          <option value="" disabled>
            Open an example…
          </option>
          {Object.entries(EXAMPLES).map(([key, example]) => (
            <option key={key} value={key}>
              {String(example.metadata?.name ?? example.id)}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="str-button str-outlined"
        onClick={() => onOpen(NEW_POST_TYPE)}
      >
        New post type
      </button>
    </div>
  );
}
