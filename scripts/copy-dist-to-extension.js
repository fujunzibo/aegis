import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'dist');
const outDir = path.join(root, 'extension', 'app');

if (!fs.existsSync(distDir)) {
  console.error('dist/ not found. Run npm run build first.');
  process.exit(1);
}

fs.cpSync(distDir, outDir, { recursive: true });

const indexPath = path.join(outDir, 'index.html');
const html = fs.readFileSync(indexPath, 'utf8').replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>\s*/i, '\n    ');
fs.writeFileSync(indexPath, html);
console.log('Copied dist/ to extension/app/');
