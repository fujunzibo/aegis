import { Interface, parseEther, Wallet } from 'ethers';
import { extensionApiSend, isInExtension } from '../api/extensionApiBridge';
import { SERVER_CONFIG } from '../config/server';
import { sendEthTransaction } from './evmWalletActions';

export const ORDER_PLACE = 1;
export const ORDER_CANCEL = 2;
export const ORDER_AMEND = 3;
export const ORDER_LEVERAGE = 4;

/** 保证金合约还没有部署。部署后把地址填到对应链号。 */
export const AEGIS_MARGIN: Record<number, string> = {
  200025: '',
  2000251: ''
};

export interface OrderInstruction {
  chainId: number;
  op: number;
  side: number;
  market: string;
  tick: number;
  qty: number;
  orderId: number;
  leverage: number;
}

export interface BookLevel {
  tick: number;
  qty: number;
}

export interface OpenOrder {
  orderId: number;
  side: number;
  tick: number;
  qty: number;
}

export function orderMessage(order: OrderInstruction): string {
  return [
    'aegis-order',
    order.chainId,
    order.op,
    order.side,
    order.market,
    order.tick,
    order.qty,
    order.orderId,
    order.leverage
  ].join(':');
}

function orderUrl(path: string): string {
  const configured = (import.meta.env.VITE_AEGIS_ORDER_URL as string | undefined)?.replace(/\/$/, '');
  if (configured) return `${configured}${path}`;
  return SERVER_CONFIG.getApiEndpoint(`/api/aegis${path}`);
}

export async function signOrder(privateKey: string, order: OrderInstruction): Promise<string> {
  return new Wallet(privateKey).signMessage(orderMessage(order));
}

export async function submitOrder(privateKey: string, account: string, order: OrderInstruction) {
  const signature = await signOrder(privateKey, order);
  const payload = { ...order, account, signature };
  if (isInExtension()) return extensionApiSend('AEGIS_ORDER', payload);
  const response = await fetch(orderUrl('/order'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || '订单通道拒绝了这条指令');
  return body;
}

export async function fetchBook(market: string): Promise<{ bids: BookLevel[]; asks: BookLevel[] }> {
  const body = isInExtension()
    ? await extensionApiSend<{ bids?: BookLevel[]; asks?: BookLevel[] }>('AEGIS_BOOK', { market })
    : await readOrder(`/book?market=${encodeURIComponent(market)}`, '读不到订单簿');
  return { bids: body.bids || [], asks: body.asks || [] };
}

export async function fetchAccountOrders(market: string, account: string): Promise<{ leverage: number; orders: OpenOrder[] }> {
  const body = isInExtension()
    ? await extensionApiSend<{ leverage?: number; orders?: OpenOrder[] }>('AEGIS_ORDERS', { market, account })
    : await readOrder(`/orders?market=${encodeURIComponent(market)}&account=${encodeURIComponent(account)}`, '读不到账户订单');
  return { leverage: body.leverage || 1, orders: body.orders || [] };
}

async function readOrder(path: string, fallback: string) {
  const response = await fetch(orderUrl(path));
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || fallback);
  return body;
}

export function marginAddress(chainId: number): string {
  return AEGIS_MARGIN[chainId] || '';
}

export async function depositMargin(privateKey: string, chainId: number, amount: string): Promise<string> {
  const to = marginAddress(chainId);
  if (!to) throw new Error('保证金合约还没有部署到这条链');
  return sendEthTransaction(privateKey, { to, value: parseEther(amount) }, chainId);
}

export async function withdrawProfit(privateKey: string, chainId: number, amount: string): Promise<string> {
  const to = marginAddress(chainId);
  if (!to) throw new Error('保证金合约还没有部署到这条链');
  const data = new Interface(['function withdraw(uint256 amount)']).encodeFunctionData('withdraw', [parseEther(amount)]);
  return sendEthTransaction(privateKey, { to, data }, chainId);
}
