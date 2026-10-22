function isToolbarPopup() {
  try {
    var views = chrome.extension && chrome.extension.getViews && chrome.extension.getViews({ type: 'popup' });
    return !!(views && Array.prototype.indexOf.call(views, window) !== -1);
  } catch (_) {
    return false;
  }
}

function markExtensionPopup() {
  if (isToolbarPopup()) document.documentElement.classList.add('extension-popup');
}

markExtensionPopup();
document.addEventListener('DOMContentLoaded', markExtensionPopup);

try {
  chrome.runtime.onMessage.addListener(function (message) {
    if (!message || message.type !== 'WALLET51_SHOW_APPROVAL' || !message.page || !isToolbarPopup()) return;
    location.href = chrome.runtime.getURL(message.page);
  });
} catch (_) {}
