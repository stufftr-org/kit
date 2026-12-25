import { closeOnLeave } from '../browser/closeOnLeave';
import type { MapMessages } from '../mapMessages';
import type { MapState, MapStore } from '../mapStore';
import { Icon } from './icon';

export interface LayersProps {
  store: MapStore;
  state: MapState;
  text: MapMessages;
}

/** The sources to switch on and off: a button with a list, however many there are */
export function Layers({ store, state, text }: LayersProps) {
  const sources = store.sources();
  if (sources.length < 2) return null;
  return (
    <details className="str-map-layers" ref={closeOnLeave}>
      <summary
        className="str-icon-button str-map-control"
        aria-label={text.sources}
        title={text.sources}
      >
        <Icon name="layers" />
      </summary>
      <fieldset className="str-map-layer-list" aria-label={text.sources}>
        {sources.map((source) => {
          const { hidden = false, count = 0 } = state.sources[source.id] ?? {};
          return (
            <label key={source.id}>
              <input
                type="checkbox"
                className="str-checkbox"
                checked={!hidden}
                onChange={() => store.showSource(source.id, hidden)}
              />
              <span className="icon" style={{ color: source.color }}>
                {source.icon ?? '●'}
              </span>
              <span className="name">{source.label ?? source.id}</span>
              {count > 0 && <span className="muted">{count}</span>}
            </label>
          );
        })}
      </fieldset>
    </details>
  );
}
