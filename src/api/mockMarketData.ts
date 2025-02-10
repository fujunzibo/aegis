// 市场数据接口定义
export interface CryptoAsset {
  id: string;
  symbol: string;
  name: string;
  icon: string;
  price: string;
  change24h: string;
  change7d: string;
  volume: string;
  marketCap: string;
}

export interface MarketData {
  assets: CryptoAsset[];
}

// 模拟市场数据
const mockData: MarketData = {
  assets: [
    {
      id: 'bitcoin',
      symbol: 'BTC',
      name: 'Bitcoin',
      icon: 'https://assets.coingecko.com/coins/images/1/large/bitcoin.png',
      price: '95000',
      change24h: '2.5',
      change7d: '5.2',
      volume: '25000000000',
      marketCap: '850000000000'
    },
    {
      id: 'ethereum',
      symbol: 'ETH',
      name: 'Ethereum',
      icon: 'https://assets.coingecko.com/coins/images/279/large/ethereum.png',
      price: '3960',
      change24h: '3.1',
      change7d: '7.5',
      volume: '15000000000',
      marketCap: '350000000000'
    },
    {
      id: 'binancecoin',
      symbol: 'BNB',
      name: 'BNB',
      icon: 'https://assets.coingecko.com/coins/images/825/large/bnb-icon2_2x.png',
      price: '660',
      change24h: '1.8',
      change7d: '4.3',
      volume: '2000000000',
      marketCap: '50000000000'
    },
    {
      id: 'ripple',
      symbol: 'XRP',
      name: 'XRP',
      icon: 'https://assets.coingecko.com/coins/images/44/large/xrp-symbol-white-128.png',
      price: '0.5',
      change24h: '-1.2',
      change7d: '2.1',
      volume: '1500000000',
      marketCap: '25000000000'
    },
    {
      id: 'cardano',
      symbol: 'ADA',
      name: 'Cardano',
      icon: 'https://assets.coingecko.com/coins/images/975/large/cardano.png',
      price: '1.2',
      change24h: '2.3',
      change7d: '6.4',
      volume: '1000000000',
      marketCap: '40000000000'
    },
    {
      id: 'dogecoin',
      symbol: 'DOGE',
      name: 'Dogecoin',
      icon: 'https://assets.coingecko.com/coins/images/5/large/dogecoin.png',
      price: '0.39',
      change24h: '4.5',
      change7d: '9.8',
      volume: '500000000',
      marketCap: '10000000000'
    },
    {
      id: 'polkadot',
      symbol: 'DOT',
      name: 'Polkadot',
      icon: 'https://assets.coingecko.com/coins/images/12171/large/polkadot.png',
      price: '20',
      change24h: '1.5',
      change7d: '3.7',
      volume: '800000000',
      marketCap: '20000000000'
    },
    {
      id: 'optimism',
      symbol: 'OP',
      name: 'Optimism',
      icon: 'https://assets.coingecko.com/coins/images/25244/large/optimism.png',
      price: '3.5',
      change24h: '5.2',
      change7d: '12.4',
      volume: '300000000',
      marketCap: '5000000000'
    },
    {
      id: 'crypto-com-chain',
      symbol: 'CRO',
      name: 'Cronos',
      icon: 'https://assets.coingecko.com/coins/images/7310/large/cro_token_logo.png',
      price: '0.09',
      change24h: '2.7',
      change7d: '5.9',
      volume: '200000000',
      marketCap: '3000000000'
    },
    {
      id: 'matic-network',
      symbol: 'MATIC',
      name: 'Polygon',
      icon: 'https://assets.coingecko.com/coins/images/4713/large/matic___polygon.jpg',
      price: '1.5',
      change24h: '3.8',
      change7d: '8.2',
      volume: '900000000',
      marketCap: '15000000000'
    },
    {
      id: 'uniswap',
      symbol: 'UNI',
      name: 'Uniswap',
      icon: 'https://assets.coingecko.com/coins/images/12504/large/uniswap-uni.png',
      price: '7',
      change24h: '2.1',
      change7d: '4.8',
      volume: '400000000',
      marketCap: '8000000000'
    },
    {
      id: 'solana',
      symbol: 'SOL',
      name: 'Solana',
      icon: 'https://assets.coingecko.com/coins/images/4128/large/solana.png',
      price: '100',
      change24h: '4.2',
      change7d: '10.5',
      volume: '2500000000',
      marketCap: '45000000000'
    },
    {
      id: 'chainlink',
      symbol: 'LINK',
      name: 'Chainlink',
      icon: 'https://assets.coingecko.com/coins/images/877/large/chainlink-new-logo.png',
      price: '15',
      change24h: '2.8',
      change7d: '6.7',
      volume: '700000000',
      marketCap: '12000000000'
    },
    {
      id: 'avalanche-2',
      symbol: 'AVAX',
      name: 'Avalanche',
      icon: 'https://assets.coingecko.com/coins/images/12559/large/Avalanche_Circle_RedWhite_Trans.png',
      price: '35',
      change24h: '3.4',
      change7d: '7.9',
      volume: '1200000000',
      marketCap: '18000000000'
    },
    {
      id: 'cosmos',
      symbol: 'ATOM',
      name: 'Cosmos',
      icon: 'https://assets.coingecko.com/coins/images/1481/large/cosmos_hub.png',
      price: '12',
      change24h: '2.9',
      change7d: '5.8',
      volume: '600000000',
      marketCap: '9000000000'
    },
    {
      id: 'near',
      symbol: 'NEAR',
      name: 'NEAR Protocol',
      icon: 'https://assets.coingecko.com/coins/images/10365/large/near.jpg',
      price: '4',
      change24h: '3.2',
      change7d: '7.1',
      volume: '350000000',
      marketCap: '6000000000'
    },
    {
      id: 'tether',
      symbol: 'USDT',
      name: 'Tether',
      icon: 'https://assets.coingecko.com/coins/images/325/large/Tether.png',
      price: '1',
      change24h: '0.1',
      change7d: '0.05',
      volume: '50000000000',
      marketCap: '100000000000'
    },
    // Blast network tokens
    {
      id: 'blast',
      symbol: 'BLAST',
      name: 'Blast Token',
      icon: '/icons/blast.svg',
      price: '0.009',
      change24h: '5.2',
      change7d: '15.4',
      volume: '50000000',
      marketCap: '250000000'
    },
    {
      id: 'usdb',
      symbol: 'USDB',
      name: 'USDB',
      icon: '/icons/usdb.svg',
      price: '1',
      change24h: '0.01',
      change7d: '0.02',
      volume: '10000000',
      marketCap: '50000000'
    },
    {
      id: 'weth-blast',
      symbol: 'WETH',
      name: 'WETH(Blast)',
      icon: '/icons/weth.svg',
      price: '3000',
      change24h: '3.1',
      change7d: '7.5',
      volume: '5000000',
      marketCap: '100000000'
    },
    {
      id: 'celo',
      symbol: 'CELO',
      name: 'CELO',
      icon: '/icons/celo.svg',
      price: '3000',
      change24h: '3.1',
      change7d: '7.5',
      volume: '5000000',
      marketCap: '100000000'
    },
    {
      id: 'polygon',
      symbol: 'POLYGON',
      name: 'POLYGON',
      icon: '/icons/polygon.svg',
      price: '3000',
      change24h: '3.1',
      change7d: '7.5',
      volume: '5000000',
      marketCap: '100000000'
    }
  ]
};

export default mockData;