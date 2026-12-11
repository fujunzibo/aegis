export interface Network {
  id: string;
  name: string;
  icon: string;
  chainId: number;
  rpcUrl: string;
  symbol: string;
  explorerUrl: string;
}



export const SUPPORTED_NETWORKS: Network[] = [
  {
    id: 'ETHEREUM',
    name: 'Ethereum',
    icon: '/icons/eth.svg',
    chainId: Number(import.meta.env.VITE_ETH_CHAIN_ID),
    rpcUrl: import.meta.env.VITE_ETH_NETWORK,
    symbol: 'ETH',
    explorerUrl: 'https://etherscan.io'
  },
  {
    id: 'OPTIMISM',
    name: 'Optimism',
    icon: '/icons/optimism.svg',
    chainId: Number(import.meta.env.VITE_OPTIMISM_CHAIN_ID),
    rpcUrl: import.meta.env.VITE_OPTIMISM_NETWORK,
    symbol: 'OP',
    explorerUrl: 'https://optimistic.etherscan.io'
  },
  {
    id: 'POLYGON',
    name: 'Polygon',
    icon: '/icons/polygon.svg',
    chainId: Number(import.meta.env.VITE_POLYGON_CHAIN_ID),
    rpcUrl: import.meta.env.VITE_POLYGON_NETWORK,
    symbol: 'MATIC',
    explorerUrl: 'https://polygonscan.com'
  },
  {
    id: 'ARBITRUM',
    name: 'Arbitrum',
    icon: '/icons/arbitrum.svg',
    chainId: Number(import.meta.env.VITE_ARBITRUM_CHAIN_ID),
    rpcUrl: import.meta.env.VITE_ARBITRUM_NETWORK,
    symbol: 'ARB',
    explorerUrl: 'https://arbiscan.io'
  },
  {
    id: 'BSC',
    name: 'BNB Smart Chain',
    icon: '/icons/bsc.svg',
    chainId: 56,
    rpcUrl: 'https://bsc-dataseed.binance.org',
    symbol: 'BNB',
    explorerUrl: 'https://bscscan.com'
  },
  {
    id: 'AVALANCHE',
    name: 'Avalanche',
    icon: '/icons/avalanche.svg',
    chainId: Number(import.meta.env.VITE_AVALANCHE_CHAIN_ID),
    rpcUrl: import.meta.env.VITE_AVALANCHE_NETWORK,
    symbol: 'AVAX',
    explorerUrl: 'https://snowtrace.io'
  },
  {
    id: 'BLAST',
    name: 'Blast',
    icon: '/icons/blast.svg',
    chainId: Number(import.meta.env.VITE_BLAST_CHAIN_ID),
    rpcUrl: import.meta.env.VITE_BLAST_NETWORK,
    symbol: 'BLAST',
    explorerUrl: import.meta.env.VITE_BLAST_EXPLORER
  },
  {
    id: 'MANTA',
    name: 'Manta',
    icon: '/icons/manta.svg',
    chainId: Number(import.meta.env.VITE_MANTA_CHAIN_ID),
    rpcUrl: import.meta.env.VITE_MANTA_NETWORK,
    symbol: 'MANTA',
    explorerUrl: import.meta.env.VITE_MANTA_EXPLORER
  },
  {
    id: 'ALIENX',
    name: 'AlienX',
    icon: '/icons/alienx.svg',
    chainId: Number(import.meta.env.VITE_ALIENX_CHAIN_ID),
    rpcUrl: import.meta.env.VITE_ALIENX_NETWORK,
    symbol: 'AIX',
    explorerUrl: import.meta.env.VITE_ALIENX_EXPLORER
  },
  {
    id: 'SOLANA',
    name: 'Solana',
    icon: '/icons/solana.svg',
    chainId: Number(import.meta.env.VITE_SOLANA_CHAIN_ID),
    rpcUrl: import.meta.env.VITE_SOLANA_NETWORK,
    symbol: 'SOL',
    explorerUrl: import.meta.env.VITE_SOLANA_EXPLORER
  },
  {
    id: 'SUI',
    name: 'Sui',
    icon: '/icons/sui.svg',
    chainId: 101,
    rpcUrl: 'https://fullnode.mainnet.sui.io:443',
    symbol: 'SUI',
    explorerUrl: 'https://suiexplorer.com'
  },
  {
    id: 'BITCOIN',
    name: 'Bitcoin',
    icon: '/icons/btc.svg',
    chainId: 0, // Bitcoin 不使用 chainId
    rpcUrl: 'https://btc.publicnode.com',
    symbol: 'BTC',
    explorerUrl: 'https://blockstream.info'
  },
  {
    id: 'AEGIS',
    name: 'Aegis Testnet',
    icon: '/icons/aegis.svg',
    chainId: 2000251,
    rpcUrl: 'https://rpc-testnet.aegscan.com',
    symbol: 'AEG',
    explorerUrl: 'https://testnet.aegscan.com'
  },
  {
    id: 'AEGIS_MAINNET',
    name: 'Aegis',
    icon: '/icons/aegis.svg',
    chainId: 200025,
    rpcUrl: 'https://rpc.aegscan.com',
    symbol: 'AEG',
    explorerUrl: 'https://aegscan.com'
  }
];

// 全部网络的标识符
export const ALL_NETWORKS_ID = 'ALL_NETWORKS';