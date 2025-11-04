# 检查服务器状态脚本

Write-Host "🔍 检查服务器状态..." -ForegroundColor Cyan
Write-Host ""

# 检查端口 3003 (主服务器)
$port3003 = Get-NetTCPConnection -LocalPort 3003 -ErrorAction SilentlyContinue | Where-Object {$_.State -eq "Listen"}
if ($port3003) {
    Write-Host "✅ 主服务器 (端口 3003) - 运行中" -ForegroundColor Green
} else {
    Write-Host "❌ 主服务器 (端口 3003) - 未运行" -ForegroundColor Red
}

# 检查端口 3001 (代理服务器)
$port3001 = Get-NetTCPConnection -LocalPort 3001 -ErrorAction SilentlyContinue | Where-Object {$_.State -eq "Listen"}
if ($port3001) {
    Write-Host "✅ 代理服务器 (端口 3001) - 运行中" -ForegroundColor Green
} else {
    Write-Host "❌ 代理服务器 (端口 3001) - 未运行" -ForegroundColor Red
}

# 检查端口 5173 (Vite 开发服务器)
$port5173 = Get-NetTCPConnection -LocalPort 5173 -ErrorAction SilentlyContinue | Where-Object {$_.State -eq "Listen"}
if ($port5173) {
    Write-Host "✅ Vite 开发服务器 (端口 5173) - 运行中" -ForegroundColor Green
} else {
    Write-Host "❌ Vite 开发服务器 (端口 5173) - 未运行" -ForegroundColor Red
}

Write-Host ""
Write-Host "📋 服务器访问地址：" -ForegroundColor Cyan
Write-Host "  - 前端应用: https://localhost:5173" -ForegroundColor Yellow
Write-Host "  - 主服务器: https://localhost:3003" -ForegroundColor Yellow
Write-Host "  - 代理服务器: https://localhost:3001" -ForegroundColor Yellow

Write-Host ""
Write-Host "💡 如果服务器未运行，请执行：" -ForegroundColor Cyan
Write-Host "  npm run dev          # 启动所有服务器" -ForegroundColor Yellow
Write-Host "  或" -ForegroundColor Yellow
Write-Host "  npm run dev:frontend # 仅启动前端" -ForegroundColor Yellow
Write-Host "  npm run dev:backend  # 仅启动后端" -ForegroundColor Yellow
Write-Host "  npm run dev:proxy    # 仅启动代理" -ForegroundColor Yellow


