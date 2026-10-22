import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

type WalletTab = { id?: number; windowId?: number };

type ExtensionChrome = {
  runtime: { getURL: (path: string) => string };
  windows: {
    create: (info: { url: string; type: 'normal'; state: 'maximized'; focused: boolean }) => Promise<unknown>;
    update: (windowId: number, info: { focused: boolean; state: 'maximized' }) => Promise<unknown>;
  };
  tabs?: {
    query: (query: { url: string }) => Promise<WalletTab[]>;
    update: (tabId: number, info: { active: boolean; url: string }) => Promise<unknown>;
  };
};

function extensionChrome(): ExtensionChrome | null {
  const chromeApi = (globalThis as { chrome?: ExtensionChrome }).chrome;
  if (!chromeApi?.windows?.create || !chromeApi.runtime?.getURL) return null;
  return chromeApi;
}

export default function ExtensionPopupExpand() {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(() => document.documentElement.classList.contains('extension-popup'));

  useEffect(() => {
    const sync = () => setVisible(document.documentElement.classList.contains('extension-popup'));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  if (!visible) return null;

  const expand = async () => {
    const chromeApi = extensionChrome();
    if (!chromeApi) return;
    const url = window.location.href;
    try {
      const tabs = chromeApi.tabs
        ? await chromeApi.tabs.query({ url: `${chromeApi.runtime.getURL('app/')}*` })
        : [];
      const tab = tabs.find((item) => item.windowId != null);
      if (tab?.windowId != null) {
        if (tab.id != null && chromeApi.tabs) {
          await chromeApi.tabs.update(tab.id, { active: true, url });
        }
        await chromeApi.windows.update(tab.windowId, { focused: true, state: 'maximized' });
      } else {
        await chromeApi.windows.create({
          url,
          type: 'normal',
          state: 'maximized',
          focused: true
        });
      }
      window.close();
    } catch (error) {
      console.warn('expand wallet window:', error);
    }
  };

  return (
    <button
      type="button"
      onClick={expand}
      title={t('common.expandWindow')}
      aria-label={t('common.expandWindow')}
      className="extension-expand-button"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
      </svg>
    </button>
  );
}
