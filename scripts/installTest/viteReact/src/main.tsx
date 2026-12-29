import { NostrPostFeed, StrPost } from '@stufftr/react';
import { createRoot } from 'react-dom/client';

createRoot(document.getElementById('root') as HTMLElement).render(
  <main>
    <StrPost mode="compose" />
    <NostrPostFeed kinds={[1]} limit={5} relays={['wss://relay.example']} />
  </main>
);
