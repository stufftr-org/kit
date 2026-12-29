---
"@stufftr/core": patch
"@stufftr/pwa": patch
"@stufftr/chat": patch
---

Pressing a notification on Android brings the app to the front and opens the chat. Before, nothing happened: such notifications come from the service worker, which didn't handle the press. `startServiceWorker` does it now (`onNotificationClick` for a worker of your own), and an app closed meanwhile opens at `#chat=<id>`, or at the `url` given to `showNotifications`.
