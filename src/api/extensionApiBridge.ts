/**
 * 扩展内本地 API 桥接：当应用在浏览器扩展内运行时，用 chrome.runtime.sendMessage 替代 HTTP，
 * 数据存于 chrome.storage.local，实现「安装即用、无需本机跑主应用」。
 */

declare global {
  interface Window {
    chrome?: {
      runtime?: {
        id?: string;
        sendMessage: (msg: unknown, cb: (r: unknown) => void) => void;
        lastError?: { message?: string };
        onMessage?: {
          addListener: (fn: (message: unknown) => void) => void;
          removeListener: (fn: (message: unknown) => void) => void;
        };
      };
      tabs?: {
        create: (options: { url: string }, callback?: () => void) => void;
      };
      windows?: {
        create: (
          options: { url: string; type?: string; width?: number; height?: number; focused?: boolean },
          callback?: () => void
        ) => void;
      };
    };
  }
}

export function isInExtension(): boolean {
  if (typeof window === 'undefined') return false;
  return !!(window.chrome?.runtime?.id);
}

export function extensionApiSend<T = unknown>(type: string, payload?: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    if (!window.chrome?.runtime?.sendMessage) {
      reject(new Error('Extension API not available'));
      return;
    }
    window.chrome.runtime.sendMessage({ type, payload }, (response: unknown) => {
      const err = window.chrome?.runtime?.lastError;
      if (err?.message) {
        reject(new Error(err.message));
        return;
      }
      const r = response as { error?: string } & T;
      if (r?.error) {
        reject(new Error(r.error));
        return;
      }
      resolve(response as T);
    });
  });
}

export type ExtensionLockState = {
  unlocked: boolean;
  username: string | null;
  autoLockMinutes: number;
};

export function getExtensionLockState(): Promise<ExtensionLockState> {
  return extensionApiSend<ExtensionLockState>('WALLET51_GET_LOCK_STATE');
}

export function pingExtensionActivity(): Promise<void> {
  return extensionApiSend('WALLET51_ACTIVITY').then(() => undefined);
}

export function lockExtensionWallet(): Promise<void> {
  return extensionApiSend('WALLET51_LOCK').then(() => undefined);
}

export function openBuyCryptoWindow(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const create = window.chrome?.windows?.create;
    if (!create) {
      window.open(url, 'aegis-buy-crypto', 'popup=yes,width=420,height=740');
      resolve();
      return;
    }
    create({ url, type: 'popup', width: 420, height: 740, focused: true }, () => {
      const err = window.chrome?.runtime?.lastError;
      if (err?.message) reject(new Error(err.message));
      else resolve();
    });
  });
}
