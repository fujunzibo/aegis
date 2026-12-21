import { Contract, JsonRpcProvider, MaxUint256, Wallet, getAddress, parseUnits, formatUnits } from 'ethers';
import { TOKENS } from '../../configs/tokens';
import { findNetwork } from '../customNetworks';
import { AEGIS_POOLS } from './aegisPools';

export interface PoolToken {
  symbol: string;
  name: string;
  address: string;
  decimals: number;
}

export interface LiquidityQuote {
  poolExists: boolean;
  priceLabel: string;
  shareLabel: string;
  amountA?: string;
  amountB?: string;
  amountARaw?: bigint;
  amountBRaw?: bigint;
}

export interface LiquidityPosition {
  id: string;
  label: string;
  detail: string;
  kind: 'v2' | 'v3' | 'aegis';
  tokenId?: bigint;
  liquidity: bigint;
  tokenA: PoolToken;
  tokenB: PoolToken;
  fee?: number;
}

const ZERO = '0x0000000000000000000000000000000000000000';
const MAX_UINT128 = (2n ** 128n) - 1n;
const FACTORY_V3 = '0x1F98431c8aD98523631AE4a59f267346ea31F984';
const NPM = '0xC36442b4a4522E871399CD717aBDD847Ab11FE88';
const MIN_TICK = -887272;
const MAX_TICK = 887272;

const RPC_FALLBACK: Record<string, string> = {
  ETHEREUM: 'https://eth.llamarpc.com',
  OPTIMISM: 'https://mainnet.optimism.io',
  POLYGON: 'https://polygon-rpc.com',
  ARBITRUM: 'https://arb1.arbitrum.io/rpc',
  BSC: 'https://bsc-dataseed.binance.org',
  BASE: 'https://mainnet.base.org',
  AEGIS: 'https://rpc-testnet.aegscan.com',
  AEGIS_MAINNET: 'https://rpc.aegscan.com'
};

type Venue =
  | { kind: 'v2'; router: string; factory: string; wrapped: string }
  | { kind: 'v3'; npm: string; factory: string; wrapped: string; fees: number[] }
  | { kind: 'aegis'; pool: string; router: string; wrapped: string; feeBps: number };

const VENUES: Record<string, Venue> = {
  ETHEREUM: { kind: 'v3', npm: NPM, factory: FACTORY_V3, wrapped: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', fees: [500, 3000, 10000] },
  OPTIMISM: { kind: 'v3', npm: NPM, factory: FACTORY_V3, wrapped: '0x4200000000000000000000000000000000000006', fees: [500, 3000, 10000] },
  ARBITRUM: { kind: 'v3', npm: NPM, factory: FACTORY_V3, wrapped: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1', fees: [500, 3000, 10000] },
  POLYGON: { kind: 'v3', npm: NPM, factory: FACTORY_V3, wrapped: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270', fees: [500, 3000, 10000] },
  BASE: { kind: 'v3', npm: '0x03a520b32C04BF3bEEf7BEb72E919cf822Ed34f1', factory: '0x33128a8fC17869897dcE68Ed026d694621f6FDfD', wrapped: '0x4200000000000000000000000000000000000006', fees: [500, 3000, 10000] },
  BSC: { kind: 'v2', router: '0x10ED43C718714eb63d5aA57B78B54704E256024E', factory: '0xcA143Ce0Fe65960E6Aa4D42C8d3cE161c2B6604F', wrapped: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c' },
  AEGIS: { kind: 'aegis', pool: AEGIS_POOLS.AEGIS.pool, router: AEGIS_POOLS.AEGIS.router, wrapped: AEGIS_POOLS.AEGIS.waeg, feeBps: AEGIS_POOLS.AEGIS.feeBps },
  AEGIS_MAINNET: { kind: 'aegis', pool: AEGIS_POOLS.AEGIS_MAINNET.pool, router: AEGIS_POOLS.AEGIS_MAINNET.router, wrapped: AEGIS_POOLS.AEGIS_MAINNET.waeg, feeBps: AEGIS_POOLS.AEGIS_MAINNET.feeBps }
};

const ERC20_ABI = [
  'function approve(address spender, uint256 amount)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function balanceOf(address owner) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)'
];

const V2_FACTORY_ABI = ['function getPair(address,address) view returns (address)'];
const V2_PAIR_ABI = [
  'function getReserves() view returns (uint112,uint112,uint32)',
  'function token0() view returns (address)',
  'function totalSupply() view returns (uint256)',
  'function balanceOf(address) view returns (uint256)',
  'function approve(address,uint256)',
  'function allowance(address,address) view returns (uint256)'
];
const V2_ROUTER_ABI = [
  'function addLiquidity(address,address,uint256,uint256,uint256,uint256,address,uint256) returns (uint256,uint256,uint256)',
  'function addLiquidityETH(address,uint256,uint256,uint256,address,uint256) payable returns (uint256,uint256,uint256)',
  'function removeLiquidity(address,address,uint256,uint256,uint256,address,uint256) returns (uint256,uint256)',
  'function removeLiquidityETH(address,uint256,uint256,uint256,address,uint256) returns (uint256,uint256)'
];
const V3_FACTORY_ABI = ['function getPool(address,address,uint24) view returns (address)'];
const V3_POOL_ABI = [
  'function slot0() view returns (uint160 sqrtPriceX96,int24 tick,uint16,uint16,uint16,uint8,bool)',
  'function liquidity() view returns (uint128)',
  'function token0() view returns (address)'
];
const AEGIS_POOL_ABI = [
  'function pairId(address,address) view returns (bytes32)',
  'function pairs(bytes32) view returns (address token0, address token1, uint256 reserve0, uint256 reserve1)',
  'function totalLiquidity(bytes32) view returns (uint256)',
  'function liquidityOf(bytes32,address) view returns (uint256)',
  'function createPair(address,address) returns (bytes32)',
  'function addLiquidity(address,address,uint256,uint256,uint256) returns (uint256 minted, uint256 usedA, uint256 usedB)',
  'function removeLiquidity(address,address,uint256,uint256,uint256) returns (uint256 amtA, uint256 amtB)',
  'function quote(address,address,uint256) view returns (uint256)',
  'function swap(address,address,uint256,uint256) returns (uint256)'
];
const WAEG_ABI = [
  'function deposit() payable',
  'function withdraw(uint256)',
  'function balanceOf(address) view returns (uint256)'
];
const NPM_ABI = [
  'function createAndInitializePoolIfNecessary(address token0, address token1, uint24 fee, uint160 sqrtPriceX96) payable returns (address pool)',
  'function mint((address token0,address token1,uint24 fee,int24 tickLower,int24 tickUpper,uint256 amount0Desired,uint256 amount1Desired,uint256 amount0Min,uint256 amount1Min,address recipient,uint256 deadline)) payable returns (uint256 tokenId, uint128 liquidity, uint256 amount0, uint256 amount1)',
  'function balanceOf(address owner) view returns (uint256)',
  'function tokenOfOwnerByIndex(address owner, uint256 index) view returns (uint256)',
  'function positions(uint256 tokenId) view returns (uint96 nonce,address operator,address token0,address token1,uint24 fee,int24 tickLower,int24 tickUpper,uint128 liquidity,uint256 feeGrowthInside0LastX128,uint256 feeGrowthInside1LastX128,uint128 tokensOwed0,uint128 tokensOwed1)',
  'function decreaseLiquidity((uint256 tokenId,uint128 liquidity,uint256 amount0Min,uint256 amount1Min,uint256 deadline)) payable returns (uint256 amount0, uint256 amount1)',
  'function collect((uint256 tokenId,address recipient,uint128 amount0Max,uint128 amount1Max)) payable returns (uint256 amount0, uint256 amount1)'
];

export function supportedLiquidityNetworks(): string[] {
  return [...Object.keys(VENUES), 'BITCOIN', 'SOLANA'];
}

export function hasLiquidityVenue(networkId: string): boolean {
  return Boolean(VENUES[networkId]);
}

export function liquidityFees(networkId: string): number[] {
  const venue = VENUES[networkId];
  return venue && venue.kind === 'v3' ? venue.fees : [];
}

export function liquidityFeeNote(networkId: string): string {
  const venue = VENUES[networkId];
  if (!venue || venue.kind !== 'aegis') return '';
  return `${venue.feeBps / 100}%`;
}

export function tokensForNetwork(networkId: string): PoolToken[] {
  return Object.values(TOKENS)
    .filter((token) => token.network === networkId && token.address)
    .map((token) => ({
      symbol: token.symbol,
      name: token.name,
      address: token.address,
      decimals: token.decimals
    }));
}

export function isNativeToken(token: PoolToken): boolean {
  return token.address === 'native' || token.address.toLowerCase() === '0x0000000000000000000000000000000000001010';
}

export function feeLabel(fee: number): string {
  return `${fee / 10000}%`;
}

function venueOf(networkId: string): Venue {
  const venue = VENUES[networkId];
  if (!venue) throw new Error('当前网络还没有可添加流动性的交易池');
  return venue;
}

function providerFor(networkId: string): JsonRpcProvider {
  const raw = findNetwork(networkId)?.rpcUrl;
  const configured = typeof raw === 'string' ? raw.trim() : '';
  const rpc = configured && !configured.includes('publicnode.com') ? configured : RPC_FALLBACK[networkId];
  if (!rpc) throw new Error('当前网络没有可用的节点');
  return new JsonRpcProvider(rpc);
}

function signerFor(networkId: string, privateKey: string): Wallet {
  const key = privateKey.startsWith('0x') ? privateKey : `0x${privateKey}`;
  return new Wallet(key, providerFor(networkId));
}

function poolToken(token: PoolToken, venue: Venue): string {
  return isNativeToken(token) ? getAddress(venue.wrapped) : getAddress(token.address);
}

function sameAsset(a: PoolToken, b: PoolToken, venue: Venue): boolean {
  return poolToken(a, venue).toLowerCase() === poolToken(b, venue).toLowerCase();
}

function isqrt(value: bigint): bigint {
  if (value < 2n) return value;
  let x = value;
  let y = (x + 1n) / 2n;
  while (y < x) {
    x = y;
    y = (x + value / x) / 2n;
  }
  return x;
}

async function readAegisPair(pool: Contract, tokenA: string, tokenB: string): Promise<{ id: string; token0: string; reserve0: bigint; reserve1: bigint; exists: boolean }> {
  const id: string = await pool.pairId(tokenA, tokenB);
  const pair = await pool.pairs(id);
  const token0 = String(pair.token0);
  return {
    id,
    token0,
    reserve0: BigInt(pair.reserve0),
    reserve1: BigInt(pair.reserve1),
    exists: token0.toLowerCase() !== ZERO
  };
}

function applySlippage(amount: bigint, bps: number): bigint {
  const slip = Math.min(Math.max(bps, 0), 5000);
  return amount * BigInt(10000 - slip) / 10000n;
}

function deadline(): number {
  return Math.floor(Date.now() / 1000) + 20 * 60;
}

function tickSpacing(fee: number): number {
  if (fee === 100) return 1;
  if (fee === 500) return 10;
  if (fee === 3000) return 60;
  if (fee === 10000) return 200;
  return 60;
}

function fullRange(fee: number): { lower: number; upper: number } {
  const spacing = tickSpacing(fee);
  return {
    lower: Math.ceil(MIN_TICK / spacing) * spacing,
    upper: Math.floor(MAX_TICK / spacing) * spacing
  };
}

function sortTokens(a: string, b: string): [string, string] {
  return a.toLowerCase() < b.toLowerCase() ? [a, b] : [b, a];
}

async function ensureAllowance(tokenAddress: string, owner: Wallet, spender: string, needed: bigint): Promise<void> {
  const token = new Contract(tokenAddress, ERC20_ABI, owner);
  const allowance: bigint = await token.allowance(owner.address, spender);
  if (allowance >= needed) return;
  if (allowance > 0n) {
    const reset = await token.approve(spender, 0n);
    await reset.wait();
  }
  const tx = await token.approve(spender, MaxUint256);
  await tx.wait();
}

export async function readTokenBalance(networkId: string, token: PoolToken, owner: string): Promise<string> {
  const provider = providerFor(networkId);
  if (isNativeToken(token)) {
    return formatUnits(await provider.getBalance(owner), token.decimals);
  }
  const contract = new Contract(getAddress(token.address), ERC20_ABI, provider);
  const balance: bigint = await contract.balanceOf(owner);
  return formatUnits(balance, token.decimals);
}

export async function quoteAdd(input: {
  networkId: string;
  tokenA: PoolToken;
  tokenB: PoolToken;
  amountA?: string;
  amountB?: string;
  fee: number;
}): Promise<LiquidityQuote> {
  const venue = venueOf(input.networkId);
  if (sameAsset(input.tokenA, input.tokenB, venue)) {
    throw new Error('两个代币不能是同一个资产');
  }
  const provider = providerFor(input.networkId);
  const addressA = poolToken(input.tokenA, venue);
  const addressB = poolToken(input.tokenB, venue);
  const rawA = input.amountA ? parseUnits(input.amountA, input.tokenA.decimals) : undefined;
  const rawB = input.amountB ? parseUnits(input.amountB, input.tokenB.decimals) : undefined;

  if (venue.kind === 'aegis') {
    const pool = new Contract(venue.pool, AEGIS_POOL_ABI, provider);
    const pair = await readAegisPair(pool, addressA, addressB);
    if (!pair.exists || pair.reserve0 === 0n || pair.reserve1 === 0n) {
      return { poolExists: false, priceLabel: '', shareLabel: '', amountARaw: rawA, amountBRaw: rawB };
    }
    const aIs0 = pair.token0.toLowerCase() === addressA.toLowerCase();
    const reserveA = aIs0 ? pair.reserve0 : pair.reserve1;
    const reserveB = aIs0 ? pair.reserve1 : pair.reserve0;
    let nextA = rawA;
    let nextB = rawB;
    if (rawA && !rawB) nextB = rawA * reserveB / reserveA;
    if (rawB && !rawA) nextA = rawB * reserveA / reserveB;
    const price = Number(formatUnits(reserveB, input.tokenB.decimals)) / Number(formatUnits(reserveA, input.tokenA.decimals));
    const total: bigint = await pool.totalLiquidity(pair.id);
    let share = '';
    if (nextA && nextB && total > 0n) {
      const minted = nextA * total / reserveA < nextB * total / reserveB ? nextA * total / reserveA : nextB * total / reserveB;
      share = `${(Number(minted) / Number(total + minted) * 100).toFixed(4)}%`;
    }
    return {
      poolExists: true,
      priceLabel: `1 ${input.tokenA.symbol} = ${price.toPrecision(6)} ${input.tokenB.symbol}`,
      shareLabel: share,
      amountA: nextA !== undefined ? formatUnits(nextA, input.tokenA.decimals) : undefined,
      amountB: nextB !== undefined ? formatUnits(nextB, input.tokenB.decimals) : undefined,
      amountARaw: nextA,
      amountBRaw: nextB
    };
  }

  if (venue.kind === 'v2') {
    const factory = new Contract(venue.factory, V2_FACTORY_ABI, provider);
    const pairAddress: string = await factory.getPair(addressA, addressB);
    if (!pairAddress || pairAddress === ZERO) {
      return { poolExists: false, priceLabel: '', shareLabel: '', amountARaw: rawA, amountBRaw: rawB };
    }
    const pair = new Contract(pairAddress, V2_PAIR_ABI, provider);
    const [reserve0, reserve1] = await pair.getReserves() as [bigint, bigint, number];
    const token0: string = await pair.token0();
    const aIs0 = token0.toLowerCase() === addressA.toLowerCase();
    const reserveA = aIs0 ? reserve0 : reserve1;
    const reserveB = aIs0 ? reserve1 : reserve0;
    if (reserveA === 0n || reserveB === 0n) {
      return { poolExists: false, priceLabel: '', shareLabel: '', amountARaw: rawA, amountBRaw: rawB };
    }
    let nextA = rawA;
    let nextB = rawB;
    if (rawA && !rawB) nextB = rawA * reserveB / reserveA;
    if (rawB && !rawA) nextA = rawB * reserveA / reserveB;
    const price = Number(formatUnits(reserveB, input.tokenB.decimals)) / Number(formatUnits(reserveA, input.tokenA.decimals));
    const total: bigint = await pair.totalSupply();
    let share = '';
    if (nextA && nextB && total > 0n) {
      const minted = nextA * total / reserveA < nextB * total / reserveB ? nextA * total / reserveA : nextB * total / reserveB;
      const pct = Number(minted) / Number(total + minted) * 100;
      share = `${pct.toFixed(4)}%`;
    }
    return {
      poolExists: true,
      priceLabel: `1 ${input.tokenA.symbol} = ${price.toPrecision(6)} ${input.tokenB.symbol}`,
      shareLabel: share,
      amountA: nextA !== undefined ? formatUnits(nextA, input.tokenA.decimals) : undefined,
      amountB: nextB !== undefined ? formatUnits(nextB, input.tokenB.decimals) : undefined,
      amountARaw: nextA,
      amountBRaw: nextB
    };
  }

  const [token0, token1] = sortTokens(addressA, addressB);
  const factory = new Contract(venue.factory, V3_FACTORY_ABI, provider);
  const poolAddress: string = await factory.getPool(token0, token1, input.fee);
  if (!poolAddress || poolAddress === ZERO) {
    return { poolExists: false, priceLabel: '', shareLabel: '', amountARaw: rawA, amountBRaw: rawB };
  }
  const pool = new Contract(poolAddress, V3_POOL_ABI, provider);
  const slot0 = await pool.slot0();
  const sqrtPrice: bigint = slot0[0];
  if (sqrtPrice === 0n) {
    return { poolExists: false, priceLabel: '', shareLabel: '', amountARaw: rawA, amountBRaw: rawB };
  }
  const aIs0 = token0.toLowerCase() === addressA.toLowerCase();
  const ratioX192 = sqrtPrice * sqrtPrice;
  const q192 = 2n ** 192n;
  let nextA = rawA;
  let nextB = rawB;
  if (rawA && !rawB) {
    nextB = aIs0 ? rawA * ratioX192 / q192 : rawA * q192 / ratioX192;
  }
  if (rawB && !rawA) {
    nextA = aIs0 ? rawB * q192 / ratioX192 : rawB * ratioX192 / q192;
  }
  const one = parseUnits('1', input.tokenA.decimals);
  const oneOther = aIs0 ? one * ratioX192 / q192 : one * q192 / ratioX192;
  const price = Number(formatUnits(oneOther, input.tokenB.decimals));
  return {
    poolExists: true,
    priceLabel: `1 ${input.tokenA.symbol} = ${price.toPrecision(6)} ${input.tokenB.symbol}`,
    shareLabel: '',
    amountA: nextA !== undefined ? formatUnits(nextA, input.tokenA.decimals) : undefined,
    amountB: nextB !== undefined ? formatUnits(nextB, input.tokenB.decimals) : undefined,
    amountARaw: nextA,
    amountBRaw: nextB
  };
}

export async function addLiquidity(input: {
  networkId: string;
  privateKey: string;
  tokenA: PoolToken;
  tokenB: PoolToken;
  amountA: string;
  amountB: string;
  fee: number;
  slippageBps: number;
}): Promise<string> {
  const venue = venueOf(input.networkId);
  if (sameAsset(input.tokenA, input.tokenB, venue)) throw new Error('两个代币不能是同一个资产');
  const wallet = signerFor(input.networkId, input.privateKey);
  const rawA = parseUnits(input.amountA, input.tokenA.decimals);
  const rawB = parseUnits(input.amountB, input.tokenB.decimals);
  if (rawA === 0n || rawB === 0n) throw new Error('请输入两边的数量');
  const addressA = poolToken(input.tokenA, venue);
  const addressB = poolToken(input.tokenB, venue);
  const nativeA = isNativeToken(input.tokenA);
  const nativeB = isNativeToken(input.tokenB);
  const minA = applySlippage(rawA, input.slippageBps);
  const minB = applySlippage(rawB, input.slippageBps);
  const until = deadline();

  if (venue.kind === 'aegis') {
    const pool = new Contract(venue.pool, AEGIS_POOL_ABI, wallet);
    const waeg = new Contract(venue.wrapped, WAEG_ABI, wallet);
    let pair = await readAegisPair(pool, addressA, addressB);
    if (!pair.exists) {
      const created = await pool.createPair(addressA, addressB);
      await created.wait();
      pair = await readAegisPair(pool, addressA, addressB);
    }
    let sendA = rawA;
    let sendB = rawB;
    if (pair.reserve0 > 0n && pair.reserve1 > 0n) {
      const aIs0 = pair.token0.toLowerCase() === addressA.toLowerCase();
      const reserveA = aIs0 ? pair.reserve0 : pair.reserve1;
      const reserveB = aIs0 ? pair.reserve1 : pair.reserve0;
      const optimalB = rawA * reserveB / reserveA;
      if (optimalB <= rawB) sendB = optimalB;
      else sendA = rawB * reserveA / reserveB;
    }
    if (nativeA) {
      const deposit = await waeg.deposit({ value: sendA });
      await deposit.wait();
    }
    if (nativeB) {
      const deposit = await waeg.deposit({ value: sendB });
      await deposit.wait();
    }
    await ensureAllowance(addressA, wallet, venue.pool, sendA);
    await ensureAllowance(addressB, wallet, venue.pool, sendB);
    const preview = await pool.addLiquidity.staticCall(addressA, addressB, rawA, rawB, 0n);
    const tx = await pool.addLiquidity(addressA, addressB, rawA, rawB, applySlippage(BigInt(preview.minted), input.slippageBps));
    const receipt = await tx.wait();
    return receipt.hash;
  }

  if (venue.kind === 'v2') {
    const router = new Contract(venue.router, V2_ROUTER_ABI, wallet);
    if (nativeA || nativeB) {
      const token = nativeA ? input.tokenB : input.tokenA;
      const tokenAddress = nativeA ? addressB : addressA;
      const amountToken = nativeA ? rawB : rawA;
      const amountEth = nativeA ? rawA : rawB;
      const minToken = nativeA ? minB : minA;
      const minEth = nativeA ? minA : minB;
      await ensureAllowance(tokenAddress, wallet, venue.router, amountToken);
      const tx = await router.addLiquidityETH(tokenAddress, amountToken, minToken, minEth, wallet.address, until, { value: amountEth });
      const receipt = await tx.wait();
      return receipt.hash;
    }
    await ensureAllowance(addressA, wallet, venue.router, rawA);
    await ensureAllowance(addressB, wallet, venue.router, rawB);
    const tx = await router.addLiquidity(addressA, addressB, rawA, rawB, minA, minB, wallet.address, until);
    const receipt = await tx.wait();
    return receipt.hash;
  }

  const [token0, token1] = sortTokens(addressA, addressB);
  const aIs0 = token0.toLowerCase() === addressA.toLowerCase();
  const amount0 = aIs0 ? rawA : rawB;
  const amount1 = aIs0 ? rawB : rawA;
  const min0 = aIs0 ? minA : minB;
  const min1 = aIs0 ? minB : minA;
  const value = (nativeA ? rawA : 0n) + (nativeB ? rawB : 0n);
  const npm = new Contract(venue.npm, NPM_ABI, wallet);
  const factory = new Contract(venue.factory, V3_FACTORY_ABI, wallet);
  const existing: string = await factory.getPool(token0, token1, input.fee);
  if (!existing || existing === ZERO) {
    const sqrtPrice = isqrt((amount1 << 192n) / amount0);
    const created = await npm.createAndInitializePoolIfNecessary(token0, token1, input.fee, sqrtPrice);
    await created.wait();
  }
  if (!nativeA) await ensureAllowance(addressA, wallet, venue.npm, rawA);
  if (!nativeB) await ensureAllowance(addressB, wallet, venue.npm, rawB);
  const range = fullRange(input.fee);
  const tx = await npm.mint({
    token0,
    token1,
    fee: input.fee,
    tickLower: range.lower,
    tickUpper: range.upper,
    amount0Desired: amount0,
    amount1Desired: amount1,
    amount0Min: min0,
    amount1Min: min1,
    recipient: wallet.address,
    deadline: until
  }, { value });
  const receipt = await tx.wait();
  return receipt.hash;
}

async function tokenMeta(provider: JsonRpcProvider, address: string, networkId: string): Promise<PoolToken> {
  const known = tokensForNetwork(networkId).find((token) => {
    if (isNativeToken(token)) return false;
    return token.address.toLowerCase() === address.toLowerCase();
  });
  if (known) return known;
  const contract = new Contract(address, ERC20_ABI, provider);
  try {
    const [symbol, decimals] = await Promise.all([contract.symbol(), contract.decimals()]);
    return { symbol, name: symbol, address, decimals: Number(decimals) };
  } catch {
    return { symbol: `${address.slice(0, 6)}…`, name: address, address, decimals: 18 };
  }
}

export async function listPositions(networkId: string, owner: string, tokenA?: PoolToken, tokenB?: PoolToken): Promise<LiquidityPosition[]> {
  const venue = venueOf(networkId);
  const provider = providerFor(networkId);
  if (venue.kind === 'aegis') {
    if (!tokenA || !tokenB || sameAsset(tokenA, tokenB, venue)) return [];
    const pool = new Contract(venue.pool, AEGIS_POOL_ABI, provider);
    const addressA = poolToken(tokenA, venue);
    const addressB = poolToken(tokenB, venue);
    const pair = await readAegisPair(pool, addressA, addressB);
    if (!pair.exists) return [];
    const balance: bigint = await pool.liquidityOf(pair.id, owner);
    if (balance === 0n) return [];
    const total: bigint = await pool.totalLiquidity(pair.id);
    const share = total === 0n ? '0' : (Number(balance) / Number(total) * 100).toFixed(4);
    return [{
      id: pair.id,
      kind: 'aegis',
      label: `${tokenA.symbol} / ${tokenB.symbol}`,
      detail: `${share}%`,
      liquidity: balance,
      tokenA,
      tokenB
    }];
  }
  if (venue.kind === 'v2') {
    if (!tokenA || !tokenB) return [];
    if (sameAsset(tokenA, tokenB, venue)) return [];
    const factory = new Contract(venue.factory, V2_FACTORY_ABI, provider);
    const pairAddress: string = await factory.getPair(poolToken(tokenA, venue), poolToken(tokenB, venue));
    if (!pairAddress || pairAddress === ZERO) return [];
    const pair = new Contract(pairAddress, V2_PAIR_ABI, provider);
    const balance: bigint = await pair.balanceOf(owner);
    if (balance === 0n) return [];
    const total: bigint = await pair.totalSupply();
    const share = total === 0n ? '0' : (Number(balance) / Number(total) * 100).toFixed(4);
    return [{
      id: pairAddress,
      kind: 'v2',
      label: `${tokenA.symbol} / ${tokenB.symbol}`,
      detail: `${formatUnits(balance, 18)} LP · ${share}%`,
      liquidity: balance,
      tokenA,
      tokenB
    }];
  }

  const npm = new Contract(venue.npm, NPM_ABI, provider);
  const count: bigint = await npm.balanceOf(owner);
  const limit = count > 20n ? 20n : count;
  const positions: LiquidityPosition[] = [];
  for (let index = 0n; index < limit; index += 1n) {
    const tokenId: bigint = await npm.tokenOfOwnerByIndex(owner, index);
    const position = await npm.positions(tokenId);
    const liquidity: bigint = position[7];
    if (liquidity === 0n) continue;
    const token0 = await tokenMeta(provider, position[2], networkId);
    const token1 = await tokenMeta(provider, position[3], networkId);
    const positionFee = Number(position[4]);
    positions.push({
      id: tokenId.toString(),
      kind: 'v3',
      tokenId,
      label: `${token0.symbol} / ${token1.symbol}`,
      detail: `${feeLabel(positionFee)} · #${tokenId.toString()}`,
      liquidity,
      tokenA: token0,
      tokenB: token1,
      fee: positionFee
    });
  }
  return positions;
}

export async function previewRemove(input: {
  networkId: string;
  owner: string;
  position: LiquidityPosition;
  percent: number;
}): Promise<{ amountA: string; amountB: string; symbolA: string; symbolB: string }> {
  const venue = venueOf(input.networkId);
  const provider = providerFor(input.networkId);
  const portion = BigInt(Math.min(Math.max(input.percent, 1), 100));
  const liquidity = input.position.liquidity * portion / 100n;
  if (liquidity === 0n) throw new Error('取回数量太小');

  if (venue.kind === 'aegis') {
    const pool = new Contract(venue.pool, AEGIS_POOL_ABI, provider);
    const addressA = poolToken(input.position.tokenA, venue);
    const addressB = poolToken(input.position.tokenB, venue);
    const pair = await readAegisPair(pool, addressA, addressB);
    const total: bigint = await pool.totalLiquidity(pair.id);
    const aIs0 = pair.token0.toLowerCase() === addressA.toLowerCase();
    const out0 = pair.reserve0 * liquidity / total;
    const out1 = pair.reserve1 * liquidity / total;
    const outA = aIs0 ? out0 : out1;
    const outB = aIs0 ? out1 : out0;
    return {
      amountA: formatUnits(outA, input.position.tokenA.decimals),
      amountB: formatUnits(outB, input.position.tokenB.decimals),
      symbolA: input.position.tokenA.symbol,
      symbolB: input.position.tokenB.symbol
    };
  }

  if (venue.kind === 'v2') {
    const factory = new Contract(venue.factory, V2_FACTORY_ABI, provider);
    const pairAddress: string = await factory.getPair(poolToken(input.position.tokenA, venue), poolToken(input.position.tokenB, venue));
    const pair = new Contract(pairAddress, V2_PAIR_ABI, provider);
    const [reserve0, reserve1] = await pair.getReserves() as [bigint, bigint, number];
    const token0: string = await pair.token0();
    const total: bigint = await pair.totalSupply();
    const out0 = reserve0 * liquidity / total;
    const out1 = reserve1 * liquidity / total;
    const aIs0 = token0.toLowerCase() === poolToken(input.position.tokenA, venue).toLowerCase();
    const outA = aIs0 ? out0 : out1;
    const outB = aIs0 ? out1 : out0;
    return {
      amountA: formatUnits(outA, input.position.tokenA.decimals),
      amountB: formatUnits(outB, input.position.tokenB.decimals),
      symbolA: input.position.tokenA.symbol,
      symbolB: input.position.tokenB.symbol
    };
  }

  const npm = new Contract(venue.npm, NPM_ABI, provider);
  const until = deadline();
  const [amount0, amount1] = await npm.decreaseLiquidity.staticCall({
    tokenId: input.position.tokenId,
    liquidity,
    amount0Min: 0,
    amount1Min: 0,
    deadline: until
  }, { from: input.owner });
  const position = await npm.positions(input.position.tokenId);
  const token0: string = position[2];
  const aIs0 = token0.toLowerCase() === poolToken(input.position.tokenA, venue).toLowerCase();
  const outA = aIs0 ? amount0 : amount1;
  const outB = aIs0 ? amount1 : amount0;
  return {
    amountA: formatUnits(outA, input.position.tokenA.decimals),
    amountB: formatUnits(outB, input.position.tokenB.decimals),
    symbolA: input.position.tokenA.symbol,
    symbolB: input.position.tokenB.symbol
  };
}

export async function removeLiquidity(input: {
  networkId: string;
  privateKey: string;
  position: LiquidityPosition;
  percent: number;
  slippageBps: number;
}): Promise<string> {
  const venue = venueOf(input.networkId);
  const wallet = signerFor(input.networkId, input.privateKey);
  const portion = BigInt(Math.min(Math.max(input.percent, 1), 100));
  const liquidity = input.position.liquidity * portion / 100n;
  if (liquidity === 0n) throw new Error('取回数量太小');
  const until = deadline();

  if (venue.kind === 'aegis') {
    const pool = new Contract(venue.pool, AEGIS_POOL_ABI, wallet);
    const addressA = poolToken(input.position.tokenA, venue);
    const addressB = poolToken(input.position.tokenB, venue);
    const pair = await readAegisPair(pool, addressA, addressB);
    const total: bigint = await pool.totalLiquidity(pair.id);
    const aIs0 = pair.token0.toLowerCase() === addressA.toLowerCase();
    const reserveA = aIs0 ? pair.reserve0 : pair.reserve1;
    const reserveB = aIs0 ? pair.reserve1 : pair.reserve0;
    const minA = applySlippage(reserveA * liquidity / total, input.slippageBps);
    const minB = applySlippage(reserveB * liquidity / total, input.slippageBps);
    const native = isNativeToken(input.position.tokenA) || isNativeToken(input.position.tokenB);
    const waeg = new Contract(venue.wrapped, WAEG_ABI, wallet);
    const before: bigint = native ? await waeg.balanceOf(wallet.address) : 0n;
    const tx = await pool.removeLiquidity(addressA, addressB, liquidity, minA, minB);
    const receipt = await tx.wait();
    if (native) {
      const after: bigint = await waeg.balanceOf(wallet.address);
      if (after > before) {
        const unwrap = await waeg.withdraw(after - before);
        const unwrapReceipt = await unwrap.wait();
        return unwrapReceipt.hash;
      }
    }
    return receipt.hash;
  }

  if (venue.kind === 'v2') {
    const factory = new Contract(venue.factory, V2_FACTORY_ABI, wallet);
    const pairAddress: string = await factory.getPair(poolToken(input.position.tokenA, venue), poolToken(input.position.tokenB, venue));
    const pair = new Contract(pairAddress, V2_PAIR_ABI, wallet);
    const [reserve0, reserve1] = await pair.getReserves() as [bigint, bigint, number];
    const token0: string = await pair.token0();
    const total: bigint = await pair.totalSupply();
    const out0 = applySlippage(reserve0 * liquidity / total, input.slippageBps);
    const out1 = applySlippage(reserve1 * liquidity / total, input.slippageBps);
    await ensureAllowance(pairAddress, wallet, venue.router, liquidity);
    const router = new Contract(venue.router, V2_ROUTER_ABI, wallet);
    const nativeA = isNativeToken(input.position.tokenA);
    const nativeB = isNativeToken(input.position.tokenB);
    if (nativeA || nativeB) {
      const tokenAddress = nativeA ? poolToken(input.position.tokenB, venue) : poolToken(input.position.tokenA, venue);
      const tokenIs0 = token0.toLowerCase() === tokenAddress.toLowerCase();
      const tx = await router.removeLiquidityETH(
        tokenAddress,
        liquidity,
        tokenIs0 ? out0 : out1,
        tokenIs0 ? out1 : out0,
        wallet.address,
        until
      );
      const receipt = await tx.wait();
      return receipt.hash;
    }
    const tx = await router.removeLiquidity(
      poolToken(input.position.tokenA, venue),
      poolToken(input.position.tokenB, venue),
      liquidity,
      token0.toLowerCase() === poolToken(input.position.tokenA, venue).toLowerCase() ? out0 : out1,
      token0.toLowerCase() === poolToken(input.position.tokenA, venue).toLowerCase() ? out1 : out0,
      wallet.address,
      until
    );
    const receipt = await tx.wait();
    return receipt.hash;
  }

  const npm = new Contract(venue.npm, NPM_ABI, wallet);
  const preview = await npm.decreaseLiquidity.staticCall({
    tokenId: input.position.tokenId,
    liquidity,
    amount0Min: 0,
    amount1Min: 0,
    deadline: until
  });
  const tx = await npm.decreaseLiquidity({
    tokenId: input.position.tokenId,
    liquidity,
    amount0Min: applySlippage(preview[0], input.slippageBps),
    amount1Min: applySlippage(preview[1], input.slippageBps),
    deadline: until
  });
  await tx.wait();
  const collected = await npm.collect({
    tokenId: input.position.tokenId,
    recipient: wallet.address,
    amount0Max: MAX_UINT128,
    amount1Max: MAX_UINT128
  });
  const receipt = await collected.wait();
  return receipt.hash;
}
