# What this is

Some websites and apps are made with **stufftr**: a set of building blocks for Nostr.
If you post, review, chat or save something there, this is what is behind it.

- **Your posts are yours.** They are signed with your Nostr account and stored on Nostr relays, not in the website's database.
  Other Nostr apps show them too: a review written on one site is a post your followers see in their usual app.
- **The site never sees your key.** It asks your signer to sign each post: a browser extension (Alby, nos2x…), an app on your phone (a bunker such as Amber), or a sign-in window. Your signer may ask you first.
- **No account to make.** You sign in with the Nostr account you already have, or make one with the sign-in window.
- **Forms of all kinds.** A site can ask for more than text: a rating, a place on a map, photos, a date. Each is a field of a post type, a description that other apps can read too, so they can show your post with its fields.

## What a site can do without asking

Reading is public, as on any Nostr app: a site can show posts without you signing in.
Everything it publishes for you goes through your signer.
What it keeps on your device, and what leaves it, is in [Your data](/users/your-data.md).

Next: [your data](/users/your-data.md), and [using another device or app](/users/devices.md).
