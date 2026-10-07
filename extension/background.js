import {
  assertSecretMatchesAddress,
  base64ToBytes,
  bytesToBase64,
  signSolanaMessage,
  signSolanaTransaction
} from './solanaProvider.js';

// Simple origin authorization store using chrome.storage.local
const AUTH_KEY = 'authorized_origins';
const ACCOUNTS_KEY = 'wallet51_accounts';
const CHAIN_ID_KEY = 'wallet51_chainId';
const USERS_KEY = 'wallet51_users';
const SOLANA_ACCOUNT_KEY = 'wallet51_solana_account';
const SOLANA_ACCOUNTS_KEY = 'wallet51_solana_accounts';
const WALLET_APP_URL = 'https://localhost:5173/';
const DEFAULT_CHAIN_ID = '0x1';
const SOLANA_RPC = 'https://api.mainnet-beta.solana.com';

function isExtensionSender(sender) {
  const url = sender?.url || '';
  return url.startsWith(chrome.runtime.getURL(''));
}

function isLocalWalletPage(sender) {
  try {
    const url = new URL(sender?.url || '');
    return (url.hostname === 'localhost' || url.hostname === '127.0.0.1') && url.port === '5173';
  } catch {
    return false;
  }
}

function senderOrigin(sender) {
  try {
    return sender?.url ? new URL(sender.url).origin : null;
  } catch {
    return null;
  }
}

async function getSolanaAccount() {
  const { [SOLANA_ACCOUNT_KEY]: stored } = await chrome.storage.local.get(SOLANA_ACCOUNT_KEY);
  if (!stored?.address || !stored?.secretKeyHex) return null;
  return stored;
}

async function setSolanaAccount(account) {
  if (!account) {
    await chrome.storage.local.remove(SOLANA_ACCOUNT_KEY);
    return;
  }
  await assertSecretMatchesAddress(account.address, account.secretKeyHex);
  await chrome.storage.local.set({
    [SOLANA_ACCOUNT_KEY]: { address: account.address, secretKeyHex: account.secretKeyHex }
  });
}

async function setSolanaAccountList(accounts, preferredAddress) {
  const clean = [];
  for (const item of Array.isArray(accounts) ? accounts : []) {
    if (!item?.address || !item?.secretKeyHex) continue;
    await assertSecretMatchesAddress(item.address, item.secretKeyHex);
    clean.push({
      name: item.name || 'Solana',
      address: item.address,
      secretKeyHex: item.secretKeyHex
    });
  }
  if (!clean.length) {
    await chrome.storage.local.remove([SOLANA_ACCOUNT_KEY, SOLANA_ACCOUNTS_KEY]);
    return;
  }
  await chrome.storage.local.set({ [SOLANA_ACCOUNTS_KEY]: clean });
  const current = await getSolanaAccount();
  const preferred = clean.find((item) => item.address === preferredAddress)
    || clean.find((item) => item.address === current?.address)
    || clean[0];
  await setSolanaAccount(preferred);
}

async function selectSolanaAccount(address) {
  const { [SOLANA_ACCOUNTS_KEY]: stored } = await chrome.storage.local.get(SOLANA_ACCOUNTS_KEY);
  const list = Array.isArray(stored) ? stored : [];
  let chosen = list.find((item) => item.address === address);
  if (!chosen) {
    const current = await getSolanaAccount();
    if (current?.address === address) chosen = current;
  }
  if (!chosen) throw new Error('请选择一个 Solana 地址');
  await setSolanaAccount(chosen);
}

function signStorageKey(id) {
  return `wallet51_solana_sign_${id}`;
}

async function openExtensionPopup() {
  await chrome.windows.create({
    url: WALLET_APP_URL,
    type: 'normal',
    focused: true,
    width: 420,
    height: 760
  });
}

async function openSolanaApproval(id) {
  await chrome.windows.create({
    url: `${chrome.runtime.getURL('solana-approve.html')}#${encodeURIComponent(id)}`,
    type: 'popup',
    focused: true,
    width: 440,
    height: 340
  });
}

async function sendSolanaTransaction(signedBytes) {
  const response = await fetch(SOLANA_RPC, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'sendTransaction',
      params: [bytesToBase64(signedBytes), { encoding: 'base64', skipPreflight: false, preflightCommitment: 'confirmed' }]
    })
  });
  const data = await response.json();
  if (data.error) {
    throw new Error(data.error.message || 'Solana 节点拒绝了这笔交易');
  }
  return data.result;
}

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
      if (!isExtensionSender(sender)) {
        sendResponse({ ok: false });
        return;
      }
      await setAuthorized(message.origin, !!message.allowed);
      sendResponse({ ok: true });
      return;
    }
    if (message?.type === 'WALLET51_SOLANA_STATUS') {
      const origins = await getAuthorizedOrigins();
      const rec = origins[message.origin];
      const since = Number(message.since) || 0;
      const decidedNow = !!(rec && since > 0 && rec.updatedAt >= since);
      const account = await getSolanaAccount();
      sendResponse({
        alreadyAuthorized: !!rec?.allowed,
        approvedNow: decidedNow && !!rec.allowed,
        denied: decidedNow && rec.allowed === false,
        address: account?.address || null
      });
      return;
    }
    if (message?.type === 'WALLET51_OPEN_POPUP') {
      await openExtensionPopup();
      sendResponse({ ok: true });
      return;
    }
    if (message?.type === 'WALLET51_SET_SOLANA_ACCOUNT') {
      if (!isExtensionSender(sender) && !isLocalWalletPage(sender)) {
        sendResponse({ ok: false, error: 'rejected' });
        return;
      }
      try {
        if (Array.isArray(message.accounts)) {
          await setSolanaAccountList(message.accounts, message.preferredAddress);
        } else {
          await setSolanaAccount(message.account);
        }
        sendResponse({ ok: true });
      } catch (error) {
        sendResponse({ ok: false, error: error instanceof Error ? error.message : '无效的 Solana 账户' });
      }
      return;
    }
    if (message?.type === 'WALLET51_REFRESH_SOLANA_ACCOUNTS') {
      if (!isExtensionSender(sender)) {
        sendResponse({ ok: false });
        return;
      }
      const tabs = await chrome.tabs.query({
        url: ['https://localhost:5173/*', 'https://127.0.0.1:5173/*', 'http://localhost:5173/*', 'http://127.0.0.1:5173/*']
      });
      await Promise.all(tabs.map(async (tab) => {
        if (tab.id == null) return;
        try {
          await chrome.tabs.sendMessage(tab.id, { type: 'WALLET51_PAGE_SYNC_SOLANA' });
        } catch (_) {}
      }));
      sendResponse({ ok: true, tabs: tabs.length });
      return;
    }
    if (message?.type === 'WALLET51_LIST_SOLANA_ACCOUNTS') {
      if (!isExtensionSender(sender)) {
        sendResponse({ ok: false, accounts: [] });
        return;
      }
      const { [SOLANA_ACCOUNTS_KEY]: stored } = await chrome.storage.local.get(SOLANA_ACCOUNTS_KEY);
      const current = await getSolanaAccount();
      const list = Array.isArray(stored) ? stored : [];
      const accounts = list.map((item) => ({ name: item.name, address: item.address }));
      if (current?.address && !accounts.some((item) => item.address === current.address)) {
        accounts.unshift({ name: 'Solana', address: current.address });
      }
      sendResponse({
        ok: true,
        accounts,
        selected: current?.address || accounts[0]?.address || null
      });
      return;
    }
    if (message?.type === 'WALLET51_SELECT_SOLANA_ACCOUNT') {
      if (!isExtensionSender(sender)) {
        sendResponse({ ok: false, error: 'rejected' });
        return;
      }
      try {
        await selectSolanaAccount(message.address);
        sendResponse({ ok: true });
      } catch (error) {
        sendResponse({ ok: false, error: error instanceof Error ? error.message : '无法选择该地址' });
      }
      return;
    }
    if (message?.type === 'WALLET51_SOLANA_SIGN_REQUEST') {
      const origin = senderOrigin(sender);
      if (!origin || origin !== message.origin || origin.startsWith('chrome-extension://')) {
        sendResponse({ ok: false, error: '无效的签名来源' });
        return;
      }
      const origins = await getAuthorizedOrigins();
      if (!origins[origin]?.allowed) {
        sendResponse({ ok: false, error: '请先连接钱包' });
        return;
      }
      const account = await getSolanaAccount();
      if (!account) {
        sendResponse({ ok: false, error: '请先打开 Wallet 扩展并登录 Solana 钱包' });
        return;
      }
      if (message.address && message.address !== account.address) {
        sendResponse({ ok: false, error: '请求的账户与当前 Solana 钱包不一致' });
        return;
      }
      const id = Math.random().toString(36).slice(2);
      await chrome.storage.session.set({
        [signStorageKey(id)]: {
          id,
          origin,
          kind: message.kind,
          payloads: Array.isArray(message.payloads) ? message.payloads : [],
          address: account.address,
          status: 'pending',
          createdAt: Date.now()
        }
      });
      await openSolanaApproval(id);
      sendResponse({ ok: true, id });
      return;
    }
    if (message?.type === 'WALLET51_SOLANA_SIGN_INFO') {
      if (!isExtensionSender(sender)) {
        sendResponse({ ok: false });
        return;
      }
      const stored = await chrome.storage.session.get(signStorageKey(message.id));
      const req = stored[signStorageKey(message.id)];
      if (!req) {
        sendResponse({ ok: false });
        return;
      }
      sendResponse({ ok: true, origin: req.origin, kind: req.kind, address: req.address });
      return;
    }
    if (message?.type === 'WALLET51_SOLANA_SIGN_DECIDE') {
      if (!isExtensionSender(sender)) {
        sendResponse({ ok: false, error: 'rejected' });
        return;
      }
      const key = signStorageKey(message.id);
      const stored = await chrome.storage.session.get(key);
      const req = stored[key];
      if (!req || req.status !== 'pending') {
        sendResponse({ ok: false, error: '请求已失效' });
        return;
      }
      if (!message.approved) {
        await chrome.storage.session.set({ [key]: { ...req, status: 'denied' } });
        sendResponse({ ok: true });
        return;
      }
      try {
        const account = await getSolanaAccount();
        if (!account || account.address !== req.address) {
          throw new Error('Solana 钱包已切换或未解锁，请重新连接');
        }
        const results = [];
        for (const payload of req.payloads) {
          const bytes = base64ToBytes(payload);
          if (req.kind === 'message') {
            const signed = await signSolanaMessage(account.secretKeyHex, bytes);
            results.push(bytesToBase64(signed.signature));
          } else {
            const signed = await signSolanaTransaction(account.secretKeyHex, bytes);
            if (req.kind === 'send') {
              await sendSolanaTransaction(signed.signedTransaction);
            }
            results.push(req.kind === 'send' ? bytesToBase64(signed.signature) : bytesToBase64(signed.signedTransaction));
          }
        }
        await chrome.storage.session.set({ [key]: { ...req, status: 'approved', results } });
        sendResponse({ ok: true });
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : '签名失败';
        await chrome.storage.session.set({ [key]: { ...req, status: 'error', error: errorMessage } });
        sendResponse({ ok: false, error: errorMessage });
      }
      return;
    }
    if (message?.type === 'WALLET51_SOLANA_SIGN_POLL') {
      const key = signStorageKey(message.id);
      const stored = await chrome.storage.session.get(key);
      const req = stored[key];
      if (!req) {
        sendResponse({ status: 'missing' });
        return;
      }
      if (req.status === 'pending') {
        sendResponse({ status: 'pending' });
        return;
      }
      sendResponse({ status: req.status, results: req.results || null, error: req.error || null });
      if (req.status !== 'pending') await chrome.storage.session.remove(key);
      return;
    }
    if (message?.type === 'WALLET51_GET_ACCOUNTS') {
      const accounts = await getStoredAccounts();
      sendResponse({ accounts });
      return;
    }
    if (message?.type === 'WALLET51_SET_ACCOUNTS') {
      if (!isExtensionSender(sender)) {
        sendResponse({ ok: false });
        return;
      }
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
      if (!isExtensionSender(sender)) {
        sendResponse({ ok: false });
        return;
      }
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
    await openExtensionPopup();
  } catch (e) {
    console.warn('Failed to open app popup window:', e);
  }
});


