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

  ETH_ETHEREUM_SEPOLIA: {
    symbol: 'ETH',
    name: 'Ethereum',
    address: 'native',
    decimals: 18,
    network: 'ETHEREUM_SEPOLIA'
  },
  USDC_ETHEREUM_SEPOLIA: {
    symbol: 'USDC',
    name: 'USD Coin',
    address: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
    decimals: 6,
    network: 'ETHEREUM_SEPOLIA'
  },
  WAEG_ETHEREUM_SEPOLIA: {
    symbol: 'WAEG',
    name: 'Wrapped AEG',
    address: '0x40aB1E8527C32B55c2482e4c5ED193b3F6A6e89e',
    decimals: 18,
    network: 'ETHEREUM_SEPOLIA'
  },
  AEG_AEGIS: {
    symbol: 'AEG',
    name: 'Aegis',
    address: 'native',
    decimals: 18,
    network: 'AEGIS'
  },
  WETH_AEGIS: {
    symbol: 'WETH',
    name: 'Wrapped Ether',
    address: '0xC1f0Ec0E3a5C787B26667f6226321d155ab6d5D3',
    decimals: 18,
    network: 'AEGIS'
  },
  USDC_AEGIS: {
    symbol: 'USDC',
    name: 'Bridged USDC',
    address: '0x437B016fbD8297FB29d7cf6Ebc07E6CF6354936D',
    decimals: 6,
    network: 'AEGIS'
  },
  AEG_AEGIS_MAINNET: {
    symbol: 'AEG',
    name: 'Aegis',
    address: 'native',
    decimals: 18,
    network: 'AEGIS_MAINNET'
  },
  WAEG_AEGIS: {
    symbol: 'WAEG',
    name: 'Wrapped AEG',
    address: '0x675a5aEc23154820a4209304871Bb83134CEDA40',
    decimals: 18,
    network: 'AEGIS'
  },
  USDAE_AEGIS: {
    symbol: 'USDAE',
    name: 'USDae',
    address: '0x6581d1271509AcA5Ff340c3Cf486C0C2f2993ec9',
    decimals: 18,
    network: 'AEGIS'
  },
  WAEG_AEGIS_MAINNET: {
    symbol: 'WAEG',
    name: 'Wrapped AEG',
    address: '0xE5ebC5bA8245A3a560a4Ad2448Ee1dc4A93d0f4a',
    decimals: 18,
    network: 'AEGIS_MAINNET'
  },
  USDAE_AEGIS_MAINNET: {
    symbol: 'USDAE',
    name: 'USDae',
    address: '0x8DccAcBdCb784D72AEC6914DA0cdCa4AEBbDfc47',
    decimals: 18,
    network: 'AEGIS_MAINNET'
  }
};

export default TOKENS;