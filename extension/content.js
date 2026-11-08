(function inject() {
  // inpage.js runs in the page world via manifest world:MAIN.
  // A <script> tag is blocked by Raydium's content security policy.
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'WALLET51_LOCKED') {
      window.postMessage({ __wallet51: true, type: 'LOCKED' }, '*');
      sendResponse({ ok: true });
      return;
    }
    if (message?.type === 'WALLET51_PAGE_SYNC_SOLANA') {
      window.postMessage({ type: 'WALLET51_REQUEST_SOLANA_ACCOUNTS' }, '*');
      sendResponse({ ok: true });
      return;
    }
    if (message?.type === 'WALLET51_PAGE_ETH_SIGN') {
      const id = Math.random().toString(36).slice(2);
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        window.removeEventListener('message', onResult);
        sendResponse({ ok: false, error: 'not-ready' });
      }, 8000);
      function onResult(event) {
        if (event.source !== window) return;
        const data = event.data;
        if (!data || data.type !== 'WALLET51_ETH_SIGN_RESULT' || data.id !== id) return;
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        window.removeEventListener('message', onResult);
        sendResponse({
          ok: !!data.ok,
          signature: data.signature || null,
          error: data.error || null
        });
      }
      window.addEventListener('message', onResult);
      window.postMessage({
        type: 'WALLET51_ETH_SIGN',
        id,
        messageHex: message.messageHex,
        address: message.address
      }, '*');
      return true;
    }
  });

  window.addEventListener('message', async (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || !data.__wallet51) return;

    if (data.type === 'BG') {
      chrome.runtime.sendMessage(data.payload, (resp) => {
        window.postMessage({ __wallet51: true, type: 'BG_RES', id: data.id, resp }, '*');
      });
    }
  });
})();


