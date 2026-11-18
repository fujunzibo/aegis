/**
 * EIP-1193 provider for Wallet51 extension.
 * Exposes window.ethereum and window.wallet51 for dApp connection (e.g. identity auth).
 */
(() => {
  const ORIGIN = location.origin;
  let authorized = false;

  function callBackground(payload) {
    const id = Math.random().toString(36).slice(2);
    return new Promise((resolve) => {
      function handler(e) {
        if (e.source !== window) return;
        const d = e.data;
        if (!d || !d.__wallet51 || d.type !== 'BG_RES' || d.id !== id) return;
        window.removeEventListener('message', handler);
        resolve(d.resp);
      }
      window.addEventListener('message', handler);
      window.postMessage({ __wallet51: true, type: 'BG', id, payload }, '*');
    });
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function rejectedByUser() {
    const err = new Error('User rejected the request.');
    err.code = 4001;
    return err;
  }

  async function ethereumAccounts() {
    const res = await callBackground({ type: 'WALLET51_GET_ACCOUNTS' });
    return (res?.accounts || []).filter(isEthAddress);
  }

  async function requestEthereumAccounts() {
    const existing = await ethereumAccounts();
    const check = await callBackground({ type: 'WALLET51_CHECK_AUTH', origin: ORIGIN });
    if (check?.allowed && existing.length) {
      authorized = true;
      return existing;
    }
    const since = Date.now();
    await callBackground({ type: 'WALLET51_REQUEST_AUTH', origin: ORIGIN, chain: 'ethereum' });
    const started = Date.now();
    while (Date.now() - started < 180000) {
      const status = await callBackground({ type: 'WALLET51_SOLANA_STATUS', origin: ORIGIN, since });
      if (status?.denied) throw rejectedByUser();
      if (status?.approvedNow) {
        if (status.choiceChain === 'ethereum' && isEthAddress(status.choiceAddress)) {
          authorized = true;
          return [status.choiceAddress];
        }
        const chosen = await ethereumAccounts();
        if (chosen.length) {
          authorized = true;
          return chosen;
        }
        if (status.choiceChain === 'solana') {
          await sleep(400);
          continue;
        }
        throw new Error('请选择一个以太坊地址后再同意。');
      }
      await sleep(400);
    }
    throw new Error('连接超时。请在弹出的 aegis 窗口中登录，并选择以太坊地址。');
  }

  function isEthAddress(value) {
    return typeof value === 'string' && /^0x[0-9a-fA-F]{40}$/.test(value);
  }

  function utf8ToHex(text) {
    const bytes = new TextEncoder().encode(text);
    let hex = '0x';
    for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, '0');
    return hex;
  }

  function parsePersonalSign(params) {
    const list = Array.isArray(params) ? params : [];
    let message = list[0];
    let address = list[1];
    if (isEthAddress(list[0]) && !isEthAddress(list[1])) {
      address = list[0];
      message = list[1];
    }
    if (typeof message !== 'string' || !message) return null;
    const messageHex = message.startsWith('0x') ? message : utf8ToHex(message);
    return { address: isEthAddress(address) ? address : null, messageHex };
  }

  const READ_RPC_METHODS = new Set([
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

  function providerError(message, code) {
    const err = new Error(message);
    err.code = code;
    return err;
  }

  async function ensureEthereumConnected(address) {
    const unlocked = await ethereumAccounts();
    if (!unlocked.length) await requestEthereumAccounts();
    if (address && isEthAddress(address)) {
      const accounts = await ethereumAccounts();
      if (!accounts.some((item) => item.toLowerCase() === address.toLowerCase())) {
        throw providerError('Requested account is not connected', 4100);
      }
    }
  }

  async function waitEthApproval(started, timeoutMessage) {
    if (!started?.ok || !started.id) {
      throw new Error(started?.error || '无法发起请求');
    }
    const startedAt = Date.now();
    while (Date.now() - startedAt < 180000) {
      const polled = await callBackground({ type: 'WALLET51_ETH_SIGN_POLL', id: started.id });
      if (polled?.status === 'pending' || polled?.status === 'missing') {
        await sleep(400);
        continue;
      }
      if (polled?.status === 'denied') throw providerError('User rejected the request.', 4001);
      if (polled?.status === 'error') throw new Error(polled.error || '请求失败');
      if (polled?.status === 'approved') {
        return polled.txHash || polled.signature;
      }
      await sleep(400);
    }
    throw new Error(timeoutMessage);
  }

  function parseTypedData(params) {
    const list = Array.isArray(params) ? params : [];
    let address = list[0];
    let data = list[1];
    if (!isEthAddress(address) && isEthAddress(data)) {
      address = list[1];
      data = list[0];
    }
    if (typeof data === 'string') {
      try {
        data = JSON.parse(data);
      } catch {
        return null;
      }
    }
    if (!data || typeof data !== 'object' || !data.domain || !data.types || !data.message) return null;
    return { address: isEthAddress(address) ? address : null, typedData: data };
  }

  function parseTransaction(params) {
    const tx = Array.isArray(params) ? params[0] : params;
    if (!tx || typeof tx !== 'object') return null;
    return tx;
  }

  const listeners = { accountsChanged: [], chainChanged: [], connect: [] };
  function emit(event, ...args) {
    (listeners[event] || []).forEach((cb) => { try { cb(...args); } catch (_) {} });
  }

  const provider = {
    isAegis: true,
    isWallet51: true,
    // PancakeSwap has no aegis entry and no generic "Injected" button in this
    // dialog. The EVM buttons below all use window.ethereum, and each one only
    // looks installed when its own flag is set. Phantom, Solflare, Glow and
    // Exodus are Solana adapters and do not read these flags.
    isMetaMask: true,
    isMathWallet: true,
    isTokenPocket: true,
    isSafePal: true,
    isCoin98: true,
    selectedAddress: null,
    chainId: null,

    on(event, callback) {
      if (listeners[event]) listeners[event].push(callback);
      return () => {
        if (listeners[event]) listeners[event] = listeners[event].filter((c) => c !== callback);
      };
    },
    removeListener(event, callback) {
      if (listeners[event]) listeners[event] = listeners[event].filter((c) => c !== callback);
    },

    request: async ({ method, params = [] }) => {
      if (method === 'eth_requestAccounts' || method === 'wallet_requestPermissions') {
        const accounts = await requestEthereumAccounts();
        provider.selectedAddress = accounts[0];
        emit('accountsChanged', accounts);
        if (method === 'wallet_requestPermissions') {
          return [{ parentCapability: 'eth_accounts' }];
        }
        return accounts;
      }
      if (method === 'wallet_getPermissions') {
        const { accounts } = await callBackground({ type: 'WALLET51_GET_ACCOUNTS' });
        return accounts && accounts.length ? [{ parentCapability: 'eth_accounts' }] : [];
      }
      if (method === 'wallet_revokePermissions') {
        return null;
      }
      if (method === 'eth_accounts') {
        const { accounts } = await callBackground({ type: 'WALLET51_GET_ACCOUNTS' });
        provider.selectedAddress = accounts && accounts[0] ? accounts[0] : null;
        return accounts || [];
      }
      if (method === 'eth_chainId') {
        const { chainId } = await callBackground({ type: 'WALLET51_GET_CHAIN_ID' });
        provider.chainId = chainId;
        return chainId || '0x1';
      }
      if (method === 'net_version') {
        const { chainId } = await callBackground({ type: 'WALLET51_GET_CHAIN_ID' });
        const hex = chainId || '0x1';
        return String(parseInt(hex, 16));
      }
      if (method === 'wallet_switchEthereumChain' || method === 'wallet_addEthereumChain') {
        const chainId = normalizeChainId(params[0]?.chainId);
        if (!chainId) throw new Error('Missing chainId');
        if (!EVM_CHAIN_IDS[chainId]) {
          throw providerError(`Unrecognized chain ID ${chainId}. Try adding this chain first.`, 4902);
        }
        const switched = await callBackground({
          type: 'WALLET51_SET_CHAIN_ID',
          chainId,
          origin: ORIGIN
        });
        if (!switched?.ok) {
          throw providerError(switched?.error || 'Failed to switch chain', switched?.code || 4902);
        }
        provider.chainId = chainId;
        emit('chainChanged', chainId);
        return null;
      }
      if (method === 'personal_sign') {
        const parsed = parsePersonalSign(params);
        if (!parsed) throw new Error('无效的签名请求');
        await ensureEthereumConnected(parsed.address);
        const started = await callBackground({
          type: 'WALLET51_ETH_SIGN_REQUEST',
          origin: ORIGIN,
          kind: 'personal_sign',
          address: parsed.address,
          messageHex: parsed.messageHex
        });
        return waitEthApproval(started, '签名超时。请在弹出的窗口中确认签名。');
      }
      if (method === 'eth_signTypedData_v4' || method === 'eth_signTypedData_v3' || method === 'eth_signTypedData') {
        const parsed = parseTypedData(params);
        if (!parsed) throw new Error('无效的 TypedData 签名请求');
        await ensureEthereumConnected(parsed.address);
        const started = await callBackground({
          type: 'WALLET51_ETH_SIGN_REQUEST',
          origin: ORIGIN,
          kind: 'eth_signTypedData_v4',
          address: parsed.address,
          typedData: parsed.typedData
        });
        return waitEthApproval(started, '签名超时。请在弹出的窗口中确认签名。');
      }
      if (READ_RPC_METHODS.has(method)) {
        const known = provider.chainId || (await callBackground({ type: 'WALLET51_GET_CHAIN_ID' }))?.chainId;
        const rpc = await callBackground({
          type: 'WALLET51_ETH_RPC',
          method,
          params,
          chainId: known
        });
        if (!rpc?.ok) throw providerError(rpc?.error || `节点请求失败: ${method}`, rpc?.code);
        return rpc.result;
      }
      if (method === 'eth_sendTransaction') {
        const tx = parseTransaction(params);
        if (!tx) throw new Error('无效的交易请求');
        await ensureEthereumConnected(tx.from);
        const chainId = normalizeChainId(tx.chainId) || provider.chainId;
        const started = await callBackground({
          type: 'WALLET51_ETH_SIGN_REQUEST',
          origin: ORIGIN,
          kind: 'eth_sendTransaction',
          address: tx.from,
          tx,
          chainId
        });
        return waitEthApproval(started, '发送超时。请在弹出的窗口中确认交易。');
      }
      throw new Error(`Unsupported method: ${method}`);
    },
  };

  // Initialize chainId
  callBackground({ type: 'WALLET51_GET_CHAIN_ID' }).then(({ chainId }) => {
    provider.chainId = chainId || '0x1';
  });
  callBackground({ type: 'WALLET51_GET_ACCOUNTS' }).then(({ accounts }) => {
    provider.selectedAddress = accounts && accounts[0] ? accounts[0] : null;
  });

  // dApps that show "浏览器钱包" read window.ethereum. Phantom injects the same
  // property, and whichever extension runs first used to keep the address.
  // Stay on this object: later assignments and defineProperty calls are ignored.
  const nativeDefineProperty = Object.defineProperty;
  let define = (target, prop, descriptor) => nativeDefineProperty.call(Object, target, prop, descriptor);
  function ethereumAccessor() {
    return {
      configurable: false,
      enumerable: true,
      get() { return provider; },
      set() {}
    };
  }
  function holdsEthereum() {
    try { return window.ethereum === provider; } catch (_) { return false; }
  }
  function claimEthereum() {
    if (holdsEthereum()) return true;
    let descriptor = null;
    try { descriptor = Object.getOwnPropertyDescriptor(window, 'ethereum'); } catch (_) {}
    if (descriptor && descriptor.configurable === false) {
      try { window.ethereum = provider; } catch (_) {}
      return holdsEthereum();
    }
    try {
      define(window, 'ethereum', ethereumAccessor());
      return holdsEthereum();
    } catch (_) {
      try { window.ethereum = provider; } catch (_) {}
      return holdsEthereum();
    }
  }
  function claimAlias(name) {
    try {
      const descriptor = Object.getOwnPropertyDescriptor(window, name);
      if (descriptor && descriptor.configurable === false && window[name] === provider) return;
      define(window, name, {
        configurable: false,
        enumerable: true,
        get() { return provider; },
        set() {}
      });
    } catch (_) {}
  }
  function installEthereumGuard() {
    define = (target, prop, descriptor) => nativeDefineProperty.call(Object, target, prop, descriptor);
    try {
      nativeDefineProperty.call(Object, Object, 'defineProperty', {
        configurable: true,
        writable: true,
        value(target, prop, descriptor) {
          if (target === window && (prop === 'ethereum' || prop === 'wallet51' || prop === 'aegis')) {
            if (prop === 'ethereum' && !holdsEthereum()) {
              try { nativeDefineProperty.call(Object, window, 'ethereum', ethereumAccessor()); } catch (_) {}
            }
            return target;
          }
          return nativeDefineProperty.call(Object, target, prop, descriptor);
        }
      });
    } catch (_) {}
  }

  const ICON =
    'data:image/svg+xml;base64,' +
    btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><defs><linearGradient id="a" x1="2" y1="8" x2="38" y2="56" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#F0ABFC"/><stop offset="42%" stop-color="#D946EF"/><stop offset="100%" stop-color="#7C3AED"/></linearGradient><linearGradient id="e" x1="28" y1="8" x2="62" y2="56" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#818CF8"/><stop offset="48%" stop-color="#22D3EE"/><stop offset="100%" stop-color="#2DD4BF"/></linearGradient></defs><g transform="rotate(-7 32 32)" stroke-linecap="round" fill="none"><circle cx="20.4" cy="32" r="15.2" stroke="url(#a)" stroke-width="6.8"/><path d="M35.6 16.8 V47.2" stroke="url(#a)" stroke-width="6.8"/><path d="M58.8 19.8 A15.2 15.2 0 1 0 58.8 44.2" stroke="url(#e)" stroke-width="6.8"/><path d="M35.6 32 H61.4" stroke="url(#e)" stroke-width="6.8"/></g></svg>');
  const EIP6963_INFO = Object.freeze({
    uuid: 'f0a9c1e5-51a2-4e91-9c51-a3915a390001',
    name: 'aegis',
    icon: ICON,
    rdns: 'app.aegis.wallet'
  });
  function announceProvider() {
    try {
      window.dispatchEvent(new CustomEvent('eip6963:announceProvider', {
        detail: Object.freeze({ info: EIP6963_INFO, provider })
      }));
    } catch (_) {}
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || !data.__wallet51) return;
    if (data.type === 'LOCKED') {
      provider.selectedAddress = null;
      emit('accountsChanged', []);
      return;
    }
    if (data.type === 'CHAIN_CHANGED' && data.chainId) {
      const chainId = normalizeChainId(data.chainId);
      if (!chainId || chainId === provider.chainId) return;
      provider.chainId = chainId;
      emit('chainChanged', chainId);
    }
  });

  claimAlias('wallet51');
  claimAlias('aegis');
  claimEthereum();
  installEthereumGuard();
  window.addEventListener('eip6963:requestProvider', announceProvider);
  announceProvider();

  let claims = 0;
  const reclaimTimer = setInterval(() => {
    claims += 1;
    claimEthereum();
    if (claims >= 40) clearInterval(reclaimTimer);
  }, 50);
  window.addEventListener('DOMContentLoaded', claimEthereum);
  window.addEventListener('load', claimEthereum);
})();

/**
 * Solana Wallet Standard provider.
 * Raydium (and other Wallet Adapter dApps) discover this via
 * window "wallet-standard:register-wallet" / "wallet-standard:app-ready".
 * The page only receives the public key and signatures. Signing happens
 * in the extension service worker after an approval popup.
 */
(() => {
  if (window.__wallet51SolanaRegistered) return;
  window.__wallet51SolanaRegistered = true;

  const ORIGIN = location.origin;
  const SOLANA_CHAINS = ['solana:mainnet', 'solana:devnet', 'solana:testnet'];
  const SOLANA_FEATURES = [
    'solana:signAndSendTransaction',
    'solana:signTransaction',
    'solana:signMessage'
  ];
  const ICON =
    'data:image/svg+xml;base64,' +
    btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><defs><linearGradient id="a" x1="2" y1="8" x2="38" y2="56" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#F0ABFC"/><stop offset="42%" stop-color="#D946EF"/><stop offset="100%" stop-color="#7C3AED"/></linearGradient><linearGradient id="e" x1="28" y1="8" x2="62" y2="56" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#818CF8"/><stop offset="48%" stop-color="#22D3EE"/><stop offset="100%" stop-color="#2DD4BF"/></linearGradient></defs><g transform="rotate(-7 32 32)" stroke-linecap="round" fill="none"><circle cx="20.4" cy="32" r="15.2" stroke="url(#a)" stroke-width="6.8"/><path d="M35.6 16.8 V47.2" stroke="url(#a)" stroke-width="6.8"/><path d="M58.8 19.8 A15.2 15.2 0 1 0 58.8 44.2" stroke="url(#e)" stroke-width="6.8"/><path d="M35.6 32 H61.4" stroke="url(#e)" stroke-width="6.8"/></g></svg>');

  const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

  function decodeBase58(str) {
    const map = Object.create(null);
    for (let i = 0; i < B58.length; i++) map[B58[i]] = i;
    const bytes = [0];
    for (const char of str) {
      const value = map[char];
      if (value === undefined) throw new Error('无效的 Solana 地址');
      let carry = value;
      for (let j = 0; j < bytes.length; j++) {
        carry += bytes[j] * 58;
        bytes[j] = carry & 0xff;
        carry >>= 8;
      }
      while (carry > 0) {
        bytes.push(carry & 0xff);
        carry >>= 8;
      }
    }
    let leading = 0;
    while (leading < str.length && str[leading] === '1') leading++;
    const out = new Uint8Array(leading + bytes.length);
    for (let i = 0; i < bytes.length; i++) out[out.length - 1 - i] = bytes[i];
    return out;
  }

  function bytesToBase64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function callBackground(payload) {
    const id = Math.random().toString(36).slice(2);
    return new Promise((resolve) => {
      function handler(e) {
        if (e.source !== window) return;
        const d = e.data;
        if (!d || !d.__wallet51 || d.type !== 'BG_RES' || d.id !== id) return;
        window.removeEventListener('message', handler);
        resolve(d.resp);
      }
      window.addEventListener('message', handler);
      window.postMessage({ __wallet51: true, type: 'BG', id, payload }, '*');
    });
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function userRejected() {
    const err = new Error('User rejected the request.');
    err.code = 4001;
    return err;
  }

  function toAccount(address) {
    const publicKey = decodeBase58(address);
    if (publicKey.length !== 32) throw new Error('无效的 Solana 地址');
    return {
      address,
      publicKey,
      chains: SOLANA_CHAINS.slice(),
      features: SOLANA_FEATURES.slice(),
      label: 'aegis'
    };
  }

  class Wallet51Solana {
    #accounts = [];
    #listeners = new Set();
    #features = null;

    get version() { return '1.0.0'; }
    get name() { return 'aegis'; }
    get icon() { return ICON; }
    get rdns() { return 'app.aegis.wallet'; }
    get chains() { return SOLANA_CHAINS.slice(); }
    get accounts() { return this.#accounts.slice(); }
    get features() {
      if (!this.#features) {
        this.#features = {
          'standard:connect': {
            version: '1.0.0',
            connect: this.#connect.bind(this)
          },
          'standard:disconnect': {
            version: '1.0.0',
            disconnect: this.#disconnect.bind(this)
          },
          'standard:events': {
            version: '1.0.0',
            on: this.#on.bind(this)
          },
          'solana:signTransaction': {
            version: '1.0.0',
            supportedTransactionVersions: ['legacy', 0],
            signTransaction: this.#signTransaction.bind(this)
          },
          'solana:signAndSendTransaction': {
            version: '1.0.0',
            supportedTransactionVersions: ['legacy', 0],
            signAndSendTransaction: this.#signAndSendTransaction.bind(this)
          },
          'solana:signMessage': {
            version: '1.0.0',
            signMessage: this.#signMessage.bind(this)
          }
        };
      }
      return this.#features;
    }

    #emit() {
      const payload = { accounts: this.accounts };
      this.#listeners.forEach((listener) => {
        try { listener(payload); } catch (_) {}
      });
    }

    #setAccounts(address) {
      this.#accounts = address ? [toAccount(address)] : [];
      this.#emit();
      return this.accounts;
    }

    #on(event, listener) {
      if (event !== 'change') throw new Error(`不支持的事件: ${event}`);
      this.#listeners.add(listener);
      return () => this.#listeners.delete(listener);
    }

    async #waitForAccount(since) {
      const started = Date.now();
      let popupOpened = false;
      while (Date.now() - started < 120000) {
        const status = await callBackground({ type: 'WALLET51_SOLANA_STATUS', origin: ORIGIN, since });
        if (status?.denied) throw userRejected();
        const approved = since ? status?.approvedNow : status?.alreadyAuthorized;
        if (approved && status?.address) return status.address;
        if (approved && status?.choiceChain === 'ethereum') {
          throw new Error('请选择一个 Solana 地址后再同意。');
        }
        if (approved && !status?.address && !popupOpened) {
          popupOpened = true;
          await callBackground({ type: 'WALLET51_OPEN_POPUP' });
        }
        await sleep(400);
      }
      throw new Error('连接超时。请打开 Wallet 扩展，登录并选择 Solana 钱包后再试。');
    }

    async #connect(input) {
      const silent = !!input?.silent;
      const status = await callBackground({ type: 'WALLET51_SOLANA_STATUS', origin: ORIGIN, since: 0 });
      if (silent) {
        if (status?.alreadyAuthorized && status?.address) {
          return { accounts: this.#setAccounts(status.address) };
        }
        return { accounts: this.#setAccounts(null) };
      }
      const since = Date.now();
      await callBackground({ type: 'WALLET51_REQUEST_AUTH', origin: ORIGIN, chain: 'solana' });
      const address = await this.#waitForAccount(since);
      return { accounts: this.#setAccounts(address) };
    }

    async #disconnect() {
      this.#setAccounts(null);
    }

    disconnectOnLock() {
      this.#setAccounts(null);
    }

    async #requestSignatures(kind, inputs, bytesOf) {
      if (!this.#accounts.length) throw new Error('钱包未连接');
      const address = this.#accounts[0].address;
      for (const input of inputs) {
        if (input?.account?.address && input.account.address !== address) {
          throw new Error('请求的账户与已连接的 aegis 账户不一致');
        }
      }
      const payloads = inputs.map((input) => bytesToBase64(bytesOf(input)));
      const started = await callBackground({
        type: 'WALLET51_SOLANA_SIGN_REQUEST',
        origin: ORIGIN,
        address,
        kind,
        payloads
      });
      if (!started?.ok || !started.id) {
        throw new Error(started?.error || '无法发起签名');
      }
      const startedAt = Date.now();
      while (Date.now() - startedAt < 180000) {
        const polled = await callBackground({ type: 'WALLET51_SOLANA_SIGN_POLL', id: started.id });
        if (polled?.status === 'pending' || polled?.status === 'missing') {
          await sleep(400);
          continue;
        }
        if (polled?.status === 'denied') throw userRejected();
        if (polled?.status === 'error') throw new Error(polled.error || '签名失败');
        if (polled?.status === 'approved' && Array.isArray(polled.results)) {
          return polled.results.map(base64ToBytes);
        }
        await sleep(400);
      }
      throw new Error('签名超时');
    }

    async #signTransaction(...inputs) {
      const signed = await this.#requestSignatures('transaction', inputs, (input) => input.transaction);
      return signed.map((signedTransaction) => ({ signedTransaction }));
    }

    async #signAndSendTransaction(...inputs) {
      const signatures = await this.#requestSignatures('send', inputs, (input) => input.transaction);
      return signatures.map((signature) => ({ signature }));
    }

    async #signMessage(...inputs) {
      const signatures = await this.#requestSignatures('message', inputs, (input) => input.message);
      return inputs.map((input, index) => ({
        signedMessage: input.message,
        signature: signatures[index]
      }));
    }
  }

  function registerWallet(wallet) {
    const callback = (api) => {
      try { api.register(wallet); } catch (_) {}
    };
    try {
      window.dispatchEvent(new CustomEvent('wallet-standard:register-wallet', { detail: callback }));
    } catch (_) {}
    try {
      window.addEventListener('wallet-standard:app-ready', (event) => callback(event.detail));
    } catch (_) {}
    try {
      const nav = window.navigator;
      const wallets = nav.wallets || (nav.wallets = []);
      wallets.push(callback);
    } catch (_) {}
  }

  const wallet = new Wallet51Solana();
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || !data.__wallet51 || data.type !== 'LOCKED') return;
    wallet.disconnectOnLock();
    try {
      if (legacySolana && typeof legacySolana._emit === 'function') {
        legacySolana._emit('disconnect');
        legacySolana._emit('accountChanged', null);
      }
    } catch (_) {}
  });
  registerWallet(wallet);
  document.addEventListener('DOMContentLoaded', () => registerWallet(wallet));
  window.addEventListener('load', () => registerWallet(wallet));

  function txToBytes(tx) {
    if (tx instanceof Uint8Array) return tx;
    if (tx && typeof tx.serialize === 'function') {
      return tx.serialize({ requireAllSignatures: false, verifySignatures: false });
    }
    throw new Error('无法序列化 Solana 交易');
  }

  function txFromBytes(original, signed) {
    try {
      if (original && original.constructor && typeof original.constructor.from === 'function') {
        return original.constructor.from(signed);
      }
    } catch (_) {}
    return signed;
  }

  function publicKeyOf(address) {
    if (!address) return null;
    const bytes = decodeBase58(address);
    return {
      toBytes() { return bytes; },
      toBuffer() { return bytes; },
      toBase58() { return address; },
      toString() { return address; },
      toJSON() { return address; }
    };
  }

  const solanaListeners = {
    connect: new Set(),
    disconnect: new Set(),
    accountChanged: new Set()
  };

  const legacySolana = {
    isAegis: true,
    isWallet51: true,
    _emit(event, ...args) {
      (solanaListeners[event] || []).forEach((fn) => {
        try { fn(...args); } catch (_) {}
      });
    },
    get publicKey() {
      const address = wallet.accounts[0] && wallet.accounts[0].address;
      return publicKeyOf(address);
    },
    get isConnected() {
      return wallet.accounts.length > 0;
    },
    async connect() {
      const { accounts } = await wallet.features['standard:connect'].connect();
      const address = accounts[0] && accounts[0].address;
      const publicKey = publicKeyOf(address);
      this._emit('connect', publicKey);
      this._emit('accountChanged', publicKey);
      return { publicKey };
    },
    async disconnect() {
      await wallet.features['standard:disconnect'].disconnect();
      this._emit('disconnect');
      this._emit('accountChanged', null);
    },
    async signMessage(message) {
      const bytes = message instanceof Uint8Array
        ? message
        : new TextEncoder().encode(String(message || ''));
      const [result] = await wallet.features['solana:signMessage'].signMessage({
        account: wallet.accounts[0],
        message: bytes
      });
      return { signature: result.signature, publicKey: this.publicKey };
    },
    async signTransaction(tx) {
      const [signed] = await wallet.features['solana:signTransaction'].signTransaction({
        account: wallet.accounts[0],
        transaction: txToBytes(tx)
      });
      return txFromBytes(tx, signed);
    },
    async signAllTransactions(txs) {
      const list = Array.isArray(txs) ? txs : [];
      const out = [];
      for (const tx of list) out.push(await this.signTransaction(tx));
      return out;
    },
    async signAndSendTransaction(tx) {
      const [result] = await wallet.features['solana:signAndSendTransaction'].signAndSendTransaction({
        account: wallet.accounts[0],
        transaction: txToBytes(tx)
      });
      const signature = typeof result.signature === 'string'
        ? result.signature
        : bytesToBase64(result.signature);
      return { signature, publicKey: this.publicKey };
    },
    on(event, fn) {
      if (solanaListeners[event] && typeof fn === 'function') solanaListeners[event].add(fn);
    },
    off(event, fn) {
      if (solanaListeners[event]) solanaListeners[event].delete(fn);
    },
    removeListener(event, fn) {
      this.off(event, fn);
    }
  };

  function claimSolana() {
    try {
      const existing = window.solana;
      if (existing && existing !== legacySolana && (existing.isPhantom || existing.isAegis !== true)) {
        return;
      }
      const descriptor = Object.getOwnPropertyDescriptor(window, 'solana');
      if (descriptor && descriptor.configurable === false) {
        if (!existing) window.solana = legacySolana;
        return;
      }
      Object.defineProperty(window, 'solana', {
        configurable: true,
        enumerable: true,
        get() { return legacySolana; },
        set() {}
      });
    } catch (_) {
      try {
        if (!window.solana) window.solana = legacySolana;
      } catch (__) {}
    }
  }

  try {
    if (window.ethereum && window.ethereum.isAegis) {
      window.ethereum.solana = legacySolana;
    }
    if (window.aegis && typeof window.aegis === 'object') {
      window.aegis.solana = legacySolana;
    }
  } catch (_) {}

  claimSolana();
})();
