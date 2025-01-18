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
  estimatedAmount: string;
  poolFee: string;
  serviceFee: string;
  gasFee: string;
  gasFeeToken: string;  // 添加gas费用代币类型
  priceImpact: string;
  exchangeRate: string;
  dexInfo: DexInfo;
}

export interface SwapParams {
  tokenIn: Token;
  tokenOut: Token;
  amount: string;
  recipient: string;
  slippageTolerance: number;
}

export interface QuoteParams {
  tokenIn: Token;
  tokenOut: Token;
  fee: number;
  amount: string;
}

export interface DexPool {
  token0Price: {
    toSignificant: (decimals: number) => string;
  };
  token1Price: {
    toSignificant: (decimals: number) => string;
  };
  token0: Token;
  token1: Token;
  dexInfo: DexInfo;
}

export interface IDexService {
  getQuote(params: QuoteParams): Promise<SwapQuote>;
  executeTrade(params: SwapParams): Promise<string>;
  getPool(tokenA: Token, tokenB: Token, fee?: number): Promise<DexPool | null>;
}