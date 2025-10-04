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
export const assets = [
  {
    id: 'btc',
    symbol: 'BTC',
    name: 'Bitcoin',
    icon: 'https://assets.coingecko.com/coins/images/1/small/bitcoin.png',
    price: '95000.00',
    change24h: '2.50',
    change7d: '5.20',
    volume: '25000000000',
    marketCap: '25000000000'
  },
  {
    id: 'eth',
    symbol: 'ETH',
    name: 'Ethereum',
    icon: 'https://assets.coingecko.com/coins/images/279/small/ethereum.png',
    price: '3960.00',
    change24h: '3.10',
    change7d: '4.80',
    volume: '15000000000',
    marketCap: '15000000000'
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
    name: 'Wrapped Ethereum',
    icon: '/icons/weth.svg',
    price: '4500',
    change24h: '3.1',
    change7d: '7.5',
    volume: '5000000',
    marketCap: '100000000'
  },
  {
    id: 'celo',
    symbol: 'CELO',
    name: 'Celo',
    icon: '/icons/celo.svg',
    price: '0.8',
    change24h: '3.1',
    change7d: '7.5',
    volume: '5000000',
    marketCap: '100000000'
  },
  {
    id: 'polygon',
    symbol: 'POLYGON',
    name: 'Polygon',
    icon: '/icons/polygon.svg',
    price: '0.8',
    change24h: '3.1',
    change7d: '7.5',
    volume: '5000000',
    marketCap: '100000000'
  },
  // 添加更多热门代币
  {
    id: 'litecoin',
    symbol: 'LTC',
    name: 'Litecoin',
    icon: 'https://assets.coingecko.com/coins/images/2/small/litecoin.png',
    price: '120',
    change24h: '2.1',
    change7d: '4.8',
    volume: '800000000',
    marketCap: '9000000000'
  },
  {
    id: 'bitcoin-cash',
    symbol: 'BCH',
    name: 'Bitcoin Cash',
    icon: 'https://assets.coingecko.com/coins/images/780/small/bitcoin-cash.png',
    price: '280',
    change24h: '1.8',
    change7d: '3.2',
    volume: '400000000',
    marketCap: '5500000000'
  },
  {
    id: 'stellar',
    symbol: 'XLM',
    name: 'Stellar',
    icon: 'https://assets.coingecko.com/coins/images/100/small/Stellar_symbol_black_RGB.png',
    price: '0.12',
    change24h: '2.5',
    change7d: '6.1',
    volume: '300000000',
    marketCap: '3500000000'
  },
  {
    id: 'tron',
    symbol: 'TRX',
    name: 'TRON',
    icon: 'https://assets.coingecko.com/coins/images/1094/small/tron-logo.png',
    price: '0.08',
    change24h: '1.2',
    change7d: '2.8',
    volume: '600000000',
    marketCap: '7000000000'
  },
  {
    id: 'monero',
    symbol: 'XMR',
    name: 'Monero',
    icon: 'https://assets.coingecko.com/coins/images/69/small/monero_logo.png',
    price: '180',
    change24h: '3.4',
    change7d: '7.2',
    volume: '150000000',
    marketCap: '3200000000'
  },
  {
    id: 'dash',
    symbol: 'DASH',
    name: 'Dash',
    icon: 'https://assets.coingecko.com/coins/images/19/small/dash-logo.png',
    price: '35',
    change24h: '2.8',
    change7d: '5.9',
    volume: '80000000',
    marketCap: '4000000000'
  },
  {
    id: 'zcash',
    symbol: 'ZEC',
    name: 'Zcash',
    icon: 'https://assets.coingecko.com/coins/images/486/small/circle-zcash-color.png',
    price: '25',
    change24h: '2.2',
    change7d: '4.7',
    volume: '120000000',
    marketCap: '4000000000'
  },
  {
    id: 'ethereum-classic',
    symbol: 'ETC',
    name: 'Ethereum Classic',
    icon: 'https://assets.coingecko.com/coins/images/453/small/ethereum-classic-logo.png',
    price: '18',
    change24h: '1.9',
    change7d: '3.6',
    volume: '200000000',
    marketCap: '2500000000'
  },
  {
    id: 'usd-coin',
    symbol: 'USDC',
    name: 'USD Coin',
    icon: 'https://assets.coingecko.com/coins/images/6319/small/USD_Coin_icon.png',
    price: '1.00',
    change24h: '0.01',
    change7d: '0.02',
    volume: '3000000000',
    marketCap: '35000000000'
  },
  {
    id: 'dai',
    symbol: 'DAI',
    name: 'Dai',
    icon: 'https://assets.coingecko.com/coins/images/9956/small/4943.png',
    price: '1.00',
    change24h: '0.01',
    change7d: '0.02',
    volume: '500000000',
    marketCap: '5000000000'
  },
  {
    id: 'wrapped-bitcoin',
    symbol: 'WBTC',
    name: 'Wrapped Bitcoin',
    icon: 'https://assets.coingecko.com/coins/images/7598/small/wrapped_bitcoin_wbtc.png',
    price: '95000',
    change24h: '2.5',
    change7d: '5.2',
    volume: '800000000',
    marketCap: '15000000000'
  },
  {
    id: 'aave',
    symbol: 'AAVE',
    name: 'Aave',
    icon: 'https://assets.coingecko.com/coins/images/12645/small/AAVE.png',
    price: '120',
    change24h: '4.2',
    change7d: '8.9',
    volume: '300000000',
    marketCap: '1800000000'
  },
  {
    id: 'compound-governance-token',
    symbol: 'COMP',
    name: 'Compound',
    icon: 'https://assets.coingecko.com/coins/images/10775/small/COMP.png',
    price: '45',
    change24h: '3.1',
    change7d: '6.8',
    volume: '150000000',
    marketCap: '300000000'
  },
  {
    id: 'synthetix-network-token',
    symbol: 'SNX',
    name: 'Synthetix',
    icon: 'https://assets.coingecko.com/coins/images/3406/small/SNX.png',
    price: '2.8',
    change24h: '2.9',
    change7d: '5.7',
    volume: '80000000',
    marketCap: '900000000'
  },
  {
    id: 'yearn-finance',
    symbol: 'YFI',
    name: 'yearn.finance',
    icon: 'https://assets.coingecko.com/coins/images/11849/small/yfi-192x192.png',
    price: '8500',
    change24h: '5.2',
    change7d: '12.4',
    volume: '120000000',
    marketCap: '280000000'
  },
  {
    id: 'maker',
    symbol: 'MKR',
    name: 'Maker',
    icon: 'https://assets.coingecko.com/coins/images/1364/small/Mark_Maker.png',
    price: '2800',
    change24h: '3.8',
    change7d: '7.9',
    volume: '90000000',
    marketCap: '2600000000'
  },
  {
    id: 'sushi',
    symbol: 'SUSHI',
    name: 'SushiSwap',
    icon: 'https://assets.coingecko.com/coins/images/12271/small/512x512_Logo_no_chop.png',
    price: '1.2',
    change24h: '2.4',
    change7d: '5.1',
    volume: '100000000',
    marketCap: '230000000'
  },
  {
    id: '1inch',
    symbol: '1INCH',
    name: '1inch',
    icon: 'https://assets.coingecko.com/coins/images/13469/small/1inch-token.png',
    price: '0.45',
    change24h: '3.2',
    change7d: '6.8',
    volume: '60000000',
    marketCap: '680000000'
  },
  {
    id: 'the-graph',
    symbol: 'GRT',
    name: 'The Graph',
    icon: 'https://assets.coingecko.com/coins/images/13397/small/Graph_Token.png',
    price: '0.15',
    change24h: '2.7',
    change7d: '5.9',
    volume: '80000000',
    marketCap: '1400000000'
  }
];

export default assets;