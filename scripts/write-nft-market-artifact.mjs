import fs from 'fs';

const abi = fs.readFileSync('contracts/out/AegisNftMarket.abi.json', 'utf8');
const bin = fs.readFileSync('contracts/out/AegisNftMarket.bin', 'utf8').trim();
const body = `export const NFT_MARKET_ABI = ${abi} as const;\n\nexport const NFT_MARKET_BYTECODE = "0x${bin}";\n`;
fs.writeFileSync('src/services/nftMarketArtifact.ts', body);
console.log('wrote', body.length);
