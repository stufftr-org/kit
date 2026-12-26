// The app's service worker: stufftr's parts (@stufftr/pwa). It keeps the app for offline;
// conversations are on the device already. A new version of the page: change 'v7'.
importScripts('../../pwa-sw.js');

StufftrPwa.startServiceWorker({
  app: 'chat-pwa',
  plan: StufftrPwa.precachePlan(
    [
      'index.html',
      'app.js',
      'manifest.webmanifest',
      'icon-192.png',
      'icon-512.png',
      '../../ui.css',
      '../../split/chat.js',
      '../../split/pwa.js',
      '../../split/sync.js',
    ],
    'v7',
    'chat-pwa'
  ),
  // The sign-in widget, kept for offline too
  sites: ['https://signer.shardsigner.com/'],
});
