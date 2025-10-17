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
    // The permission page will call SET_AUTH; dapps should call again after user acts
    return false;
  }

  const provider = {
    isWallet51: true,
    selectedAddress: null,
    chainId: null,
    // Minimal EIP-1193 request
    request: async ({ method, params }) => {
      if (method === 'eth_requestAccounts') {
        const ok = await ensureAuthorized();
        if (!ok) throw new Error('User approval required');
        // Delegate to the site app via postMessage or expose selection later
        const accounts = window.wallet51?.getAccounts?.();
        if (accounts && accounts.length) {
          provider.selectedAddress = accounts[0];
          return accounts;
        }
        throw new Error('No accounts available');
      }
      throw new Error(`Unsupported method: ${method}`);
    }
  };

  // Expose provider
  Object.defineProperty(window, 'wallet51', {
    value: provider,
    configurable: false,
    enumerable: false,
    writable: false
  });
})();


