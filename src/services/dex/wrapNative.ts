import { formatUnits, parseUnits } from 'ethers';
import { QuoteParams, SwapQuote } from './IDexService';

export const WRAPPED_NATIVE_BY_NETWORK: Record<string, string> = {
  ETHEREUM: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
  ARBITRUM: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
  OPTIMISM: '0x4200000000000000000000000000000000000006',
  BASE: '0x4200000000000000000000000000000000000006',
  POLYGON: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
  BLAST: '0x4200000000000000000000000000000000000023',
  MANTA: '0x4200000000000000000000000000000000000006'
};

export type WrapDirection = 'wrap' | 'unwrap';

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

export function isNativeAddress(address?: string | null): boolean {
  if (!address) return true;
  const value = address.trim().toLowerCase();
  return value === 'native' || value === ZERO_ADDRESS;
}

export function nativeWrapDirection(
  tokenIn?: string | null,
  tokenOut?: string | null,
  wrapped?: string | null
): WrapDirection | null {
  if (!wrapped) return null;
  const wrappedLower = wrapped.toLowerCase();
  const inNative = isNativeAddress(tokenIn);
  const outNative = isNativeAddress(tokenOut);
  const inWrapped = String(tokenIn || '').toLowerCase() === wrappedLower;
  const outWrapped = String(tokenOut || '').toLowerCase() === wrappedLower;
  if (inNative && outWrapped) return 'wrap';
  if (inWrapped && outNative) return 'unwrap';
  return null;
}

export function quoteNativeWrap(
  params: QuoteParams,
  direction: WrapDirection,
  info: {
    wrapped: string;
    network: string;
    chainId: number;
    gasFeeToken: string;
  }
): SwapQuote {
  const amountInWei = parseUnits(params.amount || '0', params.tokenIn.decimals || 18);
  const estimatedAmount = formatUnits(amountInWei, params.tokenOut.decimals || 18);
  const nativeSymbol = info.gasFeeToken;
  const wrappedSymbol = isNativeAddress(params.tokenIn.address) ? params.tokenOut.symbol : params.tokenIn.symbol;
  const gasFee = info.network.toUpperCase() === 'ETHEREUM' ? '0.0002' : '0.00002';
  return {
    amountOut: estimatedAmount,
    estimatedAmount,
    priceImpact: 0,
    gasEstimate: '60000',
    gasFee,
    gasFeeToken: info.gasFeeToken,
    poolFee: '0',
    serviceFee: '0',
    exchangeRate: parseFloat(params.amount || '0') > 0 ? '1' : '0',
    route: [direction === 'wrap' ? `${nativeSymbol} -> ${wrappedSymbol}` : `${wrappedSymbol} -> ${nativeSymbol}`],
    fee: 0,
    dexInfo: {
      name: direction === 'wrap' ? `${wrappedSymbol} 包装` : `${wrappedSymbol} 解包`,
      router: info.wrapped,
      type: 'wrap',
      serviceFeeAddress: ZERO_ADDRESS,
      serviceFeePercent: 0,
      network: info.network,
      chainId: info.chainId
    }
  };
}

const WRAPPED_ABI = [
  {
    inputs: [],
    name: 'deposit',
    outputs: [],
    stateMutability: 'payable',
    type: 'function'
  },
  {
    inputs: [{ name: 'wad', type: 'uint256' }],
    name: 'withdraw',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function'
  }
];

export async function sendWrapWithWeb3(
  web3: any,
  wrapped: string,
  direction: WrapDirection,
  amountWei: string,
  from: string,
  nativeSymbol: string
): Promise<string> {
  if (BigInt(amountWei) <= 0n) {
    throw new Error('兑换数量必须大于 0');
  }
  const contract = new web3.eth.Contract(WRAPPED_ABI, wrapped);
  const method = direction === 'wrap' ? contract.methods.deposit() : contract.methods.withdraw(amountWei);
  const baseTx: { from: string; value?: string } = { from };
  if (direction === 'wrap') baseTx.value = amountWei;

  let gasEstimate: bigint;
  try {
    gasEstimate = BigInt(await method.estimateGas(baseTx));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/insufficient funds/i.test(message)) {
      throw new Error(`原生 ${nativeSymbol} 不足以支付手续费。请先向这个地址转入少量 ${nativeSymbol}。`);
    }
    throw new Error(direction === 'wrap' ? `包装失败: ${message}` : `解包失败: ${message}`);
  }

  const tx = await method.send({
    ...baseTx,
    gas: ((gasEstimate * 12n) / 10n).toString(),
    gasPrice: await web3.eth.getGasPrice()
  });
  return tx.transactionHash;
}
