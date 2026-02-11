// Simple origin authorization store using chrome.storage.local
const AUTH_KEY = 'authorized_origins';
const ACCOUNTS_KEY = 'wallet51_accounts';
const CHAIN_ID_KEY = 'wallet51_chainId';
const USERS_KEY = 'wallet51_users';
const APP_URL = 'http://localhost:5173/';
const POPUP_HTML = chrome.runtime.getURL('popup.html');
const DEFAULT_CHAIN_ID = '0x1';

async function getUsers() {
  const { [USERS_KEY]: stored } = await chrome.storage.local.get(USERS_KEY);
  return stored || {};
}

async function setUsers(users) {
  await chrome.storage.local.set({ [USERS_KEY]: users });
}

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
    // 扩展内本地 API（安装即用，无需本机跑主应用，数据存 chrome.storage）
    if (message?.type === 'API_HEALTH') {
      sendResponse({ ok: true });
      return;
    }
    if (message?.type === 'API_REGISTER') {
      const { username, password, mnemonic, wallets } = message.payload || {};
      const users = await getUsers();
      if (users[username]) {
        sendResponse({ error: 'Username already taken' });
        return;
      }
      users[username] = { password, mnemonic: mnemonic || '', wallets: Array.isArray(wallets) ? wallets : [] };
      await setUsers(users);
      sendResponse({ success: true, mnemonic: mnemonic || '', walletCount: users[username].wallets.length });
      return;
    }
    if (message?.type === 'API_LOGIN') {
      const { username, password } = message.payload || {};
      const users = await getUsers();
      const user = users[username];
      if (!user || user.password !== password) {
        sendResponse({ error: 'Invalid credentials' });
        return;
      }
      const preferredWallet = user.wallets?.length ? { name: user.wallets[0].name, address: user.wallets[0].address } : null;
      sendResponse({ success: true, preferredWallet });
      return;
    }
    if (message?.type === 'API_GET_WALLETS') {
      const { username } = message.payload || {};
      const users = await getUsers();
      const user = users[username];
      if (!user) {
        sendResponse({ error: 'User not found' });
        return;
      }
      sendResponse({ wallets: user.wallets || [] });
      return;
    }
    if (message?.type === 'API_POST_WALLET') {
      const { username, wallet } = message.payload || {};
      const users = await getUsers();
      const user = users[username];
      if (!user) {
        sendResponse({ error: 'User not found' });
        return;
      }
      if (!user.wallets) user.wallets = [];
      user.wallets.push(wallet);
      await setUsers(users);
      sendResponse({ success: true });
      return;
    }
    if (message?.type === 'API_RECOVER_WALLETS') {
      const { username, mnemonic, wallets } = message.payload || {};
      const users = await getUsers();
      const user = users[username];
      if (!user) {
        sendResponse({ error: 'User not found' });
        return;
      }
      user.mnemonic = mnemonic || user.mnemonic;
      user.wallets = Array.isArray(wallets) ? wallets : user.wallets || [];
      await setUsers(users);
      sendResponse({ success: true, wallets: user.wallets, walletCount: user.wallets.length });
      return;
    }
    if (message?.type === 'API_CHANGE_PASSWORD') {
      const { username, currentPassword, newPassword } = message.payload || {};
      const users = await getUsers();
      const user = users[username];
      if (!user || user.password !== currentPassword) {
        sendResponse({ error: 'Invalid credentials' });
        return;
      }
      user.password = newPassword;
      await setUsers(users);
      sendResponse({ success: true });
      return;
    }
  })();
  return true;
});

// Open the app when clicking the extension icon（优先打开扩展内打包的 app，安装即用）
chrome.action.onClicked.addListener(async () => {
  try {
    const url = POPUP_HTML;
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


