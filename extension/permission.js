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
const originEl = document.getElementById('origin');
const accountsEl = document.getElementById('accounts');
const emptyEl = document.getElementById('empty');
const approve = document.getElementById('approve');
const deny = document.getElementById('deny');
originEl.textContent = origin || '未知来源';
approve.disabled = true;

function selectedAddress() {
  const chosen = document.querySelector('input[name="solana-account"]:checked');
  return chosen ? chosen.value : '';
}

function renderAccounts(accounts, selected) {
  accountsEl.textContent = '';
  if (!accounts.length) {
    emptyEl.hidden = false;
    approve.disabled = true;
    return;
  }
  emptyEl.hidden = true;
  accounts.forEach((account, index) => {
    const label = document.createElement('label');
    label.className = 'account';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'solana-account';
    input.value = account.address;
    input.checked = account.address === selected || (!selected && index === 0);
    const text = document.createElement('div');
    const name = document.createElement('b');
    name.textContent = account.name || 'Solana';
    const address = document.createElement('span');
    address.textContent = account.address;
    text.append(name, address);
    label.append(input, text);
    accountsEl.append(label);
  });
  approve.disabled = !selectedAddress();
}

let lastListKey = null;

async function loadAccounts() {
  try {
    await chrome.runtime.sendMessage({ type: 'WALLET51_REFRESH_SOLANA_ACCOUNTS' });
  } catch (_) {}
  const res = await chrome.runtime.sendMessage({ type: 'WALLET51_LIST_SOLANA_ACCOUNTS' });
  const accounts = (res && res.accounts) || [];
  const key = accounts.map((account) => account.name + ':' + account.address).join('|');
  if (key === lastListKey) return;
  lastListKey = key;
  const kept = selectedAddress();
  renderAccounts(accounts, kept || (res && res.selected));
}

approve.addEventListener('click', async () => {
  const address = selectedAddress();
  if (!address) return;
  approve.disabled = true;
  deny.disabled = true;
  try {
    const selected = await chrome.runtime.sendMessage({ type: 'WALLET51_SELECT_SOLANA_ACCOUNT', address });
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

loadAccounts();
setInterval(loadAccounts, 1500);
