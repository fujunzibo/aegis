// 代币符号映射 - 用于WebSocket价格服务
// 此文件现在只提供代币符号映射，不再进行API调用

// 代币符号到CoinGecko ID的映射（用于批量价格服务）- 大幅扩展
export const TOKEN_SYMBOL_TO_ID: Record<string, string> = {
  // Layer 1 主要代币
  'BTC': 'bitcoin',
  'ETH': 'ethereum',
  'BNB': 'binancecoin',
  'SOL': 'solana',
  'ADA': 'cardano',
  'XRP': 'ripple',
  'DOGE': 'dogecoin',
  'TRX': 'tron',
  'DOT': 'polkadot',
  'LTC': 'litecoin',
  'BCH': 'bitcoin-cash',
  'XLM': 'stellar',
  'ETC': 'ethereum-classic',
  'ATOM': 'cosmos',
  'NEAR': 'near',
  'XMR': 'monero',
  'DASH': 'dash',
  'ZEC': 'zcash',
  'FTM': 'fantom',
  'EGLD': 'elrond-erd-2',
  'FLOW': 'flow',
  'HBAR': 'hedera-hashgraph',
  'ICP': 'internet-computer',
  'VET': 'vechain',
  'XTZ': 'tezos',
  'ALGO': 'algorand',
  'EOS': 'eos',
  'NEO': 'neo',
  'QTUM': 'qtum',
  'WAVES': 'waves',
  'NANO': 'nano',
  'ICX': 'icon',
  
  // Layer 2 和扩容方案
  'MATIC': 'polygon',
  'ARB': 'arbitrum',
  'OP': 'optimism',
  'BASE': 'base',
  'BLAST': 'blast',
  'MANTA': 'manta-pacific',
  'ZKSYNC': 'zksync',
  'WORLD_CHAIN': 'world-coin',
  'ZORA': 'zora',
  'LINEA': 'linea',
  'SCROLL': 'scroll',
  'MNT': 'mantle',
  'POL': 'polygon-zkevm',
  
  // Solana 生态系统代币
  'SRM': 'serum',
  'RAY': 'raydium',
  'ORCA': 'orca',
  'JUP': 'jupiter-exchange-solana',
  'MNGO': 'mango-markets',
  'STEP': 'step-finance',
  'SBR': 'saber',
  'MER': 'mercurial',
  'ATLAS': 'atlas',
  'POLIS': 'polis',
  'MEDIA': 'media-network',
  'STAR': 'star-atlas',
  'BONFIDA': 'bonfida',
  'SAMO': 'samo',
  'COPE': 'cope',
  'ROPE': 'rope',
  'KIN': 'kin',
  'USDCW': 'usd-coin-wormhole',
  'USDTW': 'tether-wormhole',
  
  // Sui 生态系统代币
  'SUI': 'sui',
  'CETUS': 'cetus-protocol',
  'TURBOS': 'turbos-finance',
  'NAVI': 'navi-protocol',
  'KRIYA': 'kriya-dao',
  'AFTERMATH': 'aftermath-finance',
  'BLUEFIN': 'bluefin',
  'SCALLOP': 'scallop',
  'SUISWAP': 'suiswap',
  'MOVEX': 'movex',
  
  // DeFi 代币
  'UNI': 'uniswap',
  'LINK': 'chainlink',
  'AAVE': 'aave',
  'COMP': 'compound-governance-token',
  'SNX': 'synthetix-network-token',
  'YFI': 'yearn-finance',
  'MKR': 'maker',
  'SUSHI': 'sushi',
  '1INCH': '1inch',
  'GRT': 'the-graph',
  'CRV': 'curve-dao-token',
  'BAL': 'balancer',
  'CAKE': 'pancakeswap-token',
  'XVS': 'venus',
  'BNT': 'bancor',
  'KNC': 'kyber-network-crystal',
  'ZRX': '0x',
  'REP': 'augur',
  'GNO': 'gnosis',
  'UMA': 'uma',
  'BOND': 'barnbridge',
  'ALPHA': 'alpha-finance',
  'CREAM': 'cream-2',
  'FARM': 'harvest-finance',
  'BADGER': 'badger-dao',
  'CVX': 'convex-finance',
  'LDO': 'lido-dao',
  'RPL': 'rocket-pool',
  'FRAX': 'frax',
  'LQTY': 'liquity',
  'FLX': 'reflexer-ungovernance-token',
  
  // 稳定币
  'BUSD': 'binance-usd',
  'TUSD': 'true-usd',
  'LUSD': 'liquity-usd',
  'MIM': 'magic-internet-money',
  'FEI': 'fei-usd',
  'TRIBE': 'tribe',
  'RSR': 'reserve-rights',
  'NSBT': 'neutrino',
  'DAIW': 'dai-wormhole',
  
  // 包装代币
  'WBTCS': 'wrapped-bitcoin-sollet',
  'ETHW': 'ethereum-wormhole',
  'WAVAX': 'wrapped-avax',
  'WFTM': 'wrapped-fantom',
  'WMATIC': 'wrapped-matic',
  'WBNB': 'wrapped-bnb',
  
  // 游戏和NFT代币
  'AXS': 'axie-infinity',
  'SAND': 'the-sandbox',
  'MANA': 'decentraland',
  'ENJ': 'enjincoin',
  'GALA': 'gala',
  'ILV': 'illuvium',
  'CHZ': 'chiliz',
  'HOT': 'holotoken',
  'PEPE': 'pepe',
  'SHIB': 'shiba-inu',
  'FLOKI': 'floki',
  'BONE': 'bone-shibaswap',
  'LEASH': 'leash',
  'AKITA': 'akita-inu',
  'KISHU': 'kishu-inu',
  'ELON': 'elon',
  
  // AI 和新兴代币
  'FET': 'fetch-ai',
  'AGIX': 'singularitynet',
  'OCEAN': 'ocean-protocol',
  'NMR': 'numeraire',
  'CTXC': 'cortex',
  'DBC': 'deepbrain-chain',
  'EFX': 'effect-ai',
  'TAO': 'bittensor',
  'RNDR': 'render-token',
  'ARK': 'ark',
  
  // 存储和基础设施
  'FIL': 'filecoin',
  'AR': 'arweave',
  'STORJ': 'storj',
  'SC': 'sia',
  'MAID': 'maidsafecoin',
  'ANKR': 'ankr',
  'BAND': 'band-protocol',
  'SKL': 'skale',
  'NKN': 'nkn',
  'OGN': 'origin-protocol',
  'CVC': 'civic',
  'REN': 'ren',
  'KEEP': 'keep-network',
  
  // 隐私币
  'XVG': 'verge',
  'BEAM': 'beam',
  'GRIN': 'grin',
  'ZEN': 'horizen',
  'SCRT': 'secret',
  'TORN': 'tornado-cash',
  'PRV': 'incognito',
  'FIRO': 'firo',
  'PIVX': 'pivx',
  'NAV': 'navcoin',
  
  // 跨链和桥接
  'RUNE': 'thorchain',
  
  // 交易所代币
  'CRO': 'crypto-com-chain',
  'KCS': 'kucoin-shares',
  'LEO': 'leo-token',
  'HT': 'huobi-token',
  'OKB': 'okb',
  'FTT': 'ftx-token',
  'GT': 'gatechain-token',
  'BTT': 'bittorrent',
  'PAXG': 'pax-gold',
  
  // 新兴Layer 1
  'APT': 'aptos',
  'SEI': 'sei-network',
  'INJ': 'injective-protocol',
  'TIA': 'celestia',
  'DYM': 'dymension',
  'EIGEN': 'eigenlayer',
  'ALT': 'altlayer',
  'METIS': 'metis',
  'BOBA': 'boba-network',
  'LRC': 'loopring',
  
  // 其他热门代币
  'HNT': 'helium',
  'IOTX': 'iotex',
  'THETA': 'theta-token',
  'TFUEL': 'theta-fuel',
  'ZIL': 'zilliqa',
  'ONT': 'ontology',
  'DGB': 'digibyte',
  'RVN': 'ravencoin',
  'DCR': 'decred',
  'BSV': 'bitcoin-sv',
  'BTG': 'bitcoin-gold',
  'BTD': 'bitcoin-diamond',
  'BTCP': 'bitcoin-private',
  
  // 更多Solana代币
  'BONK': 'bonk',
  'WIF': 'wif',
  'BOME': 'bome',
  'POPCAT': 'popcat',
  'MEW': 'mew',
  'MYRO': 'myro',
  'SLERF': 'slerf',
  'PNUT': 'pnut',
  'ACT': 'act',
  'GOAT': 'goat',
  
  // 更多Sui代币 (已在上面定义)
};

// 平台ID映射已移除，因为不再使用CoinGecko API

/**
 * 获取代币的CoinGecko ID
 */
export const getTokenId = (symbol: string): string | null => {
  return TOKEN_SYMBOL_TO_ID[symbol.toUpperCase()] || null;
};

/**
 * 获取所有支持的代币ID列表
 */
export const getAllTokenIds = (): string[] => {
  return Object.values(TOKEN_SYMBOL_TO_ID);
};

/**
 * 检查代币是否支持
 */
export const isTokenSupported = (symbol: string): boolean => {
  return symbol.toUpperCase() in TOKEN_SYMBOL_TO_ID;
};

/**
 * 获取代币符号到ID的映射
 */
export const getTokenSymbolToIdMap = (): Record<string, string> => {
  return { ...TOKEN_SYMBOL_TO_ID };
};

// 以下函数保留用于向后兼容，但实际不再进行API调用
// 它们现在返回0，因为价格获取已移至批量价格服务

/**
 * 从CoinGecko获取代币价格（已弃用，使用WebSocket价格服务）
 * @deprecated 使用 websocketPriceService.getPrice() 替代
 */
export const getTokenPriceFromCoinGecko = async (_symbol: string, _network: string): Promise<number> => {
  console.warn(`getTokenPriceFromCoinGecko is deprecated. Use websocketPriceService.getPrice() instead.`);
    return 0;
};

/**
 * 从CoinGecko获取代币合约价格（已弃用，使用WebSocket价格服务）
 * @deprecated 使用 websocketPriceService.getPrice() 替代
 */
export const getTokenContractPriceFromCoinGecko = async (
  _contractAddress: string,
  _network: string
): Promise<number> => {
  console.warn(`getTokenContractPriceFromCoinGecko is deprecated. Use websocketPriceService.getPrice() instead.`);
    return 0;
};

/**
 * 批量获取代币价格（已弃用，使用WebSocket价格服务）
 * @deprecated 使用 websocketPriceService.getAllPrices() 替代
 */
export const getBatchTokenPricesFromCoinGecko = async (
  _symbols: string[],
  _network: string
): Promise<Record<string, number>> => {
  console.warn(`getBatchTokenPricesFromCoinGecko is deprecated. Use websocketPriceService.getAllPrices() instead.`);
    return {};
};