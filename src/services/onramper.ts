import { Capacitor } from '@capacitor/core';
import { SERVER_CONFIG } from '../config/server';
import { isInExtension } from '../api/extensionApiBridge';
import { inferWalletNetwork } from '../utils/walletAddress';

const MISSING_KEY = '请先在 .env 填写 VITE_ONRAMPER_API_KEY，保存后重新打包扩展和手机应用';

function widgetOrigin(apiKey: string): string {
  return apiKey.startsWith('pk_test_') ? 'https://buy.onramper.dev' : 'https://buy.onramper.com';
}

function unsignedWidget(fields: Record<string, string>): { url: string; addressLocked: boolean } {
  const apiKey = import.meta.env.VITE_ONRAMPER_API_KEY || '';
  if (!apiKey) throw new Error(MISSING_KEY);
  const url = new URL(widgetOrigin(apiKey));
  url.searchParams.set('apiKey', apiKey);
  for (const [key, value] of Object.entries(fields)) {
    if (!value || key === 'apiKey') continue;
    url.searchParams.set(key, value);
  }
  return { url: url.toString(), addressLocked: Boolean(fields.wallets || fields.networkWallets) };
}

export function buyCryptoFields(wallets: Array<{ address?: string | null }>): Record<string, string> {
  const find = (kind: 'ETHEREUM' | 'BITCOIN' | 'SOLANA') =>
    wallets.find((wallet) => inferWalletNetwork(wallet.address) === kind)?.address || '';
  const eth = find('ETHEREUM');
  const btc = find('BITCOIN');
  const sol = find('SOLANA');
  const walletPairs = [
    eth && `ETH:${eth}`,
    btc && `BTC:${btc}`,
    sol && `SOL:${sol}`,
    eth && `USDT:${eth}`,
    eth && `USDC:${eth}`,
    eth && `DAI:${eth}`
  ].filter(Boolean);
  const networkPairs = [
    eth && `ethereum:${eth}`,
    btc && `bitcoin:${btc}`,
    sol && `solana:${sol}`
  ].filter(Boolean);
  return {
    mode: 'buy',
    defaultFiat: 'HKD',
    defaultCrypto: 'BTC',
    onlyFiats: 'CNY,HKD,TWD,USD,GBP,EUR,AUD,NZD,JPY',
    enableCountrySelector: 'true',
    ...(walletPairs.length ? { wallets: walletPairs.join(',') } : {}),
    ...(networkPairs.length ? { networkWallets: networkPairs.join(',') } : {})
  };
}

export async function createOnramperWidget(fields: Record<string, string>): Promise<{ url: string; addressLocked: boolean }> {
  const base = SERVER_CONFIG.getApiBaseUrl();
  if (isInExtension() || Capacitor.isNativePlatform() || !base) {
    return unsignedWidget(fields);
  }
  try {
    const response = await fetch(`${base}/api/onramper/widget`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.url) {
      throw new Error(data.error || '无法打开 Onramper');
    }
    return data;
  } catch (error) {
    if (error instanceof TypeError) return unsignedWidget(fields);
    throw error;
  }
}
