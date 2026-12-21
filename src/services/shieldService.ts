import { Buffer } from 'buffer';
import * as bip39 from 'bip39';
import { JsonRpcProvider, Wallet, formatUnits, parseUnits } from 'ethers';
import init, {
  note_nullifier,
  scan_notes,
  shield_keys,
  shield_prove,
  transfer_prove,
  unshield_prove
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
    pool: '0x41E012EaC40cA93DA16A2585eC6429dFE1334C3b',
    fromBlock: 733570
  },
  AEGIS_MAINNET: {
    label: 'Aegis 主网',
    rpc: 'https://rpc.aegscan.com',
    chainId: 200025,
    pool: '',
    fromBlock: 0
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
    throw new Error('助记词不能导出屏蔽种子');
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
  if (!pool) throw new Error('这条链还没有部署屏蔽池');
  return pool;
}

function decodeAbiBytes(raw: string): string {
  const hex = raw.startsWith('0x') ? raw.slice(2) : raw;
  if (hex.length < 128) throw new Error('屏蔽池前沿返回无效');
  const length = Number.parseInt(hex.slice(64, 128), 16);
  return hex.slice(128, 128 + length * 2);
}

function word(hex: string, index: number): string {
  const start = index * 64;
  return hex.slice(start, start + 64);
}

function readDynamicBytes(args: string, offsetWord: number): string {
  const offset = Number.parseInt(word(args, offsetWord), 16);
  const length = Number.parseInt(args.slice(offset * 2, offset * 2 + 64), 16);
  return args.slice(offset * 2 + 64, offset * 2 + 64 + length * 2);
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

function nextFrontierFromCalldata(calldata: string): string {
  const hex = calldata.startsWith('0x') ? calldata.slice(2) : calldata;
  return readDynamicBytes(hex.slice(8), 4);
}

export async function readShieldPool(network: ShieldNetworkId): Promise<ShieldPoolState> {
  const pool = requirePool(network);
  const provider = providerFor(network);
  const code = await provider.getCode(pool);
  if (!code || code === '0x') throw new Error('屏蔽池合约不在这条链上');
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
  if (wei % SHIELD_UNIT_WEI !== 0n) throw new Error('屏蔽数量最小单位是 0.000000001 AEG');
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
  if (!receipt || receipt.status !== 1) throw new Error('屏蔽交易没有成功');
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

export async function transferShielded(
  network: ShieldNetworkId,
  keys: ShieldKeys,
  privateKey: string,
  note: ShieldNote,
  recipient: string
): Promise<string> {
  if (note.spent) throw new Error('这张票据已经花掉');
  await loadShieldWasm();
  const pool = await readShieldPool(network);
  const proof = JSON.parse(transfer_prove(keys.seedHex, note.record, recipient, pool.frontier)) as ProofResult;
  return sendPoolTransaction(network, privateKey, proof.calldata, 0n);
}

export async function unshieldAeg(
  network: ShieldNetworkId,
  keys: ShieldKeys,
  privateKey: string,
  note: ShieldNote,
  payout: string
): Promise<string> {
  if (note.spent) throw new Error('这张票据已经花掉');
  await loadShieldWasm();
  const pool = await readShieldPool(network);
  const proof = JSON.parse(unshield_prove(keys.seedHex, note.record, payout, pool.frontier)) as ProofResult;
  return sendPoolTransaction(network, privateKey, proof.calldata, 0n);
}

export async function scanShieldNotes(network: ShieldNetworkId, keys: ShieldKeys): Promise<ShieldNote[]> {
  await loadShieldWasm();
  const config = SHIELD_NETWORKS[network];
  const pool = requirePool(network);
  const provider = providerFor(network);
  const latest = await provider.getBlockNumber();
  const logs = await provider.getLogs({
    address: pool,
    fromBlock: config.fromBlock,
    toBlock: latest,
    topics: ['0xba3f603e0f0a754d724d13eed852e7764e2aca6ee35a5085e0a3bb2ff8e25a67']
  });
  logs.sort((a, b) => (a.blockNumber - b.blockNumber) || ((a.index ?? 0) - (b.index ?? 0)));

  let frontier = '00';
  const notes: ShieldNote[] = [];
  const spent = new Set<string>();
  for (const log of logs) {
    const tx = await provider.getTransaction(log.transactionHash);
    const input = tx?.data;
    if (!input || input === '0x') continue;
    for (const nullifier of readNullifiers(input)) spent.add(nullifier);
    const found = JSON.parse(scan_notes(keys.incoming, frontier, input)) as Array<{ value: string; memo: string; record: string }>;
    for (const note of found) {
      notes.push({
        ...note,
        nullifier: note_nullifier(keys.seedHex, note.record),
        spent: false,
        txHash: log.transactionHash
      });
    }
    frontier = nextFrontierFromCalldata(input);
  }
  const current = await readShieldPool(network);
  if (current.frontier !== frontier) {
    throw new Error('扫描到的前沿和屏蔽池当前前沿不一致');
  }
  return notes.map((note) => ({ ...note, spent: spent.has(note.nullifier) }));
}
