import { PageActions } from './PageActions';

/**
 * One gig by its address (the link has its naddr: shareable): the gig post type's page (#698),
 * its fields, then its photos and videos with "Add", then its card with comments and reactions
 */
export function EventPage({ address }: { address: string }) {
  return (
    <>
      <PageActions />
      <str-post-form mode="view" postType="gigs-gig-v1" address={address} thread editable />
      <p className="share">
        Share:{' '}
        <input
          className="str-input"
          readOnly
          value={location.href}
          onFocus={(e) => e.target.select()}
        />
      </p>
    </>
  );
}
