export interface Network {
  id: string;
  name: string;
  icon: string;
  chainId: number;
  rpcUrl: string;
  symbol: string;
  explorerUrl: string;
  family?: string;
  environment?: 'mainnet' | 'testnet';
}



export const SUPPORTED_NETWORKS: Network[] = [
  {
    id: 'AEGIS_MAINNET',
    name: 'Aegis',
    icon: '/icons/aegis.svg',
    chainId: 200025,
    rpcUrl: 'https://rpc.aegscan.com',
    symbol: 'AEG',
    explorerUrl: 'https://aegscan.com',
    family: 'AEGIS',
    environment: 'mainnet'
  },
  {
    id: 'AEGIS',
    name: 'Aegis',
    icon: '/icons/aegis.svg',
    chainId: 2000251,
    rpcUrl: 'https://rpc-testnet.aegscan.com',
    symbol: 'AEG',
    explorerUrl: 'https://testnet.aegscan.com',
    family: 'AEGIS',
    environment: 'testnet'
  },
  {
    id: 'ETHEREUM',
    name: 'Ethereum',
    icon: '/icons/eth.svg',
    chainId: Number(import.meta.env.VITE_ETH_CHAIN_ID),
    rpcUrl: import.meta.env.VITE_ETH_NETWORK,
    symbol: 'ETH',
    explorerUrl: 'https://etherscan.io',
    family: 'ETHEREUM',
    environment: 'mainnet'
  },
  {
    id: 'ETHEREUM_SEPOLIA',
    name: 'Ethereum',
    icon: '/icons/eth.svg',
    chainId: 11155111,
    rpcUrl: 'https://sepolia.drpc.org',
    symbol: 'ETH',
    explorerUrl: 'https://sepolia.etherscan.io',
    family: 'ETHEREUM',
    environment: 'testnet'
  },
  {
    id: 'OPTIMISM',
    name: 'Optimism',
    icon: '/icons/optimism.svg',
    chainId: Number(import.meta.env.VITE_OPTIMISM_CHAIN_ID),
    rpcUrl: import.meta.env.VITE_OPTIMISM_NETWORK,
    symbol: 'OP',
    explorerUrl: 'https://optimistic.etherscan.io',
    family: 'OPTIMISM',
    environment: 'mainnet'
  },
  {
    id: 'OPTIMISM_SEPOLIA',
    name: 'Optimism',
    icon: '/icons/optimism.svg',
    chainId: 11155420,
    rpcUrl: 'https://sepolia.optimism.io',
    symbol: 'OP',
    explorerUrl: 'https://sepolia-optimism.etherscan.io',
    family: 'OPTIMISM',
    environment: 'testnet'
  },
  {
    id: 'POLYGON',
    name: 'Polygon',
    icon: '/icons/polygon.svg',
    chainId: Number(import.meta.env.VITE_POLYGON_CHAIN_ID),
    rpcUrl: import.meta.env.VITE_POLYGON_NETWORK,
    symbol: 'MATIC',
    explorerUrl: 'https://polygonscan.com',
    family: 'POLYGON',
    environment: 'mainnet'
  },
  {
    id: 'POLYGON_AMOY',
    name: 'Polygon',
    icon: '/icons/polygon.svg',
    chainId: 80002,
    rpcUrl: 'https://rpc-amoy.polygon.technology',
    symbol: 'MATIC',
    explorerUrl: 'https://amoy.polygonscan.com',
    family: 'POLYGON',
    environment: 'testnet'
  },
  {
    id: 'ARBITRUM',
    name: 'Arbitrum',
    icon: '/icons/arbitrum.svg',
    chainId: Number(import.meta.env.VITE_ARBITRUM_CHAIN_ID),
    rpcUrl: import.meta.env.VITE_ARBITRUM_NETWORK,
    symbol: 'ARB',
    explorerUrl: 'https://arbiscan.io',
    family: 'ARBITRUM',
    environment: 'mainnet'
  },
  {
    id: 'ARBITRUM_SEPOLIA',
    name: 'Arbitrum',
    icon: '/icons/arbitrum.svg',
    chainId: 421614,
    rpcUrl: 'https://sepolia-rollup.arbitrum.io/rpc',
    symbol: 'ARB',
    explorerUrl: 'https://sepolia.arbiscan.io',
    family: 'ARBITRUM',
    environment: 'testnet'
  },
  {
    id: 'BSC',
    name: 'BNB Smart Chain',
    icon: '/icons/bsc.svg',
    chainId: 56,
    rpcUrl: 'https://bsc-dataseed.binance.org',
    symbol: 'BNB',
    explorerUrl: 'https://bscscan.com',
    family: 'BSC',
    environment: 'mainnet'
  },
  {
    id: 'BSC_TESTNET',
    name: 'BNB Smart Chain',
    icon: '/icons/bsc.svg',
    chainId: 97,
    rpcUrl: 'https://data-seed-prebsc-1-s1.binance.org:8545',
    symbol: 'BNB',
    explorerUrl: 'https://testnet.bscscan.com',
    family: 'BSC',
    environment: 'testnet'
  },
  {
    id: 'AVALANCHE',
    name: 'Avalanche',
    icon: '/icons/avalanche.svg',
    chainId: Number(import.meta.env.VITE_AVALANCHE_CHAIN_ID),
    rpcUrl: import.meta.env.VITE_AVALANCHE_NETWORK,
    symbol: 'AVAX',
    explorerUrl: 'https://snowtrace.io',
    family: 'AVALANCHE',
    environment: 'mainnet'
  },
  {
    id: 'AVALANCHE_FUJI',
    name: 'Avalanche',
    icon: '/icons/avalanche.svg',
    chainId: 43113,
    rpcUrl: 'https://api.avax-test.network/ext/bc/C/rpc',
    symbol: 'AVAX',
    explorerUrl: 'https://testnet.snowtrace.io',
    family: 'AVALANCHE',
    environment: 'testnet'
  },
  {
    id: 'SOLANA',
    name: 'Solana',
    icon: '/icons/solana.svg',
    chainId: Number(import.meta.env.VITE_SOLANA_CHAIN_ID),
    rpcUrl: import.meta.env.VITE_SOLANA_NETWORK,
    symbol: 'SOL',
    explorerUrl: import.meta.env.VITE_SOLANA_EXPLORER,
    family: 'SOLANA',
    environment: 'mainnet'
  },
  {
    id: 'SOLANA_DEVNET',
    name: 'Solana',
    icon: '/icons/solana.svg',
    chainId: 103,
    rpcUrl: 'https://api.devnet.solana.com',
    symbol: 'SOL',
    explorerUrl: 'https://explorer.solana.com/?cluster=devnet',
    family: 'SOLANA',
    environment: 'testnet'
  },
  {
    id: 'BITCOIN',
    name: 'Bitcoin',
    icon: '/icons/btc.svg',
    chainId: 0, // Bitcoin 不使用 chainId
    rpcUrl: 'https://btc.publicnode.com',
    symbol: 'BTC',
    explorerUrl: 'https://blockstream.info',
    family: 'BITCOIN',
    environment: 'mainnet'
  },
  {
    id: 'BITCOIN_TESTNET',
    name: 'Bitcoin',
    icon: '/icons/btc.svg',
    chainId: 0,
    rpcUrl: 'https://blockstream.info/testnet/api',
    symbol: 'BTC',
    explorerUrl: 'https://blockstream.info/testnet',
    family: 'BITCOIN',
    environment: 'testnet'
  },
  {
    id: 'SUI',
    name: 'Sui',
    icon: '/icons/sui.svg',
    chainId: 0,
    rpcUrl: 'https://fullnode.mainnet.sui.io:443',
    symbol: 'SUI',
    explorerUrl: 'https://suiscan.xyz/mainnet',
    family: 'SUI',
    environment: 'mainnet'
  },
  {
    id: 'SUI_TESTNET',
    name: 'Sui',
    icon: '/icons/sui.svg',
    chainId: 0,
    rpcUrl: 'https://fullnode.testnet.sui.io:443',
    symbol: 'SUI',
    explorerUrl: 'https://suiscan.xyz/testnet',
    family: 'SUI',
    environment: 'testnet'
  }
];

// 全部网络的标识符
export const ALL_NETWORKS_ID = 'ALL_NETWORKS';

export function networkDisplayName(
  network: Pick<Network, 'name' | 'environment'> | undefined,
  networkId: string,
  testnetLabel = '测试网'
): string {
  if (!network) return networkId;
  if (network.environment === 'testnet') return `${network.name} · ${testnetLabel}`;
  return network.name;
}