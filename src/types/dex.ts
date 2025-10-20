export interface Token {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  logoURI?: string;
}

export interface SwapParams {
  tokenIn: Token;
  tokenOut: Token;
  amount: string;
  recipient: string;
  slippageTolerance: number;
  privateKey: string;
}

export interface QuoteParams {
  tokenIn: Token;
  tokenOut: Token;
  amount: string;
  slippageTolerance: number;
}

export interface SwapQuote {
  amountOut: string;
  priceImpact: number;
  gasEstimate: string;
  route: string[];
  fee: number;
}

export interface DexPool {
  address: string;
  token0: Token;
  token1: Token;
  fee: number;
  liquidity: string;
  sqrtPriceX96?: string;
}

export interface IDexService {
  getQuote(params: QuoteParams): Promise<SwapQuote>;
  executeTrade(params: SwapParams): Promise<string>;
  getPool(tokenA: any, tokenB: any): Promise<DexPool | null>;
  getTransactionHistory(address: string, network?: string): Promise<any[]>;
}
