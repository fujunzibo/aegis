import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
// https://vitejs.dev/config/
export default defineConfig({
    plugins: [react()],
    root: '.',
    base: './',
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src'),
        },
    },
    define: {
        global: 'globalThis',
    },
    build: {
        commonjsOptions: {
            transformMixedEsModules: true,
        },
    },
    optimizeDeps: {
        include: ['buffer', 'process', '@reown/walletkit', '@walletconnect/core', '@walletconnect/utils'],
        esbuildOptions: {
            // 避免修改函数 name 属性导致的错误
            keepNames: true,
        },
    },
    esbuild: {
        // 保持函数名称，避免只读属性错误
        keepNames: true,
    },
    server: {
        port: 5173,
        strictPort: true,
        watch: {
            ignored: ['**/*.zip', '**/*.apk'],
        },
        // 禁用 HTTP 缓存，确保每次刷新都获取最新代码
        headers: {
            'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0'
        },
        https: (function () {
            // 尝试使用SSL证书
            var certDir = path.resolve(__dirname, 'certs');
            var keyPath = path.join(certDir, 'server.key');
            var certPath = path.join(certDir, 'server.crt');
            console.log('\n🔍 检查SSL证书...');
            console.log("\u8BC1\u4E66\u76EE\u5F55: ".concat(certDir));
            console.log("\u79C1\u94A5\u8DEF\u5F84: ".concat(keyPath));
            console.log("\u8BC1\u4E66\u8DEF\u5F84: ".concat(certPath));
            var keyExists = fs.existsSync(keyPath);
            var certExists = fs.existsSync(certPath);
            console.log("\u79C1\u94A5\u5B58\u5728: ".concat(keyExists));
            console.log("\u8BC1\u4E66\u5B58\u5728: ".concat(certExists));
            if (keyExists && certExists) {
                try {
                    // 读取证书文件（必须使用 Buffer）
                    var httpsConfig = {
                        key: fs.readFileSync(keyPath),
                        cert: fs.readFileSync(certPath)
                    };
                    console.log('✅ 找到SSL证书，启用HTTPS模式\n');
                    return httpsConfig;
                }
                catch (error) {
                    console.error('❌ 读取证书文件失败:', error);
                    console.error('⚠️  系统要求使用HTTPS，无法启动HTTP服务器！');
                    process.exit(1);
                }
            }
            // 如果没有证书，强制报错而不是降级到HTTP
            console.error('\n❌ SSL证书未找到！');
            console.error('请运行 generate-cert.bat 生成证书');
            console.error('⚠️  系统要求使用HTTPS，无法启动HTTP服务器！\n');
            process.exit(1);
        })(),
        proxy: {
            '^/api/.*': {
                target: 'https://localhost:3003',
                changeOrigin: true,
                secure: false,
                ws: true,
                configure: function (proxy, _options) {
                    proxy.on('error', function (err, _req, _res) {
                        console.log('❌ Proxy error:', err);
                    });
                    proxy.on('proxyReq', function (proxyReq, req, _res) {
                        console.log('🔄 [Vite Proxy]', req.method, req.url, '-> https://localhost:3003' + req.url);
                    });
                    proxy.on('proxyRes', function (proxyRes, req, _res) {
                        console.log('✅ [Vite Proxy]', proxyRes.statusCode, req.url);
                    });
                },
            },
            '/coingecko': {
                target: 'https://api.coingecko.com',
                changeOrigin: true,
                secure: true,
                rewrite: function (path) { return path.replace(/^\/coingecko/, '/api/v3'); },
                headers: {
                    'Accept': 'application/json'
                }
            },
            '/binance-api': {
                target: 'https://api.binance.com',
                changeOrigin: true,
                secure: true,
                rewrite: function (path) { return path.replace(/^\/binance-api/, '/api/v3'); },
                headers: {
                    'Accept': 'application/json'
                }
            }
        },
        open: true,
        host: '127.0.0.1'
    }
});
