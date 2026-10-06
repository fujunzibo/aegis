(function inject() {
  const host = location.hostname;
  const isOwnWalletApp = (host === 'localhost' || host === '127.0.0.1') && location.port === '5173';
  if (!isOwnWalletApp) {
    try {
      const script = document.createElement('script');
      script.src = chrome.runtime.getURL('inpage.js');
      script.onload = () => script.remove();
      (document.head || document.documentElement).appendChild(script);
    } catch (e) {
      // ignore
    }
  }

  // Bridge messages between page and background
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


