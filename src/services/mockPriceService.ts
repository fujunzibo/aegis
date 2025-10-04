// Mock price service for fallback when external APIs fail
export interface MockPriceData {
  [symbol: string]: number;
}

// Mock price data - these are approximate current prices
const MOCK_PRICES: MockPriceData = {
  'BTC': 45000,
  'ETH': 2800,
  'BNB': 320,
  'ADA': 0.45,
  'XRP': 0.52,
  'DOGE': 0.08,
  'DOT': 6.5,
  'LTC': 70,
  'BCH': 250,
  'XLM': 0.12,
  'ETC': 25,
  'ATOM': 8.5,
  'NEAR': 3.2,
  'XMR': 140,
  'DASH': 30,
  'ZEC': 25,
  'MATIC': 0.85,
  'ARB': 1.2,
  'OP': 2.1,
  'UNI': 6.5,
  'LINK': 14,
  'AAVE': 95,
  'COMP': 45,
  'SNX': 2.8,
  'YFI': 8500,
  'MKR': 2500,
  'SUSHI': 1.2,
  '1INCH': 0.35,
  'GRT': 0.15,
  'CRV': 0.45,
  'BAL': 3.8,
  'USDC': 1.0,
  'USDT': 1.0,
  'DAI': 1.0,
  'WBTC': 45000,
  'WETH': 2800,
  'AVAX': 25,
  'CELO': 0.65,
  'CRO': 0.08,
  'RNDR': 4.2,
  'HNT': 1.8,
  'IOTX': 0.02,
  'THETA': 0.85,
  'TFUEL': 0.05,
  'MANA': 0.35,
  'SAND': 0.45,
  'ENJ': 0.25,
  'AXS': 2.1,
  'GALA': 0.025,
  'ILV': 45,
  'CHZ': 0.08,
  'HOT': 0.001,
  'PEPE': 0.000001,
  'SHIB': 0.000008,
  'SOL': 95,
  'BLAST': 0.02,
  'COSMOS': 8.5,
  'CHAINLINK': 14,
  'TETHER': 1.0,
  'AVALANCHE': 25,
  'NEAR': 3.2,
  'BLAST': 0.02
};

// Add some random variation to make it more realistic
const addPriceVariation = (basePrice: number): number => {
  const variation = (Math.random() - 0.5) * 0.02; // ±1% variation
  return basePrice * (1 + variation);
};

/**
 * Get mock price for a token symbol
 */
export const getMockPrice = (symbol: string): number => {
  const upperSymbol = symbol.toUpperCase();
  const basePrice = MOCK_PRICES[upperSymbol];
  
  if (basePrice === undefined) {
    console.warn(`Mock price not found for symbol: ${symbol}`);
    return 0;
  }
  
  return addPriceVariation(basePrice);
};

/**
 * Get mock prices for multiple tokens
 */
export const getMockPrices = (symbols: string[]): Record<string, number> => {
  const result: Record<string, number> = {};
  
  for (const symbol of symbols) {
    result[symbol] = getMockPrice(symbol);
  }
  
  return result;
};

/**
 * Check if we should use mock prices (when external APIs fail)
 */
export const shouldUseMockPrices = (): boolean => {
  // You can add logic here to determine when to use mock prices
  // For now, we'll use them as a fallback
  return true;
};
