# An app with a menu: chats and pages

One menu (`<str-app-nav>`) for the chats and a page: the page's sections (`pages.js`, a manifest) are its entries, beside a community with its channels and threads.
What is picked opens in `<str-chat>` or `<str-dashboard>`; on a phone the menu or what is open, one at a time.
For chats alone, `<str-chat-panel>` is all of it in one element.

The community is on a pretend transport (`town.js`): its messages stay on the page.
Two messages were taken away by others ("Show" shows them), the channel "summer fair" was deleted, and "Remove me from the town" shows what is left for someone who was removed.
"Make me an admin" adds what a package can add to "Details" with `registerAction`: a section with the invite link in the community's, and "Remove for everyone" in a message's.
Use it as the shortest example of a `ChatTransport` with communities.

To run it here: `pnpm preview:pages`, then open `/examples/communities/`.
