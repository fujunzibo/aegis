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

  async function ensureAuthorized() {
    if (authorized) return true;
    const check = await callBackground({ type: 'WALLET51_CHECK_AUTH', origin: ORIGIN });
    if (check?.allowed) {
      authorized = true;
      return true;
    }
    await callBackground({ type: 'WALLET51_REQUEST_AUTH', origin: ORIGIN });
    return false;
  }

  const listeners = { accountsChanged: [], chainChanged: [], connect: [] };
  function emit(event, ...args) {
    (listeners[event] || []).forEach((cb) => { try { cb(...args); } catch (_) {} });
  }

  const provider = {
    isWallet51: true,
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
      if (method === 'eth_requestAccounts') {
        const ok = await ensureAuthorized();
        if (!ok) throw new Error('User approval required');
        const { accounts } = await callBackground({ type: 'WALLET51_GET_ACCOUNTS' });
        if (accounts && accounts.length) {
          provider.selectedAddress = accounts[0];
          return accounts;
        }
        throw new Error('No accounts available. Open the wallet extension and select an account.');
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
      if (method === 'wallet_switchEthereumChain') {
        const chainId = params[0]?.chainId;
        if (!chainId) throw new Error('Missing chainId');
        await callBackground({ type: 'WALLET51_SET_CHAIN_ID', chainId });
        provider.chainId = chainId;
        emit('chainChanged', chainId);
        return null;
      }
      if (method === 'personal_sign') {
        emit('personal_sign_request', { method, params });
        throw new Error('Sign in wallet app: open the extension and confirm the request.');
      }
      if (method === 'eth_sendTransaction') {
        emit('eth_sendTransaction_request', { method, params });
        throw new Error('Send in wallet app: open the extension and confirm the transaction.');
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

  const desc = { configurable: false, enumerable: false, writable: false };
  Object.defineProperty(window, 'wallet51', { value: provider, ...desc });
  Object.defineProperty(window, 'ethereum', { value: provider, ...desc });
})();
