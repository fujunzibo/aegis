// Simple origin authorization store using chrome.storage.local
const AUTH_KEY = 'authorized_origins';
const ACCOUNTS_KEY = 'wallet51_accounts';
const CHAIN_ID_KEY = 'wallet51_chainId';
const APP_URL = 'http://localhost:5173/';
const POPUP_HTML = chrome.runtime.getURL('popup.html');
const DEFAULT_CHAIN_ID = '0x1';

async function getAuthorizedOrigins() {
  const { [AUTH_KEY]: stored } = await chrome.storage.local.get(AUTH_KEY);
  return stored || {};
}

async function setAuthorized(origin, allowed) {
  const data = await getAuthorizedOrigins();
  data[origin] = { allowed, updatedAt: Date.now() };
  await chrome.storage.local.set({ [AUTH_KEY]: data });
}

async function getStoredAccounts() {
  const { [ACCOUNTS_KEY]: stored } = await chrome.storage.local.get(ACCOUNTS_KEY);
  return Array.isArray(stored) ? stored : [];
}

async function setStoredAccounts(accounts) {
  await chrome.storage.local.set({ [ACCOUNTS_KEY]: Array.isArray(accounts) ? accounts : [] });
}

async function getStoredChainId() {
  const { [CHAIN_ID_KEY]: stored } = await chrome.storage.local.get(CHAIN_ID_KEY);
  return typeof stored === 'string' ? stored : DEFAULT_CHAIN_ID;
}

async function setStoredChainId(chainId) {
  await chrome.storage.local.set({ [CHAIN_ID_KEY]: chainId || DEFAULT_CHAIN_ID });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    if (message?.type === 'WALLET51_CHECK_AUTH') {
      const origins = await getAuthorizedOrigins();
      const origin = message.origin;
      const allowed = !!origins[origin]?.allowed;
      sendResponse({ allowed });
      return;
    }
    if (message?.type === 'WALLET51_REQUEST_AUTH') {
      const origin = message.origin;
      const url = chrome.runtime.getURL(`permission.html#${encodeURIComponent(origin)}`);
      await chrome.tabs.create({ url, active: true });
      sendResponse({ ok: true });
      return;
    }
    if (message?.type === 'WALLET51_SET_AUTH') {
      await setAuthorized(message.origin, !!message.allowed);
      sendResponse({ ok: true });
      return;
    }
    if (message?.type === 'WALLET51_GET_ACCOUNTS') {
      const accounts = await getStoredAccounts();
      sendResponse({ accounts });
      return;
    }
    if (message?.type === 'WALLET51_SET_ACCOUNTS') {
      await setStoredAccounts(message.accounts);
      sendResponse({ ok: true });
      return;
    }
    if (message?.type === 'WALLET51_GET_CHAIN_ID') {
      const chainId = await getStoredChainId();
      sendResponse({ chainId });
      return;
    }
    if (message?.type === 'WALLET51_SET_CHAIN_ID') {
      await setStoredChainId(message.chainId);
      sendResponse({ ok: true });
      return;
    }
  })();
  return true;
});

// Open the app when clicking the extension icon
chrome.action.onClicked.addListener(async () => {
  try {
    // Open a real popup window hosting an iframe to the app
    const url = `${POPUP_HTML}#${encodeURIComponent(APP_URL)}`;
    await chrome.windows.create({
      url,
      type: 'popup',
      focused: true,
      width: 380,
      height: 600
    });
  } catch (e) {
    console.warn('Failed to open app popup window:', e);
  }
});


