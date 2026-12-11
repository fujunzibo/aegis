import {
  assertSecretMatchesAddress,
  base64ToBytes,
  bytesToBase64,
  decodeBase58,
  signSolanaMessage,
  signSolanaTransaction
} from './solanaProvider.js';
import { openSecrets, sealSecrets } from './vault.js';
import { accountOrders, applyOrder, emptyBook, orderMessage, viewBook } from './aegisBook.js';
import { verifyMessage } from './orderVerify.js';

const openSessions = new Map();

function publicWallets(wallets = []) {
  return wallets.map((wallet) => ({ name: wallet?.name, address: wallet?.address }));
}

async function unlockStoredUser(user, password) {
  if (user?.vault) return openSecrets(user.vault, password);
  if (user && user.password === password) return { mnemonic: user.mnemonic, wallets: user.wallets || [] };
  return null;
}

async function holdSession(username, password, secrets) {
  const session = {
    password,
    mnemonic: secrets?.mnemonic || '',
    wallets: Array.isArray(secrets?.wallets) ? secrets.wallets : []
  };
  openSessions.set(username, session);
  await chrome.storage.session.set({
    [OPEN_SESSION_KEY]: { username, ...session }
  });
}

async function getOpenSession(username) {
  const cached = openSessions.get(username);
  if (cached) return cached;
  const stored = await chrome.storage.session.get(OPEN_SESSION_KEY);
  const session = stored[OPEN_SESSION_KEY];
  if (!session || session.username !== username || !session.password) return null;
  const restored = {
    password: session.password,
    mnemonic: session.mnemonic || '',
    wallets: Array.isArray(session.wallets) ? session.wallets : []
  };
  openSessions.set(username, restored);
  return restored;
}

async function persistSecrets(users, username, password, secrets) {
  const wallets = Array.isArray(secrets?.wallets) ? secrets.wallets : [];
  users[username] = {
    vault: await sealSecrets(password, { mnemonic: secrets?.mnemonic || '', wallets }),
    wallets: publicWallets(wallets)
  };
  await holdSession(username, password, { mnemonic: secrets?.mnemonic, wallets });
  await setUsers(users);
}

async function rememberSession(username, password, secrets) {
  await holdSession(username, password, secrets);
}

// Simple origin authorization store using chrome.storage.local
const AUTH_KEY = 'authorized_origins';
const ACCOUNTS_KEY = 'wallet51_accounts';
const CHAIN_ID_KEY = 'wallet51_chainId';
const USERS_KEY = 'wallet51_users';
const SOLANA_ACCOUNT_KEY = 'wallet51_solana_account';
const SOLANA_ACCOUNTS_KEY = 'wallet51_solana_accounts';
const ETH_ACCOUNTS_KEY = 'wallet51_eth_accounts';
const CONNECT_CHOICE_KEY = 'wallet51_connect_choice';
const PENDING_CONNECT_KEY = 'wallet51_pending_connect';
const DOCKED_APPROVAL_KEY = 'wallet51_docked_approval';
const UNLOCK_KEY = 'wallet51_unlock';
const OPEN_SESSION_KEY = 'wallet51_open_session';
const ORDER_BOOK_KEY = 'aegisOrderBook';
const AUTO_LOCK_MINUTES_KEY = 'wallet51_auto_lock_minutes';
const AUTO_LOCK_ALARM = 'wallet51_auto_lock';
const DEFAULT_AUTO_LOCK_MINUTES = 10;
const MAIN_POPUP = 'app/index.html';
const WALLET_TAB_URLS = [
  `${chrome.runtime.getURL('app/')}*`,
  'https://localhost:5173/*',
  'https://127.0.0.1:5173/*',
  'http://localhost:5173/*',
  'http://127.0.0.1:5173/*'
];
const DEFAULT_CHAIN_ID = '0x1';
const SOLANA_RPC = 'https://solana.publicnode.com';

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
  openSessions.clear();
  await chrome.storage.session.remove([SOLANA_ACCOUNT_KEY, SOLANA_ACCOUNTS_KEY, OPEN_SESSION_KEY]);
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

async function enforceAutoLock() {
  const state = await getUnlockState();
  if (!state.unlocked) return;
  const minutes = await getAutoLockMinutes();
  const idleMs = Date.now() - Number(state.lastActivity || 0);
  const limitMs = minutes * 60 * 1000;
  if (idleMs > limitMs) {
    await lockVault();
    return;
  }
  const remainingMinutes = Math.max((limitMs - idleMs) / 60000, 0.5);
  await chrome.alarms.clear(AUTO_LOCK_ALARM);
  await chrome.alarms.create(AUTO_LOCK_ALARM, { delayInMinutes: remainingMinutes });
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === AUTO_LOCK_ALARM) {
    void enforceAutoLock();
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
  const session = await chrome.storage.session.get(SOLANA_ACCOUNT_KEY);
  let stored = session[SOLANA_ACCOUNT_KEY];
  if (!stored?.secretKeyHex) {
    const legacy = await chrome.storage.local.get(SOLANA_ACCOUNT_KEY);
    stored = legacy[SOLANA_ACCOUNT_KEY];
    if (stored?.secretKeyHex) {
      await chrome.storage.session.set({ [SOLANA_ACCOUNT_KEY]: stored });
      await chrome.storage.local.remove(SOLANA_ACCOUNT_KEY);
    }
  }
  if (!stored?.address || !stored?.secretKeyHex) return null;
  return stored;
}

async function setSolanaAccount(account) {
  if (!account) {
    await chrome.storage.session.remove(SOLANA_ACCOUNT_KEY);
    await chrome.storage.local.remove(SOLANA_ACCOUNT_KEY);
    return;
  }
  await assertSecretMatchesAddress(account.address, account.secretKeyHex);
  await chrome.storage.session.set({
    [SOLANA_ACCOUNT_KEY]: { address: account.address, secretKeyHex: account.secretKeyHex }
  });
  await chrome.storage.local.remove(SOLANA_ACCOUNT_KEY);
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
    await chrome.storage.session.remove([SOLANA_ACCOUNT_KEY, SOLANA_ACCOUNTS_KEY]);
    await chrome.storage.local.remove([SOLANA_ACCOUNT_KEY, SOLANA_ACCOUNTS_KEY]);
    return;
  }
  await chrome.storage.session.set({ [SOLANA_ACCOUNTS_KEY]: clean });
  await chrome.storage.local.remove(SOLANA_ACCOUNTS_KEY);
  const current = await getSolanaAccount();
  const preferred = clean.find((item) => item.address === preferredAddress)
    || clean.find((item) => item.address === current?.address)
    || clean[0];
  await setSolanaAccount(preferred);
}

void getSolanaAccount();
void readSolanaAccountList();

async function readSolanaAccountList() {
  const session = await chrome.storage.session.get(SOLANA_ACCOUNTS_KEY);
  if (Array.isArray(session[SOLANA_ACCOUNTS_KEY])) return session[SOLANA_ACCOUNTS_KEY];
  const legacy = await chrome.storage.local.get(SOLANA_ACCOUNTS_KEY);
  const list = legacy[SOLANA_ACCOUNTS_KEY];
  if (!Array.isArray(list)) return [];
  await chrome.storage.session.set({ [SOLANA_ACCOUNTS_KEY]: list });
  await chrome.storage.local.remove(SOLANA_ACCOUNTS_KEY);
  return list;
}

async function selectSolanaAccount(address) {
  const list = await readSolanaAccountList();
  let chosen = list.find((item) => item.address === address);
  if (!chosen) {
    const current = await getSolanaAccount();
    if (current?.address === address) chosen = current;
  }
  if (!chosen) throw new Error('请选择一个 Solana 地址');
  await setSolanaAccount(chosen);
}

function hexWeiToDecimal(value) {
  try {
    const wei = BigInt(value || '0x0');
    const base = 10n ** 18n;
    const whole = wei / base;
    const fraction = (wei % base).toString().padStart(18, '0').replace(/0+$/, '');
    return fraction ? `${whole}.${fraction}` : `${whole}`;
  } catch {
    return String(value || '0');
  }
}

function describeEthTransaction(tx, address, chainId) {
  const data = typeof tx?.data === 'string' ? tx.data : '0x';
  const contractCall = data.length > 2;
  return [
    `站点要发送一笔交易。请核对收款地址和金额后再确认。`,
    `网络 ${chainId}`,
    `付款账户 ${tx?.from || address}`,
    `收款地址 ${tx?.to || '创建合约'}`,
    `金额 ${hexWeiToDecimal(tx?.value)}（18 位小数的主币）`,
    contractCall ? '这笔交易包含合约数据，可能是授权、兑换或转代币，不只是普通转账。' : '这笔交易没有合约数据，是普通转账。'
  ].join('\n');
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
  const url = chrome.runtime.getURL(`eth-approve.html#${encodeURIComponent(id)}`);
  const pattern = `${chrome.runtime.getURL('eth-approve.html')}*`;
  try {
    const existing = await chrome.tabs.query({ url: pattern });
    const tab = existing.find((item) => item.id != null);
    if (tab?.id != null && tab.windowId != null) {
      await chrome.tabs.update(tab.id, { url, active: true });
      await chrome.windows.update(tab.windowId, { focused: true, drawAttention: true });
    } else {
      await chrome.windows.create({
        url,
        type: 'popup',
        focused: true,
        width: 420,
        height: 680
      });
    }
  } catch (error) {
    console.warn('open eth approval:', error);
    await openDockedApproval('eth-approve.html', id);
  }
  try {
    await chrome.notifications.create('aegis-tx', {
      type: 'basic',
      iconUrl: 'icons/ae-128.png',
      title: 'aegis',
      message: '有一笔交易等待确认。请在弹出的窗口里查看并批准。',
      priority: 2
    });
  } catch (_) {}
}

function ethRequestPayload(req) {
  return {
    type: 'WALLET51_PAGE_ETH_SIGN',
    kind: req.kind || 'personal_sign',
    messageHex: req.messageHex || '',
    address: req.address || '',
    typedData: req.typedData || null,
    tx: req.tx || null,
    chainId: req.chainId || ''
  };
}

function ethRequestSucceeded(kind, result) {
  if (!result?.ok) return null;
  if (kind === 'eth_sendTransaction') return result.txHash ? { txHash: result.txHash } : null;
  return result.signature ? { signature: result.signature } : null;
}

async function requestEthActionFromWallet(req) {
  let lastError = '';
  const kind = req.kind || 'personal_sign';
  const payload = ethRequestPayload(req);
  const ask = async () => {
    try {
      const direct = await chrome.runtime.sendMessage(payload);
      const done = ethRequestSucceeded(kind, direct);
      if (done) return done;
      if (direct?.error && direct.error !== 'not-ready') lastError = direct.error;
    } catch (_) {}
    const tabs = await chrome.tabs.query({ url: WALLET_TAB_URLS });
    for (const tab of tabs) {
      if (tab.id == null) continue;
      try {
        const res = await chrome.tabs.sendMessage(tab.id, payload);
        const done = ethRequestSucceeded(kind, res);
        if (done) return done;
        if (res?.error && res.error !== 'not-ready') lastError = res.error;
      } catch (_) {}
    }
    return null;
  };
  const existing = await ask();
  if (existing) return existing;
  await openExtensionPopup();
  const started = Date.now();
  while (Date.now() - started < 90000) {
    await sleep(800);
    const result = await ask();
    if (result) return result;
  }
  throw new Error(lastError || (kind === 'eth_sendTransaction' ? '请先打开并登录钱包后再发送交易' : '请先打开并登录钱包后再签名'));
}

async function openExtensionPopup() {
  try {
    await chrome.action.openPopup();
    return;
  } catch (e) {
    console.warn('open toolbar popup:', e);
  }
  const url = chrome.runtime.getURL(MAIN_POPUP);
  try {
    const existing = await chrome.tabs.query({ url: `${chrome.runtime.getURL('app/')}*` });
    const tab = existing.find((item) => item.id != null);
    if (tab?.id != null && tab.windowId != null) {
      await chrome.tabs.update(tab.id, { active: true });
      await chrome.windows.update(tab.windowId, { focused: true, drawAttention: true });
      return;
    }
    await chrome.windows.create({
      url,
      type: 'popup',
      focused: true,
      width: 420,
      height: 760
    });
  } catch (error) {
    console.warn('open wallet window:', error);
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

const EVM_CHAIN_IDS = {
  '0x1': 'Ethereum',
  '0x38': 'BNB Smart Chain',
  '0xa': 'Optimism',
  '0xa4b1': 'Arbitrum',
  '0x89': 'Polygon',
  '0x2105': 'Base',
  '0xa86a': 'Avalanche',
  '0xa4ec': 'Celo',
  '0x144': 'zkSync Era',
  '0x13e31': 'Blast',
  '0xa9': 'Manta'
};

const EVM_RPC = {
  '0x1': 'https://ethereum.publicnode.com',
  '0x38': 'https://bsc-dataseed.binance.org',
  '0xa': 'https://mainnet.optimism.io',
  '0xa4b1': 'https://arb1.arbitrum.io/rpc',
  '0x89': 'https://polygon-rpc.com',
  '0x2105': 'https://mainnet.base.org',
  '0xa86a': 'https://api.avax.network/ext/bc/C/rpc',
  '0xa4ec': 'https://forno.celo.org',
  '0x144': 'https://mainnet.era.zksync.io',
  '0x13e31': 'https://rpc.blast.io',
  '0xa9': 'https://pacific-rpc.manta.network/http'
};

const ETH_READ_METHODS = new Set([
  'eth_blockNumber',
  'eth_call',
  'eth_estimateGas',
  'eth_feeHistory',
  'eth_gasPrice',
  'eth_getBalance',
  'eth_getBlockByHash',
  'eth_getBlockByNumber',
  'eth_getCode',
  'eth_getLogs',
  'eth_getTransactionByHash',
  'eth_getTransactionCount',
  'eth_getTransactionReceipt',
  'eth_maxPriorityFeePerGas',
  'eth_syncing',
  'web3_clientVersion'
]);

function normalizeChainId(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return '0x' + value.toString(16);
  }
  if (typeof value !== 'string' || !value) return '';
  const parsed = value.startsWith('0x') || value.startsWith('0X')
    ? parseInt(value, 16)
    : parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return '';
  return '0x' + parsed.toString(16);
}

function isKnownEvmChain(chainId) {
  return Boolean(EVM_CHAIN_IDS[normalizeChainId(chainId)]);
}

async function forwardEthRead(method, params, chainId) {
  if (!ETH_READ_METHODS.has(method)) throw new Error('不支持的只读方法');
  const id = normalizeChainId(chainId) || await getStoredChainId();
  const url = EVM_RPC[id];
  if (!url) throw new Error('当前网络没有可用节点');
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method,
      params: Array.isArray(params) ? params : []
    })
  });
  const data = await response.json();
  if (data.error) {
    const error = new Error(data.error.message || '节点拒绝了请求');
    error.code = data.error.code;
    throw error;
  }
  return data.result;
}

const ETH_REQUEST_KINDS = new Set(['personal_sign', 'eth_signTypedData_v4', 'eth_sendTransaction']);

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
  const normalized = normalizeChainId(chainId) || DEFAULT_CHAIN_ID;
  await chrome.storage.local.set({ [CHAIN_ID_KEY]: normalized });
  return normalized;
}

async function notifyPagesChainChanged(chainId) {
  const tabs = await chrome.tabs.query({});
  await Promise.all(tabs.map(async (tab) => {
    if (tab.id == null) return;
    try {
      await chrome.tabs.sendMessage(tab.id, { type: 'WALLET51_CHAIN_CHANGED', chainId });
    } catch (_) {}
  }));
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

async function getPendingConnect() {
  const { [PENDING_CONNECT_KEY]: stored } = await chrome.storage.session.get(PENDING_CONNECT_KEY);
  if (!stored?.origin) return null;
  return {
    origin: stored.origin,
    chain: stored.chain === 'solana' ? 'solana' : 'ethereum',
    createdAt: Number(stored.createdAt) || Date.now()
  };
}

async function setPendingConnect(origin, chain) {
  const pending = {
    origin,
    chain: chain === 'solana' ? 'solana' : 'ethereum',
    createdAt: Date.now()
  };
  await chrome.storage.session.set({ [PENDING_CONNECT_KEY]: pending });
  try {
    await chrome.action.setBadgeText({ text: '1' });
    await chrome.action.setBadgeBackgroundColor({ color: '#7c3aed' });
  } catch (_) {}
  try {
    await chrome.runtime.sendMessage({ type: 'WALLET51_PENDING_CONNECT', ...pending });
  } catch (_) {}
  return pending;
}

async function clearPendingConnect() {
  await chrome.storage.session.remove(PENDING_CONNECT_KEY);
  try {
    await chrome.action.setBadgeText({ text: '' });
  } catch (_) {}
  try {
    await chrome.runtime.sendMessage({ type: 'WALLET51_PENDING_CONNECT_CLEARED' });
  } catch (_) {}
}

async function openPermissionPopup(origin, chain) {
  await setPendingConnect(origin, chain);
  const qs = chain ? `?chain=${encodeURIComponent(chain)}` : '';
  const url = chrome.runtime.getURL(`permission.html${qs}#${encodeURIComponent(origin)}`);
  const pattern = `${chrome.runtime.getURL('permission.html')}*`;
  try {
    const existing = await chrome.tabs.query({ url: pattern });
    const tab = existing.find((item) => item.id != null);
    if (tab?.id != null && tab.windowId != null) {
      await chrome.tabs.update(tab.id, { url, active: true });
      await chrome.windows.update(tab.windowId, { focused: true });
      try { await chrome.action.openPopup(); } catch (_) {}
      return;
    }
    await chrome.windows.create({
      url,
      type: 'popup',
      focused: true,
      width: 440,
      height: 640
    });
  } catch (error) {
    console.warn('open permission window:', error);
    try {
      await chrome.tabs.create({ url, active: true });
    } catch (tabError) {
      console.warn('open permission tab:', tabError);
    }
  }
  try { await chrome.action.openPopup(); } catch (_) {}
}

async function syncWalletAccountsFromSession() {
  const existingEth = await getEthAccountList();
  const existingSol = await readSolanaAccountList();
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
      await openPermissionPopup(message.origin, message.chain);
      sendResponse({ ok: true });
      return;
    }
    if (message?.type === 'WALLET51_GET_PENDING_CONNECT') {
      sendResponse({ pending: await getPendingConnect() });
      return;
    }
    if (message?.type === 'WALLET51_SET_AUTH') {
      if (!isExtensionSender(sender)) {
        sendResponse({ ok: false });
        return;
      }
      await setAuthorized(message.origin, !!message.allowed);
      await clearPendingConnect();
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
      const stored = await readSolanaAccountList();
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
    if (message?.type === 'WALLET51_ETH_RPC') {
      try {
        const result = await forwardEthRead(message.method, message.params, message.chainId);
        sendResponse({ ok: true, result });
      } catch (error) {
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : '节点请求失败',
          code: error && error.code
        });
      }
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
      const kind = ETH_REQUEST_KINDS.has(message.kind) ? message.kind : 'personal_sign';
      const messageHex = typeof message.messageHex === 'string' ? message.messageHex : '';
      const typedData = message.typedData && typeof message.typedData === 'object' ? message.typedData : null;
      const tx = message.tx && typeof message.tx === 'object' ? message.tx : null;
      const chainId = normalizeChainId(message.chainId) || await getStoredChainId();
      if (kind === 'personal_sign' && (!/^0x[0-9a-fA-F]*$/.test(messageHex) || messageHex.length < 2)) {
        sendResponse({ ok: false, error: '无效的签名内容' });
        return;
      }
      if (kind === 'eth_signTypedData_v4' && !typedData) {
        sendResponse({ ok: false, error: '无效的 TypedData' });
        return;
      }
      if (kind === 'eth_sendTransaction' && !tx) {
        sendResponse({ ok: false, error: '无效的交易请求' });
        return;
      }
      const id = Math.random().toString(36).slice(2);
      const preview = kind === 'personal_sign'
        ? hexToUtf8(messageHex).slice(0, 4000)
        : kind === 'eth_signTypedData_v4'
          ? JSON.stringify(typedData, null, 2).slice(0, 4000)
          : describeEthTransaction(tx, address, chainId);
      await chrome.storage.session.set({
        [ethSignStorageKey(id)]: {
          id,
          origin,
          kind,
          address,
          messageHex,
          typedData,
          tx,
          chainId,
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
      sendResponse({
        ok: true,
        origin: req.origin,
        address: req.address,
        kind: req.kind || 'personal_sign',
        preview: req.preview,
        chainId: req.chainId || ''
      });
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
        const result = await requestEthActionFromWallet(req);
        await chrome.storage.session.set({
          [key]: {
            ...req,
            status: 'approved',
            signature: result.signature || '',
            txHash: result.txHash || ''
          }
        });
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : '请求失败';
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
      sendResponse({
        status: req.status,
        signature: req.signature || null,
        txHash: req.txHash || null,
        error: req.error || null
      });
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
      const chainId = normalizeChainId(message.chainId);
      if (!chainId || !isKnownEvmChain(chainId)) {
        sendResponse({ ok: false, error: 'Unrecognized chain ID', code: 4902 });
        return;
      }
      if (isExtensionSender(sender) || isLocalWalletPage(sender)) {
        const stored = await setStoredChainId(chainId);
        await notifyPagesChainChanged(stored);
        sendResponse({ ok: true, chainId: stored });
        return;
      }
      const origin = typeof message.origin === 'string' ? message.origin : senderOrigin(sender);
      const origins = await getAuthorizedOrigins();
      if (!origin || !origins[origin]?.allowed) {
        sendResponse({ ok: false, error: 'unauthorized', code: 4100 });
        return;
      }
      const stored = await setStoredChainId(chainId);
      await notifyPagesChainChanged(stored);
      sendResponse({ ok: true, chainId: stored });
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
      await persistSecrets(users, username, password, { mnemonic: mnemonic || '', wallets: Array.isArray(wallets) ? wallets : [] });
      sendResponse({ success: true, mnemonic: mnemonic || '', walletCount: (users[username].wallets || []).length });
      return;
    }
    if (message?.type === 'API_GET_MNEMONIC') {
      const { username, password } = message.payload || {};
      const users = await getUsers();
      const secrets = await unlockStoredUser(users[username], password);
      if (!secrets) {
        sendResponse({ error: 'Invalid credentials' });
        return;
      }
      if (!users[username].vault) await persistSecrets(users, username, password, secrets);
      else await rememberSession(username, password, secrets);
      const savedOnWallet = (secrets.wallets || []).find((wallet) => typeof wallet?.mnemonic === 'string' && wallet.mnemonic.trim());
      const mnemonic = String(secrets.mnemonic || savedOnWallet?.mnemonic || '').trim();
      if (!mnemonic) {
        sendResponse({ error: '没有保存助记词' });
        return;
      }
      sendResponse({ mnemonic });
      return;
    }
    if (message?.type === 'API_LOGIN') {
      const { username, password } = message.payload || {};
      const users = await getUsers();
      const user = users[username];
      const secrets = await unlockStoredUser(user, password);
      if (!secrets) {
        sendResponse({ error: 'Invalid credentials' });
        return;
      }
      if (!user.vault) await persistSecrets(users, username, password, secrets);
      else await rememberSession(username, password, secrets);
      await setUnlocked(username);
      const wallets = secrets.wallets || [];
      const preferredWallet = wallets.length ? { name: wallets[0].name, address: wallets[0].address } : null;
      sendResponse({ success: true, username, preferredWallet });
      return;
    }
    if (message?.type === 'API_UNLOCK') {
      const { password } = message.payload || {};
      if (!password) {
        sendResponse({ error: 'Invalid credentials' });
        return;
      }
      const users = await getUsers();
      let username = '';
      let secrets = null;
      for (const name of Object.keys(users || {})) {
        secrets = await unlockStoredUser(users[name], password);
        if (secrets) {
          username = name;
          break;
        }
      }
      if (!username || !secrets) {
        sendResponse({ error: 'Invalid credentials' });
        return;
      }
      if (!users[username].vault) await persistSecrets(users, username, password, secrets);
      else await rememberSession(username, password, secrets);
      await setUnlocked(username);
      const wallets = secrets.wallets || [];
      const preferredWallet = wallets.length ? { name: wallets[0].name, address: wallets[0].address } : null;
      sendResponse({ success: true, username, preferredWallet });
      return;
    }
    if (message?.type === 'API_GET_WALLETS') {
      if (!(await isVaultUnlocked())) {
        sendResponse({ error: '钱包已锁定' });
        return;
      }
      const { username } = message.payload || {};
      const open = await getOpenSession(username);
      if (!open) {
        sendResponse({ error: '钱包已锁定' });
        return;
      }
      sendResponse({ wallets: open.wallets || [] });
      return;
    }
    if (message?.type === 'API_POST_WALLET') {
      const { username, wallet } = message.payload || {};
      const users = await getUsers();
      const open = await getOpenSession(username);
      if (!open || !users[username]) {
        sendResponse({ error: '钱包已锁定' });
        return;
      }
      open.wallets = [...open.wallets, wallet];
      await persistSecrets(users, username, open.password, open);
      sendResponse({ success: true });
      return;
    }
    if (message?.type === 'API_DELETE_WALLET') {
      const { username, index } = message.payload || {};
      const users = await getUsers();
      const open = await getOpenSession(username);
      if (!open || !users[username]) {
        sendResponse({ error: '钱包已锁定' });
        return;
      }
      const wallets = Array.isArray(open.wallets) ? open.wallets : [];
      const walletIndex = Number(index);
      if (!Number.isInteger(walletIndex) || walletIndex < 0 || walletIndex >= wallets.length) {
        sendResponse({ error: 'Wallet not found' });
        return;
      }
      const removed = wallets[walletIndex];
      wallets.splice(walletIndex, 1);
      open.wallets = wallets;
      await persistSecrets(users, username, open.password, open);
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
          await chrome.storage.session.remove(SOLANA_ACCOUNT_KEY);
          await chrome.storage.local.remove(SOLANA_ACCOUNT_KEY);
        }
        const solanaList = await readSolanaAccountList();
        if (solanaList.length) {
          await chrome.storage.session.set({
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
      const open = await getOpenSession(username);
      if (!open || !users[username]) {
        sendResponse({ error: '钱包已锁定' });
        return;
      }
      open.mnemonic = mnemonic || open.mnemonic;
      open.wallets = Array.isArray(wallets) ? wallets : open.wallets || [];
      await persistSecrets(users, username, open.password, open);
      sendResponse({ success: true, wallets: open.wallets, walletCount: open.wallets.length });
      return;
    }
    if (message?.type === 'API_CHANGE_PASSWORD') {
      const { username, currentPassword, newPassword } = message.payload || {};
      const users = await getUsers();
      const secrets = await unlockStoredUser(users[username], currentPassword);
      if (!secrets) {
        sendResponse({ error: 'Invalid credentials' });
        return;
      }
      await persistSecrets(users, username, newPassword, secrets);
      sendResponse({ success: true });
      return;
    }
    if (message?.type === 'AEGIS_BOOK') {
      try {
        const stored = await chrome.storage.local.get(ORDER_BOOK_KEY);
        sendResponse(viewBook(stored[ORDER_BOOK_KEY] || emptyBook(), message.payload?.market));
      } catch (error) {
        sendResponse({ error: error?.message || '读不到订单簿' });
      }
      return;
    }
    if (message?.type === 'AEGIS_ORDERS') {
      try {
        const stored = await chrome.storage.local.get(ORDER_BOOK_KEY);
        sendResponse(accountOrders(stored[ORDER_BOOK_KEY] || emptyBook(), message.payload?.market, message.payload?.account));
      } catch (error) {
        sendResponse({ error: error?.message || '读不到账户订单' });
      }
      return;
    }
    if (message?.type === 'AEGIS_ORDER') {
      try {
        const body = message.payload || {};
        const signer = verifyMessage(orderMessage(body), String(body.signature || ''));
        if (signer.toLowerCase() !== String(body.account || '').toLowerCase()) {
          sendResponse({ error: '签名和账户不一致' });
          return;
        }
        const stored = await chrome.storage.local.get(ORDER_BOOK_KEY);
        const applied = applyOrder(stored[ORDER_BOOK_KEY] || emptyBook(), body);
        await chrome.storage.local.set({ [ORDER_BOOK_KEY]: applied.state });
        sendResponse({ ok: true, ...applied.result });
      } catch (error) {
        sendResponse({ error: error?.message || '订单通道拒绝了这条指令' });
      }
      return;
    }
    if (message?.type === 'API_DELETE_ACCOUNT') {
      const { username, password } = message.payload || {};
      const users = await getUsers();
      const secrets = await unlockStoredUser(users[username], password);
      if (!secrets) {
        sendResponse({ error: 'Invalid credentials' });
        return;
      }
      delete users[username];
      openSessions.delete(username);
      await chrome.storage.session.remove(OPEN_SESSION_KEY);
      await setUsers(users);
      await chrome.storage.local.remove([ACCOUNTS_KEY, ETH_ACCOUNTS_KEY, SOLANA_ACCOUNT_KEY, SOLANA_ACCOUNTS_KEY]);
      await chrome.storage.session.remove([SOLANA_ACCOUNT_KEY, SOLANA_ACCOUNTS_KEY]);
      sendResponse({ success: true });
      return;
    }
  })();
  return true;
});


