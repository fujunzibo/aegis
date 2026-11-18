import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { Resvg } from '@resvg/resvg-js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(join(root, 'public', 'logo-ae.svg'));
const outDir = join(root, 'extension', 'icons');
mkdirSync(outDir, { recursive: true });

function render(size, dest) {
  const png = new Resvg(svg, {
    fitTo: { mode: 'width', value: size },
    background: 'rgba(0,0,0,0)'
  }).render().asPng();
  writeFileSync(dest, png);
}

for (const size of [16, 32, 48, 128, 256, 512]) {
  render(size, join(outDir, `ae-${size}.png`));
}
render(128, join(root, 'public', 'logo-ae.png'));
render(512, join(root, 'public', 'logo-ae-512.png'));
console.log('rasterized logo-ae.svg');
