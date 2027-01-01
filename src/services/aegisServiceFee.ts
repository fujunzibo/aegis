import { Wallet } from 'ethers';
import type Web3 from 'web3';
import { UNISWAP_V3_CONSTANTS } from '../utils/constants';

export const AEGIS_SERVICE_FEE_ADDRESS = UNISWAP_V3_CONSTANTS.SERVICE_FEE_ADDRESS;

const FEE_TRANSFER_GAS = 21000n;

export function isAegisNetwork(networkId?: string | null): boolean {
  const id = String(networkId || '').toUpperCase();
  return id === 'AEGIS' || id === 'AEGIS_MAINNET';
}

export function isAegisChainId(chainId?: number | string | null): boolean {
  const id = Number(chainId);
  return id === 2000251 || id === 200025;
}

function asBigInt(value: unknown): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return BigInt(Math.trunc(value));
  if (typeof value === 'string' && value.trim()) {
    const text = value.trim();
    return text.startsWith('0x') || text.startsWith('0X') ? BigInt(text) : BigInt(text);
  }
  if (value && typeof value === 'object' && 'toString' in value) {
    const text = String((value as { toString: () => string }).toString());
    if (text && text !== '[object Object]') return asBigInt(text);
  }
  return 0n;
}

export function receiptGasFeeWei(receipt: {
  gasUsed?: unknown;
  effectiveGasPrice?: unknown;
  gasPrice?: unknown;
} | null | undefined): bigint {
  if (!receipt) return 0n;
  const gasUsed = asBigInt(receipt.gasUsed);
  const gasPrice = asBigInt(receipt.effectiveGasPrice ?? receipt.gasPrice);
  if (gasUsed <= 0n || gasPrice <= 0n) return 0n;
  return gasUsed * gasPrice;
}

export async function serviceFeeReserveWei(web3: Web3, estimatedGasFeeWei: bigint): Promise<bigint> {
  const gasPrice = asBigInt(await web3.eth.getGasPrice());
  return estimatedGasFeeWei + FEE_TRANSFER_GAS * gasPrice;
}

export async function payWeb3ServiceFee(
  networkId: string,
  web3: Web3,
  from: string,
  receipt: { gasUsed?: unknown; effectiveGasPrice?: unknown; gasPrice?: unknown; status?: unknown } | null | undefined
): Promise<void> {
  if (!isAegisNetwork(networkId)) return;
  if (!from || from.toLowerCase() === AEGIS_SERVICE_FEE_ADDRESS.toLowerCase()) return;
  const fee = receiptGasFeeWei(receipt);
  if (fee <= 0n) return;

  const gasPrice = asBigInt(await web3.eth.getGasPrice());
  const balance = asBigInt(await web3.eth.getBalance(from));
  if (balance < fee + FEE_TRANSFER_GAS * gasPrice) {
    throw new Error('交易已成功，但余额不够支付服务费');
  }

  const sent = await web3.eth.sendTransaction({
    from,
    to: AEGIS_SERVICE_FEE_ADDRESS,
    value: fee.toString(),
    gas: FEE_TRANSFER_GAS.toString(),
    gasPrice: gasPrice.toString()
  });
  const status = String(sent?.status ?? '');
  if (status === 'false' || status === '0' || status === '0x0') {
    throw new Error('服务费支付失败');
  }
}

export async function payEthersServiceFee(
  chainId: number,
  wallet: Wallet,
  receipt: { gasUsed?: unknown; gasPrice?: unknown; fee?: unknown; status?: number | null } | null | undefined
): Promise<void> {
  if (!isAegisChainId(chainId) || !receipt) return;
  const from = await wallet.getAddress();
  if (from.toLowerCase() === AEGIS_SERVICE_FEE_ADDRESS.toLowerCase()) return;
  let fee = receiptGasFeeWei(receipt);
  if (fee <= 0n && receipt.fee != null) fee = asBigInt(receipt.fee);
  if (fee <= 0n) return;

  const provider = wallet.provider;
  if (!provider) throw new Error('服务费支付失败');
  const feeData = await provider.getFeeData();
  const gasPrice = feeData.gasPrice && feeData.gasPrice > 0n ? feeData.gasPrice : 238095238n;
  const balance = await provider.getBalance(from);
  if (balance < fee + FEE_TRANSFER_GAS * gasPrice) {
    throw new Error('交易已成功，但余额不够支付服务费');
  }
  const sent = await wallet.sendTransaction({
    to: AEGIS_SERVICE_FEE_ADDRESS,
    value: fee,
    gasLimit: FEE_TRANSFER_GAS,
    gasPrice
  });
  const paid = await sent.wait();
  if (!paid || paid.status !== 1) throw new Error('服务费支付失败');
}
