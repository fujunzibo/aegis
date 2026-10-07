(function inject() {
  // inpage.js runs in the page world via manifest world:MAIN.
  // A <script> tag is blocked by Raydium's content security policy.
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'WALLET51_PAGE_SYNC_SOLANA') {
      window.postMessage({ type: 'WALLET51_REQUEST_SOLANA_ACCOUNTS' }, '*');
      sendResponse({ ok: true });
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


