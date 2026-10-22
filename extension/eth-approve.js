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

const id = decodeURIComponent(location.hash.slice(1));
const desc = document.getElementById('desc');
const originEl = document.getElementById('origin');
const addressEl = document.getElementById('address');
const messageEl = document.getElementById('message');
const approve = document.getElementById('approve');
const deny = document.getElementById('deny');

function lock() {
  approve.disabled = true;
  deny.disabled = true;
}

async function load() {
  const res = await chrome.runtime.sendMessage({ type: 'WALLET51_ETH_SIGN_INFO', id });
  if (!res || !res.ok) {
    desc.textContent = '请求已失效。请回到网页重新发起签名。';
    lock();
    return;
  }
  originEl.textContent = res.origin || '未知来源';
  addressEl.textContent = res.address || '';
  messageEl.textContent = res.preview || '';
}

approve.addEventListener('click', async () => {
  lock();
  approve.textContent = '签名中…';
  const res = await chrome.runtime.sendMessage({ type: 'WALLET51_ETH_SIGN_DECIDE', id, approved: true });
  if (!res || !res.ok) {
    desc.textContent = (res && res.error) || '签名失败';
    approve.textContent = '签名';
    approve.disabled = false;
    deny.disabled = false;
    return;
  }
  await closePage();
});

deny.addEventListener('click', async () => {
  lock();
  try {
    await chrome.runtime.sendMessage({ type: 'WALLET51_ETH_SIGN_DECIDE', id, approved: false });
  } catch (_) {}
  await closePage();
});

load();
