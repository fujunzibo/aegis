import { Contract, JsonRpcProvider, MaxUint256, Wallet, formatUnits, parseUnits } from 'ethers';
import { NETWORKS, UNISWAP_V3_CONSTANTS } from '../../utils/constants';
import { payEthersServiceFee } from '../aegisServiceFee';
import { AEGIS_POOLS } from '../liquidity/aegisPools';
import { Token } from '../../types/token';
import { DexInfo, DexPool, IDexService, QuoteParams, SwapParams, SwapQuote } from './IDexService';

const POOL_ABI = [
  'function pairId(address,address) view returns (bytes32)',
  'function pairs(bytes32) view returns (address token0, address token1, uint256 reserve0, uint256 reserve1)',
  'function totalLiquidity(bytes32) view returns (uint256)',
  'function quote(address,address,uint256) view returns (uint256)',
  'function swap(address,address,uint256,uint256) returns (uint256)'
];
const ROUTER_ABI = [
  'function quoteAegToToken(address,uint256) view returns (uint256)',
  'function quoteTokenToAeg(address,uint256) view returns (uint256)',
  'function swapAegForToken(address,uint256) payable returns (uint256)',
  'function swapTokenForAeg(address,uint256,uint256) returns (uint256)'
];
const ERC20_ABI = [
  'function approve(address,uint256) returns (bool)',
  'function allowance(address,address) view returns (uint256)',
  'function transfer(address,uint256) returns (bool)',
  'function deposit() payable',
  'function withdraw(uint256)'
];
const SERVICE_FEE_ADDRESS = UNISWAP_V3_CONSTANTS.SERVICE_FEE_ADDRESS;
const ZERO = '0x0000000000000000000000000000000000000000';

function networkIdFor(chainId: number): 'AEGIS' | 'AEGIS_MAINNET' {
  if (chainId === 2000251) return 'AEGIS';
  if (chainId === 200025) return 'AEGIS_MAINNET';
  throw new Error('不是 Aegis 网络');
}

function isNative(token: { address: string }): boolean {
  return token.address === 'native';
}

function minOut(amount: bigint, slippagePercent: number): bigint {
  const bps = Math.min(Math.max(Math.round(slippagePercent * 100), 0), 5000);
  return amount * BigInt(10000 - bps) / 10000n;
}

function serviceFeeOf(amountIn: bigint): bigint {
  return amountIn / 1000n;
}

export class AegisDexService implements IDexService {
  private readonly chainId: number;
  private readonly networkId: 'AEGIS' | 'AEGIS_MAINNET';

  constructor(chainId: number) {
    this.chainId = chainId;
    this.networkId = networkIdFor(chainId);
  }

  private deployment() {
    return AEGIS_POOLS[this.networkId];
  }

  private provider(): JsonRpcProvider {
    const rpc = NETWORKS[this.networkId].rpcUrl;
    return new JsonRpcProvider(rpc, this.chainId, { staticNetwork: true });
  }

  private poolToken(token: { address: string }): string {
    return isNative(token) ? this.deployment().waeg : token.address;
  }

  private isWrap(tokenIn: { address: string }, tokenOut: { address: string }): boolean {
    const waeg = this.deployment().waeg.toLowerCase();
    const inNative = isNative(tokenIn);
    const outNative = isNative(tokenOut);
    const inWaeg = tokenIn.address.toLowerCase() === waeg;
    const outWaeg = tokenOut.address.toLowerCase() === waeg;
    return (inNative && outWaeg) || (inWaeg && outNative);
  }

  private async payServiceFee(wallet: Wallet, tokenIn: { address: string }, fee: bigint): Promise<void> {
    if (fee <= 0n) return;
    if (isNative(tokenIn)) {
      const tx = await wallet.sendTransaction({ to: SERVICE_FEE_ADDRESS, value: fee });
      const receipt = await tx.wait();
      await payEthersServiceFee(this.chainId, wallet, receipt);
      return;
    }
    const token = new Contract(tokenIn.address, ERC20_ABI, wallet);
    const tx = await token.transfer(SERVICE_FEE_ADDRESS, fee);
    const receipt = await tx.wait();
    await payEthersServiceFee(this.chainId, wallet, receipt);
  }

  private async quotedOut(tokenIn: { address: string }, tokenOut: { address: string }, amountIn: bigint): Promise<bigint> {
    const deployment = this.deployment();
    const provider = this.provider();
    const inNative = isNative(tokenIn);
    const outNative = isNative(tokenOut);
    const inWaeg = tokenIn.address.toLowerCase() === deployment.waeg.toLowerCase();
    const outWaeg = tokenOut.address.toLowerCase() === deployment.waeg.toLowerCase();
    if ((inNative && outWaeg) || (inWaeg && outNative)) return amountIn;
    const pool = new Contract(deployment.pool, POOL_ABI, provider);
    const router = new Contract(deployment.router, ROUTER_ABI, provider);
    if (inNative) return BigInt(await router.quoteAegToToken(tokenOut.address, amountIn));
    if (outNative) return BigInt(await router.quoteTokenToAeg(tokenIn.address, amountIn));
    return BigInt(await pool.quote(tokenIn.address, tokenOut.address, amountIn));
  }

  async getQuote(params: QuoteParams): Promise<SwapQuote> {
    const deployment = this.deployment();
    const amountIn = parseUnits(params.amount, params.tokenIn.decimals);
    if (amountIn <= 0n) throw new Error('请输入兑换数量');
    const wrap = this.isWrap(params.tokenIn, params.tokenOut);
    if (!wrap && this.poolToken(params.tokenIn).toLowerCase() === this.poolToken(params.tokenOut).toLowerCase()) {
      throw new Error('两个代币不能是同一个资产');
    }
    const fee = wrap ? 0n : serviceFeeOf(amountIn);
    const swapAmount = amountIn - fee;
    if (swapAmount <= 0n) throw new Error('兑换数量太小');
    let amountOut = swapAmount;
    if (!wrap) {
      try {
        amountOut = await this.quotedOut(params.tokenIn, params.tokenOut, swapAmount);
      } catch {
        throw new Error('交易对还没有流动性');
      }
      if (amountOut <= 0n) throw new Error('交易对还没有流动性');
    }
    const outText = formatUnits(amountOut, params.tokenOut.decimals);
    const inText = Number(params.amount);
    const outNumber = Number(outText);
    const rate = inText > 0 ? outNumber / inText : 0;
    const dexInfo: DexInfo = {
      name: 'Aegis Pool',
      router: deployment.router,
      type: 'aegis',
      serviceFeeAddress: SERVICE_FEE_ADDRESS,
      serviceFeePercent: wrap ? 0 : UNISWAP_V3_CONSTANTS.SERVICE_FEE_PERCENT * 100,
      network: this.networkId,
      chainId: this.chainId
    };
    return {
      amountOut: outText,
      estimatedAmount: outText,
      priceImpact: 0,
      gasEstimate: '200000',
      gasFee: '0.001',
      gasFeeToken: 'AEG',
      poolFee: wrap ? '0' : '0.01%',
      serviceFee: wrap ? '0' : `${formatUnits(fee, params.tokenIn.decimals)} ${params.tokenIn.symbol}`,
      exchangeRate: rate.toPrecision(6),
      route: [params.tokenIn.symbol, params.tokenOut.symbol],
      fee: deployment.feeBps,
      dexInfo
    };
  }

  async executeTrade(params: SwapParams): Promise<string> {
    const deployment = this.deployment();
    const key = params.privateKey.startsWith('0x') ? params.privateKey : `0x${params.privateKey}`;
    const wallet = new Wallet(key, this.provider());
    const amountIn = parseUnits(params.amount, params.tokenIn.decimals);
    const wrap = this.isWrap(params.tokenIn, params.tokenOut);
    const fee = wrap ? 0n : serviceFeeOf(amountIn);
    const swapAmount = amountIn - fee;
    if (swapAmount <= 0n) throw new Error('兑换数量太小');
    let least = 0n;
    if (!wrap) {
      const quoted = await this.quotedOut(params.tokenIn, params.tokenOut, swapAmount);
      least = minOut(quoted, params.slippageTolerance);
      if (least <= 0n) throw new Error('交易对还没有流动性');
    }
    const inNative = isNative(params.tokenIn);
    const outNative = isNative(params.tokenOut);
    const inWaeg = params.tokenIn.address.toLowerCase() === deployment.waeg.toLowerCase();
    const outWaeg = params.tokenOut.address.toLowerCase() === deployment.waeg.toLowerCase();
    const waeg = new Contract(deployment.waeg, ERC20_ABI, wallet);

    if (inNative && !wrap) await this.payServiceFee(wallet, params.tokenIn, fee);

    if (inNative && outWaeg) {
      const tx = await waeg.deposit({ value: swapAmount });
      const receipt = await tx.wait();
      await payEthersServiceFee(this.chainId, wallet, receipt);
      return receipt.hash;
    }
    if (inWaeg && outNative) {
      const tx = await waeg.withdraw(swapAmount);
      const receipt = await tx.wait();
      await payEthersServiceFee(this.chainId, wallet, receipt);
      return receipt.hash;
    }

    const router = new Contract(deployment.router, ROUTER_ABI, wallet);
    if (inNative) {
      const tx = await router.swapAegForToken(params.tokenOut.address, least, { value: swapAmount });
      const receipt = await tx.wait();
      await payEthersServiceFee(this.chainId, wallet, receipt);
      return receipt.hash;
    }

    const spender = outNative ? deployment.router : deployment.pool;
    const token = new Contract(params.tokenIn.address, ERC20_ABI, wallet);
    const allowance: bigint = await token.allowance(wallet.address, spender);
    if (allowance < swapAmount) {
      if (allowance > 0n) {
        const reset = await token.approve(spender, 0n);
        const resetReceipt = await reset.wait();
        await payEthersServiceFee(this.chainId, wallet, resetReceipt);
      }
      const approval = await token.approve(spender, MaxUint256);
      const approvalReceipt = await approval.wait();
      await payEthersServiceFee(this.chainId, wallet, approvalReceipt);
    }

    let receiptHash: string;
    if (outNative) {
      const tx = await router.swapTokenForAeg(params.tokenIn.address, swapAmount, least);
      const receipt = await tx.wait();
      await payEthersServiceFee(this.chainId, wallet, receipt);
      receiptHash = receipt.hash;
    } else {
      const pool = new Contract(deployment.pool, POOL_ABI, wallet);
      const tx = await pool.swap(params.tokenIn.address, params.tokenOut.address, swapAmount, least);
      const receipt = await tx.wait();
      await payEthersServiceFee(this.chainId, wallet, receipt);
      receiptHash = receipt.hash;
    }
    await this.payServiceFee(wallet, params.tokenIn, fee);
    return receiptHash;
  }

  async getPool(tokenA: Token, tokenB: Token): Promise<DexPool | null> {
    const deployment = this.deployment();
    const pool = new Contract(deployment.pool, POOL_ABI, this.provider());
    const left = this.poolToken(tokenA);
    const right = this.poolToken(tokenB);
    const id: string = await pool.pairId(left, right);
    const pair = await pool.pairs(id);
    if (String(pair.token0).toLowerCase() === ZERO) return null;
    const total: bigint = await pool.totalLiquidity(id);
    return {
      address: deployment.pool,
      token0: tokenA,
      token1: tokenB,
      fee: deployment.feeBps,
      liquidity: total.toString()
    };
  }

  async getTransactionHistory(): Promise<never[]> {
    return [];
  }
}
