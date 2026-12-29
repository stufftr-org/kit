'use client';

import { type FormEvent, useEffect, useId, useMemo, useState } from 'react';
import { ensureMapStyles } from '../browser/mapCss';
import { followMapSettings, saveMapSettings } from '../browser/userSettings';
import { DEFAULT_MAP_MESSAGES, type MapMessages } from '../mapMessages';
import {
  invalidMapSettings,
  mapKeysNeeded,
  splitMapKeys,
  type UserMapSettings,
} from '../mapSettings';

type TextSetting = Exclude<keyof UserMapSettings, 'googleSearch'>;
const FIELDS = [
  { name: 'tilesUrl', hint: 'tilesHint' },
  { name: 'tilesKey' },
  { name: 'nominatimUrl' },
  { name: 'nominatimKey' },
  { name: 'overpassUrl' },
  { name: 'overpassKey' },
  { name: 'googleApiKey', hint: 'googleKeyHint' },
] as const satisfies readonly { name: TextSetting; hint?: keyof MapMessages }[];
const GOOGLE_CHOICES = ['off', 'session', 'always'] as const;

export interface StrMapSettingsProps {
  messages?: Partial<MapMessages>;
  onSaved?: () => void;
}

/** The user's own map servers and Google key, used by every map (`keepMapSettingsIn` to sync them) */
export function StrMapSettings({ messages, onSaved }: StrMapSettingsProps) {
  const m = useMemo(() => ({ ...DEFAULT_MAP_MESSAGES, ...messages }), [messages]);
  // As they are kept, and what the user changed here since
  const [kept, setKept] = useState<UserMapSettings>({});
  const [changed, setChanged] = useState<UserMapSettings>({});
  const settings = { ...kept, ...changed };
  const [invalid, setInvalid] = useState<readonly string[]>([]);
  const [saved, setSaved] = useState(false);
  const id = useId();
  const needed = mapKeysNeeded(settings);
  useEffect(() => {
    ensureMapStyles(document.body);
    return followMapSettings(setKept);
  }, []);
  const change = (next: UserMapSettings): void => {
    setChanged((now) => ({ ...now, ...next }));
    setSaved(false);
  };
  const save = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const next = splitMapKeys(changed);
    setChanged(next);
    const bad = invalidMapSettings({ ...kept, ...next });
    setInvalid(bad);
    if (bad.length > 0) return;
    await saveMapSettings(next);
    setChanged({});
    setSaved(true);
    onSaved?.();
  };
  return (
    <form className="str-map-settings" onSubmit={(event) => void save(event)}>
      <p className="str-hint">{m.settingsHint}</p>
      {FIELDS.map((field) => {
        const { name } = field;
        const isSecret = name.endsWith('Key');
        const isShown = !isSecret || name === 'googleApiKey' || needed.some((key) => key === name);
        if (!isShown) return null;
        const bad = invalid.includes(name);
        const problem = isSecret ? m.missingKey : m.invalidUrl;
        const hint = bad ? problem : 'hint' in field ? m[field.hint] : undefined;
        return (
          <div className="str-field" key={name}>
            <label className="str-label" htmlFor={`${id}-${name}`}>
              {m[name]}
            </label>
            <input
              id={`${id}-${name}`}
              className={isSecret ? 'str-input str-secret' : 'str-input'}
              type="text"
              autoCapitalize="off"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={bad || undefined}
              aria-describedby={hint ? `${id}-${name}-hint` : undefined}
              value={settings[name] ?? ''}
              onChange={(event) => change({ [name]: event.target.value })}
            />
            {hint && (
              <span id={`${id}-${name}-hint`} className={bad ? 'str-field-error' : 'str-hint'}>
                {hint}
              </span>
            )}
          </div>
        );
      })}
      <div className="str-field">
        <label className="str-label" htmlFor={`${id}-google`}>
          {m.googleSearch}
        </label>
        <select
          id={`${id}-google`}
          className="str-input"
          value={settings.googleSearch ?? 'off'}
          onChange={(event) =>
            change({ googleSearch: GOOGLE_CHOICES.find((choice) => choice === event.target.value) })
          }
        >
          {GOOGLE_CHOICES.map((choice) => (
            <option key={choice} value={choice}>
              {m.googleSearchOptions[choice]}
            </option>
          ))}
        </select>
      </div>
      <div>
        <button type="submit" className="str-button str-filled">
          {m.save}
        </button>
        <span role="status">{saved && m.saved}</span>
      </div>
    </form>
  );
}
