async function closePage() {
  try {
    const tab = await chrome.tabs.getCurrent();
    if (tab && tab.id != null) {
      await chrome.tabs.remove(tab.id);
      return;
    }
  } catch (_) {}
  window.close();
}

const origin = decodeURIComponent(location.hash.slice(1));
const preferredChain = new URLSearchParams(location.search).get('chain') === 'solana' ? 'solana' : 'ethereum';
const originEl = document.getElementById('origin');
const accountsEl = document.getElementById('accounts');
const emptyEl = document.getElementById('empty');
const loginPanel = document.getElementById('login-panel');
const authPanel = document.getElementById('auth-panel');
const walletFrame = document.getElementById('wallet-frame');
const approve = document.getElementById('approve');
const deny = document.getElementById('deny');
originEl.textContent = origin || '未知来源';
approve.disabled = true;

function selectedValue() {
  const chosen = document.querySelector('input[name="wallet-account"]:checked');
  return chosen ? chosen.value : '';
}

function parseSelection(value) {
  const splitAt = value.indexOf(':');
  if (splitAt <= 0) return null;
  return { chain: value.slice(0, splitAt), address: value.slice(splitAt + 1) };
}

const loginTarget = {
  url: chrome.runtime.getURL('app/index.html#/login'),
  origin: new URL(chrome.runtime.getURL('app/index.html')).origin
};

function showLogin() {
  document.body.classList.add('login-mode');
  document.title = 'aegis - 登录';
  if (!walletFrame.src || walletFrame.src === 'about:blank') {
    walletFrame.src = loginTarget.url;
  }
  loginPanel.hidden = false;
  authPanel.hidden = true;
  approve.disabled = true;
}

function showAuth() {
  document.body.classList.remove('login-mode');
  document.title = 'aegis - 连接请求';
  loginPanel.hidden = true;
  authPanel.hidden = false;
}

function renderAccounts(accounts, selected) {
  accountsEl.textContent = '';
  if (!accounts.length) {
    showLogin();
    emptyEl.hidden = true;
    return;
  }
  showAuth();
  emptyEl.hidden = true;
  accounts.forEach((account, index) => {
    const label = document.createElement('label');
    label.className = 'account';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'wallet-account';
    input.value = account.chain + ':' + account.address;
    input.checked = input.value === selected || (!selected && account.chain === preferredChain && !accounts.slice(0, index).some((item) => item.chain === preferredChain));
    const text = document.createElement('div');
    const row = document.createElement('div');
    row.className = 'row';
    const name = document.createElement('b');
    name.textContent = account.name || (account.chain === 'ethereum' ? '以太坊' : 'Solana');
    const badge = document.createElement('span');
    badge.className = account.chain === 'solana' ? 'badge sol' : 'badge';
    badge.textContent = account.chain === 'ethereum' ? '以太坊' : 'Solana';
    row.append(name, badge);
    const address = document.createElement('span');
    address.className = 'addr';
    address.textContent = account.address;
    text.append(row, address);
    label.append(input, text);
    accountsEl.append(label);
  });
  approve.disabled = !selectedValue();
}

let lastListKey = null;

accountsEl.addEventListener('change', () => {
  approve.disabled = !selectedValue();
});

function pingWalletFrame() {
  if (loginPanel.hidden || !walletFrame.contentWindow || !walletFrame.src || walletFrame.src === 'about:blank') return;
  walletFrame.contentWindow.postMessage({ type: 'WALLET51_EMBED_READY' }, loginTarget.origin);
}

walletFrame.addEventListener('load', pingWalletFrame);
setInterval(pingWalletFrame, 1000);

window.addEventListener('message', (event) => {
  if (!walletFrame.contentWindow || event.source !== walletFrame.contentWindow || !event.data) return;
  const data = event.data;
  if (data.type !== 'WALLET51_SET_ACCOUNTS' && data.type !== 'WALLET51_SET_CHAIN_ID' && data.type !== 'WALLET51_SET_SOLANA_ACCOUNT' && data.type !== 'WALLET51_SET_ETH_ACCOUNTS') return;
  chrome.runtime.sendMessage({
    type: data.type,
    accounts: data.accounts,
    chainId: data.chainId,
    account: data.account,
    preferredAddress: data.preferredAddress
  }).then(() => loadAccounts()).catch(() => {});
});

async function loadAccounts() {
  try {
    await chrome.runtime.sendMessage({ type: 'WALLET51_REFRESH_SOLANA_ACCOUNTS' });
    const [solRes, ethRes] = await Promise.all([
      chrome.runtime.sendMessage({ type: 'WALLET51_LIST_SOLANA_ACCOUNTS' }),
      chrome.runtime.sendMessage({ type: 'WALLET51_LIST_ETH_ACCOUNTS' })
    ]);
    const accounts = []
      .concat(((ethRes && ethRes.accounts) || []).map((account) => ({ ...account, chain: 'ethereum' })))
      .concat(((solRes && solRes.accounts) || []).map((account) => ({ ...account, chain: 'solana' })));
    const key = accounts.map((account) => account.chain + ':' + account.address).join('|');
    if (key === lastListKey) return;
    lastListKey = key;
    const kept = selectedValue();
    const selected = (ethRes && ethRes.selected) || (solRes && solRes.selected) || '';
    const fallback = selected
      ? accounts.find((account) => account.address === selected)
      : null;
    renderAccounts(accounts, kept || (fallback ? fallback.chain + ':' + fallback.address : ''));
  } catch (_) {
    if (!accountsEl.childElementCount) {
      emptyEl.hidden = false;
      approve.disabled = true;
    }
  }
}

approve.addEventListener('click', async () => {
  const selection = parseSelection(selectedValue());
  if (!selection) return;
  approve.disabled = true;
  deny.disabled = true;
  try {
    const selectType = selection.chain === 'ethereum'
      ? 'WALLET51_SELECT_ETH_ACCOUNT'
      : 'WALLET51_SELECT_SOLANA_ACCOUNT';
    const selected = await chrome.runtime.sendMessage({ type: selectType, address: selection.address });
    if (!selected || !selected.ok) {
      emptyEl.hidden = false;
      emptyEl.textContent = (selected && selected.error) || '无法使用这个地址';
      approve.disabled = false;
      deny.disabled = false;
      return;
    }
    await chrome.runtime.sendMessage({ type: 'WALLET51_SET_AUTH', origin, allowed: true });
  } catch (_) {
    approve.disabled = false;
    deny.disabled = false;
    return;
  }
  await closePage();
});

deny.addEventListener('click', async () => {
  try {
    await chrome.runtime.sendMessage({ type: 'WALLET51_SET_AUTH', origin, allowed: false });
  } catch (_) {}
  await closePage();
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === 'WALLET51_PENDING_CONNECT_CLEARED') {
    closePage();
  }
});

loadAccounts();
setInterval(loadAccounts, 1500);
