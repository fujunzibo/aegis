import { Buffer } from 'buffer';
import * as bip39 from 'bip39';
import { JsonRpcProvider, Wallet, formatUnits, parseUnits } from 'ethers';
import { payEthersServiceFee } from './aegisServiceFee';
import init, {
  note_nullifier,
  scan_chain,
  shield_keys,
  shield_prove,
  transfer_amount_prove,
  unshield_amount_prove
} from '../shield/pkg/aegis_shield_wasm.js';
import wasmUrl from '../shield/pkg/aegis_shield_wasm_bg.wasm?url';

export const SHIELD_UNIT_WEI = 1_000_000_000n;

export type ShieldNetworkId = 'AEGIS' | 'AEGIS_MAINNET';

export const SHIELD_NETWORKS: Record<ShieldNetworkId, {
  label: string;
  rpc: string;
  chainId: number;
  pool: string;
  fromBlock: number;
}> = {
  AEGIS: {
    label: 'Aegis 测试网',
    rpc: 'https://rpc-testnet.aegscan.com',
    chainId: 2000251,
    pool: '0x375A96D51BA7e96628fF052c0b14a207806F93cd',
    fromBlock: 1216247
  },
  AEGIS_MAINNET: {
    label: 'Aegis 主网',
    rpc: 'https://rpc.aegscan.com',
    chainId: 200025,
    pool: '0x2206632CE9899B9D85deDf4fD08033E0a7F6fD99',
    fromBlock: 2463956
  }
};

export interface ShieldKeys {
  seedHex: string;
  spend: string;
  view: string;
  incoming: string;
  address: string;
}

export interface ShieldPoolState {
  root: string;
  frontier: string;
}

export interface ShieldNote {
  value: string;
  memo: string;
  record: string;
  nullifier: string;
  spent: boolean;
  txHash: string;
}

interface ProofResult {
  calldata: string;
  frontier: string;
  valueWei: string;
}

let wasmReady: Promise<void> | null = null;

async function loadShieldWasm(): Promise<void> {
  if (!wasmReady) {
    wasmReady = init({ module_or_path: wasmUrl }).then(() => undefined);
  }
  await wasmReady;
}

export function seedHexFromMnemonic(mnemonic: string): string {
  const phrase = mnemonic.trim().replace(/\s+/g, ' ');
  const words = phrase.split(' ').filter(Boolean);
  if (![12, 15, 18, 21, 24].includes(words.length)) {
    throw new Error('助记词无效');
  }
  try {
    return Buffer.from(bip39.mnemonicToSeedSync(phrase)).toString('hex');
  } catch {
    throw new Error('助记词不能导出隐私种子');
  }
}

export async function deriveShieldKeys(mnemonic: string): Promise<ShieldKeys> {
  await loadShieldWasm();
  const seedHex = seedHexFromMnemonic(mnemonic);
  const keys = JSON.parse(shield_keys(seedHex)) as Omit<ShieldKeys, 'seedHex'>;
  return { seedHex, ...keys };
}

function providerFor(network: ShieldNetworkId): JsonRpcProvider {
  const config = SHIELD_NETWORKS[network];
  return new JsonRpcProvider(config.rpc, config.chainId, { staticNetwork: true });
}

function requirePool(network: ShieldNetworkId): string {
  const pool = SHIELD_NETWORKS[network].pool;
  if (!pool) throw new Error('这条链还没有部署隐私池');
  return pool;
}

function decodeAbiBytes(raw: string): string {
  const hex = raw.startsWith('0x') ? raw.slice(2) : raw;
  if (hex.length < 128) throw new Error('隐私池前沿返回无效');
  const length = Number.parseInt(hex.slice(64, 128), 16);
  return hex.slice(128, 128 + length * 2);
}

function word(hex: string, index: number): string {
  const start = index * 64;
  return hex.slice(start, start + 64);
}

function readNullifiers(calldata: string): string[] {
  const hex = calldata.startsWith('0x') ? calldata.slice(2) : calldata;
  const args = hex.slice(8);
  const offset = Number.parseInt(word(args, 5), 16);
  const count = Number.parseInt(args.slice(offset * 2, offset * 2 + 64), 16);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const start = offset * 2 + 64 + i * 64;
    out.push(args.slice(start, start + 64));
  }
  return out;
}

export async function readShieldPool(network: ShieldNetworkId): Promise<ShieldPoolState> {
  const pool = requirePool(network);
  const provider = providerFor(network);
  const code = await provider.getCode(pool);
  if (!code || code === '0x') throw new Error('隐私池合约不在这条链上');
  const root = await provider.call({ to: pool, data: '0xebf0c717' });
  const frontier = await provider.call({ to: pool, data: '0x5f8e02e3' });
  return {
    root: root.startsWith('0x') ? root : `0x${root}`,
    frontier: decodeAbiBytes(frontier)
  };
}

export function aegToShieldUnits(amount: string): bigint {
  const wei = parseUnits(amount.trim(), 18);
  if (wei <= 0n) throw new Error('数量要大于 0');
  if (wei % SHIELD_UNIT_WEI !== 0n) throw new Error('隐私数量最小单位是 0.000000001 AEG');
  const units = wei / SHIELD_UNIT_WEI;
  if (units > 0xffffffffffffffffn) throw new Error('数量超出范围');
  return units;
}

export function shieldUnitsToAeg(units: string): string {
  return formatUnits(BigInt(units) * SHIELD_UNIT_WEI, 18);
}

async function sendPoolTransaction(
  network: ShieldNetworkId,
  privateKey: string,
  calldata: string,
  valueWei: bigint
): Promise<string> {
  const pool = requirePool(network);
  const provider = providerFor(network);
  const key = privateKey.startsWith('0x') ? privateKey : `0x${privateKey}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(key)) throw new Error('支付网络费的私钥无效');
  const wallet = new Wallet(key, provider);
  const fee = await provider.getFeeData();
  const gasPrice = fee.gasPrice ?? 238095238n;
  const tx = await wallet.sendTransaction({
    to: pool,
    data: calldata.startsWith('0x') ? calldata : `0x${calldata}`,
    value: valueWei,
    gasPrice,
    gasLimit: 3_000_000n
  });
  const receipt = await tx.wait();
  if (!receipt || receipt.status !== 1) throw new Error('隐私交易没有成功');
  const chainId = network === 'AEGIS_MAINNET' ? 200025 : 2000251;
  await payEthersServiceFee(chainId, wallet, receipt);
  return tx.hash;
}

export async function shieldAeg(
  network: ShieldNetworkId,
  keys: ShieldKeys,
  privateKey: string,
  recipient: string,
  amountAeg: string,
  memo: string
): Promise<string> {
  await loadShieldWasm();
  const pool = await readShieldPool(network);
  const units = aegToShieldUnits(amountAeg);
  const proof = JSON.parse(shield_prove(keys.seedHex, recipient, units, memo, pool.frontier)) as ProofResult;
  return sendPoolTransaction(network, privateKey, proof.calldata, BigInt(proof.valueWei));
}

const LOG_RANGE = 5000;
const MAX_SPENDS = 8;

export function selectShieldNotes(notes: ShieldNote[], amountAeg: string): ShieldNote[] {
  const units = aegToShieldUnits(amountAeg);
  const open = notes
    .filter((note) => !note.spent)
    .sort((a, b) => (BigInt(a.value) < BigInt(b.value) ? 1 : BigInt(a.value) > BigInt(b.value) ? -1 : 0));
  const picked: ShieldNote[] = [];
  let sum = 0n;
  for (const note of open) {
    picked.push(note);
    sum += BigInt(note.value);
    if (sum >= units) return picked;
    if (picked.length >= MAX_SPENDS) {
      throw new Error('一次最多花费 8 张票据，请先把较小的金额转给自己合并');
    }
  }
  throw new Error('隐私余额不足');
}

export function recipientKind(address: string): 'privacy' | 'public' {
  const text = address.trim();
  if (/^(0x)?[a-fA-F0-9]{40}$/.test(text)) return 'public';
  if (/^(0x)?[a-fA-F0-9]{86}$/.test(text)) return 'privacy';
  throw new Error('收款地址要是隐私地址或公开地址');
}

export async function transferShielded(
  network: ShieldNetworkId,
  keys: ShieldKeys,
  privateKey: string,
  notes: ShieldNote[],
  recipient: string,
  amountAeg: string,
  memo: string
): Promise<string> {
  if (notes.some((note) => note.spent)) throw new Error('这张票据已经花掉');
  await loadShieldWasm();
  const pool = await readShieldPool(network);
  const units = aegToShieldUnits(amountAeg);
  const proof = JSON.parse(transfer_amount_prove(
    keys.seedHex,
    notes.map((note) => note.record).join(','),
    recipient.trim(),
    units,
    memo,
    pool.frontier
  )) as ProofResult;
  return sendPoolTransaction(network, privateKey, proof.calldata, 0n);
}

export async function unshieldAeg(
  network: ShieldNetworkId,
  keys: ShieldKeys,
  privateKey: string,
  notes: ShieldNote[],
  payout: string,
  amountAeg: string
): Promise<string> {
  if (notes.some((note) => note.spent)) throw new Error('这张票据已经花掉');
  await loadShieldWasm();
  const pool = await readShieldPool(network);
  const units = aegToShieldUnits(amountAeg);
  const proof = JSON.parse(unshield_amount_prove(
    keys.seedHex,
    notes.map((note) => note.record).join(','),
    payout.trim(),
    units,
    pool.frontier
  )) as ProofResult;
  return sendPoolTransaction(network, privateKey, proof.calldata, 0n);
}

async function poolLogs(network: ShieldNetworkId) {
  const config = SHIELD_NETWORKS[network];
  const pool = requirePool(network);
  const provider = providerFor(network);
  const latest = await provider.getBlockNumber();
  const logs = [];
  for (let start = config.fromBlock; start <= latest; start += LOG_RANGE) {
    const end = Math.min(start + LOG_RANGE - 1, latest);
    const chunk = await provider.getLogs({
      address: pool,
      fromBlock: start,
      toBlock: end,
      topics: ['0xba3f603e0f0a754d724d13eed852e7764e2aca6ee35a5085e0a3bb2ff8e25a67']
    });
    logs.push(...chunk);
  }
  logs.sort((a, b) => (a.blockNumber - b.blockNumber) || ((a.index ?? 0) - (b.index ?? 0)));
  return { provider, logs };
}

export async function scanShieldNotes(network: ShieldNetworkId, keys: ShieldKeys): Promise<ShieldNote[]> {
  await loadShieldWasm();
  const { provider, logs } = await poolLogs(network);
  const inputs: string[] = [];
  const spent = new Set<string>();
  for (const log of logs) {
    const tx = await provider.getTransaction(log.transactionHash);
    const input = tx?.data;
    if (!input || input === '0x') continue;
    for (const nullifier of readNullifiers(input)) spent.add(nullifier);
    inputs.push(input);
  }
  const scanned = JSON.parse(scan_chain(keys.incoming, '00', inputs.join(','))) as {
    frontier: string;
    notes: Array<{ value: string; memo: string; record: string }>;
  };
  const current = await readShieldPool(network);
  if (current.frontier !== scanned.frontier) {
    throw new Error('扫描到的前沿和隐私池当前前沿不一致');
  }
  return scanned.notes.map((note) => {
    const nullifier = note_nullifier(keys.seedHex, note.record);
    return {
      ...note,
      nullifier,
      spent: spent.has(nullifier),
      txHash: ''
    };
  });
}
