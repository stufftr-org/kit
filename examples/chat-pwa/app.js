// The chat as an app (plain JavaScript, stufftr's split modules from this site's root; elsewhere
// https://stufftr.org/kit/split/…). The chat is <str-chat-panel>; this file adds
// several accounts, notifications for all of them, and the settings.
import {
  accountChat,
  allowNotifications,
  browserChatSigner,
  bunkerBackend,
  canSaveChat,
  chatHistoryPart,
  chatSyncPart,
  closeChat,
  connectBunker,
  createAccounts,
  fetchProfiles,
  followColorScheme,
  followPageSigner,
  forgetChat,
  keepChatInAddress,
  nameOf,
  notificationsAllowed,
  pageBackend,
  pictureOf,
  saveChat,
  showNotifications,
  startChatHistory,
  startOfflineCache,
} from '../../split/chat.js';
import { registerServiceWorker } from '../../split/pwa.js';
import { DEFAULT_SYNC_PARTS, spaceRows, startEvolustrSync } from '../../split/sync.js';

const $ = (id) => document.getElementById(id);
const panel = $('panel');
keepChatInAddress(panel); // a reload opens the same chat
const switcher = $('accounts');
switcher.messages = { add: 'Another account' };

// Where Marmot messages are kept besides this browser (Evolu loads on first use): in the user's own
// sync, once they turn it on, and in a history a chat shares
const openRows = () => spaceRows(['wss://free.evoluhq.com']);
const sync = startEvolustrSync({
  gateways: ['nsite.lol'],
  parts: { ...DEFAULT_SYNC_PARTS, chats: chatHistoryPart(), chatSettings: chatSyncPart() },
});
$('sync').sync = sync;
// Turning it on or unlocking asks the signer, whose questions a dialog would cover
$('sync').addEventListener('click', (event) => {
  if (event.composedPath().some((e) => e.part?.contains('primary'))) $('settings').close();
});
startChatHistory({ open: openRows, sync });
// Profiles, follow lists and relay lists, offline too; "On this device" shows them with limits
startOfflineCache({ plan: { kinds: [0, 3, 10002] } });

// Accounts: the page's signer has one at a time, each bunker answers for its own
const openPage = (url) => window.open(url, '_blank', 'noopener');
const accounts = createAccounts({
  backends: [pageBackend(browserChatSigner()), bunkerBackend(openPage)],
  storage: localStorage,
});
const chats = new Map(); // by pubkey
let stops = [];
let others = []; // accounts that stay when one more signs in

const openChat = async ({ pubkey }) => {
  const chat = await accountChat(pubkey, accounts.signer(pubkey)).catch(() => undefined);
  if (!accounts.list().some((a) => a.pubkey === pubkey)) await closeChat(pubkey);
  else if (chat) chats.set(pubkey, chat);
};

async function showAccounts() {
  const active = accounts.active();
  const items = await Promise.all(
    accounts.list().map(async ({ pubkey }) => {
      const chat = chats.get(pubkey);
      const unread = (await chat?.list())?.reduce((sum, c) => sum + c.unread, 0) ?? 0;
      return {
        id: pubkey,
        name: nameOf(pubkey),
        picture: pictureOf(pubkey),
        unread: unread + (chat?.locked() ?? 0),
        detail: accounts.ready(pubkey) ? '' : 'Switch to it in your signer to write',
      };
    })
  );
  if (items.length !== accounts.list().length) return; // changed meanwhile: shown again
  switcher.accounts = items;
  switcher.active = active?.pubkey ?? '';
  // With one account, the signer's widget is all it needs
  const signedIn = document.body.classList.contains('signed-in');
  switcher.hidden = items.length === 0 || (items.length === 1 && signedIn);
  // Signed out, the widget's sign-in is the only one: another account comes after the first
  $('open-accounts').hidden = items.length === 0;
}

// After signing out: the chats move to the user's sync, or they choose what to do with them
const left = $('signed-out');
const leaving = new Set();
async function leave(pubkey) {
  if (canSaveChat(pubkey)) {
    $('saving').showModal();
    const saved = await saveChat(pubkey);
    $('saving').close();
    if (saved.success) return;
  }
  leaving.add(pubkey);
  if (!left.open) left.showModal();
}
left.addEventListener('close', () => {
  for (const pubkey of leaving) void closeChat(pubkey);
  leaving.clear();
});
$('forget').addEventListener('click', async ({ target }) => {
  target.disabled = true;
  for (const pubkey of leaving) await forgetChat(pubkey);
  leaving.clear();
  target.disabled = false;
  left.close();
});
$('keep').addEventListener('click', () => left.close());

async function update() {
  // Removed, or signed out
  for (const pubkey of chats.keys()) {
    if (accounts.list().some((a) => a.pubkey === pubkey)) continue;
    chats.delete(pubkey);
    // Another account is being added: the ones before come back
    if (others.some((a) => a.pubkey === pubkey)) void closeChat(pubkey);
    else void leave(pubkey);
  }
  await Promise.all(accounts.list().map(openChat));
  for (const stop of stops) stop();
  const all = [...chats.values()];
  stops = [
    ...all.map((chat) => chat.subscribe(() => void showAccounts())),
    showNotifications(all, {
      icon: 'icon-192.png',
      isShown: (n) =>
        n.pubkey === accounts.active()?.pubkey && n.conversation.id === panel.conversation,
      onClick: ({ pubkey, conversation }) => openConversation(pubkey, conversation.id),
    }),
  ];
  const active = accounts.active();
  panel.chat = active && chats.get(active.pubkey);
  // Messages that came while another account was signed in
  if (active && accounts.ready(active.pubkey)) void panel.chat?.unlock();
  await fetchProfiles(accounts.list().map((a) => a.pubkey));
  await showAccounts();
}

async function openConversation(pubkey, id) {
  accounts.switchTo(pubkey);
  panel.chat = chats.get(pubkey);
  await panel.updateComplete;
  panel.conversation = id;
}

// Where the signer's widget is (see the page's styles)
const placeSigner = ({ loggedIn }) => {
  document.body.classList.toggle('signed-in', loggedIn);
  document.body.classList.toggle('signed-out', !loggedIn);
  if (loggedIn) for (const account of others.splice(0)) accounts.add(account);
  void showAccounts();
};
if (window.NostrBridge) {
  placeSigner(window.NostrBridge.getAuthState());
  window.NostrBridge.onAuthChange(placeSigner);
}

accounts.subscribe(() => void update());
followPageSigner(accounts);
void update();

switcher.addEventListener('account-select', (e) => accounts.switchTo(e.detail));
switcher.addEventListener('account-add', () => $('add-account').showModal());
// Removing an account asks first; the account asked about waits for the answer
let removing;
switcher.addEventListener('account-remove', (e) => {
  removing = e.detail;
  const ask = $('remove-account');
  ask.message = `Remove ${nameOf(removing)} from this device?`;
  ask.showModal();
});
$('remove-account').addEventListener('str-confirm', async () => {
  const pubkey = removing;
  removing = undefined;
  $('remove-account').close();
  if (!pubkey) return;
  if (window.NostrBridge?.getAuthState().pubkey === pubkey) await window.NostrBridge.logout();
  accounts.remove(pubkey);
});
$('remove-account').addEventListener('str-cancel', () => {
  removing = undefined;
});

$('get-chats').addEventListener('click', async () => {
  $('settings').close();
  const asked = await panel.chat?.devices?.ask();
  if (asked && !asked.success) alert(asked.error.message);
});
$('open-accounts').addEventListener('click', () => {
  $('settings').close();
  $('add-account').showModal();
});
$('sign-in').addEventListener('click', async () => {
  $('add-account').close();
  // The signer has one account at a time: the ones it had are listed again after the sign-in
  if (window.NostrBridge?.getAuthState().loggedIn) {
    others = [...accounts.list()];
    await window.NostrBridge.logout();
  }
  await window.NostrBridge?.login();
});
$('bunker').addEventListener('submit', async (event) => {
  event.preventDefault();
  const error = $('bunker-error');
  error.hidden = true;
  try {
    const account = await connectBunker(new FormData(event.target).get('address'), openPage);
    accounts.add(account);
    accounts.switchTo(account.pubkey);
    $('add-account').close();
  } catch (e) {
    error.textContent = e.message ?? String(e);
    error.hidden = false;
  }
});

// Settings: the theme, notifications, and the panel's attributes
const options = $('options');
let stopScheme = () => {};
const setScheme = (scheme) => {
  stopScheme();
  stopScheme = followColorScheme(scheme);
};
options.elements.scheme.value = localStorage.getItem('chat-pwa:scheme') ?? 'system';
setScheme(options.elements.scheme.value);

const ATTRIBUTES = [
  'layout',
  'mode',
  'min-security',
  'allow-downgrade',
  'filter',
  'plugins',
  'create',
];
const showHtml = () => {
  const set = ATTRIBUTES.map((name) => [name, options.elements[name].value]).filter(([, v]) => v);
  $('html').textContent = `<str-chat-panel ${set.map(([n, v]) => `${n}="${v}"`).join(' ')}>`;
};
options.addEventListener('change', ({ target }) => {
  if (target.name === 'scheme') {
    localStorage.setItem('chat-pwa:scheme', target.value);
    setScheme(target.value);
  } else panel.setAttribute(target.name, target.value);
  showHtml();
});
showHtml();

const notify = $('notify');
notify.hidden = notificationsAllowed();
notify.addEventListener('click', async () => {
  notify.hidden = await allowNotifications();
});
$('open-settings').addEventListener('click', () => $('settings').showModal());
$('open-about').addEventListener('click', () => $('about').showModal());

registerServiceWorker('sw.js');
