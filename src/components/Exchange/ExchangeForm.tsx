import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector, useDispatch } from 'react-redux';
import { Token } from '../../types/token';
import { Asset } from '../../types/auth';
import { TOKENS } from '../../configs/tokens';
import { setSelectedWallet, updateAsset } from '../../store/slices/userSlice';
import NetworkSelector, { ALL_NETWORKS_ID } from '../NetworkSelector/NetworkSelector';
import { RootState } from '../../store';
import { getCryptoList } from '../../api/market';
import { DexFactory } from '../../services/dex/DexFactory';
import { SwapQuote } from '../../services/dex/IDexService';
import { solanaSwapService } from '../../services/solanaSwapService';
import { TokenConfigChecker } from '../../utils/tokenConfigChecker';
import { ApprovalChecker } from '../../utils/approvalChecker';
import TokenApprovalModal from '../ui/TokenApprovalModal';
import { TransactionDebugger } from '../../utils/transactionDebugger';
import { TransactionErrorDiagnostics } from '../../utils/transactionErrorDiagnostics';
import { TransactionFixer } from '../../utils/transactionFixer';
import { NETWORKS } from '../../utils/constants';
import OrderTicket from './OrderTicket';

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

// 根据网络名称获取链ID
const getChainIdFromNetwork = (networkId: string): number => {
  const network = NETWORKS[networkId as keyof typeof NETWORKS];
  return network?.chainId || 1; // 默认返回以太坊主网
};

const ExchangeForm: React.FC<ExchangeFormProps> = ({ initialAsset, onComplete }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const ENABLE_PREAPPROVAL_CHECK = false;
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
  // 统一价格源的兑换比率（系统一致）
  const [unifiedRate, setUnifiedRate] = useState<string>('');
  
  // 授权弹窗相关状态
  const [tradeMode, setTradeMode] = useState<'pool' | 'book'>('pool');
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [approvalTokenInfo, setApprovalTokenInfo] = useState<{
    address: string;
    symbol: string;
    name: string;
    decimals: number;
    balance: string;
  } | null>(null);
  const [approvalRequiredAmount, setApprovalRequiredAmount] = useState('');
  const [pendingTradeParams, setPendingTradeParams] = useState<any>(null);

  const assets = useSelector((state: RootState) => state.user.assets);
  const wallets = useSelector((state: RootState) => state.user.wallets);
  const selectedWallet = useSelector((state: RootState) => state.user.selectedWallet);

  const formatTokenOption = (token: TokenData) => {
    const balance = token.balance ? parseFloat(token.balance) : 0;
    return `${token.symbol} - ${token.name} (${balance.toFixed(6)}) [${token.network}]`;
  };

  const getTokenKey = (token: TokenData) => `${token.symbol}-${token.network}`;

  const convertToToken = useCallback((tokenData: TokenData): Token => {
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

    // 添加代币配置检查（仅在开发模式下）
    if (process.env.NODE_ENV === 'development' && tokenData.symbol === 'ETH' && tokenData.network === 'ETHEREUM') {
      console.log('🔍 检查ETH代币配置:');
      console.log('  - 代币符号:', tokenData.symbol);
      console.log('  - 代币地址:', tokenData.address);
      console.log('  - 网络:', tokenData.network);
      console.log('  - 精度:', tokenData.decimals);
      
      if (tokenData.address === 'native') {
        console.log('✅ ETH地址配置正确: 使用 "native"');
      } else {
        console.warn('❌ ETH地址配置错误: 应该是 "native"，实际是:', tokenData.address);
      }
    }

    return new Token(
      getChainId(tokenData.network),
      tokenData.address,
      tokenData.decimals,
      tokenData.symbol,
      tokenData.name,
      tokenData.network
    );
  }, []);

// 加载代币列表
  useEffect(() => {
    const fetchTokens = async () => {
      try {
        // 检查代币配置（仅在开发模式下）
        if (process.env.NODE_ENV === 'development') {
          console.log('🔍 开始检查代币配置...');
          TokenConfigChecker.checkETHConfig();
          TokenConfigChecker.checkUSDTConfig();
          TokenConfigChecker.checkAllETHNetworkTokens();
        }
        
        const cryptoList = await getCryptoList();
        const priceMap = new Map(cryptoList.map(crypto => [crypto.symbol, { price: crypto.price, icon: crypto.icon }]));
        
        // 添加价格一致性检查
        console.log('🔍 价格一致性检查:');
        console.log('  - 从getCryptoList获取的ETH价格:', priceMap.get('ETH')?.price);
        console.log('  - 从getCryptoList获取的USDC价格:', priceMap.get('USDC')?.price);
        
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
    // 移除定时器，避免频繁更新导致死机
    // const intervalId = setInterval(fetchTokens, 300000);
    // return () => clearInterval(intervalId);
  }, []);

  // 获取代币价格
  useEffect(() => {
    const fetchTokenPrices = async () => {
      try {
        const { getTokenPrice } = await import('../../services/price');
        
        setTokens(prevTokens => {
          const updatedTokens = [...prevTokens];
          let hasUpdates = false;
          
          // 并发获取所有代币的价格
          const pricePromises = prevTokens.map(async (token) => {
            try {
              const price = await getTokenPrice(token.symbol, 'ETHEREUM');
              if (price > 0 && token.price !== price.toFixed(2)) {
                return { symbol: token.symbol, price: price.toFixed(2) };
              }
            } catch (error) {
              console.warn(`Failed to get price for ${token.symbol}:`, error);
            }
            return null;
          });
          
          Promise.all(pricePromises).then(priceUpdates => {
            priceUpdates.forEach(update => {
              if (update) {
                const tokenIndex = updatedTokens.findIndex(t => t.symbol === update.symbol);
                if (tokenIndex !== -1) {
                  updatedTokens[tokenIndex].price = update.price;
                  hasUpdates = true;
                }
              }
            });
            
            if (hasUpdates) {
              setTokens(updatedTokens);
            }
          });
          
          return prevTokens; // 先返回原数据，价格更新会在Promise完成后触发
        });
      } catch (error) {
        console.error('Error fetching token prices:', error);
      }
    };
    
    // 立即获取一次价格
    fetchTokenPrices();
    
    // 每5分钟更新一次价格
    const intervalId = setInterval(fetchTokenPrices, 5 * 60 * 1000);
    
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

    // 只显示有余额且属于当前钱包的资产
    const walletAssets = assets.filter(asset => {
      const balance = parseFloat(asset.balance);
      const isCurrentWallet = !selectedWallet || !asset.walletAddress || asset.walletAddress === selectedWallet.address;
      return balance > 0 && !isNaN(balance) && isCurrentWallet;
    });
    
    console.log('🔍 过滤后的钱包资产:');
    walletAssets.forEach(asset => {
      console.log(`  - ${asset.symbol} (${asset.network}): ${asset.balance}`);
    });

    // 直接从钱包资产构建代币列表，而不是从 TOKENS 配置匹配
    const list = walletAssets
      .map(asset => {
        // 查找对应的代币配置以获取图标和价格
        const tokenConfig = tokens.find(
          token => token.symbol === asset.symbol && token.network === asset.network
        );

        return {
          symbol: asset.symbol,
          name: asset.name || asset.symbol,
          balance: asset.balance,
          icon: asset.icon || tokenConfig?.icon || `/icons/${asset.symbol.toLowerCase()}.svg`,
          price: asset.price || tokenConfig?.price || '0',
          address: asset.contractAddress || tokenConfig?.address || 'native',
          decimals: tokenConfig?.decimals ?? asset.decimals ?? 18,
          network: asset.network
        };
      })
      .sort((a, b) => 
        parseFloat(b.balance) * parseFloat(b.price) - 
        parseFloat(a.balance) * parseFloat(a.price)
      );

    console.log('🔍 最终可用代币列表:');
    list.forEach(token => {
      console.log(`  - ${token.symbol} (${token.network}): ${token.balance}`);
    });

    return ensureInitialPresent(list);
  }, [selectedWallet, assets, tokens, initialAsset]);

  // 可接收代币列表（恢复为仅同网络代币）
  const availableToTokens = useMemo(() => {
    if (!fromTokenKey || tokens.length === 0) return [];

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

        console.log('🔍 代币数据来源检查:');
        console.log('  - fromTokenData.network:', fromTokenData.network);
        console.log('  - toTokenData.network:', toTokenData.network);
        console.log('  - fromTokenData.symbol:', fromTokenData.symbol);
        console.log('  - toTokenData.symbol:', toTokenData.symbol);
        console.log('  - fromTokenData.address:', fromTokenData.address);
        console.log('  - toTokenData.address:', toTokenData.address);
        
        const fromToken = convertToToken(fromTokenData);
        const toToken = convertToToken(toTokenData);

        // 根据选择的网络获取正确的DEX服务
        const networkId = fromToken.network?.toUpperCase() || 'ETHEREUM';
        const chainId = getChainIdFromNetwork(networkId);
        const dexFactory = DexFactory.getInstance();
        const dexService = await dexFactory.getDexService(chainId);
        
        console.log(`🔀 使用DEX服务: ${networkId} (Chain ID: ${chainId})`);
        console.log(`🔍 调试信息: fromToken.network = ${fromToken.network}, networkId = ${networkId}, chainId = ${chainId}`);
        console.log(`🔍 DEX服务类型: ${dexService.constructor.name}`);
        
        // 特殊处理 Arbitrum 网络
        if (networkId === 'ARBITRUM') {
          console.log('🔍 Arbitrum 网络特殊处理:');
          console.log(`  - 网络ID: ${networkId}`);
          console.log(`  - Chain ID: ${chainId}`);
          console.log(`  - DEX服务: ${dexService.constructor.name}`);
          console.log(`  - 代币对: ${fromToken.symbol} -> ${toToken.symbol}`);
          console.log(`  - 代币地址: ${fromToken.address} -> ${toToken.address}`);
        }
        
        const quote = await dexService.getQuote({
          tokenIn: fromToken,
          tokenOut: toToken,
          amount: amount,
          slippageTolerance: 0.5,
          fee: 3000
        });

        if (isMounted) {
          setExchangeInfo(quote);
        }
      } catch (error) {
        console.error('计算兑换信息失败:', error);
        
        // 分析具体的错误类型
        const errorMsg = error instanceof Error ? error.message : String(error);
        
        if (isMounted) {
          if (errorMsg.includes('execution reverted')) {
            setError(`流动性池不存在或代币地址错误。请检查代币对是否支持交易。`);
          } else if (errorMsg.includes('insufficient')) {
            setError(`余额不足，请检查账户余额。`);
          } else if (errorMsg.includes('timeout')) {
            setError(`网络请求超时，请稍后重试。`);
          } else if (errorMsg.includes('流动性池不存在')) {
            setError(`该代币对没有可用的流动性池，请尝试其他代币对。`);
          } else {
            setError(errorMsg);
          }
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
  }, [fromTokenKey, toTokenKey, amount]);

  // 使用统一价格服务计算兑换比率，确保与系统其它位置一致
  useEffect(() => {
    const calcUnifiedRate = async () => {
      try {
        const from = tokens.find(t => getTokenKey(t) === fromTokenKey);
        const to = tokens.find(t => getTokenKey(t) === toTokenKey);
        if (!from || !to) {
          setUnifiedRate('');
          return;
        }
        const { getTokenPrice } = await import('../../services/price');
        const fromPrice = await getTokenPrice(from.symbol, (from.network as any) || 'ETHEREUM');
        const toPrice = await getTokenPrice(to.symbol, (to.network as any) || 'ETHEREUM');
        if (fromPrice > 0 && toPrice > 0) {
          const rate = fromPrice / toPrice;
          setUnifiedRate(rate.toFixed(6));
        } else {
          setUnifiedRate('');
        }
      } catch {
        setUnifiedRate('');
      }
    };
    calcUnifiedRate();
  }, [fromTokenKey, toTokenKey, tokens]);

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
      if (selectedWallet) {
        console.log('🔍 检查钱包有效性:', {
          selectedWallet: selectedWallet,
          hasPrivateKey: !!selectedWallet.privateKey,
          walletsCount: wallets.length,
          walletsWithPrivateKey: wallets.filter(w => w.privateKey).length
        });
        
        // 检查 selectedWallet 本身是否有私钥
        if (!selectedWallet.privateKey) {
          console.error('❌ 钱包缺少私钥:', selectedWallet);
          setError(`当前钱包无效或缺少私钥${JSON.stringify(selectedWallet)}`);
          // 不直接设置为null，而是清除选择
          setFromTokenKey('');
          setToTokenKey('');
          setAmount('');
        } else {
          console.log('✅ 钱包有效，私钥存在');
          // 如果有私钥，清除之前的错误
          setError('');
        }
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
      
      // 添加调试信息
      console.log('🔍 交易前代币信息检查:');
      console.log('  - fromTokenData:', fromTokenData);
      console.log('  - toTokenData:', toTokenData);
      console.log('  - fromToken:', fromToken);
      console.log('  - toToken:', toToken);
      console.log('  - fromToken.network:', fromToken.network);
      console.log('  - toToken.network:', toToken.network);

      // 根据选择的网络获取正确的DEX服务
      const networkId = fromToken.network?.toUpperCase() || 'ETHEREUM';
      const chainId = getChainIdFromNetwork(networkId);
      const dexFactory = DexFactory.getInstance();
      const dexService = await dexFactory.getDexService(chainId);
      
      console.log(`🔀 使用DEX服务: ${networkId} (Chain ID: ${chainId})`);
      console.log(`🔍 调试信息: fromToken.network = ${fromToken.network}, networkId = ${networkId}, chainId = ${chainId}`);
      console.log(`🔍 DEX服务类型: ${dexService.constructor.name}`);
      
      const quote = await dexService.getQuote({
        tokenIn: fromToken,
        tokenOut: toToken,
        amount: amount,
        slippageTolerance: 0.5,
        fee: 3000
      });

      if (networkId === 'SOLANA') {
        const { getSolanaBalance } = await import('../../services/solanaWalletService');
        let solBalance = '0';
        try {
          solBalance = await getSolanaBalance(selectedWallet.address);
        } catch {
          throw new Error('无法查询 SOL 余额，Solana RPC 暂时不可用，请稍后重试');
        }
        const requiredSol = Math.max(parseFloat(quote.gasFee || '0.000005'), 0.000005);
        if (parseFloat(solBalance || '0') < requiredSol) {
          throw new Error(`SOL 余额不足以支付网络费（当前 ${solBalance} SOL，大约需要 ${requiredSol} SOL）`);
        }
      } else {
        const networkNativeAsset = assets.find(asset =>
          asset.symbol === quote.gasFeeToken &&
          asset.network === quote.dexInfo.network
        );

        if (!networkNativeAsset || parseFloat(networkNativeAsset.balance) < parseFloat(quote.gasFee)) {
          throw new Error(`${quote.dexInfo.network}网络${quote.gasFeeToken}余额不足以支付gas费用（需要${quote.gasFee} ${quote.gasFeeToken}）`);
        }
      }

      // 检查代币授权状态（仅对ERC20代币）
      if (ENABLE_PREAPPROVAL_CHECK && fromToken.address !== 'native') {
        console.log('🔍 检查代币授权状态...');
        console.log('  - 代币地址:', fromToken.address);
        console.log('  - 代币符号:', fromToken.symbol);
        console.log('  - 代币精度:', fromToken.decimals);
        console.log('  - 交易金额:', amount);
        console.log('  - 网络:', fromTokenData.network);
        
        try {
          // 计算需要的授权金额（考虑代币精度）
          const tokenDecimals = fromToken.decimals || 18;
          const amountInWei = tokenDecimals === 18 
            ? new (require('web3')).utils.toWei(amount, 'ether')
            : (parseFloat(amount) * Math.pow(10, tokenDecimals)).toString();
          
          console.log('  - 计算后的授权金额:', amountInWei);
          
          const approvalStatus = await ApprovalChecker.checkApproval(
            fromToken.address,
            selectedWallet.address,
            amountInWei,
            fromTokenData.network
          );
          
          console.log('  - 授权检查结果:', approvalStatus);
          
          if (!approvalStatus.isApproved) {
            console.log('❌ 代币授权不足，显示授权弹窗');
            console.log('  - 当前授权:', approvalStatus.currentAllowance);
            console.log('  - 需要授权:', approvalStatus.requiredAmount);
            
            // 设置授权弹窗信息
            setApprovalTokenInfo({
              address: fromToken.address,
              symbol: fromToken.symbol,
              name: fromToken.name,
              decimals: fromToken.decimals,
              balance: fromTokenData.balance || '0'
            });
            setApprovalRequiredAmount(amount);
            
            // 保存待执行的交易参数
            setPendingTradeParams({
              tokenIn: fromToken,
              tokenOut: toToken,
              amount: amount,
              recipient: selectedWallet.address,
              slippageTolerance: 2.0
            });
            
            // 显示授权弹窗
            setShowApprovalModal(true);
            setIsCalculating(false);
            return;
          } else {
            console.log('✅ 代币授权充足，可以继续交易');
          }
        } catch (error) {
          console.error('❌ 检查授权状态失败:', error);
          console.warn('继续尝试交易，但可能会失败');
        }
      }

      let txResult: string;

      // 检查是否为Solana链内兑换
      if (fromTokenData.network === 'SOLANA' && toTokenData.network === 'SOLANA') {
        console.log('🔄 执行Solana链内兑换...');
        
        const solanaResult = await solanaSwapService.executeSwap({
          tokenIn: fromToken.symbol,
          tokenOut: toToken.symbol,
          amount: amount,
          slippageTolerance: 0.02, // 2% slippage
          userAddress: selectedWallet.address,
          privateKey: selectedWallet.privateKey
        });

        if (!solanaResult.success) {
          throw new Error(solanaResult.error || 'Solana兑换失败');
        }

        txResult = solanaResult.txHash!;
        console.log('✅ Solana兑换成功:', txResult);
      } else {
        // 使用原有的DEX服务进行跨链兑换
        txResult = await dexService.executeTrade({
          tokenIn: fromToken,
          tokenOut: toToken,
          amount: amount,
          recipient: selectedWallet.address,
          slippageTolerance: 2.0,
          privateKey: selectedWallet.privateKey
        });
      }

      // 解析交易结果（可能包含实际输出金额），此处仅使用交易哈希
      const [txHash] = typeof txResult === 'string' && txResult.includes('|')
        ? (txResult as string).split('|')
        : [txResult as string];

      // 清理缓存并按网络刷新资产（只刷新涉及的网络）
      try {
        const { clearBalanceCache } = await import('../../services/balance');
        const { fetchAssetsForNetwork } = await import('../../services/walletService');
        // 先清理余额缓存，确保下一步是从链上重新查询
        clearBalanceCache();
        const fromNet = fromTokenData.network;
        const toNet = toTokenData.network;
        const uniqueNetworks = Array.from(new Set([fromNet, toNet].filter(Boolean)));
        for (const net of uniqueNetworks) {
          await fetchAssetsForNetwork(net as string);
        }
        console.log('✅ 已按网络刷新资产');
      } catch (refreshErr) {
        console.warn('⚠️ 刷新资产失败，将依赖下一周期刷新:', refreshErr);
      }

      // 取消直接更新 Redux，统一通过按网络刷新来更新余额

      // 取消直接更新 Redux，统一通过按网络刷新来更新余额

      // 原生代币余额也由统一刷新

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
      
      // 运行交易调试和错误诊断
      try {
        const fromTokenData = tokens.find(t => getTokenKey(t) === fromTokenKey);
        const toTokenData = tokens.find(t => getTokenKey(t) === toTokenKey);
        
        if (fromTokenData && toTokenData && selectedWallet) {
          console.log('运行交易调试...');
          const networkName = (fromTokenData.network || '').toUpperCase();
          const isSolanaSwap = networkName === 'SOLANA';
          
          // 首先尝试从错误信息中提取交易哈希进行诊断（仅 EVM）
          let diagnosis = null;
          const errorString = error instanceof Error ? error.message : String(error);
          const txHashMatch = errorString.match(/0x[a-fA-F0-9]{64}/);
          
          if (!isSolanaSwap && txHashMatch) {
            console.log('🔍 发现交易哈希，开始错误诊断...');
            try {
              diagnosis = await TransactionErrorDiagnostics.diagnoseTransactionError(
                txHashMatch[0],
                fromTokenData.network,
                fromTokenData.address,
                toTokenData.address,
                amount,
                selectedWallet.address
              );
              console.log('错误诊断结果:', diagnosis);
            } catch (diagError) {
              console.warn('错误诊断失败:', diagError);
            }
          }
          
          const debugResult = await TransactionDebugger.debugTransaction(
            selectedWallet.address,
            fromTokenData.address,
            toTokenData.address,
            amount,
            fromTokenData.network
          );
          
          const report = TransactionDebugger.generateDebugReport(
            debugResult,
            selectedWallet.address,
            fromTokenData.address,
            toTokenData.address,
            {
              network: fromTokenData.network,
              originalError: errorString
            }
          );
          
          // 添加错误诊断信息到报告
          let enhancedReport = report;
          if (diagnosis) {
            enhancedReport += `\n\n🔍 错误诊断结果
═══════════════════════════════════════
错误类型: ${diagnosis.errorType}
错误信息: ${diagnosis.message}
是否可修复: ${diagnosis.isFixable ? '是' : '否'}

建议解决方案:
${diagnosis.suggestions.map((suggestion, index) => `${index + 1}. ${suggestion}`).join('\n')}`;
          }
          
          console.log('交易调试报告:', enhancedReport);
          
          // 显示调试结果 - 包含错误诊断信息
          const hasIssues = debugResult.issues && debugResult.issues.length > 0;
          const hasDiagnosis = diagnosis && diagnosis.isFixable;
          
          let confirmMessage = `交易失败！`;
          if (hasIssues) {
            confirmMessage += `发现 ${debugResult.issues.length} 个问题。`;
          }
          if (hasDiagnosis && diagnosis) {
            confirmMessage += `\n\n🔍 错误诊断: ${diagnosis.message}`;
            confirmMessage += `\n\n建议解决方案:\n${diagnosis.suggestions.slice(0, 3).join('\n')}`;
          }
          confirmMessage += `\n\n是否查看详细调试报告？`;
          
          const shouldShowReport = window.confirm(confirmMessage);
          
          if (shouldShowReport) {
            const reportWindow = window.open('', '_blank');
            if (reportWindow) {
              reportWindow.document.write(`
                <html>
                  <head>
                    <title>交易失败调试报告</title>
                    <style>
                      body { font-family: monospace; margin: 20px; }
                      .success { color: green; }
                      .error { color: red; }
                      .warning { color: orange; }
                      .info { color: blue; }
                      .diagnosis { background-color: #f0f8ff; padding: 10px; border-left: 4px solid #007acc; margin: 10px 0; }
                    </style>
                  </head>
                  <body>
                    <pre style="white-space: pre-wrap;">${enhancedReport}</pre>
                  </body>
                </html>
              `);
            }
          }
          
          // 如果诊断显示可修复的问题，提供自动修复选项
          if (diagnosis && diagnosis.isFixable) {
            const shouldAutoFix = window.confirm(
              `检测到可修复的问题: ${diagnosis.message}\n\n` +
              `是否尝试自动修复？\n\n` +
              `修复将包括:\n` +
              `• 检查并修复代币授权\n` +
              `• 调整滑点设置\n` +
              `• 验证交易参数`
            );
            
            if (shouldAutoFix && fromTokenData && toTokenData && selectedWallet) {
              try {
                console.log('🔧 开始自动修复交易问题...');
                
                const fixResults = await TransactionFixer.fixTransactionIssues(
                  fromTokenData.address,
                  toTokenData.address,
                  amount,
                  selectedWallet.address,
                  fromTokenData.network,
                  2.0 // 当前滑点
                );
                
                const fixReport = TransactionFixer.generateFixReport(fixResults);
                console.log('修复报告:', fixReport);
                
                if (fixResults.overallSuccess) {
                  const shouldRetry = window.confirm(
                    `✅ 自动修复完成！\n\n${fixReport}\n\n是否重新尝试交易？`
                  );
                  
                  if (shouldRetry) {
                    // 重新尝试交易
                    console.log('🔄 重新尝试交易...');
                    // 这里可以重新调用交易逻辑
                    window.location.reload(); // 简单的方式：刷新页面
                  }
                } else {
                  window.alert(`❌ 自动修复部分失败:\n\n${fixReport}`);
                }
              } catch (fixError) {
                console.error('自动修复失败:', fixError);
                window.alert(`❌ 自动修复失败: ${fixError instanceof Error ? fixError.message : '未知错误'}`);
              }
            }
          }
        }
      } catch (debugError) {
        console.warn('调试失败:', debugError);
        
        // 即使调试失败，也显示基本错误信息
        const shouldShowBasicReport = window.confirm(
          `交易失败！调试工具无法运行。\n\n` +
          `错误信息: ${debugError instanceof Error ? debugError.message : '未知错误'}\n\n` +
          `是否查看基本错误信息？`
        );
        
        if (shouldShowBasicReport) {
          const basicReport = `
🔍 交易失败基本报告
═══════════════════════════════════════

📊 基本信息:
• 钱包地址: ${selectedWallet.address}
• 输入代币: ${fromToken?.symbol || 'Unknown'} (${fromToken?.address || 'Unknown'})
• 输出代币: ${toToken?.symbol || 'Unknown'} (${toToken?.address || 'Unknown'})
• 交易金额: ${amount}

❌ 错误信息:
${error instanceof Error ? error.message : '未知错误'}

💡 建议解决方案:
1. 检查网络连接
2. 确认代币地址正确
3. 检查账户余额
4. 尝试增加滑点容忍度
5. 检查Gas价格设置

🔗 相关链接:
• 钱包地址: https://etherscan.io/address/${selectedWallet.address}
          `;
          
          const reportWindow = window.open('', '_blank');
          if (reportWindow) {
            reportWindow.document.write(`
              <html>
                <head>
                  <title>交易失败基本报告</title>
                  <style>
                    body { font-family: monospace; margin: 20px; }
                    .success { color: green; }
                    .error { color: red; }
                    .warning { color: orange; }
                    .info { color: blue; }
                  </style>
                </head>
                <body>
                  <pre style="white-space: pre-wrap;">${basicReport}</pre>
                </body>
              </html>
            `);
          }
        }
      }
      
      setError(error instanceof Error ? error.message : '交易失败');
      setTransactionStatus({
        status: 'error',
        message: error instanceof Error ? error.message : '交易失败'
      });
    } finally {
      setIsCalculating(false);
    }
  };

  // 处理授权成功
  const handleApprovalSuccess = async () => {
    if (!pendingTradeParams) return;
    
    setShowApprovalModal(false);
    setIsCalculating(true);
    
    try {
      // 根据交易参数中的网络获取正确的DEX服务
      const networkId = pendingTradeParams.tokenIn.network?.toUpperCase() || 'ETHEREUM';
      const chainId = getChainIdFromNetwork(networkId);
      const dexFactory = DexFactory.getInstance();
      const dexService = await dexFactory.getDexService(chainId);
      
      console.log(`🔀 执行交易使用DEX服务: ${networkId} (Chain ID: ${chainId})`);
      
      const txHash = await dexService.executeTrade(pendingTradeParams);
      
      // 处理交易成功后的逻辑
      const fromTokenData = tokens.find(t => getTokenKey(t) === fromTokenKey);
      const toTokenData = tokens.find(t => getTokenKey(t) === toTokenKey);
      
      if (fromTokenData && toTokenData) {
        const fromAsset = assets.find(
          asset => asset.symbol === fromTokenData.symbol && asset.network === fromTokenData.network
            && (!fromTokenData.address || !asset.contractAddress || asset.contractAddress.toLowerCase() === fromTokenData.address.toLowerCase())
        );
        if (fromAsset) {
          const currentBalance = parseFloat(fromAsset.balance);
          const amountToDeduct = parseFloat(pendingTradeParams.amount);
          dispatch(updateAsset({
            ...fromAsset,
            balance: Math.max(0, currentBalance - amountToDeduct).toString()
          }));
        }

        const toAsset = assets.find(
          asset => asset.symbol === toTokenData.symbol && asset.network === toTokenData.network
            && (!toTokenData.address || !asset.contractAddress || asset.contractAddress.toLowerCase() === toTokenData.address.toLowerCase())
        );
        if (toAsset) {
          const currentBalance = parseFloat(toAsset.balance);
          const estimatedAmount = parseFloat(exchangeInfo?.estimatedAmount || '0');
          dispatch(updateAsset({
            ...toAsset,
            balance: (currentBalance + estimatedAmount).toString()
          }));
        }
      }
      
      setTransactionStatus({ status: 'success', hash: txHash });
      setError('');
      
      if (onComplete) {
        onComplete();
      }
      
    } catch (error) {
      console.error('授权后交易失败:', error);
      setError(`交易失败: ${error instanceof Error ? error.message : '未知错误'}`);
      setTransactionStatus({ status: 'error', message: error instanceof Error ? error.message : '未知错误' });
    } finally {
      setIsCalculating(false);
      setPendingTradeParams(null);
    }
  };

  // 处理授权取消
  const handleApprovalCancel = () => {
    setShowApprovalModal(false);
    setPendingTradeParams(null);
    setIsCalculating(false);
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
    <div className="space-y-4 sm:space-y-6">
      <div className="bg-white rounded-lg shadow-sm p-4 sm:p-6">
        {/* <h2 className="text-xl font-bold text-gray-900 mb-6">
          {t('exchange.title')}
        </h2> */}
        <div className="mb-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTradeMode('pool')}
            className={`rounded-md py-2 text-sm font-medium ${tradeMode === 'pool' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}
          >
            资金池
          </button>
          <button
            type="button"
            onClick={() => setTradeMode('book')}
            className={`rounded-md py-2 text-sm font-medium ${tradeMode === 'book' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}
          >
            挂单
          </button>
        </div>
        {tradeMode === 'book' ? (
          <OrderTicket />
        ) : (
        <>
        {transactionStatus.status !== 'idle' && (
          <div className={`mb-3 sm:mb-4 p-3 sm:p-4 rounded-md ${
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

        <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-6">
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

          <div className="grid grid-cols-1 gap-4 sm:gap-6">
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
              <div className="bg-gray-50 p-3 sm:p-4 rounded-md space-y-2 sm:space-y-3">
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
                    parseFloat(exchangeInfo.priceImpact.toString()) > 5 ? 'text-red-500' : 'text-gray-900'
                  }`}>
                    {exchangeInfo.priceImpact}%
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">兑换比率:</span>
                  <span className="text-gray-900">
                    1 {fromToken?.symbol} = {(unifiedRate || exchangeInfo.exchangeRate)} {toToken.symbol}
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
        </>
        )}
      </div>
      
      {/* 代币授权弹窗 */}
      {showApprovalModal && approvalTokenInfo && selectedWallet && (
        <TokenApprovalModal
          isOpen={showApprovalModal}
          onClose={handleApprovalCancel}
          onApproved={handleApprovalSuccess}
          tokenInfo={approvalTokenInfo}
          walletAddress={selectedWallet.address}
          requiredAmount={approvalRequiredAmount}
          network={fromTokenKey.split('-')[1] || 'ETHEREUM'}
          routerAddress="0xE592427A0AEce92De3Edee1F18E0157C05861564"
        />
      )}
    </div>
  );
};

export default ExchangeForm;