import React, { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector, useDispatch } from 'react-redux';
import { Token } from '../../types/token';
import { Asset } from '../../types/auth';
import { TOKENS } from '../../configs/tokens';
import { setSelectedWallet, updateAsset } from '../../store/slices/userSlice';
import NetworkSelector, { ALL_NETWORKS_ID } from '../NetworkSelector/NetworkSelector';
import { RootState } from '../../store';
import { getCryptoList } from '../../api/market';
import { DirectDexService } from '../../services/dex/DirectDexService';
import { SwapQuote } from '../../services/dex/IDexService';

interface TokenData {
  symbol: string;
  name: string;
  balance: string;
  icon: string;
  price: string;
  address: string;
  decimals: number;
  network: string;
}

type TransactionStatus = 'idle' | 'pending' | 'success' | 'error';

interface TransactionResult {
  status: TransactionStatus;
  hash?: string;
  message?: string;
}

interface ExchangeFormProps {
  initialAsset?: Asset;
  onComplete?: () => void;
}

const ExchangeForm: React.FC<ExchangeFormProps> = ({ initialAsset, onComplete }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [selectedNetwork, setSelectedNetwork] = useState(ALL_NETWORKS_ID);
  const [fromTokenKey, setFromTokenKey] = useState(initialAsset ? `${initialAsset.symbol}-${initialAsset.network}` : '');
  const [toTokenKey, setToTokenKey] = useState('');
  const [amount, setAmount] = useState('');
  const [tokens, setTokens] = useState<TokenData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [exchangeInfo, setExchangeInfo] = useState<SwapQuote | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<TransactionResult>({
    status: 'idle'
  });

  const assets = useSelector((state: RootState) => state.user.assets);
  const wallets = useSelector((state: RootState) => state.user.wallets);
  const selectedWallet = useSelector((state: RootState) => state.user.selectedWallet);

  const formatTokenOption = (token: TokenData) => {
    const balance = token.balance ? parseFloat(token.balance) : 0;
    return `${token.symbol} - ${token.name} (${balance.toFixed(6)}) [${token.network}]`;
  };

  const getTokenKey = (token: TokenData) => `${token.symbol}-${token.network}`;

  const convertToToken = (tokenData: TokenData): Token => {
    // 根据网络获取正确的 chainId
    const getChainId = (network: string): number => {
      const chainIds: { [key: string]: number } = {
        'ETHEREUM': 1,
        'OPTIMISM': 10,
        'ARBITRUM': 42161,
        'POLYGON': 137,
        'BSC': 56,
        'AVALANCHE': 43114,
        'BLAST': 81457,
        'MANTA': 169,
        'ALIENX': Number(import.meta.env.VITE_ALIENX_CHAIN_ID) || 1
      };
      return chainIds[network] || 1;
    };

    return new Token(
      getChainId(tokenData.network),
      tokenData.address,
      tokenData.decimals,
      tokenData.symbol,
      tokenData.name,
      tokenData.network
    );
  };

// 加载代币列表
  useEffect(() => {
    const fetchTokens = async () => {
      try {
        const cryptoList = await getCryptoList();
        const priceMap = new Map(cryptoList.map(crypto => [crypto.symbol, { price: crypto.price, icon: crypto.icon }]));
        
        const tokenList = Object.values(TOKENS).map(token => {
          const cryptoInfo = priceMap.get(token.symbol) || { price: '0', icon: `/icons/${token.symbol.toLowerCase()}.svg` };
          return {
            symbol: token.symbol,
            name: token.name,
            balance: '0',
            icon: cryptoInfo.icon,
            price: cryptoInfo.price,
            address: token.address,
            decimals: token.decimals,
            network: token.network
          };
        });

        // 若 initialAsset 不在 TOKENS 配置中，补充到列表最前，确保可选中
        if (initialAsset && !tokenList.find(t => t.symbol === initialAsset.symbol && t.network === initialAsset.network)) {
          const priceIcon = priceMap.get(initialAsset.symbol) || { price: initialAsset.price || '0', icon: initialAsset.icon || `/icons/${initialAsset.symbol.toLowerCase()}.svg` };
          tokenList.unshift({
            symbol: initialAsset.symbol,
            name: initialAsset.name || initialAsset.symbol,
            balance: initialAsset.balance || '0',
            icon: priceIcon.icon,
            price: priceIcon.price,
            address: initialAsset.contractAddress || 'native',
            decimals: initialAsset.decimals || 18,
            network: initialAsset.network || (selectedWallet as any)?.network || ''
          });
        }

        setTokens(tokenList);
      } catch (error) {
        console.error('Failed to fetch tokens:', error);
        setError('获取代币列表失败');
      } finally {
        setIsLoading(false);
      }
    };

    fetchTokens();
    const intervalId = setInterval(fetchTokens, 300000);
    return () => clearInterval(intervalId);
  }, []);

  // 可用代币列表
  const availableTokens = useMemo(() => {
    const ensureInitialPresent = (list: TokenData[]) => {
      if (!initialAsset) return list;
      const exists = list.find(t => t.symbol === initialAsset.symbol && t.network === initialAsset.network);
      if (exists) return list;
      const fallback: TokenData = {
        symbol: initialAsset.symbol,
        name: initialAsset.name || initialAsset.symbol,
        balance: initialAsset.balance || '0',
        icon: initialAsset.icon || `/icons/${initialAsset.symbol.toLowerCase()}.svg`,
        price: '0',
        address: initialAsset.contractAddress || 'native',
        decimals: initialAsset.decimals || 18,
        network: initialAsset.network || ''
      };
      return [fallback, ...list];
    };

    if (!selectedWallet) return ensureInitialPresent([]);

    const walletAssets = assets.filter(asset => parseFloat(asset.balance) > 0);

    const list = tokens
      .map(token => {
        const assetInfo = walletAssets.find(
          asset => asset.symbol === token.symbol && asset.network === token.network
        );
        if (!assetInfo) return null;

        return {
          ...token,
          balance: assetInfo.balance || '0',
          name: assetInfo.name || token.name,
          icon: assetInfo.icon || token.icon
        };
      })
      .filter((token): token is TokenData => token !== null)
      .sort((a, b) => 
        parseFloat(b.balance) * parseFloat(b.price) - 
        parseFloat(a.balance) * parseFloat(a.price)
      );

    return ensureInitialPresent(list);
  }, [selectedWallet, assets, tokens, initialAsset]);

  // 可接收代币列表（恢复为仅同网络代币）
  const availableToTokens = useMemo(() => {
    if (!fromTokenKey) return [];

    const fromToken = tokens.find(t => getTokenKey(t) === fromTokenKey);
    if (!fromToken) return [];

    return tokens
      .filter(token => {
        if (getTokenKey(token) === fromTokenKey) return false;
        if (selectedNetwork !== ALL_NETWORKS_ID) {
          return token.network === selectedNetwork;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.network !== b.network) {
          return a.network.localeCompare(b.network);
        }
        return a.symbol.localeCompare(b.symbol);
      });
  }, [tokens, fromTokenKey, selectedNetwork]);

// 计算兑换信息
  useEffect(() => {
    let isMounted = true;

    const calculateExchange = async () => {
      if (!fromTokenKey || !toTokenKey || !amount || parseFloat(amount) <= 0) {
        if (isMounted) {
          setExchangeInfo(null);
        }
        return;
      }

      try {
        if (isMounted) {
          setIsCalculating(true);
          setError('');
        }

        const fromTokenData = tokens.find(t => getTokenKey(t) === fromTokenKey);
        const toTokenData = tokens.find(t => getTokenKey(t) === toTokenKey);

        if (!fromTokenData || !toTokenData) {
          throw new Error('无效的代币选择');
        }

        const fromToken = convertToToken(fromTokenData);
        const toToken = convertToToken(toTokenData);

        const dexService = DirectDexService.getInstance();
        const quote = await dexService.getQuote({
          tokenIn: fromToken,
          tokenOut: toToken,
          amount: amount,
          fee: 3000
        });

        if (isMounted) {
          setExchangeInfo(quote);
        }
      } catch (error) {
        console.error('计算兑换信息失败:', error);
        if (isMounted) {
          setError(error instanceof Error ? error.message : '计算兑换信息失败');
          setExchangeInfo(null);
        }
      } finally {
        if (isMounted) {
          setIsCalculating(false);
        }
      }
    };

    const debounceTimeout = setTimeout(calculateExchange, 500);

    return () => {
      isMounted = false;
      clearTimeout(debounceTimeout);
    };
  }, [fromTokenKey, toTokenKey, amount, tokens]);

  const handleNetworkChange = (networkId: string) => {
    setSelectedNetwork(networkId);
    setToTokenKey('');
  };

  //初始化选中钱包
  useEffect(() => {
    if (!selectedWallet && wallets.length > 0) {
      const wallet = wallets[0];
      if (wallet.privateKey) {  // 确保钱包有私钥
        dispatch(setSelectedWallet(wallet));
      }
    }
  }, [wallets, selectedWallet, dispatch]);

  // const handleWalletChange = useCallback((walletAddress: string) => {
  //   const wallet = wallets.find(w => w.address === walletAddress);
  //   if (wallet?.privateKey) {  // 确保钱包有私钥
  //     dispatch(setSelectedWallet(wallet));
  //     setFromTokenKey('');
  //     setToTokenKey('');
  //     setAmount('');
  //     setError('');
  //   } else {
  //     setError('选择的钱包无效或缺少私钥');
  //     setFromTokenKey('');
  //     setToTokenKey('');
  //     setAmount('');
  //   }
  // }, [wallets, dispatch]);

  useEffect(() => {
    if (initialAsset) {
      const token = tokens.find(t => t.symbol === initialAsset.symbol && t.network === initialAsset.network);
      if (token) {
        setFromTokenKey(`${token.symbol}-${token.network}`);
        setAmount(initialAsset.balance);
        setSelectedNetwork(initialAsset.network);
      }
    }
  }, [initialAsset, tokens]);

    // 监听钱包变化，如果钱包无效则清空选择
    useEffect(() => {
      if (selectedWallet && !wallets.find(w => w.address === selectedWallet.address)?.privateKey) {
        setError(`当前钱包无效或缺少私钥${JSON.stringify(selectedWallet)}`);
        // 不直接设置为null，而是清除选择
        setFromTokenKey('');
        setToTokenKey('');
        setAmount('');
      }
    }, [selectedWallet, wallets]);

  // 初始化选中钱包
  useEffect(() => {
    if (!selectedWallet && wallets.length > 0) {
      const validWallet = wallets.find(w => w.privateKey);
      if (validWallet) {
        dispatch(setSelectedWallet(validWallet));
      } else {
        setError('没有可用的钱包，请先导入钱包');
      }
    }
  }, [wallets, selectedWallet, dispatch]);



  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromTokenKey || !toTokenKey || !amount || !selectedWallet) return;

    try {
      setIsCalculating(true);
      setError('');
      setTransactionStatus({ status: 'pending' });

      const fromTokenData = tokens.find(t => getTokenKey(t) === fromTokenKey);
      const toTokenData = tokens.find(t => getTokenKey(t) === toTokenKey);

      if (!fromTokenData || !toTokenData) {
        throw new Error('无效的代币选择');
      }

      const fromToken = convertToToken(fromTokenData);
      const toToken = convertToToken(toTokenData);

      const dexService = DirectDexService.getInstance();
      
      const quote = await dexService.getQuote({
        tokenIn: fromToken,
        tokenOut: toToken,
        amount: amount,
        fee: 3000
      });

      // 检查交易所在网络的原生代币余额
      const networkNativeAsset = assets.find(asset => 
        asset.symbol === quote.gasFeeToken && 
        asset.network === quote.dexInfo.network
      );

      if (!networkNativeAsset || parseFloat(networkNativeAsset.balance) < parseFloat(quote.gasFee)) {
        throw new Error(`${quote.dexInfo.network}网络${quote.gasFeeToken}余额不足以支付gas费用（需要${quote.gasFee} ${quote.gasFeeToken}）`);
      }

      const txHash = await dexService.executeTrade({
        tokenIn: fromToken,
        tokenOut: toToken,
        amount: amount,
        recipient: selectedWallet.address,
        slippageTolerance: 0.5
      });

      const fromAsset = assets.find(
        asset => asset.symbol === fromTokenData.symbol && asset.network === fromTokenData.network
      );
      if (fromAsset) {
        const currentBalance = parseFloat(fromAsset.balance);
        const amountToDeduct = parseFloat(amount);
        dispatch(updateAsset({
          ...fromAsset,
          balance: Math.max(0, currentBalance - amountToDeduct).toString()
        }));
      }

      const toAsset = assets.find(
        asset => asset.symbol === toTokenData.symbol && asset.network === toTokenData.network
      );
      const estimatedAmount = parseFloat(quote.estimatedAmount);
      if (toAsset) {
        const currentBalance = parseFloat(toAsset.balance);
        dispatch(updateAsset({
          ...toAsset,
          balance: (currentBalance + estimatedAmount).toString()
        }));
      } else {
        const newAsset: Asset = {
          symbol: toTokenData.symbol,
          name: toTokenData.name,
          network: toTokenData.network,
          balance: quote.estimatedAmount,
          price: toTokenData.price,
          icon: toTokenData.icon,
          contractAddress: toTokenData.address,
          decimals: toTokenData.decimals // 添加这行代码
        };
        dispatch(updateAsset(newAsset));
      }

      // 更新交易所在网络的原生代币余额
      if (networkNativeAsset) {
        const currentNativeBalance = parseFloat(networkNativeAsset.balance);
        const gasFee = parseFloat(quote.gasFee);
        dispatch(updateAsset({
          ...networkNativeAsset,
          balance: (currentNativeBalance - gasFee).toString()
        }));
      }

      setTransactionStatus({
        status: 'success',
        hash: txHash,
        message: '交易成功！'
      });

      setTimeout(() => {
        setAmount('');
        setFromTokenKey('');
        setToTokenKey('');
        setTransactionStatus({ status: 'idle' });
        onComplete?.();
      }, 2000);

    } catch (error) {
      console.error('交易失败:', error);
      setError(error instanceof Error ? error.message : '交易失败');
      setTransactionStatus({
        status: 'error',
        message: error instanceof Error ? error.message : '交易失败'
      });
    } finally {
      setIsCalculating(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  const fromToken = tokens.find(t => getTokenKey(t) === fromTokenKey);
  const toToken = tokens.find(t => getTokenKey(t) === toTokenKey);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow-sm p-6">
        {/* <h2 className="text-xl font-bold text-gray-900 mb-6">
          {t('exchange.title')}
        </h2> */}
        {transactionStatus.status !== 'idle' && (
          <div className={`mb-4 p-4 rounded-md ${
            transactionStatus.status === 'pending' ? 'bg-blue-50 text-blue-700' :
            transactionStatus.status === 'success' ? 'bg-green-50 text-green-700' :
            'bg-red-50 text-red-700'
          }`}>
            {transactionStatus.status === 'pending' && (
              <div className="flex items-center">
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current mr-2"></div>
                <span>交易处理中...</span>
              </div>
            )}
            {transactionStatus.status === 'success' && (
              <div className="flex items-center">
                <svg className="h-4 w-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <span>{transactionStatus.message}</span>
                {transactionStatus.hash && (
                  <span className="ml-2 text-sm">
                    交易哈希: {transactionStatus.hash.slice(0, 6)}...{transactionStatus.hash.slice(-4)}
                  </span>
                )}
              </div>
            )}
            {transactionStatus.status === 'error' && (
              <div className="flex items-center">
                <svg className="h-4 w-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
                <span>{transactionStatus.message}</span>
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            {/* <label className="block text-sm font-medium text-gray-700">
              {t('exchange.selectWallet')}
            </label> */}
            {/* <select
              value={selectedWallet?.address || ''}
              onChange={(e) => handleWalletChange(e.target.value)}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:ring-blue-500 focus:border-blue-500"
              required
            >
              <option value="">{t('common.selectWallet')}</option>
              {wallets.map((wallet) => (
                <option key={wallet.address} value={wallet.address}>
                  {wallet.name} ({wallet.address.slice(0, 6)}...{wallet.address.slice(-4)})
                </option>
              ))}
            </select> */}
            {!selectedWallet && (
              <p className="mt-1 text-sm text-gray-500">
                {t('exchange.selectWalletHint')}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6">
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">
                {t('exchange.from')}
              </label>
              <select
                value={fromTokenKey}
                onChange={(e) => {
                  setFromTokenKey(e.target.value);
                  setToTokenKey('');
                  setSelectedNetwork(ALL_NETWORKS_ID);
                  setAmount('');
                }}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg"
                required
                disabled={!selectedWallet || !!initialAsset}
              >
                <option value="">{t('common.select')}</option>
                {availableTokens.map((token) => (
                  <option key={getTokenKey(token)} value={getTokenKey(token)}>
                    {formatTokenOption(token)}
                  </option>
                ))}
              </select>
              {selectedWallet && availableTokens.length === 0 && (
                <p className="mt-1 text-sm text-gray-500">
                  {t('exchange.noAvailableTokens')}
                </p>
              )}
            </div>

            {fromToken && (
              <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">
                  {t('exchange.amount')}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg"
                    placeholder="0.00"
                    step="any"
                    required
                  />
                  <div className="absolute right-3 top-1/2 transform -translate-y-1/2 text-sm text-gray-500">
                    {fromToken.symbol}
                  </div>
                </div>
                <p className="mt-1 text-sm text-gray-500">
                  可用余额: {availableTokens.find(t => getTokenKey(t) === fromTokenKey)?.balance} {fromToken.symbol}
                </p>
              </div>
            )}

            {fromTokenKey && (
              <NetworkSelector
                selectedNetwork={selectedNetwork}
                onNetworkChange={handleNetworkChange}
              />
            )}

            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">
                {t('exchange.to')}
              </label>
              <select
                value={toTokenKey}
                onChange={(e) => setToTokenKey(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg"
                required
                disabled={!fromTokenKey || !amount}
              >
                <option value="">{t('common.select')}</option>
                {availableToTokens.map((token) => (
                  <option key={getTokenKey(token)} value={getTokenKey(token)}>
                    {token.symbol} - {token.name} [{token.network}]
                  </option>
                ))}
              </select>
            </div>
            {/* 兑换信息 */}
            {exchangeInfo && toToken && (
              <div className="bg-gray-50 p-4 rounded-md space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">交易所:</span>
                  <span className="text-gray-900">{exchangeInfo.dexInfo.name}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">资金池地址:</span>
                  <span className="text-gray-900">{exchangeInfo.dexInfo.router.slice(0, 6)}...{exchangeInfo.dexInfo.router.slice(-4)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">服务费地址:</span>
                  <span className="text-gray-900">{exchangeInfo.dexInfo.serviceFeeAddress.slice(0, 6)}...{exchangeInfo.dexInfo.serviceFeeAddress.slice(-4)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">预计可兑换:</span>
                  <span className="text-gray-900">{exchangeInfo.estimatedAmount} {toToken.symbol}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">资金池费用:</span>
                  <span className="text-gray-900">{exchangeInfo.poolFee} {toToken.symbol}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">服务费 ({exchangeInfo.dexInfo.serviceFeePercent}%):</span>
                  <span className="text-gray-900">{exchangeInfo.serviceFee} {toToken.symbol}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Gas费用 ({exchangeInfo.dexInfo.network}):</span>
                  <span className="text-gray-900">{exchangeInfo.gasFee} {exchangeInfo.gasFeeToken}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">价格影响:</span>
                  <span className={`${
                    parseFloat(exchangeInfo.priceImpact) > 5 ? 'text-red-500' : 'text-gray-900'
                  }`}>
                    {exchangeInfo.priceImpact}%
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">兑换比率:</span>
                  <span className="text-gray-900">
                    1 {fromToken?.symbol} = {exchangeInfo.exchangeRate} {toToken.symbol}
                  </span>
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="text-red-500 text-sm p-3 bg-red-50 rounded-md">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={!fromTokenKey || !toTokenKey || !amount || isCalculating || transactionStatus.status === 'pending'}
          >
            {isCalculating ? '计算中...' : 
             transactionStatus.status === 'pending' ? '交易处理中...' :
             t('exchange.submit')}
          </button>
        </form>
      </div>
    </div>
  );
};

export default ExchangeForm;