# Your data

Where what you write goes, and who can read it.
Each site decides which of these it uses; the parts it doesn't use keep nothing.

## Posts: public

What you publish is public: anyone can read it, on any Nostr app.
It goes to your own relays (the list in your Nostr profile) and to a few common ones, and stays there as long as those relays keep it.

- A field that a form shows only while you write it is still in the post: hidden is not private.
- Photos and videos you add are uploaded to media servers (your own Blossom servers if you set them, else nostr.build) and are public too.
  Location and other data in photos (where and when they were taken, the camera) is removed before they are uploaded, unless the form says it keeps them.
- Deleting asks the relays to remove the post. Most do; a relay or app that copied it may not.

## Drafts and posts waiting to be sent: on this device

- **Drafts** stay in this browser, not signed, with their photos, until you publish or delete them.
- **Timed posts** are signed when you schedule them and sent at their time while the site is open, or when you open it next.
- **Photos waiting for wifi** stay in this browser until they upload; the post is published after.

The site shows them in its outbox, where you can edit, send or remove them.

## What you read: on this device

A site may keep what you read (your own posts, what you replied to, the people you follow) in this browser, so it works offline.
It uses a share of the browser's storage and removes what you read least recently first.
Clearing the site's data in your browser removes it.

## Private posts

In a private group chat, a site can offer posts only the group's members read.
They are encrypted for the group, and synced between the members through relays that see only encrypted data.
Everyone in the group can read them, and a member could copy them: private to the group, not secret from it.
Someone removed from the group doesn't see what is written after, but keeps what they already saw.

In the chat's Details, "Shared storage" shows a code.
Members who see the same code share one storage; after someone was removed it is another one.

## Settings and values a manifest keeps

A manifest may keep things for you: a theme, a filter, your choices in it.
Nothing leaves this device before you agree, and the question says where it would go and who could read it:

- **This device** only (the default).
- **Your private sync**: encrypted, on your other devices.
- **Your Nostr settings**: shared by all the apps you let read them, so they are for harmless preferences only.
- **A group's space**: what the group shares, its members read.

## Drafts

"Save draft" keeps a post on your device. It shows in the list it belongs to, marked "Draft"; nobody else sees it, and its photos aren't uploaded, until you publish it.

## Sync between your devices

If a site offers sync, drafts and settings follow you to your other devices, encrypted.
You can switch parts off, and keep each secret setting (an API key, a password) on one device.
Photos never sync: a draft's photos stay on the device where you added them.
Your Nostr secret key never syncs: it stays in your signer.

## A backup file

Under "On this device", a site can offer "Save a backup file": your posts kept here, drafts with their photos, chats and settings in one file.
It is encrypted, and only your own signer opens it: keep your account's key safe too.
Loading it adds what is missing here and changes nothing else; posts that weren't sent yet wait until you send them.

- Passwords and keys you entered in settings (for an AI or a map) are in it, as private as the rest.
- Not in it: your account's secret key, which your signer keeps. Disappearing messages, since the file would keep them. Photos and files that are on servers are links in it, and may be gone later.
- Messages of public chats and communities are in it too, as relays may drop them. A community can be read; to write in it, join it.
- Marmot groups come back to read. To write in them, add this device to them again.
- Load only files you saved yourself: someone else could make one that looks like yours.

## When a relay loses your posts

Relays sometimes drop old posts.
A site may check your relays now and then and offer to send the posts they lost again, from the copies it has; nothing is sent without you.
