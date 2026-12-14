'use client';

/**
 * Advanced mode of this device (`@stufftr/posts/browser`): manifests may publish any kind
 * and a custom `d` tag on 30078. Every composer on the site follows it, the preview's included.
 */

import { advancedMode, onAdvancedModeChange, setAdvancedMode } from '@stufftr/posts/browser';
import { useEffect, useState } from 'react';

const HINT =
  'Lets manifests publish any event kind (profiles, follow lists, relay lists…) and their own d tag on kind 30078. For building manifests: a wrong one can overwrite your account data. Your signer still asks before signing.';

export function AdvancedModeToggle() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(advancedMode());
    return onAdvancedModeChange(setOn);
  }, []);

  return (
    <label className="str-checkbox" title={HINT}>
      <input type="checkbox" checked={on} onChange={(e) => setAdvancedMode(e.target.checked)} />
      ⚙️ Advanced mode (any kind)
    </label>
  );
}
