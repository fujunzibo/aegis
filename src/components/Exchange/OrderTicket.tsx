import React, { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../../store';
import {
  BookLevel,
  depositMargin,
  fetchAccountOrders,
  fetchBook,
  marginAddress,
  OpenOrder,
  ORDER_CANCEL,
  ORDER_LEVERAGE,
  ORDER_PLACE,
  orderBookAddress,
  submitOrder,
  withdrawProfit
} from '../../services/aegisOrders';

const CHAINS = [
  { id: 200025, label: 'Aegis 主链' },
  { id: 2000251, label: 'Aegis 测试链' }
];

function whole(value: string, label: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${label}要填正整数`);
  }
  return parsed;
}

function explainOrderError(reason: unknown): string {
  const message = reason instanceof Error ? reason.message : '操作失败';
  const info = reason && typeof reason === 'object' && 'info' in reason
    ? JSON.stringify((reason as { info?: unknown }).info)
    : '';
  const text = `${message} ${info}`;
  if (/timeout/i.test(text)) return '订单交易超时，链上还没有确认。请稍后刷新再看。';
  if (/insufficient funds|Upfront gas cost exceeds account balance|不够支付/i.test(text)) {
    return '当前账户在这条网络上的 AEG 不够支付挂单网络费';
  }
  if (/missing revert data/i.test(text)) {
    return '挂单交易没有发出去。请确认当前账户在这条网络上有足够的 AEG。';
  }
  return message;
}

const OrderTicket: React.FC = () => {
  const wallet = useSelector((state: RootState) => state.user.selectedWallet);
  const [chainId, setChainId] = useState(200025);
  const [market, setMarket] = useState('AEG-USDae');
  const [side, setSide] = useState(0);
  const [tick, setTick] = useState('');
  const [qty, setQty] = useState('');
  const [leverage, setLeverage] = useState('1');
  const [marginAmount, setMarginAmount] = useState('');
  const [bids, setBids] = useState<BookLevel[]>([]);
  const [asks, setAsks] = useState<BookLevel[]>([]);
  const [orders, setOrders] = useState<OpenOrder[]>([]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const book = await fetchBook(chainId, market);
    setBids(book.bids);
    setAsks(book.asks);
    if (wallet?.address) {
      const mine = await fetchAccountOrders(chainId, market, wallet.address);
      setOrders(mine.orders);
      setLeverage(String(mine.leverage));
    }
  }, [chainId, market, wallet?.address]);

  useEffect(() => {
    refresh().catch((reason) => setError(reason instanceof Error ? reason.message : '读订单簿失败'));
    const timer = window.setInterval(() => {
      refresh().catch(() => undefined);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const run = async (pendingText: string, action: () => Promise<string>) => {
    setBusy(true);
    setError('');
    setNotice('');
    setPending(pendingText);
    try {
      setNotice(await action());
      await refresh();
    } catch (reason) {
      setError(explainOrderError(reason));
    } finally {
      setPending('');
      setBusy(false);
    }
  };

  const requireWallet = () => {
    if (!wallet?.privateKey || !wallet.address) throw new Error('请先选择已解锁的 Aegis 账户');
    return wallet;
  };

  const place = () => run('正在签名并写入当前网络的订单合约…', async () => {
    const current = requireWallet();
    const result = await submitOrder(current.privateKey, current.address, {
      chainId, op: ORDER_PLACE, side, market,
      tick: whole(tick, '价格档位'), qty: whole(qty, '数量'), orderId: 0, leverage: 1
    });
    const hash = result.hash ? ` ${result.hash}` : '';
    return result.orderId ? `已挂单 ${result.orderId}${hash}` : `订单已全部成交${hash}`;
  });

  const cancel = (orderId: number) => run('正在撤单…', async () => {
    const current = requireWallet();
    const result = await submitOrder(current.privateKey, current.address, {
      chainId, op: ORDER_CANCEL, side: 0, market, tick: 0, qty: 0, orderId, leverage: 1
    });
    return result.hash ? `已撤单 ${orderId} ${result.hash}` : `已撤单 ${orderId}`;
  });

  const changeLeverage = () => run('正在改杠杆…', async () => {
    const current = requireWallet();
    const multiple = whole(leverage, '杠杆');
    const result = await submitOrder(current.privateKey, current.address, {
      chainId, op: ORDER_LEVERAGE, side: 0, market, tick: 0, qty: 0, orderId: 0, leverage: multiple
    });
    return result.hash ? `杠杆已设为 ${multiple} 倍 ${result.hash}` : `杠杆已设为 ${multiple} 倍`;
  });

  const moveMargin = (direction: 'in' | 'out') => run(direction === 'in' ? '正在转入保证金…' : '正在转出盈利…', async () => {
    const current = requireWallet();
    if (!marginAmount || Number(marginAmount) <= 0) throw new Error('请填写保证金数量');
    const hash = direction === 'in'
      ? await depositMargin(current.privateKey, chainId, marginAmount)
      : await withdrawProfit(current.privateKey, chainId, marginAmount);
    return direction === 'in' ? `保证金已转入 ${hash}` : `盈利转出已提交 ${hash}`;
  });

  const margin = marginAddress(chainId);
  const bookAddress = orderBookAddress(chainId);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm text-gray-700">
          网络
          <select value={chainId} onChange={(event) => setChainId(Number(event.target.value))} className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2">
            {CHAINS.map((chain) => <option key={chain.id} value={chain.id}>{chain.label}</option>)}
          </select>
        </label>
        <label className="text-sm text-gray-700">
          市场
          <input value={market} onChange={(event) => setMarket(event.target.value.trim())} className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2" />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <div className="mb-1 font-medium text-gray-700">买盘</div>
          {bids.length === 0 && <div className="text-gray-400">暂无</div>}
          {bids.slice(0, 6).map((level) => (
            <div key={`bid-${level.tick}`} className="flex justify-between text-green-700">
              <span>{level.tick}</span><span>{level.qty}</span>
            </div>
          ))}
        </div>
        <div>
          <div className="mb-1 font-medium text-gray-700">卖盘</div>
          {asks.length === 0 && <div className="text-gray-400">暂无</div>}
          {asks.slice(0, 6).map((level) => (
            <div key={`ask-${level.tick}`} className="flex justify-between text-red-700">
              <span>{level.tick}</span><span>{level.qty}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setSide(0)} className={`rounded-md py-2 text-sm ${side === 0 ? 'bg-green-600 text-white' : 'bg-gray-100'}`}>买入</button>
        <button type="button" onClick={() => setSide(1)} className={`rounded-md py-2 text-sm ${side === 1 ? 'bg-red-600 text-white' : 'bg-gray-100'}`}>卖出</button>
      </div>
      <label className="block text-sm text-gray-700">
        价格档位
        <input value={tick} onChange={(event) => setTick(event.target.value)} className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2" inputMode="numeric" />
      </label>
      <label className="block text-sm text-gray-700">
        数量
        <input value={qty} onChange={(event) => setQty(event.target.value)} className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2" inputMode="numeric" />
      </label>
      <button type="button" onClick={place} disabled={busy} className="w-full rounded-md bg-blue-600 py-2 text-sm font-medium text-white disabled:opacity-50">
        {busy && pending ? pending : '挂单'}
      </button>
      {bookAddress && (
        <p className="text-xs text-gray-500 break-all">挂单会签名并写入当前网络的订单合约 {bookAddress}</p>
      )}
      {pending && <div className="rounded-md bg-blue-50 p-2 text-sm text-blue-700">{pending}</div>}
      {notice && <div className="rounded-md bg-green-50 p-2 text-sm text-green-700 break-all">{notice}</div>}
      {error && <div className="rounded-md bg-red-50 p-2 text-sm text-red-600 break-all">{error}</div>}

      <div className="flex gap-2">
        <input value={leverage} onChange={(event) => setLeverage(event.target.value)} className="w-24 rounded-lg border border-gray-300 px-3 py-2" inputMode="numeric" />
        <button type="button" onClick={changeLeverage} disabled={busy} className="flex-1 rounded-md bg-gray-800 py-2 text-sm text-white disabled:opacity-50">改杠杆</button>
      </div>

      <div className="space-y-2">
        <div className="text-sm font-medium text-gray-700">我的挂单</div>
        {orders.length === 0 && <div className="text-sm text-gray-400">暂无</div>}
        {orders.map((order) => (
          <div key={order.orderId} className="flex items-center justify-between text-sm">
            <span>{order.side === 0 ? '买' : '卖'} {order.tick} × {order.qty}</span>
            <button type="button" onClick={() => cancel(order.orderId)} disabled={busy} className="text-red-600">撤单</button>
          </div>
        ))}
      </div>

      <div className="border-t border-gray-200 pt-3 space-y-2">
        <div className="text-sm font-medium text-gray-700">保证金</div>
        <input value={marginAmount} onChange={(event) => setMarginAmount(event.target.value)} placeholder="AEG 数量" className="block w-full rounded-lg border border-gray-300 px-3 py-2" />
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => moveMargin('in')} disabled={busy || !margin} className="rounded-md bg-blue-50 py-2 text-sm text-blue-700 disabled:opacity-50">转入保证金</button>
          <button type="button" onClick={() => moveMargin('out')} disabled={busy || !margin} className="rounded-md bg-blue-50 py-2 text-sm text-blue-700 disabled:opacity-50">转出盈利</button>
        </div>
        {!margin && <p className="text-xs text-amber-700">保证金合约还没有部署到这条链。转入和转出会在地址填上之后，走 AEG 转账和这份合约。</p>}
      </div>
    </div>
  );
};

export default OrderTicket;
