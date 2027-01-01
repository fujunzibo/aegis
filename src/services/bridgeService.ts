import { Contract, JsonRpcProvider, Wallet, formatEther, formatUnits, parseEther, parseUnits } from 'ethers';
import { payEthersServiceFee } from './aegisServiceFee';

export type BridgeEnv = 'testnet' | 'mainnet';
export type BridgeAction =
  | 'eth-to-aegis'
  | 'weth-to-eth'
  | 'aeg-to-eth'
  | 'waeg-to-aegis'
  | 'usdc-to-aegis'
  | 'usdc-to-eth'
  | 'usdt-to-aegis'
  | 'usdt-to-eth';
export type BridgeDirection = `${BridgeEnv}:${BridgeAction}`;
export type StableSymbol = 'USDC' | 'USDT';

export interface BridgeSide {
  chainId: number;
  rpc: string;
  gateway: string;
  wrapped: string;
}

export interface StablePair {
  official: string;
  wrapped: string;
  decimals: number;
}

export interface BridgeStables {
  aegisGateway: string;
  ethereumGateway: string;
  usdc: StablePair;
  usdt: StablePair;
}

export interface BridgeEnvConfig {
  env: BridgeEnv;
  aegisNetwork: 'AEGIS' | 'AEGIS_MAINNET';
  ethNetwork: 'ETHEREUM_SEPOLIA' | 'ETHEREUM';
  aegis: BridgeSide;
  ethereum: BridgeSide;
  stables: BridgeStables;
}

export const BRIDGE_ENVS: Record<BridgeEnv, BridgeEnvConfig> = {
  testnet: {
    env: 'testnet',
    aegisNetwork: 'AEGIS',
    ethNetwork: 'ETHEREUM_SEPOLIA',
    aegis: {
      chainId: 2000251,
      rpc: 'https://rpc-testnet.aegscan.com',
      gateway: '0x7f22B0d877F0DF39C194177437BB2A87CCb7f80f',
      wrapped: '0xC1f0Ec0E3a5C787B26667f6226321d155ab6d5D3'
    },
    ethereum: {
      chainId: 11155111,
      rpc: 'https://ethereum-sepolia-rpc.publicnode.com',
      gateway: '0xC8E0443433D843595FDC9dfCC145edFE2c07C8B0',
      wrapped: '0x40aB1E8527C32B55c2482e4c5ED193b3F6A6e89e'
    },
    stables: {
      aegisGateway: '0xE7c491d3f26F2C9Ed551Ba349f75c74eB6d9b073',
      ethereumGateway: '0x5d2AA27E4b8c530bCA9A627E4B10636EC9b8812f',
      usdc: {
        official: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
        wrapped: '0x437B016fbD8297FB29d7cf6Ebc07E6CF6354936D',
        decimals: 6
      },
      usdt: {
        official: '',
        wrapped: '',
        decimals: 6
      }
    }
  },
  mainnet: {
    env: 'mainnet',
    aegisNetwork: 'AEGIS_MAINNET',
    ethNetwork: 'ETHEREUM',
    aegis: {
      chainId: 200025,
      rpc: 'https://rpc.aegscan.com',
      gateway: '',
      wrapped: ''
    },
    ethereum: {
      chainId: 1,
      rpc: 'https://ethereum-rpc.publicnode.com',
      gateway: '',
      wrapped: ''
    },
    stables: {
      aegisGateway: '',
      ethereumGateway: '',
      usdc: {
        official: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
        wrapped: '',
        decimals: 6
      },
      usdt: {
        official: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
        wrapped: '',
        decimals: 6
      }
    }
  }
};

export const ETH_BRIDGE = {
  feeBps: 1,
  aegis: {
    chainId: BRIDGE_ENVS.testnet.aegis.chainId,
    rpc: BRIDGE_ENVS.testnet.aegis.rpc,
    gateway: BRIDGE_ENVS.testnet.aegis.gateway,
    weth: BRIDGE_ENVS.testnet.aegis.wrapped
  },
  sepolia: {
    chainId: BRIDGE_ENVS.testnet.ethereum.chainId,
    rpc: BRIDGE_ENVS.testnet.ethereum.rpc,
    gateway: BRIDGE_ENVS.testnet.ethereum.gateway,
    waeg: BRIDGE_ENVS.testnet.ethereum.wrapped
  }
};

const gatewayAbi = [
  'function lockNative(address to) payable returns (uint256)',
  'function lockToken(address token, uint256 amount, address to) returns (uint256)',
  'function burnWrapped(address token, uint256 amount, address to) returns (uint256)',
  'function paused() view returns (bool)'
];

const tokenAbi = [
  'function balanceOf(address account) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function symbol() view returns (string)'
];

export interface BridgeTokenRef {
  symbol: string;
  network: string;
  address?: string;
}

export interface BridgeDestination {
  symbol: string;
  name: string;
  address: string;
  decimals: number;
  network: string;
}

export interface BridgeEnvBalances {
  aeg: string;
  weth: string;
  eth: string;
  waeg: string;
  usdcEth: string;
  usdcAegis: string;
  usdtEth: string;
  usdtAegis: string;
}

function provider(rpc: string, chainId: number): JsonRpcProvider {
  return new JsonRpcProvider(rpc, chainId, { staticNetwork: true });
}

function isAddress(value: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(value);
}

function sameAddress(left?: string, right?: string): boolean {
  return Boolean(left && right && isAddress(left) && isAddress(right) && left.toLowerCase() === right.toLowerCase());
}

function requireAddress(value: string, label: string): string {
  if (!isAddress(value)) throw new Error(`${label}还没有部署`);
  return value;
}

function signingKey(privateKey: string): string {
  const key = privateKey.startsWith('0x') ? privateKey : `0x${privateKey}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(key)) throw new Error('签名私钥无效');
  return key;
}

function tokenSymbol(symbol: string): string {
  return symbol.trim().toUpperCase();
}

function tokenNetwork(network: string): string {
  return network.trim().toUpperCase();
}

function envByAegisNetwork(network: string): BridgeEnvConfig | null {
  const id = tokenNetwork(network);
  if (id === 'AEGIS') return BRIDGE_ENVS.testnet;
  if (id === 'AEGIS_MAINNET') return BRIDGE_ENVS.mainnet;
  return null;
}

function envByEthNetwork(network: string): BridgeEnvConfig | null {
  const id = tokenNetwork(network);
  if (id === 'ETHEREUM_SEPOLIA') return BRIDGE_ENVS.testnet;
  if (id === 'ETHEREUM') return BRIDGE_ENVS.mainnet;
  return null;
}

function parseDirection(direction: BridgeDirection): { env: BridgeEnvConfig; action: BridgeAction } {
  const [envName, action] = direction.split(':') as [BridgeEnv, BridgeAction];
  const env = BRIDGE_ENVS[envName];
  if (!env || !action) throw new Error('跨链方向无效');
  return { env, action };
}

function stablePair(env: BridgeEnvConfig, symbol: string): StablePair | null {
  const id = tokenSymbol(symbol);
  if (id === 'USDC') return env.stables.usdc;
  if (id === 'USDT') return env.stables.usdt;
  return null;
}

function stableReady(env: BridgeEnvConfig, symbol: string): boolean {
  const pair = stablePair(env, symbol);
  return Boolean(
    pair
    && isAddress(env.stables.aegisGateway)
    && isAddress(env.stables.ethereumGateway)
    && isAddress(pair.official)
    && isAddress(pair.wrapped)
  );
}

function stableAction(symbol: string, toAegis: boolean): BridgeAction {
  const id = tokenSymbol(symbol).toLowerCase();
  return `${id}-to-${toAegis ? 'aegis' : 'eth'}` as BridgeAction;
}

function isStableAction(action: BridgeAction): boolean {
  return action.startsWith('usdc-') || action.startsWith('usdt-');
}

function stableSymbolOf(action: BridgeAction): StableSymbol {
  return action.startsWith('usdt-') ? 'USDT' : 'USDC';
}

export function envReady(env: BridgeEnvConfig): boolean {
  return isAddress(env.aegis.gateway)
    && isAddress(env.aegis.wrapped)
    && isAddress(env.ethereum.gateway)
    && isAddress(env.ethereum.wrapped);
}

export function sepoliaReady(): boolean {
  return envReady(BRIDGE_ENVS.testnet);
}

export function signingAddressFromKey(privateKey?: string): string {
  if (!privateKey) return '';
  try {
    return new Wallet(signingKey(privateKey)).address;
  } catch {
    return '';
  }
}

export function bridgeDecimals(direction: BridgeDirection): number {
  const { env, action } = parseDirection(direction);
  if (!isStableAction(action)) return 18;
  return stablePair(env, stableSymbolOf(action))?.decimals || 6;
}

export function resolveBridgeRoute(from: BridgeTokenRef, to: BridgeTokenRef): BridgeDirection | null {
  const fromSymbol = tokenSymbol(from.symbol);
  const toSymbol = tokenSymbol(to.symbol);
  const fromNetwork = tokenNetwork(from.network);
  const toNetwork = tokenNetwork(to.network);
  if (!fromNetwork || !toNetwork || fromNetwork === toNetwork) return null;

  const fromAegis = envByAegisNetwork(fromNetwork);
  const toEth = envByEthNetwork(toNetwork);
  if (fromAegis && toEth && fromAegis.env === toEth.env) {
    if (envReady(fromAegis) && fromSymbol === 'AEG' && toSymbol === 'WAEG') return `${fromAegis.env}:aeg-to-eth`;
    if (envReady(fromAegis) && fromSymbol === 'WETH' && toSymbol === 'ETH') return `${fromAegis.env}:weth-to-eth`;
    const pair = stablePair(fromAegis, fromSymbol);
    if (
      pair
      && fromSymbol === toSymbol
      && stableReady(fromAegis, fromSymbol)
      && sameAddress(from.address, pair.wrapped)
      && sameAddress(to.address, pair.official)
    ) {
      return `${fromAegis.env}:${stableAction(fromSymbol, false)}`;
    }
  }

  const fromEth = envByEthNetwork(fromNetwork);
  const toAegis = envByAegisNetwork(toNetwork);
  if (fromEth && toAegis && fromEth.env === toAegis.env) {
    if (envReady(fromEth) && fromSymbol === 'ETH' && toSymbol === 'WETH') return `${fromEth.env}:eth-to-aegis`;
    if (envReady(fromEth) && fromSymbol === 'WAEG' && toSymbol === 'AEG') return `${fromEth.env}:waeg-to-aegis`;
    const pair = stablePair(fromEth, fromSymbol);
    if (
      pair
      && fromSymbol === toSymbol
      && stableReady(fromEth, fromSymbol)
      && sameAddress(from.address, pair.official)
      && sameAddress(to.address, pair.wrapped)
    ) {
      return `${fromEth.env}:${stableAction(fromSymbol, true)}`;
    }
  }
  return null;
}

export function bridgeDestinations(from: BridgeTokenRef): BridgeDestination[] {
  const fromSymbol = tokenSymbol(from.symbol);
  const fromNetwork = tokenNetwork(from.network);
  const aegisEnv = envByAegisNetwork(fromNetwork);
  if (aegisEnv && envReady(aegisEnv) && fromSymbol === 'AEG') {
    return [{
      symbol: 'WAEG',
      name: 'Wrapped AEG',
      address: aegisEnv.ethereum.wrapped,
      decimals: 18,
      network: aegisEnv.ethNetwork
    }];
  }
  if (aegisEnv && envReady(aegisEnv) && fromSymbol === 'WETH') {
    return [{
      symbol: 'ETH',
      name: 'Ethereum',
      address: 'native',
      decimals: 18,
      network: aegisEnv.ethNetwork
    }];
  }
  if (aegisEnv && stableReady(aegisEnv, fromSymbol) && sameAddress(from.address, stablePair(aegisEnv, fromSymbol)?.wrapped)) {
    const pair = stablePair(aegisEnv, fromSymbol)!;
    return [{
      symbol: fromSymbol,
      name: fromSymbol === 'USDC' ? 'USD Coin' : 'Tether USD',
      address: pair.official,
      decimals: pair.decimals,
      network: aegisEnv.ethNetwork
    }];
  }
  const ethEnv = envByEthNetwork(fromNetwork);
  if (ethEnv && envReady(ethEnv) && fromSymbol === 'ETH') {
    return [{
      symbol: 'WETH',
      name: 'Wrapped Ether',
      address: ethEnv.aegis.wrapped,
      decimals: 18,
      network: ethEnv.aegisNetwork
    }];
  }
  if (ethEnv && envReady(ethEnv) && fromSymbol === 'WAEG') {
    return [{
      symbol: 'AEG',
      name: 'Aegis',
      address: 'native',
      decimals: 18,
      network: ethEnv.aegisNetwork
    }];
  }
  if (ethEnv && stableReady(ethEnv, fromSymbol) && sameAddress(from.address, stablePair(ethEnv, fromSymbol)?.official)) {
    const pair = stablePair(ethEnv, fromSymbol)!;
    return [{
      symbol: fromSymbol,
      name: fromSymbol === 'USDC' ? 'Bridged USDC' : 'Bridged USDT',
      address: pair.wrapped,
      decimals: pair.decimals,
      network: ethEnv.aegisNetwork
    }];
  }
  return [];
}

export function bridgeReceiveAmount(amount: string, decimals = 18): { estimatedAmount: string; fee: string } {
  const value = parseUnits(amount.trim(), decimals);
  if (value <= 0n) throw new Error('数量要大于 0');
  const fee = value * BigInt(ETH_BRIDGE.feeBps) / 10_000n;
  const received = value - fee;
  if (received <= 0n) throw new Error('数量太小');
  return {
    estimatedAmount: formatUnits(received, decimals),
    fee: formatUnits(fee, decimals)
  };
}

export function bridgeGateway(direction: BridgeDirection): string {
  const { env, action } = parseDirection(direction);
  if (action === 'usdc-to-aegis' || action === 'usdt-to-aegis') return env.stables.ethereumGateway;
  if (action === 'usdc-to-eth' || action === 'usdt-to-eth') return env.stables.aegisGateway;
  return action === 'eth-to-aegis' || action === 'waeg-to-aegis'
    ? env.ethereum.gateway
    : env.aegis.gateway;
}

export function bridgeSourceNetwork(direction: BridgeDirection): string {
  const { env, action } = parseDirection(direction);
  if (action === 'eth-to-aegis' || action === 'waeg-to-aegis' || action === 'usdc-to-aegis' || action === 'usdt-to-aegis') {
    return env.ethNetwork;
  }
  return env.aegisNetwork;
}

export function bridgeSourceChainId(direction: BridgeDirection): number {
  const { env, action } = parseDirection(direction);
  if (action === 'eth-to-aegis' || action === 'waeg-to-aegis' || action === 'usdc-to-aegis' || action === 'usdt-to-aegis') {
    return env.ethereum.chainId;
  }
  return env.aegis.chainId;
}

export function crossesAegisEnvironments(fromNetwork: string, toNetwork: string): boolean {
  const from = tokenNetwork(fromNetwork);
  const to = tokenNetwork(toNetwork);
  return (from === 'AEGIS' && to === 'AEGIS_MAINNET') || (from === 'AEGIS_MAINNET' && to === 'AEGIS');
}

export function bridgeCrossNetworkHint(fromNetwork: string, toNetwork: string): string {
  if (crossesAegisEnvironments(fromNetwork, toNetwork)) {
    return '测试网 AEG 和主网 AEG 不能互相兑换。';
  }
  const from = tokenNetwork(fromNetwork);
  const to = tokenNetwork(toNetwork);
  const mainnetPair = (from === 'AEGIS_MAINNET' && to === 'ETHEREUM')
    || (from === 'ETHEREUM' && to === 'AEGIS_MAINNET');
  const testnetPair = (from === 'AEGIS' && to === 'ETHEREUM_SEPOLIA')
    || (from === 'ETHEREUM_SEPOLIA' && to === 'AEGIS');
  if (mainnetPair && !envReady(BRIDGE_ENVS.mainnet) && !stableReady(BRIDGE_ENVS.mainnet, 'USDC') && !stableReady(BRIDGE_ENVS.mainnet, 'USDT')) {
    return '主网跨链桥还没有部署。测试网可以把 Aegis 测试网和 Ethereum Sepolia 互相兑换。';
  }
  if (testnetPair && !envReady(BRIDGE_ENVS.testnet) && !stableReady(BRIDGE_ENVS.testnet, 'USDC')) {
    return '测试网跨链桥还没有部署。';
  }
  if ((from === 'AEGIS' && to === 'ETHEREUM') || (from === 'ETHEREUM' && to === 'AEGIS')
    || (from === 'AEGIS_MAINNET' && to === 'ETHEREUM_SEPOLIA') || (from === 'ETHEREUM_SEPOLIA' && to === 'AEGIS_MAINNET')) {
    return '测试网和主网要各自成对兑换：Aegis 测试网对 Ethereum Sepolia，Aegis 主网对 Ethereum 主网。';
  }
  return '这两个网络之间还没有可用的跨链路径。同一环境下，可把 Aegis 的 AEG 兑到以太坊的 wAEG，把以太坊的 ETH 兑到 Aegis 的 wETH，官方 USDC 和 USDT 按合约地址跨到 Aegis，也可以按原路兑回。';
}

async function tokenBalance(rpc: string, chainId: number, token: string, address: string, decimals: number): Promise<string> {
  if (!isAddress(token)) return '0';
  const contract = new Contract(token, tokenAbi, provider(rpc, chainId));
  return formatUnits(await contract.balanceOf(address), decimals);
}

async function readSideBalances(address: string, env: BridgeEnvConfig): Promise<BridgeEnvBalances> {
  const empty = { aeg: '0', weth: '0', eth: '0', waeg: '0', usdcEth: '0', usdcAegis: '0', usdtEth: '0', usdtAegis: '0' };
  const aegis = provider(env.aegis.rpc, env.aegis.chainId);
  const ethereum = provider(env.ethereum.rpc, env.ethereum.chainId);
  try {
    const [aeg, eth] = await Promise.all([
      aegis.getBalance(address),
      ethereum.getBalance(address)
    ]);
    const next = { ...empty, aeg: formatEther(aeg), eth: formatEther(eth) };
    if (envReady(env)) {
      const weth = new Contract(env.aegis.wrapped, tokenAbi, aegis);
      const waeg = new Contract(env.ethereum.wrapped, tokenAbi, ethereum);
      const [wethBal, waegBal] = await Promise.all([weth.balanceOf(address), waeg.balanceOf(address)]);
      next.weth = formatEther(wethBal);
      next.waeg = formatEther(waegBal);
    }
    const [usdcEth, usdcAegis, usdtEth, usdtAegis] = await Promise.all([
      tokenBalance(env.ethereum.rpc, env.ethereum.chainId, env.stables.usdc.official, address, 6),
      tokenBalance(env.aegis.rpc, env.aegis.chainId, env.stables.usdc.wrapped, address, 6),
      tokenBalance(env.ethereum.rpc, env.ethereum.chainId, env.stables.usdt.official, address, 6),
      tokenBalance(env.aegis.rpc, env.aegis.chainId, env.stables.usdt.wrapped, address, 6)
    ]);
    return { ...next, usdcEth, usdcAegis, usdtEth, usdtAegis };
  } catch {
    return empty;
  }
}

export async function readBridgeBalances(address: string): Promise<Record<BridgeEnv, BridgeEnvBalances>> {
  const [testnet, mainnet] = await Promise.all([
    readSideBalances(address, BRIDGE_ENVS.testnet),
    readSideBalances(address, BRIDGE_ENVS.mainnet)
  ]);
  return { testnet, mainnet };
}

async function sendTx(
  rpc: string,
  chainId: number,
  privateKey: string,
  to: string,
  data: string,
  value: bigint
): Promise<string> {
  const wallet = new Wallet(signingKey(privateKey), provider(rpc, chainId));
  const fee = await wallet.provider.getFeeData();
  const gasPrice = fee.gasPrice && fee.gasPrice > 0n ? fee.gasPrice : undefined;
  const tx = await wallet.sendTransaction({
    to,
    data,
    value,
    ...(gasPrice ? { gasPrice } : {})
  });
  const receipt = await tx.wait();
  if (!receipt || receipt.status !== 1) throw new Error('跨链交易没有成功');
  await payEthersServiceFee(chainId, wallet, receipt);
  return tx.hash;
}

async function approveIfNeeded(
  rpc: string,
  chainId: number,
  privateKey: string,
  token: string,
  spender: string,
  amount: bigint,
  symbol: string
): Promise<void> {
  const owner = signingAddressFromKey(privateKey);
  const contract = new Contract(token, tokenAbi, provider(rpc, chainId));
  const allowance = await contract.allowance(owner, spender) as bigint;
  if (allowance >= amount) return;
  if (symbol === 'USDT' && allowance > 0n) {
    const reset = contract.interface.encodeFunctionData('approve', [spender, 0]);
    await sendTx(rpc, chainId, privateKey, token, reset, 0n);
  }
  const data = contract.interface.encodeFunctionData('approve', [spender, amount]);
  await sendTx(rpc, chainId, privateKey, token, data, 0n);
}

export async function submitBridge(
  direction: BridgeDirection,
  privateKey: string,
  recipient: string,
  amount: string
): Promise<string> {
  if (!/^0x[0-9a-fA-F]{40}$/.test(recipient)) throw new Error('收款地址无效');
  const { env, action } = parseDirection(direction);
  const decimals = bridgeDecimals(direction);
  const value = decimals === 18 ? parseEther(amount.trim()) : parseUnits(amount.trim(), decimals);
  if (value <= 0n) throw new Error('数量要大于 0');
  new Wallet(signingKey(privateKey));

  if (isStableAction(action)) {
    const symbol = stableSymbolOf(action);
    const pair = stablePair(env, symbol);
    if (!pair || !stableReady(env, symbol)) {
      throw new Error(env.env === 'mainnet' ? '主网稳定币跨链桥还没有部署' : '测试网稳定币跨链桥还没有部署');
    }
    if (action === 'usdc-to-aegis' || action === 'usdt-to-aegis') {
      const gateway = requireAddress(env.stables.ethereumGateway, '以太坊稳定币桥');
      const token = requireAddress(pair.official, symbol);
      const contract = new Contract(gateway, gatewayAbi, provider(env.ethereum.rpc, env.ethereum.chainId));
      if (await contract.paused()) throw new Error('桥已暂停');
      await approveIfNeeded(env.ethereum.rpc, env.ethereum.chainId, privateKey, token, gateway, value, symbol);
      const data = contract.interface.encodeFunctionData('lockToken', [token, value, recipient]);
      return sendTx(env.ethereum.rpc, env.ethereum.chainId, privateKey, gateway, data, 0n);
    }
    const gateway = requireAddress(env.stables.aegisGateway, 'Aegis 稳定币桥');
    const token = requireAddress(pair.wrapped, symbol);
    const contract = new Contract(gateway, gatewayAbi, provider(env.aegis.rpc, env.aegis.chainId));
    if (await contract.paused()) throw new Error('桥已暂停');
    const data = contract.interface.encodeFunctionData('burnWrapped', [token, value, recipient]);
    return sendTx(env.aegis.rpc, env.aegis.chainId, privateKey, gateway, data, 0n);
  }

  if (!envReady(env)) throw new Error(env.env === 'mainnet' ? '主网跨链桥还没有部署' : '测试网跨链桥还没有部署');

  if (action === 'eth-to-aegis' || action === 'waeg-to-aegis') {
    const gateway = requireAddress(env.ethereum.gateway, '以太坊桥');
    const contract = new Contract(gateway, gatewayAbi, provider(env.ethereum.rpc, env.ethereum.chainId));
    if (await contract.paused()) throw new Error('桥已暂停');
    if (action === 'eth-to-aegis') {
      const data = contract.interface.encodeFunctionData('lockNative', [recipient]);
      return sendTx(env.ethereum.rpc, env.ethereum.chainId, privateKey, gateway, data, value);
    }
    const token = requireAddress(env.ethereum.wrapped, 'wAEG');
    const data = contract.interface.encodeFunctionData('burnWrapped', [token, value, recipient]);
    return sendTx(env.ethereum.rpc, env.ethereum.chainId, privateKey, gateway, data, 0n);
  }

  const gateway = requireAddress(env.aegis.gateway, 'Aegis 桥');
  const contract = new Contract(gateway, gatewayAbi, provider(env.aegis.rpc, env.aegis.chainId));
  if (await contract.paused()) throw new Error('桥已暂停');
  if (action === 'aeg-to-eth') {
    const data = contract.interface.encodeFunctionData('lockNative', [recipient]);
    return sendTx(env.aegis.rpc, env.aegis.chainId, privateKey, gateway, data, value);
  }
  const data = contract.interface.encodeFunctionData('burnWrapped', [env.aegis.wrapped, value, recipient]);
  return sendTx(env.aegis.rpc, env.aegis.chainId, privateKey, gateway, data, 0n);
}
