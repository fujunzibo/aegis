// Network configurations and constants
import { SERVER_CONFIG } from '../config/server';

export const NETWORKS = {
  ETHEREUM: {
    name: 'Ethereum',
    chainId: 1,
    rpcUrl: 'https://eth-mainnet.g.alchemy.com/v2/HQX6e_lRSqPIZpBmcEZgZsOAGNAZZNI5',
    explorer: 'https://etherscan.io',
    symbol: 'ETH'
  },
  BITCOIN: {
    name: 'Bitcoin',
    chainId: 0, // BTC没有chainId概念，使用0作为占位符
    rpcUrl: 'https://btc.getblock.io/mainnet/',
    explorer: 'https://www.blockchain.com/explorer',
    symbol: 'BTC'
  },
  SOLANA: {
    name: 'Solana',
    chainId: 101, // Solana的chainId
    rpcUrl: 'https://solana.publicnode.com',
    explorer: 'https://explorer.solana.com',
    symbol: 'SOL'
  },
  OPTIMISM: {
    name: 'Optimism',
    chainId: 10,
    rpcUrl: 'https://opt-mainnet.g.alchemy.com/v2/HQX6e_lRSqPIZpBmcEZgZsOAGNAZZNI5',
    explorer: 'https://optimistic.etherscan.io',
    symbol: 'ETH'
  },
  ARBITRUM: {
    name: 'Arbitrum',
    chainId: 42161,
    rpcUrl: 'https://arb-mainnet.g.alchemy.com/v2/HQX6e_lRSqPIZpBmcEZgZsOAGNAZZNI5',
    explorer: 'https://arbiscan.io',
    symbol: 'ETH'
  },
  POLYGON: {
    name: 'Polygon',
    chainId: 137,
    rpcUrl: 'https://polygon-mainnet.g.alchemy.com/v2/HQX6e_lRSqPIZpBmcEZgZsOAGNAZZNI5',
    explorer: 'https://polygonscan.com',
    symbol: 'MATIC'
  },
  BASE: {
    name: 'Base',
    chainId: 8453,
    rpcUrl: 'https://mainnet.base.org',
    explorer: 'https://basescan.org',
    symbol: 'ETH'
  },
  BSC: {
    name: 'BNB Smart Chain',
    chainId: 56,
    rpcUrl: 'https://bsc-dataseed.binance.org',
    explorer: 'https://bscscan.com',
    symbol: 'BNB',
    alternativeRpcUrls: [
      'https://bsc-dataseed1.binance.org',
      'https://bsc-dataseed2.binance.org',
      'https://bsc-dataseed3.binance.org',
      'https://bsc-dataseed4.binance.org',
      'https://bsc-dataseed1.defibit.io',
      'https://bsc-dataseed2.defibit.io',
      'https://bsc-dataseed3.defibit.io',
      'https://bsc-dataseed1.ninicoin.io',
      'https://bsc-dataseed2.ninicoin.io',
      'https://bsc-dataseed3.ninicoin.io'
    ]
  },
  AVALANCHE: {
    name: 'Avalanche',
    chainId: 43114,
    rpcUrl: 'https://api.avax.network/ext/bc/C/rpc',
    explorer: 'https://snowtrace.io',
    symbol: 'AVAX'
  },
  CELO: {
    name: 'Celo',
    chainId: 42220,
    rpcUrl: 'https://forno.celo.org',
    explorer: 'https://celoscan.io',
    symbol: 'CELO'
  },
  ZKSYNC: {
    name: 'zkSync Era',
    chainId: 324,
    rpcUrl: 'https://mainnet.era.zksync.io',
    explorer: 'https://explorer.zksync.io',
    symbol: 'ETH'
  },
  ZORA: {
    name: 'Zora Network',
    chainId: 7777777,
    rpcUrl: 'https://rpc.zora.energy',
    explorer: 'https://explorer.zora.energy',
    symbol: 'ETH'
  },
  BLAST: {
    name: 'Blast',
    chainId: 81457,
    rpcUrl: 'https://rpc.blast.io',
    explorer: 'https://blastscan.io',
    symbol: 'ETH'
  },
  MANTA: {
    name: 'Manta',
    chainId: 169,
    // 通过代理访问，避免 CORS 错误
    rpcUrl: SERVER_CONFIG.getProxyEndpoint('/api/rpc/manta'),
    explorer: 'https://pacific-explorer.manta.network',
    symbol: 'MANTA',
    alternativeRpcUrls: [
      SERVER_CONFIG.getProxyEndpoint('/api/rpc/manta'),
      'https://manta-pacific.drpc.org' // 备用直接访问（可能仍有 CORS）
    ]
  },
  ALIENX: {
    name: 'AlienX',
    chainId: Number(import.meta.env.VITE_ALIENX_CHAIN_ID),
    // 通过代理访问，避免 CORS 错误
    rpcUrl: SERVER_CONFIG.getProxyEndpoint('/api/rpc/alienx'),
    explorer: import.meta.env.VITE_ALIENX_EXPLORER,
    symbol: 'AIX'
  },
  SUI: {
    name: 'Sui',
    chainId: 101, // Sui使用101作为chainId
    rpcUrl: 'https://fullnode.mainnet.sui.io:443',
    explorer: 'https://suiexplorer.com',
    symbol: 'SUI'
  },
  AEGIS: {
    name: 'Aegis Testnet',
    chainId: 2000251,
    rpcUrl: 'https://rpc-testnet.aegscan.com',
    explorer: 'https://testnet.aegscan.com',
    symbol: 'AEG'
  },
  AEGIS_MAINNET: {
    name: 'Aegis',
    chainId: 200025,
    rpcUrl: 'https://rpc.aegscan.com',
    explorer: 'https://aegscan.com',
    symbol: 'AEG'
  }
};

export function nativeGasSymbol(network?: string | null): string {
  if (!network) return 'ETH';
  const config = (NETWORKS as Record<string, { symbol?: string }>)[network.toUpperCase()];
  return config?.symbol || 'ETH';
}

// Token configurations
export const TOKENS = {
  // Ethereum tokens
  ETH_ETHEREUM: {
    symbol: 'ETH',
    address: 'native',
    network: 'ETHEREUM',
    decimals: 18
  },
  WETH_ETHEREUM: {
    symbol: 'WETH',
    address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
    network: 'ETHEREUM',
    decimals: 18
  },
  USDC_ETHEREUM: {
    symbol: 'USDC',
    address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    network: 'ETHEREUM',
    decimals: 6
  },
  WBTC_ETHEREUM: {
    symbol: 'WBTC',
    name: 'Wrapped BTC',
    address: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599',
    network: 'ETHEREUM',
    decimals: 8
  },
  // Optimism tokens
  ETH_OPTIMISM: {
    symbol: 'ETH',
    address: 'native',
    network: 'OPTIMISM',
    decimals: 18
  },
  WETH_OPTIMISM: {
    symbol: 'WETH',
    address: '0x4200000000000000000000000000000000000006',
    network: 'OPTIMISM',
    decimals: 18
  },
  USDC_OPTIMISM: {
    symbol: 'USDC',
    address: '0x7F5c764cBc14f9669B88837ca1490cCa17c31607',
    network: 'OPTIMISM',
    decimals: 6
  },
  OP: {
    symbol: 'OP',
    address: '0x4200000000000000000000000000000000000042',
    network: 'OPTIMISM',
    decimals: 18
  },
  // Arbitrum tokens
  ETH_ARBITRUM: {
    symbol: 'ETH',
    address: 'native',
    network: 'ARBITRUM',
    decimals: 18
  },
  WETH_ARBITRUM: {
    symbol: 'WETH',
    address: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
    network: 'ARBITRUM',
    decimals: 18
  },
  USDC_ARBITRUM: {
    symbol: 'USDC',
    address: '0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8',
    network: 'ARBITRUM',
    decimals: 6
  },
  USDT_ARBITRUM: {
    symbol: 'USDT',
    name: 'Tether USD (Arbitrum)',
    address: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9',
    network: 'ARBITRUM',
    decimals: 6
  },
  ARB: {
    symbol: 'ARB',
    address: '0x912CE59144191C1204E64559FE8253a0e49E6548',
    network: 'ARBITRUM',
    decimals: 18
  },
  // BSC tokens
  BNB_BSC: {
    symbol: 'BNB',
    address: 'native',
    network: 'BSC',
    decimals: 18
  },
  WBNB_BSC: {
    symbol: 'WBNB',
    address: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
    network: 'BSC',
    decimals: 18
  },
  USDT_BSC: {
    symbol: 'USDT',
    address: '0x55d398326f99059fF775485246999027B3197955',
    network: 'BSC',
    decimals: 18
  },
  USDC_BSC: {
    symbol: 'USDC',
    address: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d',
    network: 'BSC',
    decimals: 18
  },
  BUSD_BSC: {
    symbol: 'BUSD',
    address: '0xe9e7CEA3DedcA5984780Bafc599bD69ADd087D56',
    network: 'BSC',
    decimals: 18
  },
  CAKE_BSC: {
    symbol: 'CAKE',
    address: '0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82',
    network: 'BSC',
    decimals: 18
  },
  ETH_BSC: {
    symbol: 'ETH',
    address: '0x2170Ed0880ac9A755fd29B2688956BD959F933F8',
    network: 'BSC',
    decimals: 18
  },
  BTCB_BSC: {
    symbol: 'BTCB',
    address: '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c',
    network: 'BSC',
    decimals: 18
  },
  // Polygon tokens
  MATIC_POLYGON: {
    symbol: 'MATIC',
    address: '0x0000000000000000000000000000000000001010',
    network: 'POLYGON',
    decimals: 18
  },
  WMATIC_POLYGON: {
    symbol: 'WMATIC',
    address: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
    network: 'POLYGON',
    decimals: 18
  },
  USDC_POLYGON: {
    symbol: 'USDC',
    address: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174',
    network: 'POLYGON',
    decimals: 6
  },
  // Blast tokens
  ETH_BLAST: {
    symbol: 'ETH',
    address: 'native',
    network: 'BLAST',
    decimals: 18
  },
  WETH_BLAST: {
    symbol: 'WETH',
    address: '0x4200000000000000000000000000000000000023',
    network: 'BLAST',
    decimals: 18
  },
  USDB_BLAST: {
    symbol: 'USDB',
    address: '0x4200000000000000000000000000000000000022',
    network: 'BLAST',
    decimals: 18
  },
  BLAST: {
    symbol: 'BLAST',
    address: '0x4300000000000000000000000000000000000002',
    network: 'BLAST',
    decimals: 18
  },
  // Manta tokens
  ETH_MANTA: {
    symbol: 'ETH',
    address: 'native',
    network: 'MANTA',
    decimals: 18
  },
  WETH_MANTA: {
    symbol: 'WETH',
    address: '0x0Dc808adcE2099A9F62AA87D9670745AbA741746',
    network: 'MANTA',
    decimals: 18
  },
  USDC_MANTA: {
    symbol: 'USDC',
    address: '0xb73603C5d87fA094B7314C74ACE2e64D165016fb',
    network: 'MANTA',
    decimals: 6
  },
  // AlienX tokens
 ETH_ALIENX: {
    symbol: 'ETH',
    address: 'native',
    network: 'ALIENX',
    decimals: 18
  },
  WAIX_ALIENX: {
    symbol: 'WAIX',
    address: import.meta.env.VITE_ALIENX_WAIX_ADDRESS,
    network: 'ALIENX',
    decimals: 18
  },
  USDC_ALIENX: {
    symbol: 'USDC',
    address: import.meta.env.VITE_ALIENX_USDC_ADDRESS,
    network: 'ALIENX',
    decimals: 6
  },
  // Avalanche Tokens
  AVAX_AVALANCHE: {
    symbol: 'AVAX',
    name: 'Avalanche',
    address: 'native',
    decimals: 18,
    network: 'AVALANCHE'
  },
  WAVAX_AVALANCHE: {
    symbol: 'WAVAX',
    name: 'Wrapped AVAX',
    address: '0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7',
    decimals: 18,
    network: 'AVALANCHE'
  },
  USDT_AVALANCHE: {
    symbol: 'USDT',
    name: 'Tether USD (Avalanche)',
    address: '0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7',
    decimals: 6,
    network: 'AVALANCHE'
  },
  USDC_AVALANCHE: {
    symbol: 'USDC',
    name: 'USD Coin (Avalanche)',
    address: '0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E',
    decimals: 6,
    network: 'AVALANCHE'
  },
  // Solana tokens
  SOL_SOLANA: {
    symbol: 'SOL',
    name: 'Solana',
    address: 'native',
    decimals: 9,
    network: 'SOLANA'
  },
  USDC_SOLANA: {
    symbol: 'USDC',
    name: 'USD Coin (Solana)',
    address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    decimals: 6,
    network: 'SOLANA'
  },
  USDT_SOLANA: {
    symbol: 'USDT',
    name: 'Tether USD (Solana)',
    address: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
    decimals: 6,
    network: 'SOLANA'
  },
  RAY_SOLANA: {
    symbol: 'RAY',
    name: 'Raydium',
    address: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
    decimals: 6,
    network: 'SOLANA'
  },
  SRM_SOLANA: {
    symbol: 'SRM',
    name: 'Serum',
    address: 'SRMuApVNdxXokk5GT7XD5cUUgXMBCoAz2LHeuAoKWRt',
    decimals: 6,
    network: 'SOLANA'
  },
  ORCA_SOLANA: {
    symbol: 'ORCA',
    name: 'Orca',
    address: 'orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE',
    decimals: 6,
    network: 'SOLANA'
  },
  BONK_SOLANA: {
    symbol: 'BONK',
    name: 'Bonk',
    address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    decimals: 5,
    network: 'SOLANA'
  },
  WIF_SOLANA: {
    symbol: 'WIF',
    name: 'dogwifhat',
    address: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
    decimals: 6,
    network: 'SOLANA'
  },
  JUP_SOLANA: {
    symbol: 'JUP',
    name: 'Jupiter',
    address: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    decimals: 6,
    network: 'SOLANA'
  },
  AEG_AEGIS: {
    symbol: 'AEG',
    name: 'Aegis',
    address: 'native',
    network: 'AEGIS',
    decimals: 18
  },
  AEG_AEGIS_MAINNET: {
    symbol: 'AEG',
    name: 'Aegis',
    address: 'native',
    network: 'AEGIS_MAINNET',
    decimals: 18
  }
};

// DEX and Oracle configurations
export const DEX_CONFIGS = {
  ETHEREUM: {
    type: 'uniswap_v3',
    router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
    quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6',
    factory: '0x1F98431c8aD98523631AE4a59f267346ea31F984',
    defaultFee: 3000
  },
  BITCOIN: {
    type: 'bitcoin_dex',
    router: '',
    quoter: '',
    defaultFee: 1000
  },
  SOLANA: {
    type: 'solana_dex',
    router: '',
    quoter: '',
    defaultFee: 2000
  },
  OPTIMISM: {
    type: 'uniswap_v3',
    router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
    quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6',
    defaultFee: 3000
  },
  ARBITRUM: {
    type: 'uniswap_v3',
    router: '0xE592427A0AEce92De3Edee1F18E0157C05861564', // Uniswap V3 Router 2 (Arbitrum)
    quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6', // Uniswap V3 Quoter (Arbitrum)
    factory: '0x1F98431c8aD98523631AE4a59f267346ea31F984', // Uniswap V3 Factory (Arbitrum)
    defaultFee: 3000
  },
  POLYGON: {
    type: 'uniswap_v3',
    router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
    quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6',
    defaultFee: 3000
  },
  BASE: {
    type: 'uniswap_v3',
    router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
    quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6',
    defaultFee: 3000
  },
  BSC: {
    type: 'pancakeswap_v2',
    router: '0x10ED43C718714eb63d5aA57B78B54704E256024E', // PancakeSwap V2 Router
    quoter: '0xB048Bf43c3C672Ee7cE2d7862f18C8aDf17B8C1d', // PancakeSwap V3 Quoter
    factory: '0xcA143Ce0Fe65960E6Aa4D42C8d3cE161c2B6604F', // PancakeSwap V2 Factory
    factoryV3: '0x0BFbCF9fa4f9C56B0F40a671Ad40E0805A091865', // PancakeSwap V3 Factory
    defaultFee: 2500, // 0.25%
    supportedFees: [100, 500, 2500, 10000] // 0.01%, 0.05%, 0.25%, 1%
  },
  AVALANCHE: {
    type: 'traderjoe_v2',
    router: '0xE3Ffc583dC176575eEA7FD9dF2A7c65F7E23f487',
    quoter: '0xd4E129EC00d752fA0a8568E1a3C4ceD233d24C9A',
    defaultFee: 2000,
    lbFactory: '0x8e42f2F4101563bF679975178e880FD87d3eFd4e',
    lbRouter: '0xb4315e873dBcf96Ffd0acd8EA43f689D8c20fB30'
  },
  CELO: {
    type: 'ubeswap',
    router: '0xe3d8bd6aed4f159bc8000a9cd47cffdb95f96121',
    quoter: '0x64e8f7c2b4fd33f5c8d2e0f973e2219c444e7e99',
    defaultFee: 3000
  },
  ZKSYNC: {
    type: 'syncswap',
    router: '0x2da10A1e27bF85cEdD8FFb1AbBe97e53391C0295',
    quoter: '0x5c07e74cb541c3d1875aeee441d69d4bbf7dc34a',
    defaultFee: 3000
  },
  WORLD_CHAIN: {
    type: 'worldswap',
    router: import.meta.env.VITE_WORLD_CHAIN_ROUTER,
    quoter: import.meta.env.VITE_WORLD_CHAIN_QUOTER,
    defaultFee: 3000
  },
  ZORA: {
    type: 'zoraswap',
    router: import.meta.env.VITE_ZORA_ROUTER,
    quoter: import.meta.env.VITE_ZORA_QUOTER,
    defaultFee: 3000
  },
  BLAST: {
    type: 'thruster',
    router: '0x0716372f4e7e2dE14f4aEA6D44c132c0EF486799',
    quoter: '0x0716372f4e7e2dE14f4aEA6D44c132c0EF486799',
    defaultFee: 3000
  },
  MANTA: {
    type: 'uniswap_v3',
    router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',  // 使用 Uniswap V3 Router
    quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6',  // 使用 Uniswap V3 Quoter
    defaultFee: 3000
  },
  ALIENX: {
    type: 'alienx_dex',
    router: import.meta.env.VITE_ALIENX_ROUTER,
    quoter: import.meta.env.VITE_ALIENX_QUOTER,
    defaultFee: 3000
  },
  SUI: {
    type: 'sui_dex',
    router: '',
    quoter: '',
    defaultFee: 3000
  }
};

// Price Oracle configurations
export const PRICE_ORACLES = {
  ETHEREUM: {
    type: 'chainlink',
    ethUsd: '0x5f4eC3Df9cbd43714FE2740f5E3616155c5b8419'
  },
  OPTIMISM: {
    type: 'chainlink',
    ethUsd: '0x13e3Ee699D1909E989722E753853AE30b17e08c5'
  },
  ARBITRUM: {
    type: 'chainlink',
    ethUsd: '0x639Fe6ab55C921f74e7fac1ee960C0B6293ba612'
  },
  POLYGON: {
    type: 'chainlink',
    maticUsd: '0xAB594600376Ec9fD91F8e885dADF0CE036862dE0'
  },
  BASE: {
    type: 'chainlink',
    ethUsd: '0x71041dddad3595F9CEd3DcCFBe3D1F4b0a16Bb70'
  },
  BNB: {
    type: 'chainlink',
    bnbUsd: '0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE'
  },
  BLAST: {
    type: 'pyth',
    ethUsd: '0xff1a0f4744e8582DF1aE09D5611b887B6a12925C'
  },
  MANTA: {
    type: 'pyth',
    ethUsd: '0x8129fc0847Bd7855087A1826F92667C8Aa4147F3'
  },
  ALIENX: {
    type: 'alienx_oracle',
    ethUsd: import.meta.env.VITE_ALIENX_ORACLE
  },
  AVALANCHE: {
    type: 'traderjoe',
    avaxUsd: '0x02D35d3a8aC3e1626d3eE09A78Dd87286F5E8e3a'
  },
  CELO: {
    type: 'redstone',
    celoUsd: import.meta.env.VITE_CELO_ORACLE
  },
  ZKSYNC: {
    type: 'chainlink',
    ethUsd: '0x6bF14CB0A831078629D993FDeBcB182b21A8774C'
  },
  WORLD_CHAIN: {
    type: 'worldoracle',
    wldUsd: import.meta.env.VITE_WORLD_CHAIN_ORACLE
  },
  ZORA: {
    type: 'zoraoracle',
    ethUsd: import.meta.env.VITE_ZORA_ORACLE
  }
};

// Uniswap V3 related constants
export const UNISWAP_V3_CONSTANTS = {
  ROUTER_ADDRESS: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
  QUOTER_ADDRESS: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6',
  FEE_ADDRESS: '0x052717bBb3C3FD38dC25a9B71BFeaB8C3d6AEa39',
  SERVICE_FEE_ADDRESS: '0xc8ed3888a96Edab51558c5fD862dabB12e2FBca8',
  SERVICE_FEE_PERCENT: 0.001, // 0.1%
  POOL_FEES: {
    LOW: 500,    // 0.05%
    MEDIUM: 3000, // 0.3%
    HIGH: 10000   // 1%
  },
  TOKEN_ADDRESSES: {
    WETH: TOKENS.WETH_ETHEREUM.address,
    USDT: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
    USDC: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    DAI: '0x6B175474E89094C44Da98b954EedeAC495271d0F',
    WBTC: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599'
  }
};

export const SOLANA_FEE_CONSTANTS = {
  SERVICE_FEE_ADDRESS: 'CEFNeNATA9MViNFPvov233mQPxic74UibhUHP9oaV3Vr',
  SERVICE_FEE_PERCENT: 0.001 // 与以太坊一致，0.1%
};

// TraderJoe V2 related constants
export const TRADERJOE_V2_CONSTANTS = {
  ROUTER_ADDRESS: '0xE3Ffc583dC176575eEA7FD9dF2A7c65F7E23f487',
  QUOTER_ADDRESS: '0xd4E129EC00d752fA0a8568E1a3C4ceD233d24C9A',
  LB_FACTORY: '0x8e42f2F4101563bF679975178e880FD87d3eFd4e',
  LB_ROUTER: '0xb4315e873dBcf96Ffd0acd8EA43f689D8c20fB30',
  SERVICE_FEE_PERCENT: 0.001, // 0.1%
  POOL_FEES: {
    LOW: 1000,    // 0.1%
    MEDIUM: 2000, // 0.2%
    HIGH: 3000    // 0.3%
  },
  SERVICE_FEE_ADDRESS: '0xc8ed3888a96Edab51558c5fD862dabB12e2FBca8'
};