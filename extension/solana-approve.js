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

async function approvalId() {
  const fromHash = decodeURIComponent(location.hash.slice(1) || '');
  if (fromHash) return fromHash;
  const stored = await chrome.storage.session.get('wallet51_docked_approval');
  return stored.wallet51_docked_approval?.id || '';
}

function noteActivity() {
  chrome.runtime.sendMessage({ type: 'WALLET51_ACTIVITY' }).catch(() => {});
}
noteActivity();
['pointerdown', 'keydown', 'wheel'].forEach((eventName) => {
  window.addEventListener(eventName, noteActivity, { passive: true });
});

window.addEventListener('pagehide', () => {
  chrome.runtime.sendMessage({ type: 'WALLET51_RESTORE_MAIN_POPUP' }).catch(() => {});
});

let id = '';
const title = document.getElementById('title');
const desc = document.getElementById('desc');
const originEl = document.getElementById('origin');
const meta = document.getElementById('meta');
const approve = document.getElementById('approve');
const deny = document.getElementById('deny');

const KIND = {
  transaction: ['签名交易', '站点要你签名一笔 Solana 交易。请先核对站点地址。签名后由该站点自己广播，可能转移资产。'],
  send: ['签名并发送', '站点要你签名并把这笔交易发送到 Solana 网络。请先核对站点地址，确认后可能转移资产。'],
  message: ['签名消息', '站点要你为一段消息签名，这不会转移资产。']
};

function lock() {
  approve.disabled = true;
  deny.disabled = true;
}

async function load() {
  id = await approvalId();
  const res = await chrome.runtime.sendMessage({ type: 'WALLET51_SOLANA_SIGN_INFO', id });
  if (!res || !res.ok) {
    title.textContent = '请求已失效';
    desc.textContent = '请回到网页重新发起连接或签名。';
    originEl.textContent = '';
    lock();
    return;
  }
  const labels = KIND[res.kind] || KIND.transaction;
  title.textContent = labels[0];
  desc.textContent = labels[1];
  originEl.textContent = res.origin || '未知来源';
  meta.textContent = res.address ? '账户 ' + res.address : '';
}

approve.addEventListener('click', async () => {
  lock();
  approve.textContent = '签名中…';
  const res = await chrome.runtime.sendMessage({ type: 'WALLET51_SOLANA_SIGN_DECIDE', id, approved: true });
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
    await chrome.runtime.sendMessage({ type: 'WALLET51_SOLANA_SIGN_DECIDE', id, approved: false });
  } catch (_) {}
  await closePage();
});

load();
