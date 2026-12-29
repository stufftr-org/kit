import { StrAgenda } from '@stufftr/calendar/react';
import { StrStarsInput, StrStarsView } from '@stufftr/plugin-stars/react';
import { StrButton, StrDialog } from '@stufftr/react';
import { useState } from 'react';

/** Components of other packages: each comes from its package's `/react` entry */
export function OtherPackages() {
  const [stars, setStars] = useState(3);
  const [open, setOpen] = useState(false);
  return (
    <>
      <StrStarsInput value={stars} onChange={(e) => setStars(e.detail.value)} />
      <StrButton label="Show the rating" onPress={() => setOpen(true)} />
      <StrDialog heading="Your rating" open={open} onClose={() => setOpen(false)}>
        <StrStarsView value={stars} />
      </StrDialog>
      <StrAgenda label="Events of the next days" days={7} />
    </>
  );
}
