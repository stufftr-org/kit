'use client';

import { Fragment, type ReactNode, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { fitGoogleCard } from '../browser/googleCard';
import {
  mountPlaceMore,
  type PlaceMore,
  type PlaceMoreOptions,
  placeMoreKey,
} from '../browser/placeMore';
import { onMapConfigChange } from '../mapConfig';
import type { MapItem } from '../mapItem';
import { DEFAULT_MAP_MESSAGES, type MapMessages } from '../mapMessages';
import { type PlaceDetails, placeDetails } from '../placeDetails';
import { Icon } from './icon';

export interface StrPlaceProps {
  item: MapItem;
  /** Its wiki page's address, `null` when it has none; unset: not looked for */
  page?: string | null;
  /** The post type of a place's page (its manifest's id or address): shows the whole page */
  placeType?: string;
  relays?: readonly string[];
  messages?: Partial<MapMessages>;
  /** Shows Close */
  onClose?: () => void;
  /** Shows "Add a review" (`venueOf(item)` fills in a venue field) */
  onReview?: (item: MapItem) => void;
  /** Shows the wiki page's button, or "Add a wiki page" (`page` null) */
  onWiki?: (item: MapItem, page: string | null) => void;
  /** More buttons */
  actions?: ReactNode;
  /** Instead of the posts about the place (the app's registered feed); `false` for none */
  reviews?: ReactNode;
}

/** Draws the place's page or the posts about it into `holder`; says which it is */
function usePlaceMore(item: MapItem, options: PlaceMoreOptions) {
  const holder = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<PlaceMore>({});
  const key = placeMoreKey(item, options);
  const latest = useRef({ item, options });
  latest.current = { item, options };
  useEffect(() => {
    setShown({});
    if (!key) return;
    const container = document.createElement('div');
    let gone = false;
    holder.current?.replaceChildren(container);
    void mountPlaceMore(container, latest.current.item, latest.current.options).then((found) => {
      if (!gone) setShown(found);
    });
    return () => {
      gone = true;
      container.remove();
    };
  }, [key]);
  return { holder, ...shown };
}

function Facts({
  item,
  details,
  text,
  ofPost,
}: {
  item: MapItem;
  details: PlaceDetails;
  text: MapMessages;
  /** Its description is a post's text, shown below as that post */
  ofPost: boolean;
}) {
  return (
    <>
      {details.photo && (
        <img src={details.photo} alt={item.name} loading="lazy" referrerPolicy="no-referrer" />
      )}
      {details.summary && <p className="muted">{details.summary}</p>}
      <FactRows facts={details.facts} />
      {item.description && !ofPost && <p>{item.description}</p>}
      {details.googleOnly && <p className="str-message str-info">{text.googleOnly}</p>}
    </>
  );
}

function FactRows({ facts }: { facts: PlaceDetails['facts'] }) {
  if (facts.length === 0) return null;
  return (
    <dl>
      {facts.map(({ id, label, value, href }) => (
        <Fragment key={id}>
          <dt>{label}</dt>
          <dd>
            {href ? (
              <a
                data-link={id}
                href={href}
                target={id === 'phone' ? undefined : '_blank'}
                rel="noopener noreferrer"
              >
                {value}
              </a>
            ) : (
              value
            )}
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}

function Links({ details }: { details: PlaceDetails }) {
  return (
    <div className="links">
      {details.links.map(({ id, label, href }) => (
        <a key={id} data-link={id} href={href} target="_blank" rel="noopener noreferrer">
          {label}
        </a>
      ))}
    </div>
  );
}

function GoogleCard({ details, text }: { details: PlaceDetails; text: MapMessages }) {
  const [open, setOpen] = useState(false);
  if (!details.googleCard) return null;
  return (
    <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{text.googleCard}</summary>
      {open && (
        <div className="google-card" ref={fitGoogleCard}>
          <iframe
            src={details.googleCard}
            title={text.googleCard}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
        </div>
      )}
    </details>
  );
}

/** A place's card: what is known of it, its links and ids, its wiki page and the posts about it */
export function StrPlace(props: StrPlaceProps) {
  const { item, page, placeType, relays, messages, onClose, onReview, onWiki, actions, reviews } =
    props;
  const m = useMemo(() => ({ ...DEFAULT_MAP_MESSAGES, ...messages }), [messages]);
  // Google's card appears when the user enters a key
  const [, redraw] = useReducer((count: number) => count + 1, 0);
  useEffect(() => onMapConfigChange(redraw), []);
  const details = placeDetails(item, m);
  const more = usePlaceMore(item, { placeType, relays, reviews: reviews === undefined });
  // The page has the facts and buttons itself
  const paged = more.shows === 'page';
  return (
    <article className="str-place">
      <header>
        {paged ? <Links details={details} /> : <h2>{item.name}</h2>}
        {onClose && (
          <button
            type="button"
            className="str-icon-button"
            aria-label={m.close}
            title={m.close}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        )}
      </header>
      {paged && <FactRows facts={details.facts.filter(({ id }) => more.missing?.includes(id))} />}
      {!paged && (
        <Facts
          item={item}
          details={details}
          text={m}
          ofPost={reviews === undefined && !!item.events}
        />
      )}
      {!paged && <Links details={details} />}
      {details.googleId && (
        <p className="muted">
          {m.googlePlaceId}: <code>{details.googleId}</code>
        </p>
      )}
      <GoogleCard key={item.id} details={details} text={m} />
      <div className="links">
        {onReview && !paged && (
          <button
            type="button"
            className="str-button str-filled str-small"
            onClick={() => onReview(item)}
          >
            {m.addReview}
          </button>
        )}
        {onWiki && !paged && page !== undefined && (
          <button type="button" className="str-button str-small" onClick={() => onWiki(item, page)}>
            {page ? m.wikiPage : m.addWikiPage}
          </button>
        )}
        {actions}
      </div>
      {more.shows === 'posts' && <h3>{m.reviews}</h3>}
      <div ref={more.holder} />
      {reviews}
    </article>
  );
}
