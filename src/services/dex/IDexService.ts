import { Token } from '../../types/token';

export interface DexInfo {
  name: string;
  router: string;
  type: string;
  serviceFeeAddress: string;
  serviceFeePercent: number;
  network: string;
  chainId: number;
}

export interface SwapQuote {
  amountOut: string;
  estimatedAmount: string;
  priceImpact: number;
  gasEstimate: string;
  gasFee: string;
  gasFeeToken: string;
  poolFee: string;
  serviceFee: string;
  exchangeRate: string;
  route: string[];
  fee: number;
  dexInfo: DexInfo;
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
  fee?: number;
}

export interface DexPool {
  address: string;
  token0: Token;
  token1: Token;
  fee: number;
  liquidity: string;
  sqrtPriceX96?: string;
  token0Price?: {
    toSignificant: (decimals: number) => string;
  };
  token1Price?: {
    toSignificant: (decimals: number) => string;
  };
}

export interface IDexService {
  getQuote(params: QuoteParams): Promise<SwapQuote>;
  executeTrade(params: SwapParams): Promise<string>;
  getPool(tokenA: any, tokenB: any): Promise<DexPool | null>;
  getTransactionHistory(address: string, network?: string): Promise<any[]>;
}