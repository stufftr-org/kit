'use client';

import { type KeyboardEvent, useId, useMemo, useState } from 'react';
import { DEFAULT_MAP_MESSAGES, type MapMessages } from '../mapMessages';
import type { MapStore } from '../mapStore';
import { searchResults, searchStatus } from '../searchResults';
import { Icon } from './icon';
import { useMapState } from './useMapStore';

export interface StrMapSearchProps {
  store: MapStore;
  messages?: Partial<MapMessages>;
  className?: string;
}

/** The search of a map: its own places while typing, OpenStreetMap (and Google, when on) on Enter */
export function StrMapSearch({ store, messages, className = '' }: StrMapSearchProps) {
  const { query, groups, canSubmit } = useMapState(store);
  const m = useMemo(() => ({ ...DEFAULT_MAP_MESSAGES, ...messages }), [messages]);
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string>();
  const list = useId();
  const found = searchResults(groups, m);
  const lines = searchStatus(groups, canSubmit, m);
  const shown = open && (found.length > 0 || lines.length > 0);
  const active = found.findIndex(({ id }) => id === chosen);

  const pick = (index: number): void => {
    const picked = found[index];
    if (!picked) return;
    setOpen(false);
    setChosen(undefined);
    void store.pick(picked.hit);
  };

  const submit = (): void => {
    setOpen(true);
    store.submitSearch();
  };

  const step = (by: 1 | -1): void => {
    const from = active < 0 && by < 0 ? 0 : active;
    setChosen(found[(from + by + found.length) % found.length]?.id);
  };

  // The keys of <str-search-list>: ↑/↓ choose (wrapping), Enter picks the chosen one or searches,
  // Escape closes. True when the key was used
  const press = (key: string): boolean => {
    if (key === 'Enter') {
      if (shown && active >= 0) pick(active);
      else submit();
      return true;
    }
    if (!shown) return false;
    if (key === 'Escape') setOpen(false);
    else if (key === 'ArrowDown') step(1);
    else if (key === 'ArrowUp') step(-1);
    else return false;
    return true;
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.nativeEvent.isComposing || !press(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <search className={`str-map-search ${className}`}>
      {/* Not a form: the map may be in the app's, and forms can't be nested */}
      <div className="str-map-search-row">
        <input
          className="str-input"
          type="text"
          role="combobox"
          enterKeyHint="search"
          autoComplete="off"
          aria-label={m.searchLabel}
          aria-autocomplete="list"
          aria-controls={list}
          aria-expanded={shown && found.length > 0}
          aria-activedescendant={shown && active >= 0 ? `${list}-${active}` : undefined}
          placeholder={m.searchPlaceholder}
          value={query}
          onChange={(event) => {
            setOpen(true);
            store.setQuery(event.target.value);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
        {query && (
          <button
            type="button"
            className="str-icon-button"
            aria-label={m.clearSearch}
            title={m.clearSearch}
            onClick={store.clearSearch}
          >
            <Icon name="close" />
          </button>
        )}
        <button type="button" className="str-button str-filled" onClick={submit}>
          {m.search}
        </button>
      </div>
      <div className="str-map-results" hidden={!shown}>
        <div id={list} role="listbox" aria-label={m.searchLabel}>
          {found.map(({ id, hit, group }, index) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the field has the keys (combobox pattern)
            <div
              key={id}
              id={`${list}-${index}`}
              role="option"
              tabIndex={-1}
              aria-selected={index === active}
              className="str-map-result"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(index)}
            >
              <span>
                {hit.item.name}
                <small>{hit.item.address ?? hit.item.category}</small>
              </span>
              <span className="str-badge">{group}</span>
            </div>
          ))}
        </div>
        {lines.map((line) => (
          <p key={line} role="status">
            {line}
          </p>
        ))}
      </div>
    </search>
  );
}
