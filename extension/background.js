import {
  assertSecretMatchesAddress,
  base64ToBytes,
  bytesToBase64,
  decodeBase58,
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
const ETH_ACCOUNTS_KEY = 'wallet51_eth_accounts';
const CONNECT_CHOICE_KEY = 'wallet51_connect_choice';
const DOCKED_APPROVAL_KEY = 'wallet51_docked_approval';
const UNLOCK_KEY = 'wallet51_unlock';
const AUTO_LOCK_MINUTES_KEY = 'wallet51_auto_lock_minutes';
const AUTO_LOCK_ALARM = 'wallet51_auto_lock';
const DEFAULT_AUTO_LOCK_MINUTES = 5;
const MAIN_POPUP = 'app/index.html';
const WALLET_TAB_URLS = [
  `${chrome.runtime.getURL('app/')}*`,
  'https://localhost:5173/*',
  'https://127.0.0.1:5173/*',
  'http://localhost:5173/*',
  'http://127.0.0.1:5173/*'
];
const DEFAULT_CHAIN_ID = '0x1';
const SOLANA_RPC = 'https://api.mainnet-beta.solana.com';

function isExtensionSender(sender) {
  const url = sender?.url || '';
  return url.startsWith(chrome.runtime.getURL(''));
}

async function getAutoLockMinutes() {
  const { [AUTO_LOCK_MINUTES_KEY]: stored } = await chrome.storage.local.get(AUTO_LOCK_MINUTES_KEY);
  const minutes = Number(stored);
  return Number.isFinite(minutes) && minutes > 0 ? minutes : DEFAULT_AUTO_LOCK_MINUTES;
}

async function getUnlockState() {
  const { [UNLOCK_KEY]: stored } = await chrome.storage.session.get(UNLOCK_KEY);
  return stored && typeof stored === 'object'
    ? stored
    : { unlocked: false, username: null, lastActivity: 0 };
}

async function scheduleAutoLock() {
  const minutes = await getAutoLockMinutes();
  await chrome.alarms.clear(AUTO_LOCK_ALARM);
  await chrome.alarms.create(AUTO_LOCK_ALARM, { delayInMinutes: minutes });
}

async function notifyPagesLocked() {
  const tabs = await chrome.tabs.query({});
  await Promise.all(tabs.map(async (tab) => {
    if (tab.id == null) return;
    try {
      await chrome.tabs.sendMessage(tab.id, { type: 'WALLET51_LOCKED' });
    } catch (_) {}
  }));
}

async function lockVault() {
  const state = await getUnlockState();
  await chrome.storage.session.set({
    [UNLOCK_KEY]: { unlocked: false, username: state.username || null, lastActivity: 0 }
  });
  try {
    await chrome.alarms.clear(AUTO_LOCK_ALARM);
  } catch (_) {}
  await notifyPagesLocked();
}

async function setUnlocked(username) {
  await chrome.storage.session.set({
    [UNLOCK_KEY]: { unlocked: true, username: username || null, lastActivity: Date.now() }
  });
  await scheduleAutoLock();
}

async function touchActivity() {
  const state = await getUnlockState();
  if (!state.unlocked) return false;
  await chrome.storage.session.set({
    [UNLOCK_KEY]: { ...state, lastActivity: Date.now() }
  });
  await scheduleAutoLock();
  return true;
}

async function isVaultUnlocked() {
  const state = await getUnlockState();
  if (!state.unlocked) return false;
  const minutes = await getAutoLockMinutes();
  if (Date.now() - Number(state.lastActivity || 0) > minutes * 60 * 1000) {
    await lockVault();
    return false;
  }
  return true;
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === AUTO_LOCK_ALARM) {
    lockVault();
  }
});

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

function ethSignStorageKey(id) {
  return `wallet51_eth_sign_${id}`;
}

function hexToUtf8(hex) {
  const raw = String(hex || '').replace(/^0x/i, '');
  if (!raw || raw.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(raw)) return String(hex || '');
  const bytes = new Uint8Array(raw.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(raw.slice(i * 2, i * 2 + 2), 16);
  try {
    return new TextDecoder().decode(bytes);
  } catch {
    return String(hex || '');
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function restoreMainPopup() {
  try {
    await chrome.action.setPopup({ popup: MAIN_POPUP });
  } catch (error) {
    console.warn('restore main popup:', error);
  }
}

async function openDockedApproval(page, id) {
  await chrome.storage.session.set({
    [DOCKED_APPROVAL_KEY]: { page, id, at: Date.now() }
  });
  await chrome.action.setPopup({ popup: page });
  try {
    await chrome.runtime.sendMessage({ type: 'WALLET51_SHOW_APPROVAL', page });
  } catch (_) {}
  try {
    await chrome.action.openPopup();
  } catch (error) {
    console.warn('open toolbar popup:', error);
  }
}

async function openEthApproval(id) {
  await openDockedApproval('eth-approve.html', id);
}

async function requestEthSignatureFromWallet(messageHex, address) {
  let lastError = '';
  const ask = async () => {
    try {
      const direct = await chrome.runtime.sendMessage({
        type: 'WALLET51_PAGE_ETH_SIGN',
        messageHex,
        address
      });
      if (direct?.ok && direct.signature) return direct.signature;
      if (direct?.error && direct.error !== 'not-ready') lastError = direct.error;
    } catch (_) {}
    const tabs = await chrome.tabs.query({ url: WALLET_TAB_URLS });
    for (const tab of tabs) {
      if (tab.id == null) continue;
      try {
        const res = await chrome.tabs.sendMessage(tab.id, {
          type: 'WALLET51_PAGE_ETH_SIGN',
          messageHex,
          address
        });
        if (res?.ok && res.signature) return res.signature;
        if (res?.error && res.error !== 'not-ready') lastError = res.error;
      } catch (_) {}
    }
    return null;
  };
  const existing = await ask();
  if (existing) return existing;
  await openExtensionPopup();
  const started = Date.now();
  while (Date.now() - started < 60000) {
    await sleep(800);
    const signature = await ask();
    if (signature) return signature;
  }
  throw new Error(lastError || '请先打开并登录钱包后再签名');
}

async function openExtensionPopup() {
  try {
    await chrome.action.openPopup();
  } catch (e) {
    console.warn('open toolbar popup:', e);
  }
}

async function openSolanaApproval(id) {
  await openDockedApproval('solana-approve.html', id);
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

function isEthAddress(address) {
  return typeof address === 'string' && /^0x[0-9a-fA-F]{40}$/.test(address);
}

async function getEthAccountList() {
  const { [ETH_ACCOUNTS_KEY]: stored } = await chrome.storage.local.get(ETH_ACCOUNTS_KEY);
  return Array.isArray(stored) ? stored : [];
}

async function setEthAccountList(accounts, preferredAddress) {
  const clean = [];
  const seen = new Set();
  for (const item of Array.isArray(accounts) ? accounts : []) {
    if (!isEthAddress(item?.address)) continue;
    const key = item.address.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push({ name: item.name || '以太坊', address: item.address });
  }
  if (!clean.length) return;
  await chrome.storage.local.set({ [ETH_ACCOUNTS_KEY]: clean });
  const current = await getStoredAccounts();
  const preferred = clean.find((item) => item.address.toLowerCase() === String(preferredAddress || '').toLowerCase())
    || clean.find((item) => current.some((addr) => String(addr).toLowerCase() === item.address.toLowerCase()))
    || clean[0];
  const rest = clean.filter((item) => item.address !== preferred.address).map((item) => item.address);
  await setStoredAccounts([preferred.address, ...rest]);
}

async function selectEthAccount(address) {
  const list = await getEthAccountList();
  const chosen = list.find((item) => item.address.toLowerCase() === String(address || '').toLowerCase());
  if (!chosen) throw new Error('请选择一个以太坊地址');
  const rest = list.filter((item) => item.address !== chosen.address).map((item) => item.address);
  await setStoredAccounts([chosen.address, ...rest]);
}

async function setConnectChoice(chain, address) {
  await chrome.storage.local.set({
    [CONNECT_CHOICE_KEY]: { chain, address, updatedAt: Date.now() }
  });
}

async function getConnectChoice() {
  const { [CONNECT_CHOICE_KEY]: stored } = await chrome.storage.local.get(CONNECT_CHOICE_KEY);
  if (!stored?.chain || !stored?.address) return null;
  return stored;
}

async function getStoredChainId() {
  const { [CHAIN_ID_KEY]: stored } = await chrome.storage.local.get(CHAIN_ID_KEY);
  return typeof stored === 'string' ? stored : DEFAULT_CHAIN_ID;
}

async function setStoredChainId(chainId) {
  await chrome.storage.local.set({ [CHAIN_ID_KEY]: chainId || DEFAULT_CHAIN_ID });
}

function bytesToHex(bytes) {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, '0');
  return hex;
}

function isSolanaAddress(address) {
  try {
    return typeof address === 'string' && decodeBase58(address).length === 32;
  } catch {
    return false;
  }
}

function secretKeyHexFromPrivateKey(privateKey) {
  const raw = String(privateKey || '').trim();
  if (!raw) return null;
  if (raw.startsWith('[')) {
    try {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr) && (arr.length === 32 || arr.length === 64)) {
        return arr.map((n) => Number(n).toString(16).padStart(2, '0')).join('');
      }
    } catch {
      return null;
    }
  }
  const stripped = raw.replace(/^0x/i, '');
  if (/^[0-9a-fA-F]+$/.test(stripped) && (stripped.length === 64 || stripped.length === 128)) {
    return stripped.toLowerCase();
  }
  try {
    const decoded = decodeBase58(raw);
    if (decoded.length === 32 || decoded.length === 64) return bytesToHex(decoded);
  } catch {
    return null;
  }
  return null;
}

async function walletTabs() {
  return chrome.tabs.query({ url: WALLET_TAB_URLS });
}

async function openPermissionPopup(origin) {
  const url = chrome.runtime.getURL(`permission.html#${encodeURIComponent(origin)}`);
  const pattern = `${chrome.runtime.getURL('permission.html')}*`;
  const existing = await chrome.tabs.query({ url: pattern });
  const tab = existing.find((item) => item.id != null);
  if (tab?.id != null && tab.windowId != null) {
    await chrome.tabs.update(tab.id, { url, active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
    return;
  }
  await chrome.windows.create({
    url,
    type: 'popup',
    focused: true,
    width: 440,
    height: 760
  });
}

async function syncWalletAccountsFromSession() {
  const existingEth = await getEthAccountList();
  const storedSol = await chrome.storage.local.get(SOLANA_ACCOUNTS_KEY);
  const existingSol = Array.isArray(storedSol[SOLANA_ACCOUNTS_KEY]) ? storedSol[SOLANA_ACCOUNTS_KEY] : [];
  if (existingEth.length || existingSol.length) return;

  const tabs = await walletTabs();
  for (const tab of tabs) {
    if (tab.id == null) continue;
    try {
      const [injected] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          try {
            return localStorage.getItem('userSession');
          } catch (e) {
            return null;
          }
        }
      });
      const raw = injected && injected.result;
      if (!raw) continue;
      const session = JSON.parse(raw);
      if (!session?.isAuthenticated || !Array.isArray(session.wallets)) continue;
      const eth = [];
      const sol = [];
      for (const wallet of session.wallets) {
        if (!wallet?.address) continue;
        if (isEthAddress(wallet.address)) {
          eth.push({ name: wallet.name || '以太坊', address: wallet.address });
          continue;
        }
        if (!isSolanaAddress(wallet.address)) continue;
        const secretKeyHex = secretKeyHexFromPrivateKey(wallet.privateKey);
        if (!secretKeyHex) continue;
        sol.push({ name: wallet.name || 'Solana', address: wallet.address, secretKeyHex });
      }
      if (eth.length) await setEthAccountList(eth, eth[0].address);
      if (sol.length) {
        try {
          await setSolanaAccountList(sol, sol[0].address);
        } catch (_) {}
      }
      if (eth.length || sol.length) return;
    } catch (_) {}
  }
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
      await openPermissionPopup(message.origin);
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
      const unlocked = await isVaultUnlocked();
      const account = unlocked ? await getSolanaAccount() : null;
      const choice = await getConnectChoice();
      const choiceForThisRequest = choice && since > 0 && choice.updatedAt >= since ? choice : null;
      const solanaAddress = choiceForThisRequest
        ? (choiceForThisRequest.chain === 'solana' ? choiceForThisRequest.address : null)
        : (account?.address || null);
      sendResponse({
        alreadyAuthorized: !!rec?.allowed,
        approvedNow: decidedNow && !!rec.allowed,
        denied: decidedNow && rec.allowed === false,
        address: solanaAddress,
        choiceChain: choiceForThisRequest?.chain || null,
        choiceAddress: choiceForThisRequest?.address || null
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
      if (!(await isVaultUnlocked())) {
        sendResponse({ ok: false, error: '钱包已锁定' });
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
      await syncWalletAccountsFromSession();
      try {
        await chrome.runtime.sendMessage({ type: 'WALLET51_PAGE_SYNC_SOLANA' });
      } catch (_) {}
      const tabs = await chrome.tabs.query({ url: WALLET_TAB_URLS });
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
      if (!(await isVaultUnlocked())) {
        sendResponse({ ok: true, accounts: [], selected: null, locked: true });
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
        await setConnectChoice('solana', message.address);
        sendResponse({ ok: true });
      } catch (error) {
        sendResponse({ ok: false, error: error instanceof Error ? error.message : '无法选择该地址' });
      }
      return;
    }
    if (message?.type === 'WALLET51_SET_ETH_ACCOUNTS') {
      if (!isExtensionSender(sender) && !isLocalWalletPage(sender)) {
        sendResponse({ ok: false, error: 'rejected' });
        return;
      }
      if (!(await isVaultUnlocked())) {
        sendResponse({ ok: false, error: '钱包已锁定' });
        return;
      }
      try {
        await setEthAccountList(message.accounts, message.preferredAddress);
        sendResponse({ ok: true });
      } catch (error) {
        sendResponse({ ok: false, error: error instanceof Error ? error.message : '无效的以太坊账户' });
      }
      return;
    }
    if (message?.type === 'WALLET51_LIST_ETH_ACCOUNTS') {
      if (!isExtensionSender(sender)) {
        sendResponse({ ok: false, accounts: [] });
        return;
      }
      if (!(await isVaultUnlocked())) {
        sendResponse({ ok: true, accounts: [], selected: null, locked: true });
        return;
      }
      const list = await getEthAccountList();
      const current = await getStoredAccounts();
      const accounts = list.map((item) => ({ name: item.name, address: item.address }));
      const selected = accounts.find((item) => current.some((addr) => String(addr).toLowerCase() === item.address.toLowerCase()))?.address
        || accounts[0]?.address
        || null;
      sendResponse({ ok: true, accounts, selected });
      return;
    }
    if (message?.type === 'WALLET51_SELECT_ETH_ACCOUNT') {
      if (!isExtensionSender(sender)) {
        sendResponse({ ok: false, error: 'rejected' });
        return;
      }
      try {
        await selectEthAccount(message.address);
        await setConnectChoice('ethereum', message.address);
        sendResponse({ ok: true });
      } catch (error) {
        sendResponse({ ok: false, error: error instanceof Error ? error.message : '无法选择该地址' });
      }
      return;
    }
    if (message?.type === 'WALLET51_RESTORE_MAIN_POPUP') {
      if (!isExtensionSender(sender)) {
        sendResponse({ ok: false });
        return;
      }
      await restoreMainPopup();
      sendResponse({ ok: true });
      return;
    }
    if (message?.type === 'WALLET51_ETH_SIGN_REQUEST') {
      if (!(await isVaultUnlocked())) {
        await openExtensionPopup();
        sendResponse({ ok: false, error: '钱包已锁定，请先输入密码解锁' });
        return;
      }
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
      const accounts = await getStoredAccounts();
      const requested = typeof message.address === 'string' ? message.address : '';
      const address = accounts.find((item) => item.toLowerCase() === requested.toLowerCase()) || accounts[0];
      if (!address || !isEthAddress(address)) {
        sendResponse({ ok: false, error: '请先连接一个以太坊地址' });
        return;
      }
      if (requested && requested.toLowerCase() !== address.toLowerCase()) {
        sendResponse({ ok: false, error: '请求的账户与当前以太坊钱包不一致' });
        return;
      }
      const messageHex = typeof message.messageHex === 'string' ? message.messageHex : '';
      if (!/^0x[0-9a-fA-F]*$/.test(messageHex) || messageHex.length < 2) {
        sendResponse({ ok: false, error: '无效的签名内容' });
        return;
      }
      const id = Math.random().toString(36).slice(2);
      const preview = hexToUtf8(messageHex).slice(0, 4000);
      await chrome.storage.session.set({
        [ethSignStorageKey(id)]: {
          id,
          origin,
          address,
          messageHex,
          preview,
          status: 'pending',
          createdAt: Date.now()
        }
      });
      await openEthApproval(id);
      sendResponse({ ok: true, id });
      return;
    }
    if (message?.type === 'WALLET51_ETH_SIGN_INFO') {
      if (!isExtensionSender(sender)) {
        sendResponse({ ok: false });
        return;
      }
      const stored = await chrome.storage.session.get(ethSignStorageKey(message.id));
      const req = stored[ethSignStorageKey(message.id)];
      if (!req) {
        sendResponse({ ok: false });
        return;
      }
      sendResponse({ ok: true, origin: req.origin, address: req.address, preview: req.preview });
      return;
    }
    if (message?.type === 'WALLET51_ETH_SIGN_DECIDE') {
      if (!isExtensionSender(sender)) {
        sendResponse({ ok: false, error: 'rejected' });
        return;
      }
      const key = ethSignStorageKey(message.id);
      const stored = await chrome.storage.session.get(key);
      const req = stored[key];
      if (!req || req.status !== 'pending') {
        sendResponse({ ok: false, error: '请求已失效' });
        return;
      }
      if (!message.approved) {
        await chrome.storage.session.set({ [key]: { ...req, status: 'denied' } });
        await restoreMainPopup();
        sendResponse({ ok: true });
        return;
      }
      await restoreMainPopup();
      sendResponse({ ok: true, handoff: true });
      try {
        const signature = await requestEthSignatureFromWallet(req.messageHex, req.address);
        await chrome.storage.session.set({ [key]: { ...req, status: 'approved', signature } });
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : '签名失败';
        await chrome.storage.session.set({ [key]: { ...req, status: 'error', error: errorMessage } });
      }
      return;
    }
    if (message?.type === 'WALLET51_ETH_SIGN_POLL') {
      const key = ethSignStorageKey(message.id);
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
      sendResponse({ status: req.status, signature: req.signature || null, error: req.error || null });
      if (req.status !== 'pending') await chrome.storage.session.remove(key);
      return;
    }
    if (message?.type === 'WALLET51_SOLANA_SIGN_REQUEST') {
      if (!(await isVaultUnlocked())) {
        await openExtensionPopup();
        sendResponse({ ok: false, error: '钱包已锁定，请先输入密码解锁' });
        return;
      }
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
        await restoreMainPopup();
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
        await restoreMainPopup();
        sendResponse({ ok: true });
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : '签名失败';
        await chrome.storage.session.set({ [key]: { ...req, status: 'error', error: errorMessage } });
        await restoreMainPopup();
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
    if (message?.type === 'WALLET51_GET_LOCK_STATE') {
      const unlocked = await isVaultUnlocked();
      const state = await getUnlockState();
      sendResponse({
        unlocked,
        username: state.username || null,
        autoLockMinutes: await getAutoLockMinutes()
      });
      return;
    }
    if (message?.type === 'WALLET51_ACTIVITY') {
      if (!isExtensionSender(sender) && !isLocalWalletPage(sender)) {
        sendResponse({ ok: false });
        return;
      }
      const ok = await touchActivity();
      sendResponse({ ok });
      return;
    }
    if (message?.type === 'WALLET51_LOCK') {
      if (!isExtensionSender(sender) && !isLocalWalletPage(sender)) {
        sendResponse({ ok: false });
        return;
      }
      await lockVault();
      sendResponse({ ok: true });
      return;
    }
    if (message?.type === 'WALLET51_GET_ACCOUNTS') {
      if (!(await isVaultUnlocked())) {
        sendResponse({ accounts: [] });
        return;
      }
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
    if (message?.type === 'API_LIST_USERNAMES') {
      const users = await getUsers();
      sendResponse({ usernames: Object.keys(users || {}) });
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
      await setUnlocked(username);
      const preferredWallet = user.wallets?.length ? { name: user.wallets[0].name, address: user.wallets[0].address } : null;
      sendResponse({ success: true, preferredWallet });
      return;
    }
    if (message?.type === 'API_GET_WALLETS') {
      if (!(await isVaultUnlocked())) {
        sendResponse({ error: '钱包已锁定' });
        return;
      }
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
    if (message?.type === 'API_DELETE_WALLET') {
      const { username, index } = message.payload || {};
      const users = await getUsers();
      const user = users[username];
      if (!user) {
        sendResponse({ error: 'User not found' });
        return;
      }
      const wallets = Array.isArray(user.wallets) ? user.wallets : [];
      const walletIndex = Number(index);
      if (!Number.isInteger(walletIndex) || walletIndex < 0 || walletIndex >= wallets.length) {
        sendResponse({ error: 'Wallet not found' });
        return;
      }
      const removed = wallets[walletIndex];
      wallets.splice(walletIndex, 1);
      user.wallets = wallets;
      await setUsers(users);
      const removedAddress = String(removed?.address || '');
      const stillExists = wallets.some((item) => String(item?.address || '').toLowerCase() === removedAddress.toLowerCase());
      if (removedAddress && !stillExists) {
        const ethAccounts = await getEthAccountList();
        const nextEth = ethAccounts.filter((item) => String(item?.address || '').toLowerCase() !== removedAddress.toLowerCase());
        await chrome.storage.local.set({ [ETH_ACCOUNTS_KEY]: nextEth });
        const accounts = await getStoredAccounts();
        await setStoredAccounts(accounts.filter((address) => String(address).toLowerCase() !== removedAddress.toLowerCase()));
        const solana = await getSolanaAccount();
        if (solana && String(solana.address).toLowerCase() === removedAddress.toLowerCase()) {
          await chrome.storage.local.remove(SOLANA_ACCOUNT_KEY);
        }
        const storedSolana = await chrome.storage.local.get(SOLANA_ACCOUNTS_KEY);
        const solanaList = storedSolana[SOLANA_ACCOUNTS_KEY];
        if (Array.isArray(solanaList)) {
          await chrome.storage.local.set({
            [SOLANA_ACCOUNTS_KEY]: solanaList.filter((item) => String(item?.address || '').toLowerCase() !== removedAddress.toLowerCase())
          });
        }
      }
      sendResponse({ success: true, wallets });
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
    if (message?.type === 'API_DELETE_ACCOUNT') {
      const { username, password } = message.payload || {};
      const users = await getUsers();
      const user = users[username];
      if (!user || user.password !== password) {
        sendResponse({ error: 'Invalid credentials' });
        return;
      }
      delete users[username];
      await setUsers(users);
      await chrome.storage.local.remove([
        ACCOUNTS_KEY,
        SOLANA_ACCOUNT_KEY,
        SOLANA_ACCOUNTS_KEY,
        ETH_ACCOUNTS_KEY
      ]);
      sendResponse({ success: true });
      return;
    }
  })();
  return true;
});


