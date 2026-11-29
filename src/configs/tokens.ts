interface TokenConfig {
  symbol: string;
  name: string;
  address: string;
  decimals: number;
  network: string;
}

type TokenConfigs = {
  [key: string]: TokenConfig;
};

export const TOKENS: TokenConfigs = {
  // Bitcoin Tokens
  BTC_BITCOIN: {
    symbol: 'BTC',
    name: 'Bitcoin',
    address: 'native',
    decimals: 8,
    network: 'BITCOIN'
  },
  
  // Solana Tokens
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
  WBTC_SOLANA: {
    symbol: 'WBTC',
    name: 'Wrapped Bitcoin (Solana)',
    address: '9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E',
    decimals: 8,
    network: 'SOLANA'
  },
  
  // Ethereum Mainnet Tokens
  ETH_ETHEREUM: {
    symbol: 'ETH',
    name: 'Ethereum',
    address: 'native',
    decimals: 18,
    network: 'ETHEREUM'
  },
  WETH_ETHEREUM: {
    symbol: 'WETH',
    name: 'Wrapped Ether',
    address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
    decimals: 18,
    network: 'ETHEREUM'
  },
  USDT_ETHEREUM: {
    symbol: 'USDT',
    name: 'Tether USD',
    address: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
    decimals: 6,
    network: 'ETHEREUM'
  },
  USDC_ETHEREUM: {
    symbol: 'USDC',
    name: 'USD Coin',
    address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    decimals: 6,
    network: 'ETHEREUM'
  },
  DAI_ETHEREUM: {
    symbol: 'DAI',
    name: 'Dai Stablecoin',
    address: '0x6B175474E89094C44Da98b954EedeAC495271d0F',
    decimals: 18,
    network: 'ETHEREUM'
  },
  WBTC_ETHEREUM: {
    symbol: 'WBTC',
    name: 'Wrapped BTC',
    address: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599',
    decimals: 8,
    network: 'ETHEREUM'
  },

  // BSC Tokens
  BNB_BSC: {
    symbol: 'BNB',
    name: 'BNB',
    address: 'native',
    decimals: 18,
    network: 'BSC'
  },
  WBNB_BSC: {
    symbol: 'WBNB',
    name: 'Wrapped BNB',
    address: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
    decimals: 18,
    network: 'BSC'
  },
  USDT_BSC: {
    symbol: 'USDT',
    name: 'Tether USD (BSC)',
    address: '0x55d398326f99059fF775485246999027B3197955',
    decimals: 18,
    network: 'BSC'
  },
  USDC_BSC: {
    symbol: 'USDC',
    name: 'USD Coin (BSC)',
    address: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d',
    decimals: 18,
    network: 'BSC'
  },

  // Polygon Tokens
  MATIC_POLYGON: {
    symbol: 'MATIC',
    name: 'Polygon',
    address: '0x0000000000000000000000000000000000001010',
    decimals: 18,
    network: 'POLYGON'
  },
  WMATIC_POLYGON: {
    symbol: 'WMATIC',
    name: 'Wrapped Matic',
    address: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
    decimals: 18,
    network: 'POLYGON'
  },
  USDT_POLYGON: {
    symbol: 'USDT',
    name: 'Tether USD (Polygon)',
    address: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
    decimals: 6,
    network: 'POLYGON'
  },
  USDC_POLYGON: {
    symbol: 'USDC',
    name: 'USD Coin (Polygon)',
    address: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174',
    decimals: 6,
    network: 'POLYGON'
  },

  // Arbitrum Tokens
  ETH_ARBITRUM: {
    symbol: 'ETH',
    name: 'Ethereum',
    address: 'native',
    decimals: 18,
    network: 'ARBITRUM'
  },
  WETH_ARBITRUM: {
    symbol: 'WETH',
    name: 'Wrapped Ether (Arbitrum)',
    address: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
    decimals: 18,
    network: 'ARBITRUM'
  },
  USDT_ARBITRUM: {
    symbol: 'USDT',
    name: 'Tether USD (Arbitrum)',
    address: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9',
    decimals: 6,
    network: 'ARBITRUM'
  },
  USDC_ARBITRUM: {
    symbol: 'USDC',
    name: 'USD Coin (Arbitrum)',
    address: '0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8',
    decimals: 6,
    network: 'ARBITRUM'
  },
  DAI_ARBITRUM: {
    symbol: 'DAI',
    name: 'Dai Stablecoin(Arbitrum)',
    address: '0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1',
    decimals: 18,
    network: 'ARBITRUM'
  },

  // Optimism Tokens
  ETH_OPTIMISM: {
    symbol: 'ETH',
    name: 'Ethereum',
    address: 'native',
    decimals: 18,
    network: 'OPTIMISM'
  },
  WETH_OPTIMISM: {
    symbol: 'WETH',
    name: 'Wrapped Ether (Optimism)',
    address: '0x4200000000000000000000000000000000000006',
    decimals: 18,
    network: 'OPTIMISM'
  },
  USDT_OPTIMISM: {
    symbol: 'USDT',
    name: 'Tether USD (Optimism)',
    address: '0x94b008aA00579c1307B0EF2c499aD98a8ce58e58',
    decimals: 6,
    network: 'OPTIMISM'
  },
  USDC_OPTIMISM: {
    symbol: 'USDC',
    name: 'USD Coin (Optimism)',
    address: '0x7F5c764cBc14f9669B88837ca1490cCa17c31607',
    decimals: 18,
    network: 'OPTIMISM'
  },

  // Avalanche Tokens
  AVAX_AVALANCHE: {
    symbol: 'AVAX',
    name: 'Avalanche',
    address: '0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7',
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
    address: '0xc7198437980c041c805A1EDcbA50c1Ce5db95118',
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
  DAI_AVALANCHE: {
    symbol: 'DAI',
    name: 'Dai Stablecoin (Avalanche)',
    address: '0xd586E7F844cEa2F87f50152665BCbc2C279D8d70',
    decimals: 18,
    network: 'AVALANCHE'
  },
  WBTC_AVALANCHE: {
    symbol: 'WBTC',
    name: 'Wrapped Bitcoin(Avalanche)',
    address: '0x50b7545627a5162F82A992c33b87aDc75187B218',
    decimals: 8,
    network: 'AVALANCHE'
  },
  WETH_AVALANCHE: {
    symbol: 'WETH',
    name: 'Wrapped Ether(Avalanche)',
    address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
    decimals: 18,
    network: 'AVALANCHE'
  },
  LINK_AVALANCHE: {
    symbol: 'LINK',
    name: 'Chain link Token(Avalanche)',
    address: '0x5947BB275c521040051D82396192181b413227A3',
    decimals: 18,
    network: 'AVALANCHE'
  },
  UNI_AVALANCHE: {
    symbol: 'UNI',
    name: 'Uniswap Token(Avalanche)',
    address: '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984',
    decimals: 18,
    network: 'AVALANCHE'
  },

  // Base Tokens
  ETH_BASE: {
    symbol: 'ETH',
    name: 'Ethereum',
    address: 'native',
    decimals: 18,
    network: 'BASE'
  },
  WETH_BASE: {
    symbol: 'WETH',
    name: 'Wrapped Ether (Base)',
    address: '0x4200000000000000000000000000000000000006',
    decimals: 18,
    network: 'BASE'
  },
  USDC_BASE: {
    symbol: 'USDC',
    name: 'USD Coin (Base)',
    address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    decimals: 6,
    network: 'BASE'
  },

  // Blast Tokens
  ETH_BLAST: {
    symbol: 'ETH',
    name: 'Ethereum',
    address: 'native',
    decimals: 18,
    network: 'BLAST'
  },
  WETH_BLAST: {
    symbol: 'WETH',
    name: 'Wrapped Ether (Blast)',
    address: '0x4200000000000000000000000000000000000023',
    decimals: 18,
    network: 'BLAST'
  },
  USDB_BLAST: {
    symbol: 'USDB',
    name: 'USDB Token',
    address: '0x4200000000000000000000000000000000000022',
    decimals: 18,
    network: 'BLAST'
  },
  BLAST_BLAST: {
    symbol: 'BLAST',
    name: 'Blast Token',
    address: '0x4300000000000000000000000000000000000002',
    decimals: 18,
    network: 'BLAST'
  },

  // Manta Network Tokens
  MANTA_MANTA: {
    symbol: 'MANTA',
    name: 'Manta',
    address: 'native',
    decimals: 18,
    network: 'MANTA'
  },
  WMANTA_MANTA: {
    symbol: 'WMANTA',
    name: 'Wrapped Manta',
    address: '0x4200000000000000000000000000000000000006',  // 与 DirectDexService 中的 WETH 地址保持一致
    decimals: 18,
    network: 'MANTA'
  },
  USDT_MANTA: {
    symbol: 'USDT',
    name: 'Tether USD (Manta)',
    address: '0xf417F5A458eC102B90352F697D6e2Ac3A3d2851f',
    decimals: 18,
    network: 'MANTA'
  },
  USDC_MANTA: {
    symbol: 'USDC',
    name: 'USD Coin (Manta)',
    address: '0xb73603C5d87fA094B7314C74ACE2e64D165016fb',
    decimals: 18,
    network: 'MANTA'
  },

  // Celo Tokens
  CELO_CELO: {
    symbol: 'CELO',
    name: 'Celo',
    address: 'native',
    decimals: 18,
    network: 'CELO'
  },
  ETH_CELO: {
    symbol: 'ETH',
    name: 'Ethereum (Celo)',
    address: '0x122013fd7dF1C6F636a5bb8f03108E876548b455',
    decimals: 18,
    network: 'CELO'
  },
  USDC_CELO: {
    symbol: 'USDC',
    name: 'USD Coin (Celo)',
    address: '0xceba9300f2b948710d2653dd7b07f33a8b32118c',
    decimals: 6,
    network: 'CELO'
  },
  USDT_CELO: {
    symbol: 'USDT',
    name: 'Tether USD (Celo)',
    address: '0x88eeC49252c8cbc6DCc1a3A8DD2b7A2EE5F4D4B5',
    decimals: 6,
    network: 'CELO'
  },

  // zkSync Era Tokens
  ETH_ZKSYNC: {
    symbol: 'ETH',
    name: 'Ethereum (zkSync)',
    address: 'native',
    decimals: 18,
    network: 'ZKSYNC'
  },
  USDC_ZKSYNC: {
    symbol: 'USDC',
    name: 'USD Coin (zkSync)',
    address: '0x3355df6D4c9C3035724Fd0e3914dE96A5a83aaf4',
    decimals: 6,
    network: 'ZKSYNC'
  },
  USDT_ZKSYNC: {
    symbol: 'USDT',
    name: 'Tether USD (zkSync)',
    address: '0x493257fD37EDB34451f62EDf8D2a0C418852bA4C',
    decimals: 6,
    network: 'ZKSYNC'
  },


  // Zora Network Tokens
  ETH_ZORA: {
    symbol: 'ETH',
    name: 'Ethereum (Zora)',
    address: 'native',
    decimals: 18,
    network: 'ZORA'
  },
  USDC_ZORA: {
    symbol: 'USDC',
    name: 'USD Coin (Zora)',
    address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    decimals: 6,
    network: 'ZORA'
  },

  // Sui Tokens
  SUI_SUI: {
    symbol: 'SUI',
    name: 'Sui',
    address: 'native',
    decimals: 9,
    network: 'SUI'
  },
  USDC_SUI: {
    symbol: 'USDC',
    name: 'USD Coin (Sui)',
    address: '0x5d4b302506645c37ff133b98c4b50a5ae1484120',
    decimals: 6,
    network: 'SUI'
  },
  USDT_SUI: {
    symbol: 'USDT',
    name: 'Tether USD (Sui)',
    address: '0xc060006111016b8a020ad5c338d5fa5dc2a773c9',
    decimals: 6,
    network: 'SUI'
  },
  WETH_SUI: {
    symbol: 'WETH',
    name: 'Wrapped Ether (Sui)',
    address: '0xaf8cd4e70b0c43945e0b06c34e9766c112d1b3f9',
    decimals: 18,
    network: 'SUI'
  },
  AEG_AEGIS: {
    symbol: 'AEG',
    name: 'Aegis',
    address: 'native',
    decimals: 18,
    network: 'AEGIS'
  },
  AEG_AEGIS_MAINNET: {
    symbol: 'AEG',
    name: 'Aegis',
    address: 'native',
    decimals: 18,
    network: 'AEGIS_MAINNET'
  }
};

export default TOKENS;