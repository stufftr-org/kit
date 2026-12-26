import Link from 'next/link';
// The React example's page, as it is: it says 'use client' itself, this one renders on the server
import { PostPage } from 'react-demo/PostPage';

export default function Home() {
  return (
    <PostPage
      title="Next.js"
      intro="The React example's page (a post form, your posts and your private chats) in the Next.js App Router. Nothing is pretend: what you publish is public."
      links={<Link href="/map">The map page</Link>}
    />
  );
}
