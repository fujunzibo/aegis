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

function restoreOnLeave() {
  chrome.runtime.sendMessage({ type: 'WALLET51_RESTORE_MAIN_POPUP' }).catch(() => {});
}

function noteActivity() {
  chrome.runtime.sendMessage({ type: 'WALLET51_ACTIVITY' }).catch(() => {});
}
noteActivity();
['pointerdown', 'keydown', 'wheel'].forEach((eventName) => {
  window.addEventListener(eventName, noteActivity, { passive: true });
});

window.addEventListener('pagehide', restoreOnLeave);

let id = '';
const titleEl = document.getElementById('title');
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

function copyForKind(kind) {
  if (kind === 'eth_sendTransaction') {
    return {
      title: '发送交易',
      desc: '站点请求发送一笔链上交易。确认后会消耗该网络的手续费。',
      approve: '确认发送',
      pending: '发送中…'
    };
  }
  if (kind === 'eth_signTypedData_v4') {
    return {
      title: 'TypedData 签名',
      desc: '站点请求使用 EIP-712 结构化数据签名。请核对域名、合约和内容。',
      approve: '签名',
      pending: '签名中…'
    };
  }
  return {
    title: '签名请求',
    desc: '站点请求使用你的以太坊账户签名。签名不会转移资产。',
    approve: '签名',
    pending: '签名中…'
  };
}

async function load() {
  id = await approvalId();
  const res = await chrome.runtime.sendMessage({ type: 'WALLET51_ETH_SIGN_INFO', id });
  if (!res || !res.ok) {
    desc.textContent = '请求已失效。请回到网页重新发起请求。';
    lock();
    return;
  }
  const copy = copyForKind(res.kind);
  titleEl.textContent = copy.title;
  desc.textContent = copy.desc;
  approve.textContent = copy.approve;
  approve.dataset.pending = copy.pending;
  originEl.textContent = res.origin || '未知来源';
  addressEl.textContent = res.chainId ? `${res.address || ''} · ${res.chainId}` : (res.address || '');
  messageEl.textContent = res.preview || '';
}

approve.addEventListener('click', async () => {
  lock();
  approve.textContent = approve.dataset.pending || '处理中…';
  const res = await chrome.runtime.sendMessage({ type: 'WALLET51_ETH_SIGN_DECIDE', id, approved: true });
  if (!res || !res.ok) {
    desc.textContent = (res && res.error) || '请求失败';
    approve.textContent = approve.dataset.pending === '发送中…' ? '确认发送' : '签名';
    approve.disabled = false;
    deny.disabled = false;
    return;
  }
  if (res.handoff) {
    window.removeEventListener('pagehide', restoreOnLeave);
    location.replace(chrome.runtime.getURL('app/index.html'));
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
