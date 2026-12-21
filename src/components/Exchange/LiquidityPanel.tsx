import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { findNetwork } from '../../services/customNetworks';
import {
  LiquidityPosition,
  PoolToken,
  addLiquidity,
  feeLabel,
  liquidityFees,
  listPositions,
  previewRemove,
  liquidityFeeNote,
  hasLiquidityVenue,
  quoteAdd,
  readTokenBalance,
  removeLiquidity,
  supportedLiquidityNetworks,
  tokensForNetwork
} from '../../services/liquidity/evmLiquidity';

interface LiquidityPanelProps {
  wallet: { address: string; privateKey: string } | null;
}

type Side = 'add' | 'remove';

const trimAmount = (value: string): string => {
  if (!value.includes('.')) return value;
  return value.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
};

const LiquidityPanel: React.FC<LiquidityPanelProps> = ({ wallet }) => {
  const { t } = useTranslation();
  const networks = supportedLiquidityNetworks();
  const [side, setSide] = useState<Side>('add');
  const [networkId, setNetworkId] = useState(networks[0]);
  const [tokenA, setTokenA] = useState<PoolToken | null>(null);
  const [tokenB, setTokenB] = useState<PoolToken | null>(null);
  const [amountA, setAmountA] = useState('');
  const [amountB, setAmountB] = useState('');
  const [fee, setFee] = useState(3000);
  const [slippage, setSlippage] = useState('0.5');
  const [balanceA, setBalanceA] = useState('');
  const [balanceB, setBalanceB] = useState('');
  const [priceLabel, setPriceLabel] = useState('');
  const [shareLabel, setShareLabel] = useState('');
  const [poolExists, setPoolExists] = useState<boolean | null>(null);
  const [positions, setPositions] = useState<LiquidityPosition[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [percent, setPercent] = useState(100);
  const [receive, setReceive] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<'A' | 'B'>('A');

  const fees = liquidityFees(networkId);
  const tokens = tokensForNetwork(networkId);
  const venueReady = hasLiquidityVenue(networkId);
  const networkLabel = (id: string): string => {
    const base = findNetwork(id)?.name || (id === 'BASE' ? 'Base' : id);
    if (id === 'AEGIS_MAINNET') return `${base} · ${t('common.mainnet')}`;
    if (id === 'AEGIS') return `${base} · ${t('common.testnet')}`;
    return base;
  };
  const networkName = networkLabel(networkId);
  const evmWallet = wallet && wallet.address.startsWith('0x') && wallet.privateKey ? wallet : null;

  useEffect(() => {
    const next = tokensForNetwork(networkId);
    const first = next[0] || null;
    const stable = next.find((token) => token.symbol === 'USDT' || token.symbol === 'USDC' || token.symbol === 'USDB');
    const other = next.find((token) => token !== first && token.symbol !== `W${first?.symbol}` && !token.symbol.startsWith('W'));
    setTokenA(first);
    setTokenB(stable && stable !== first ? stable : (other || next[1] || null));
    setAmountA('');
    setAmountB('');
    setPriceLabel('');
    setShareLabel('');
    setPoolExists(null);
    setFee(fees.includes(3000) ? 3000 : fees[0] || 3000);
  }, [networkId]);

  useEffect(() => {
    if (!evmWallet || !tokenA || !venueReady) {
      setBalanceA('');
      return;
    }
    let cancelled = false;
    readTokenBalance(networkId, tokenA, evmWallet.address)
      .then((value) => { if (!cancelled) setBalanceA(trimAmount(value)); })
      .catch(() => { if (!cancelled) setBalanceA(''); });
    return () => { cancelled = true; };
  }, [evmWallet, tokenA, networkId, venueReady]);

  useEffect(() => {
    if (!evmWallet || !tokenB || !venueReady) {
      setBalanceB('');
      return;
    }
    let cancelled = false;
    readTokenBalance(networkId, tokenB, evmWallet.address)
      .then((value) => { if (!cancelled) setBalanceB(trimAmount(value)); })
      .catch(() => { if (!cancelled) setBalanceB(''); });
    return () => { cancelled = true; };
  }, [evmWallet, tokenB, networkId, venueReady]);

  useEffect(() => {
    if (!venueReady || !tokenA || !tokenB) return;
    const typed = editing === 'A' ? amountA : amountB;
    if (!typed) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      quoteAdd({
        networkId,
        tokenA,
        tokenB,
        amountA: editing === 'A' ? amountA : undefined,
        amountB: editing === 'B' ? amountB : undefined,
        fee
      }).then((quote) => {
        if (cancelled) return;
        setError('');
        setPoolExists(quote.poolExists);
        setPriceLabel(quote.priceLabel);
        setShareLabel(quote.shareLabel);
        if (editing === 'A' && quote.amountB) setAmountB(trimAmount(quote.amountB));
        if (editing === 'B' && quote.amountA) setAmountA(trimAmount(quote.amountA));
      }).catch((quoteError) => {
        if (!cancelled) setError(quoteError instanceof Error ? quoteError.message : t('exchange.liquidity.quoteFailed'));
      });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [amountA, amountB, tokenA, tokenB, fee, networkId, editing, t, venueReady]);

  const loadPositions = async () => {
    if (!evmWallet) {
      setPositions([]);
      return;
    }
    const found = await listPositions(networkId, evmWallet.address, tokenA || undefined, tokenB || undefined);
    setPositions(found);
    setSelectedId((current) => found.some((item) => item.id === current) ? current : (found[0]?.id || ''));
  };

  useEffect(() => {
    if (side !== 'remove' || !venueReady) return;
    let cancelled = false;
    listPositions(networkId, evmWallet?.address || '', tokenA || undefined, tokenB || undefined)
      .then((found) => {
        if (cancelled) return;
        setPositions(found);
        setSelectedId(found[0]?.id || '');
      })
      .catch((listError) => {
        if (!cancelled) setError(listError instanceof Error ? listError.message : t('exchange.liquidity.quoteFailed'));
      });
    return () => { cancelled = true; };
  }, [side, networkId, tokenA, tokenB, evmWallet, t, venueReady]);

  const selected = positions.find((item) => item.id === selectedId) || null;

  useEffect(() => {
    if (side !== 'remove' || !selected || !evmWallet) {
      setReceive('');
      return;
    }
    let cancelled = false;
    previewRemove({ networkId, owner: evmWallet.address, position: selected, percent })
      .then((preview) => {
        if (!cancelled) setReceive(`${trimAmount(preview.amountA)} ${preview.symbolA} + ${trimAmount(preview.amountB)} ${preview.symbolB}`);
      })
      .catch(() => { if (!cancelled) setReceive(''); });
    return () => { cancelled = true; };
  }, [side, selected, percent, networkId, evmWallet]);

  const slippageBps = Math.round((Number(slippage) || 0.5) * 100);

  const onSupply = async () => {
    if (!evmWallet || !tokenA || !tokenB) return;
    setBusy(true);
    setError('');
    setStatus(t('exchange.liquidity.supplying'));
    try {
      const hash = await addLiquidity({
        networkId,
        privateKey: evmWallet.privateKey,
        tokenA,
        tokenB,
        amountA,
        amountB,
        fee,
        slippageBps
      });
      setStatus(`${t('exchange.liquidity.supplied')} ${hash.slice(0, 8)}…${hash.slice(-4)}`);
      setPoolExists(true);
      setAmountA('');
      setAmountB('');
    } catch (supplyError) {
      setStatus('');
      setError(supplyError instanceof Error ? supplyError.message : t('exchange.liquidity.failed'));
    } finally {
      setBusy(false);
    }
  };

  const onWithdraw = async () => {
    if (!evmWallet || !selected) return;
    setBusy(true);
    setError('');
    setStatus(t('exchange.liquidity.withdrawing'));
    try {
      const hash = await removeLiquidity({
        networkId,
        privateKey: evmWallet.privateKey,
        position: selected,
        percent,
        slippageBps
      });
      setStatus(`${t('exchange.liquidity.withdrawn')} ${hash.slice(0, 8)}…${hash.slice(-4)}`);
      await loadPositions();
    } catch (withdrawError) {
      setStatus('');
      setError(withdrawError instanceof Error ? withdrawError.message : t('exchange.liquidity.failed'));
    } finally {
      setBusy(false);
    }
  };

  const selectClass = 'mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg text-sm';

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setSide('add')} className={`rounded-md py-2 text-sm font-medium ${side === 'add' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}>
          {t('exchange.liquidity.add')}
        </button>
        <button type="button" onClick={() => setSide('remove')} className={`rounded-md py-2 text-sm font-medium ${side === 'remove' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}>
          {t('exchange.liquidity.remove')}
        </button>
      </div>

      <label className="block text-sm font-medium text-gray-700">
        {t('exchange.liquidity.network')}
        <select value={networkId} onChange={(event) => setNetworkId(event.target.value)} className={selectClass}>
          {networks.map((id) => (
            <option key={id} value={id}>{networkLabel(id)}</option>
          ))}
        </select>
      </label>

      {!venueReady && (
        <p className="text-sm text-gray-600">{t('exchange.liquidity.noVenue')}</p>
      )}
      {!evmWallet && venueReady && (
        <p className="text-sm text-gray-500">{t('exchange.liquidity.needEvmWallet')}</p>
      )}
      <p className="text-xs text-gray-500">{t('exchange.liquidity.supported')}</p>

      <div className="space-y-2">
        <label className="block text-sm font-medium text-gray-700">{t('exchange.liquidity.tokenA')}</label>
        <select
          value={tokenA ? `${tokenA.symbol}-${tokenA.address}` : ''}
          onChange={(event) => setTokenA(tokens.find((token) => `${token.symbol}-${token.address}` === event.target.value) || null)}
          className={selectClass}
        >
          {tokens.map((token) => (
            <option key={`${token.symbol}-${token.address}`} value={`${token.symbol}-${token.address}`}>{token.symbol}</option>
          ))}
        </select>
        {side === 'add' && (
          <>
            <input
              value={amountA}
              onChange={(event) => { setEditing('A'); setAmountA(event.target.value); }}
              inputMode="decimal"
              placeholder="0.00"
              className={selectClass}
            />
            <div className="flex justify-between text-xs text-gray-500">
              <span>{t('exchange.liquidity.balance')}: {balanceA || '0'} {tokenA?.symbol}</span>
              <button type="button" className="text-blue-600" onClick={() => { setEditing('A'); setAmountA(balanceA); }}>{t('exchange.liquidity.max')}</button>
            </div>
          </>
        )}
      </div>

      <div className="space-y-2">
        <label className="block text-sm font-medium text-gray-700">{t('exchange.liquidity.tokenB')}</label>
        <select
          value={tokenB ? `${tokenB.symbol}-${tokenB.address}` : ''}
          onChange={(event) => setTokenB(tokens.find((token) => `${token.symbol}-${token.address}` === event.target.value) || null)}
          className={selectClass}
        >
          {tokens.map((token) => (
            <option key={`${token.symbol}-${token.address}`} value={`${token.symbol}-${token.address}`}>{token.symbol}</option>
          ))}
        </select>
        {side === 'add' && (
          <>
            <input
              value={amountB}
              onChange={(event) => { setEditing('B'); setAmountB(event.target.value); }}
              inputMode="decimal"
              placeholder="0.00"
              className={selectClass}
            />
            <div className="flex justify-between text-xs text-gray-500">
              <span>{t('exchange.liquidity.balance')}: {balanceB || '0'} {tokenB?.symbol}</span>
              <button type="button" className="text-blue-600" onClick={() => { setEditing('B'); setAmountB(balanceB); }}>{t('exchange.liquidity.max')}</button>
            </div>
          </>
        )}
      </div>

      {fees.length > 0 && side === 'add' && (
        <div>
          <p className="text-sm font-medium text-gray-700 mb-2">{t('exchange.liquidity.fee')}</p>
          <div className="flex gap-2">
            {fees.map((item) => (
              <button key={item} type="button" onClick={() => setFee(item)} className={`flex-1 rounded-md py-2 text-sm ${fee === item ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}>
                {feeLabel(item)}
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-gray-500">{t('exchange.liquidity.fullRange')}</p>
        </div>
      )}

      {liquidityFeeNote(networkId) && (
        <p className="text-sm text-gray-600">{t('exchange.liquidity.poolFee')}: {liquidityFeeNote(networkId)}</p>
      )}

      <label className="block text-sm font-medium text-gray-700">
        {t('exchange.liquidity.slippage')}
        <input value={slippage} onChange={(event) => setSlippage(event.target.value)} className={selectClass} />
      </label>

      {side === 'add' && (priceLabel || poolExists === false) && (
        <div className="bg-gray-50 rounded-md p-3 text-sm space-y-1">
          {priceLabel && <div className="flex justify-between"><span className="text-gray-500">{t('exchange.liquidity.price')}</span><span>{priceLabel}</span></div>}
          {shareLabel && <div className="flex justify-between"><span className="text-gray-500">{t('exchange.liquidity.share')}</span><span>{shareLabel}</span></div>}
          {poolExists === false && !busy && <p className="text-gray-600">{t('exchange.liquidity.newPool')}</p>}
          <p className="text-gray-500">{networkName}</p>
        </div>
      )}

      {side === 'remove' && (
        <div className="space-y-3">
          <label className="block text-sm font-medium text-gray-700">
            {t('exchange.liquidity.positions')}
            <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)} className={selectClass}>
              {positions.length === 0 && <option value="">{t('exchange.liquidity.noPositions')}</option>}
              {positions.map((position) => (
                <option key={position.id} value={position.id}>{position.label} · {position.detail}</option>
              ))}
            </select>
          </label>
          <div>
            <div className="flex justify-between text-sm text-gray-700 mb-2">
              <span>{t('exchange.liquidity.percent')}</span>
              <span>{percent}%</span>
            </div>
            <input type="range" min={1} max={100} value={percent} onChange={(event) => setPercent(Number(event.target.value))} className="w-full" />
            <div className="grid grid-cols-4 gap-2 mt-2">
              {[25, 50, 75, 100].map((item) => (
                <button key={item} type="button" onClick={() => setPercent(item)} className={`rounded-md py-1 text-sm ${percent === item ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}>{item}%</button>
              ))}
            </div>
          </div>
          {receive && (
            <div className="bg-gray-50 rounded-md p-3 text-sm flex justify-between">
              <span className="text-gray-500">{t('exchange.liquidity.receive')}</span>
              <span>{receive}</span>
            </div>
          )}
        </div>
      )}

      {status && <div className="text-sm text-blue-700 bg-blue-50 rounded-md p-3">{status}</div>}
      {error && <div className="text-sm text-red-600 bg-red-50 rounded-md p-3">{error}</div>}

      {side === 'add' ? (
        <button
          type="button"
          onClick={onSupply}
          disabled={busy || !venueReady || !evmWallet || !amountA || !amountB}
          className="w-full py-2 rounded-md text-sm font-medium text-white bg-blue-600 disabled:opacity-50"
        >
          {busy ? t('exchange.liquidity.supplying') : t('exchange.liquidity.supply')}
        </button>
      ) : (
        <button
          type="button"
          onClick={onWithdraw}
          disabled={busy || !venueReady || !evmWallet || !selected}
          className="w-full py-2 rounded-md text-sm font-medium text-white bg-blue-600 disabled:opacity-50"
        >
          {busy ? t('exchange.liquidity.withdrawing') : t('exchange.liquidity.withdraw')}
        </button>
      )}
    </div>
  );
};

export default LiquidityPanel;
