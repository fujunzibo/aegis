import { Contract, Interface, JsonRpcProvider, parseEther, Wallet } from 'ethers';
import { payEthersServiceFee } from './aegisServiceFee';
import { rpcForChainId, sendEthTransaction } from './evmWalletActions';
import { ORDER_BOOK_ABI } from './orderBookArtifact';

export const ORDER_PLACE = 1;
export const ORDER_CANCEL = 2;
export const ORDER_AMEND = 3;
export const ORDER_LEVERAGE = 4;

/** 保证金合约还没有部署。部署后把地址填到对应链号。 */
export const AEGIS_MARGIN: Record<number, string> = {
  200025: '',
  2000251: ''
};

export const AEGIS_ORDER_BOOK: Record<number, string> = {
  200025: '0x9f7DA790A371F0aA79D46b9E2d384780B6ed1EE7',
  2000251: '0x64aa8574C6Dc92b942937B25f8f85987DF73d789'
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

export function orderBookAddress(chainId: number): string {
  return AEGIS_ORDER_BOOK[chainId] || '';
}

function networkOf(chainId: number) {
  if (chainId !== 200025 && chainId !== 2000251) {
    throw new Error('订单只能挂到 Aegis 主网或测试网');
  }
  const address = orderBookAddress(chainId);
  if (!address) throw new Error('这条网络还没有订单合约');
  const network = rpcForChainId(chainId);
  const provider = new JsonRpcProvider(network.rpcUrl, network.chainId, { staticNetwork: true });
  return { address, provider };
}

function readContract(chainId: number) {
  const { address, provider } = networkOf(chainId);
  return new Contract(address, ORDER_BOOK_ABI as never, provider);
}

async function writeContract(privateKey: string, chainId: number) {
  const { address, provider } = networkOf(chainId);
  const wallet = new Wallet(privateKey.startsWith('0x') ? privateKey : `0x${privateKey}`, provider);
  return { wallet, contract: new Contract(address, ORDER_BOOK_ABI as never, wallet) };
}

/** Aegis 的 eth_feeHistory 会给出极低的 maxFeePerGas。不显式带 gasPrice 时，交易会一直挂着。 */
async function aegisGasPrice(wallet: Wallet): Promise<bigint> {
  const provider = wallet.provider;
  if (!provider) throw new Error('当前网络连不上');
  const fee = await provider.getFeeData();
  return fee.gasPrice && fee.gasPrice > 0n ? fee.gasPrice : 238095238n;
}

async function assertOrderGas(wallet: Wallet, gasPrice: bigint) {
  const provider = wallet.provider;
  if (!provider) throw new Error('当前网络连不上');
  const balance = await provider.getBalance(wallet.address);
  const needed = gasPrice * 300000n;
  if (balance < needed) {
    throw new Error('当前账户在这条网络上的 AEG 不够支付挂单网络费');
  }
}

async function sendAndPay(wallet: Wallet, chainId: number, send: () => Promise<{ hash: string; wait: (confirms?: number, timeout?: number) => Promise<{ status?: number | null; gasUsed?: unknown; gasPrice?: unknown } | null> }>) {
  const sent = await send();
  const receipt = await sent.wait(1, 90_000);
  if (!receipt || receipt.status !== 1) throw new Error('订单交易失败');
  await payEthersServiceFee(chainId, wallet, receipt);
  return sent.hash;
}

function addLevel(levels: Map<number, number>, tick: number, qty: number) {
  levels.set(tick, (levels.get(tick) || 0) + qty);
}

function sortedLevels(levels: Map<number, number>, highFirst: boolean): BookLevel[] {
  return [...levels.entries()]
    .sort((a, b) => highFirst ? b[0] - a[0] : a[0] - b[0])
    .map(([tick, qty]) => ({ tick, qty }));
}

async function loadOrders(chainId: number, market: string) {
  const contract = readContract(chainId);
  const count = Number(await contract.orderCount(market));
  const rows = [];
  for (let index = 0; index < count; index++) {
    const orderId = Number(await contract.orderIdAt(market, index));
    const row = await contract.getOrder(market, orderId);
    rows.push({
      orderId,
      account: String(row.account),
      side: Number(row.side),
      tick: Number(row.tick),
      qty: Number(row.qty),
      active: Boolean(row.active)
    });
  }
  return rows;
}

export async function signOrder(privateKey: string, order: OrderInstruction): Promise<string> {
  return new Wallet(privateKey).signMessage(orderMessage(order));
}

export async function submitOrder(privateKey: string, account: string, order: OrderInstruction) {
  const { wallet, contract } = await writeContract(privateKey, order.chainId);
  if (wallet.address.toLowerCase() !== String(account || '').toLowerCase()) {
    throw new Error('签名账户和当前钱包不一致');
  }
  const gasPrice = await aegisGasPrice(wallet);
  await assertOrderGas(wallet, gasPrice);
  if (order.op === ORDER_PLACE) {
    const orderId = Number(await contract.place.staticCall(order.market, order.side, order.tick, order.qty));
    const hash = await sendAndPay(wallet, order.chainId, () => contract.place(order.market, order.side, order.tick, order.qty, { gasPrice }));
    return { orderId, hash };
  }
  if (order.op === ORDER_CANCEL) {
    const hash = await sendAndPay(wallet, order.chainId, () => contract.cancel(order.market, order.orderId, { gasPrice }));
    return { orderId: order.orderId, hash };
  }
  if (order.op === ORDER_LEVERAGE) {
    const hash = await sendAndPay(wallet, order.chainId, () => contract.setLeverage(order.market, order.leverage, { gasPrice }));
    return { leverage: order.leverage, hash };
  }
  throw new Error('不支持的操作');
}

export async function fetchBook(chainId: number, market: string): Promise<{ bids: BookLevel[]; asks: BookLevel[] }> {
  const rows = await loadOrders(chainId, market);
  const bids = new Map<number, number>();
  const asks = new Map<number, number>();
  for (const row of rows) {
    if (!row.active || row.qty <= 0) continue;
    addLevel(row.side === 0 ? bids : asks, row.tick, row.qty);
  }
  return { bids: sortedLevels(bids, true), asks: sortedLevels(asks, false) };
}

export async function fetchAccountOrders(chainId: number, market: string, account: string): Promise<{ leverage: number; orders: OpenOrder[] }> {
  const contract = readContract(chainId);
  const owner = String(account || '').toLowerCase();
  const rows = await loadOrders(chainId, market);
  const orders = rows
    .filter((row) => row.active && row.qty > 0 && row.account.toLowerCase() === owner)
    .map((row) => ({ orderId: row.orderId, side: row.side, tick: row.tick, qty: row.qty }));
  const leverage = Number(await contract.leverage(account, market));
  return { leverage: leverage || 1, orders };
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
