'use client';

import { NostrPostFeed, StrPost } from '@stufftr/react';

export default function Home() {
  return (
    <main>
      <StrPost mode="compose" />
      <NostrPostFeed kinds={[1]} limit={5} relays={['wss://relay.example']} />
    </main>
  );
}
