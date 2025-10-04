// 自动启动开发环境脚本
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('🚀 启动多链钱包开发环境...\n');

// 启动代理服务器
console.log('📡 启动代理服务器...');
const proxyServer = spawn('node', ['simple-proxy-server.js'], {
  stdio: 'pipe',
  cwd: __dirname
});

proxyServer.stdout.on('data', (data) => {
  console.log(`[代理服务器] ${data.toString().trim()}`);
});

proxyServer.stderr.on('data', (data) => {
  console.error(`[代理服务器错误] ${data.toString().trim()}`);
});

// 等待代理服务器启动
await new Promise(resolve => setTimeout(resolve, 3000));

// 启动前端开发服务器
console.log('🌐 启动前端开发服务器...');
const frontendServer = spawn('npm', ['run', 'dev:frontend'], {
  stdio: 'pipe',
  cwd: __dirname,
  shell: true
});

frontendServer.stdout.on('data', (data) => {
  console.log(`[前端] ${data.toString().trim()}`);
});

frontendServer.stderr.on('data', (data) => {
  console.error(`[前端错误] ${data.toString().trim()}`);
});

// 启动后端服务器
console.log('⚙️ 启动后端服务器...');
const backendServer = spawn('npm', ['run', 'dev:backend'], {
  stdio: 'pipe',
  cwd: __dirname,
  shell: true
});

backendServer.stdout.on('data', (data) => {
  console.log(`[后端] ${data.toString().trim()}`);
});

backendServer.stderr.on('data', (data) => {
  console.error(`[后端错误] ${data.toString().trim()}`);
});

// 处理退出信号
process.on('SIGINT', () => {
  console.log('\n🛑 正在关闭所有服务...');
  proxyServer.kill();
  frontendServer.kill();
  backendServer.kill();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n🛑 正在关闭所有服务...');
  proxyServer.kill();
  frontendServer.kill();
  backendServer.kill();
  process.exit(0);
});

console.log('\n✅ 所有服务已启动！');
console.log('📱 前端: http://localhost:5173');
console.log('🔧 后端: http://localhost:3000');
console.log('📡 代理: http://localhost:3001');
console.log('\n按 Ctrl+C 停止所有服务\n');
