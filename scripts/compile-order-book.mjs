import fs from 'node:fs';
import path from 'node:path';
import solc from 'solc';

const root = path.resolve(import.meta.dirname, '..');
const source = fs.readFileSync(path.join(root, 'contracts', 'AegisOrderBook.sol'), 'utf8');
const input = {
  language: 'Solidity',
  sources: { 'AegisOrderBook.sol': { content: source } },
  settings: {
    optimizer: { enabled: true, runs: 200 },
    outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } }
  }
};
const output = JSON.parse(solc.compile(JSON.stringify(input)));
const errors = (output.errors || []).filter((item) => item.severity === 'error');
if (errors.length) {
  console.error(errors.map((item) => item.formattedMessage).join('\n'));
  process.exit(1);
}
const compiled = output.contracts['AegisOrderBook.sol'].AegisOrderBook;
const abi = compiled.abi;
const bytecode = `0x${compiled.evm.bytecode.object}`;
if (!bytecode.includes('736f6c634300081c')) {
  throw new Error('编译结果不是 solc 0.8.28');
}
const artifact = `export const ORDER_BOOK_ABI = ${JSON.stringify(abi)} as const;\n\nexport const ORDER_BOOK_BYTECODE = ${JSON.stringify(bytecode)};\n`;
fs.writeFileSync(path.join(root, 'src', 'services', 'orderBookArtifact.ts'), artifact);
fs.mkdirSync(path.join(root, 'contracts', 'out'), { recursive: true });
fs.writeFileSync(path.join(root, 'contracts', 'out', 'AegisOrderBook.abi.json'), JSON.stringify(abi, null, 2));
fs.writeFileSync(path.join(root, 'contracts', 'out', 'AegisOrderBook.bin'), bytecode);
console.log(`compiled AegisOrderBook bytecode ${bytecode.length} chars`);
