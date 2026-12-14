'use client';

/**
 * Advanced mode of this device (`@stufftr/posts/browser`): manifests may publish any kind and a
 * custom `d` tag on 30078. Every composer on the site follows it, the preview's included. Turning
 * it on asks first, with what it can do to the account (#671).
 */

import { DEFAULT_ADVANCED_MODE_MESSAGES as m } from '@stufftr/posts';
import { advancedMode, onAdvancedModeChange, setAdvancedMode } from '@stufftr/posts/browser';
import { useEffect, useState } from 'react';

export function AdvancedModeToggle() {
  const [on, setOn] = useState(false);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    setOn(advancedMode());
    return onAdvancedModeChange(setOn);
  }, []);

  const change = (checked: boolean) => {
    if (checked) setAsking(true);
    else setAdvancedMode(false);
  };
  const turnOn = () => {
    setAdvancedMode(true);
    setAsking(false);
  };

  return (
    <>
      <label className="str-checkbox" title={on ? m.isOn : undefined}>
        <input type="checkbox" checked={on || asking} onChange={(e) => change(e.target.checked)} />
        ⚙️ {m.label}
      </label>
      {asking && (
        <div className="str-message str-warning advanced-warning" role="alertdialog">
          <p>{m.warning}</p>
          <div className="advanced-warning-actions">
            <button type="button" className="str-button str-filled" onClick={turnOn}>
              {m.turnOn}
            </button>
            <button type="button" className="str-button" onClick={() => setAsking(false)}>
              {m.cancel}
            </button>
          </div>
        </div>
      )}
      {on && !asking && (
        <p className="str-message str-warning advanced-warning" role="status">
          {m.isOn}
        </p>
      )}
    </>
  );
}
