import fs from 'node:fs';
import { JsonRpcProvider } from 'ethers';
import init, { note_nullifier, scan_notes, shield_keys } from '../src/shield/pkg/aegis_shield_wasm.js';

const wasm = fs.readFileSync(new URL('../src/shield/pkg/aegis_shield_wasm_bg.wasm', import.meta.url));
await init({ module_or_path: wasm });

const seed = '11'.repeat(32);
const keys = JSON.parse(shield_keys(seed));
const provider = new JsonRpcProvider('https://rpc-testnet.aegscan.com', 2000251, { staticNetwork: true });
const pool = '0x41E012EaC40cA93DA16A2585eC6429dFE1334C3b';
const latest = await provider.getBlockNumber();
const logs = await provider.getLogs({
  address: pool,
  fromBlock: 733570,
  toBlock: latest,
  topics: ['0xba3f603e0f0a754d724d13eed852e7764e2aca6ee35a5085e0a3bb2ff8e25a67']
});
logs.sort((a, b) => (a.blockNumber - b.blockNumber) || ((a.index ?? 0) - (b.index ?? 0)));

function word(hex, index) {
  return hex.slice(index * 64, index * 64 + 64);
}
function nextFrontier(calldata) {
  const args = calldata.slice(2).slice(8);
  const offset = Number.parseInt(word(args, 4), 16);
  const length = Number.parseInt(args.slice(offset * 2, offset * 2 + 64), 16);
  return args.slice(offset * 2 + 64, offset * 2 + 64 + length * 2);
}
function nullifiers(calldata) {
  const args = calldata.slice(2).slice(8);
  const offset = Number.parseInt(word(args, 5), 16);
  const count = Number.parseInt(args.slice(offset * 2, offset * 2 + 64), 16);
  const out = [];
  for (let i = 0; i < count; i++) {
    const start = offset * 2 + 64 + i * 64;
    out.push(args.slice(start, start + 64));
  }
  return out;
}

let frontier = '00';
const notes = [];
const spent = new Set();
for (const log of logs) {
  const tx = await provider.getTransaction(log.transactionHash);
  for (const item of nullifiers(tx.data)) spent.add(item);
  const found = JSON.parse(scan_notes(keys.incoming, frontier, tx.data));
  for (const note of found) {
    notes.push({
      value: note.value,
      memo: note.memo,
      spent: spent.has(note_nullifier(seed, note.record)),
      tx: log.transactionHash
    });
  }
  frontier = nextFrontier(tx.data);
}
const raw = await provider.call({ to: pool, data: '0x5f8e02e3' });
const hex = raw.slice(2);
const length = Number.parseInt(hex.slice(64, 128), 16);
const chainFrontier = hex.slice(128, 128 + length * 2);
console.log(JSON.stringify({ logs: logs.length, notes, frontierMatch: chainFrontier === frontier }, null, 2));
